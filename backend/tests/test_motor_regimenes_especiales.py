"""Regímenes especiales (#88, pedido #159): suplemento, deducción, límite, cargos, simultaneidad,
título de ejecución y requisitos por régimen, con casos de borde."""

from dataclasses import replace
from datetime import date, timedelta
from decimal import Decimal

import pytest

from motor import (
    Afiliado,
    ErrorDeSolicitud,
    Servicio,
    SolicitudHaberInicial,
    calcular_haber_inicial,
)
from motor.haber_inicial import AVISO_REQUISITOS
from motor.regimenes_especiales import (
    AVISO_CARGO,
    AVISO_CARGOS,
    AVISO_CARGOS_SIN_60,
    AVISO_DESIGNACION,
    AVISO_ESCALA_LEY_25239,
    AVISO_PROMEDIO,
    AVISO_SIMULTANEIDAD,
    AVISO_SIN_LIMITE,
    aviso_menos_de_120,
    aviso_titulo,
    deduccion_art9,
    edad_magistrado,
    escala_del_alta,
)
from motor.tipos import CargoEspecial, DatosRegimenEspecial, Simultaneidad, TituloEjecucion
from tablas import cargar_montos
from tablas.montos_historicos import (
    cargar_bases_anteriores,
    cargar_montos_anteriores,
    cargar_montos_historicos,
    montos_del_mes,
)
from tests.contrato import errores_contra

# Caso base: 31 años computados y promedio de $ 1.300.000, así que el haber general es
# $ 807.682,22 (PBU $ 203.182,22 + PAP $ 604.500,00). Montos de noviembre 2026.
HABER_GENERAL = Decimal("807682.22")
MINIMO = Decimal("444158.46")
MAXIMO = Decimal("2988765.82")
CESE = date(2026, 10, 31)
DOCENTE = DatosRegimenEspecial(
    base=Decimal("1600000.00"), anios_servicios_regimen=27, anios_frente_a_alumnos=18
)
UNIVERSITARIO = replace(DOCENTE, anios_frente_a_alumnos=12, ultimo_cese_en_regimen=True)
CARGO = DatosRegimenEspecial(base=Decimal("1600000.00"))
DATOS = {
    "docente": DOCENTE,
    "docente_universitario": UNIVERSITARIO,
    "investigador": CARGO,
    "magistrado": CARGO,
    "servicio_exterior": CARGO,
}
REGIMENES = list(DATOS)
CON_DEDUCCION = ("docente", "docente_universitario", "investigador")
CON_LIMITE = ("magistrado", "servicio_exterior")
TITULO = TituloEjecucion(
    tribunal="Juzgado Federal de la Seguridad Social N.º 99 (ficticio)",
    autos="Afiliada Ficticia c/ ANSES s/ reajustes varios (ficticio)",
    fecha_sentencia=date(2026, 5, 15),
    fecha_firmeza=date(2026, 8, 3),
    alcance=("sin_deduccion",),
    fuente="Punto resolutivo 2 de la sentencia (ficticia)",
)


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


@pytest.fixture(scope="module")
def montos_de():
    montos, historicos = cargar_montos(), cargar_montos_historicos()
    anteriores = cargar_montos_anteriores(cargar_bases_anteriores())
    return lambda periodo: montos_del_mes(periodo, montos, historicos, anteriores)


def solicitud(regimen="docente", datos=None, sexo="mujer", nacimiento=date(1968, 3, 12), **otros):
    base = SolicitudHaberInicial(
        periodo_alta="2026-11",
        fecha_cese=CESE,
        prestacion="jubilacion_ordinaria",
        afiliado=Afiliado(sexo, nacimiento),
        servicios=(Servicio(date(1996, 3, 1), CESE, "dependencia"),),
        promedio_actualizado=Decimal("1300000.00"),
        regimen=regimen,
        regimen_especial=datos if datos is not None else DATOS.get(regimen),
    )
    return replace(base, **otros)


def con_alta(s: SolicitudHaberInicial, periodo: str, cese: date) -> SolicitudHaberInicial:
    """La misma solicitud con otro alta: el cese y los servicios terminan en `cese`."""
    return replace(
        s,
        periodo_alta=periodo,
        fecha_cese=cese,
        afiliado=Afiliado(s.afiliado.sexo, date(cese.year - 60, 1, 10)),
        servicios=(Servicio(date(cese.year - 33, 3, 1), cese, "dependencia"),),
    )


def cargo(nombre: str, desde: str, hasta: str, remuneracion: str) -> CargoEspecial:
    return CargoEspecial(
        nombre, date.fromisoformat(desde), date.fromisoformat(hasta), Decimal(remuneracion)
    )


def requisitos(resultado) -> dict[str, bool]:
    return {r.requisito: r.cumple for r in resultado.requisitos}


def detalles(resultado) -> dict[str, str]:
    return {r.requisito: r.detalle for r in resultado.requisitos}


def paso(resultado, nombre: str):
    return next(p for p in resultado.trazabilidad if p.paso == nombre)


def nombres(resultado) -> list[str]:
    return [p.paso for p in resultado.trazabilidad]


def especial(resultado) -> dict:
    contrato = resultado.a_contrato()
    assert errores_contra("HaberInicialResultado", contrato) == []
    return contrato["regimen_especial"]


# --- Suplemento y orden del cálculo -----------------------------------------------------------


@pytest.mark.parametrize(
    ("regimen", "porcentaje", "haber_regimen"),
    [
        ("docente", "82", "1312000.00"),
        ("docente_universitario", "82", "1312000.00"),
        ("investigador", "85", "1360000.00"),
        ("magistrado", "82", "1312000.00"),
        ("servicio_exterior", "82", "1312000.00"),
    ],
)
def test_suplemento_hasta_el_porcentaje_del_regimen(noviembre, regimen, porcentaje, haber_regimen):
    resultado = calcular_haber_inicial(solicitud(regimen), noviembre)

    esperado = {
        "regimen": regimen,
        "porcentaje": porcentaje,
        "base": "1600000.00",
        "haber_regimen": haber_regimen,
        "haber_general": str(HABER_GENERAL),
        "suplemento": str(Decimal(haber_regimen) - HABER_GENERAL),
    }
    if regimen in CON_DEDUCCION:  # el total no supera el máximo: deducción cero
        esperado |= {"deduccion": "0.00", "escala_deduccion": "res_sss_6_2009"}
    assert especial(resultado) == esperado
    assert resultado.haber_inicial == resultado.haber_sin_topes == Decimal(haber_regimen)
    assert resultado.tope_aplicado == "ninguno"
    assert not any("#88" in a for a in resultado.advertencias)


@pytest.mark.parametrize("regimen", REGIMENES)
def test_suplemento_cero_cuando_el_haber_general_supera_el_del_regimen(noviembre, regimen):
    # 82 % u 85 % de $ 900.000 ($ 738.000 o $ 765.000) no llega al haber general.
    datos = replace(DATOS[regimen], base=Decimal("900000.00"))

    resultado = calcular_haber_inicial(solicitud(regimen, datos), noviembre)

    assert resultado.regimen_especial.suplemento == Decimal("0.00")
    assert resultado.haber_inicial == resultado.haber_sin_topes == HABER_GENERAL
    assert resultado.tope_aplicado == "ninguno"
    assert paso(resultado, "Suplemento del régimen especial").formula.startswith("máx(0; ")
    assert paso(resultado, "Haber inicial").formula == (
        "Sin suplemento: el haber del régimen general otorgado"
    )
    assert "Deducción del art. 9 ap. 2 de la Ley 24.463" not in nombres(resultado)
    assert especial(resultado).get("deduccion") == ("0.00" if regimen in CON_DEDUCCION else None)


def test_el_suplemento_se_paga_sobre_el_haber_general_acotado_por_el_maximo(noviembre):
    """Decreto 137/05 art. 2: el suplemento completa el haber otorgado por la Ley 24.241."""
    datos = replace(DOCENTE, base=Decimal("5000000.00"))  # 82 % = $ 4.100.000

    resultado = calcular_haber_inicial(
        solicitud(datos=datos, promedio_actualizado=Decimal("10000000.00")), noviembre
    )

    assert especial(resultado) == {
        "regimen": "docente",
        "porcentaje": "82",
        "base": "5000000.00",
        "haber_regimen": "4100000.00",
        "haber_general": "4853182.22",
        "haber_general_otorgado": str(MAXIMO),
        "suplemento": "1111234.18",  # $ 4.100.000 − $ 2.988.765,82
        "deduccion": "166685.13",  # 15 % × $ 1.111.234,18
        "escala_deduccion": "res_sss_6_2009",
    }
    assert resultado.haber_sin_topes == Decimal("4100000.00")
    assert resultado.haber_inicial == Decimal("3933314.87")
    assert resultado.tope_aplicado == "ninguno"
    assert paso(resultado, "Haber del régimen general otorgado").formula == (
        "mín($ 2.988.765,82; máx($ 444.158,46; $ 4.853.182,22))"
    )
    assert paso(resultado, "Haber total").formula == (
        "Haber del régimen general otorgado + suplemento"
    )


def test_sin_suplemento_el_maximo_acota_el_haber_general(noviembre):
    resultado = calcular_haber_inicial(
        solicitud(promedio_actualizado=Decimal("10000000.00")), noviembre
    )

    assert resultado.regimen_especial.suplemento == Decimal("0.00")
    assert resultado.haber_sin_topes == Decimal("4853182.22")
    assert resultado.tope_aplicado == "maximo"
    assert resultado.haber_inicial == MAXIMO
    assert resultado.regimen_especial.deduccion == Decimal("0.00")


def test_el_minimo_eleva_el_haber_general_antes_de_medir_el_suplemento(noviembre):
    """82 % de $ 300.000 ($ 246.000) supera al haber general pero no al mínimo: sin suplemento."""
    bajo = replace(DOCENTE, base=Decimal("300000.00"))

    resultado = calcular_haber_inicial(
        solicitud(datos=bajo, promedio_actualizado=Decimal("10000.00")), noviembre
    )

    assert especial(resultado)["haber_general_otorgado"] == str(MINIMO)
    assert resultado.regimen_especial.suplemento == Decimal("0.00")
    assert resultado.haber_sin_topes == Decimal("207832.22")
    assert resultado.tope_aplicado == "minimo"
    assert resultado.haber_inicial == MINIMO
    assert paso(resultado, "Suplemento del régimen especial").formula == (
        "máx(0; $ 246.000,00 − $ 444.158,46)"
    )


# --- Deducción del art. 9 ap. 2 de la Ley 24.463 ----------------------------------------------


def test_deduccion_sobre_el_excedente_del_maximo(noviembre):
    alto = replace(DOCENTE, base=Decimal("4000000.00"))  # 82 % = $ 3.280.000

    resultado = calcular_haber_inicial(solicitud(datos=alto), noviembre)

    assert resultado.haber_sin_topes == Decimal("3280000.00")
    assert resultado.regimen_especial.deduccion == Decimal("43685.13")  # 15 % × $ 291.234,18
    assert resultado.haber_inicial == Decimal("3236314.87")
    assert resultado.haber_inicial > MAXIMO  # el máximo no vuelve a acotar el total
    assert resultado.tope_aplicado == "ninguno"
    deduccion = paso(resultado, "Deducción del art. 9 ap. 2 de la Ley 24.463")
    assert deduccion.formula == "15 % × máx(0; $ 3.280.000,00 − $ 2.988.765,82)"
    assert deduccion.norma == (
        "Ley 24.463 art. 9 ap. 2 · Res. SSS 6/2009 art. 9 · Res. SSS 33/2005 art. 8"
    )
    assert paso(resultado, "Haber inicial").formula == "$ 3.280.000,00 − $ 43.685,13"


@pytest.mark.parametrize(
    ("base", "total", "deduccion", "haber"),
    [
        # 82 % × $ 3.644.836,37 = $ 2.988.765,8234: redondea justo al máximo.
        ("3644836.37", "2988765.82", "0.00", "2988765.82"),
        # $ 11,18 de excedente: 15 % = $ 1,677.
        ("3644850.00", "2988777.00", "1.68", "2988775.32"),
    ],
)
def test_deduccion_en_el_borde_del_maximo(noviembre, base, total, deduccion, haber):
    datos = replace(DOCENTE, base=Decimal(base))

    resultado = calcular_haber_inicial(solicitud(datos=datos), noviembre)

    assert resultado.haber_sin_topes == Decimal(total)
    assert resultado.regimen_especial.deduccion == Decimal(deduccion)
    assert resultado.haber_inicial == Decimal(haber)


@pytest.mark.parametrize(
    ("excedente", "deduccion"),
    [
        ("-1.00", "0.00"),
        ("0.00", "0.00"),
        ("0.01", "0.00"),  # $ 0,0015
        ("0.04", "0.01"),  # $ 0,006
        ("1.00", "0.15"),
        ("100000.00", "15000.00"),
    ],
)
def test_deduccion_res_6_2009_es_el_15_por_ciento_del_excedente(excedente, deduccion):
    valor, escala, _ = deduccion_art9(MAXIMO + Decimal(excedente), "2026-11", MAXIMO)

    assert (valor, escala) == (Decimal(deduccion), "res_sss_6_2009")


@pytest.mark.parametrize(
    ("total", "deduccion", "formula"),
    [
        ("3100.00", "0.00", "$ 3.100,00 no supera $ 3.100,00"),
        ("3100.01", "0.00", "20 % × ($ 3.100,01 − $ 3.100,00)"),
        ("4000.00", "180.00", "20 % × ($ 4.000,00 − $ 3.100,00)"),
        ("5000.00", "380.00", "20 % × ($ 5.000,00 − $ 3.100,00)"),
        ("5000.01", "380.00", "$ 380,00 + 35 % × ($ 5.000,01 − $ 5.000,00)"),
        ("6000.00", "730.00", "$ 380,00 + 35 % × ($ 6.000,00 − $ 5.000,00)"),
        ("7000.00", "1080.00", "$ 380,00 + 35 % × ($ 7.000,00 − $ 5.000,00)"),
        ("8000.00", "1580.00", "$ 1.080,00 + 50 % × ($ 8.000,00 − $ 7.000,00)"),
        ("9000.00", "2080.00", "$ 1.080,00 + 50 % × ($ 9.000,00 − $ 7.000,00)"),
        ("10000.00", "2780.00", "$ 2.080,00 + 70 % × ($ 10.000,00 − $ 9.000,00)"),
    ],
)
def test_escala_de_la_ley_25239_por_tramos(total, deduccion, formula):
    """Art. 9 inc. 2 de la Ley 24.463 según la Ley 25.239 art. 25: continua en cada tramo."""
    valor, escala, texto = deduccion_art9(Decimal(total), "2008-07", Decimal("5055.13"))

    assert (valor, escala, texto) == (Decimal(deduccion), "ley_25239", formula)


@pytest.mark.parametrize(
    ("periodo", "escala"),
    [("2005-05", "ley_25239"), ("2009-02", "ley_25239"), ("2009-03", "res_sss_6_2009")],
)
def test_la_escala_depende_del_alta(periodo, escala):
    assert escala_del_alta(periodo) == escala


def test_alta_de_2008_deduce_con_la_escala_de_la_ley_25239(montos_de):
    """Máximo de julio 2008: $ 5.055,13; mínimo: $ 690. Total $ 6.150: $ 380 + 35 % × $ 1.150."""
    s = replace(
        solicitud(datos=replace(DOCENTE, base=Decimal("7500.00"))),
        periodo_alta="2008-07",
        fecha_cese=date(2008, 6, 30),
        afiliado=Afiliado("mujer", date(1950, 5, 10)),
        servicios=(Servicio(date(1978, 3, 1), date(2008, 6, 30), "dependencia"),),
        promedio_actualizado=Decimal("1000.00"),
    )

    resultado = calcular_haber_inicial(s, montos_de("2008-07"))

    assert especial(resultado) == {
        "regimen": "docente",
        "porcentaje": "82",
        "base": "7500.00",
        "haber_regimen": "6150.00",
        "haber_general": "650.00",  # PBU $ 200 + PC $ 240 + PAP $ 210
        "haber_general_otorgado": "690.00",  # el haber general no llega al mínimo
        "suplemento": "5460.00",
        "deduccion": "782.50",
        "escala_deduccion": "ley_25239",
    }
    assert resultado.haber_inicial == Decimal("5367.50")
    assert AVISO_ESCALA_LEY_25239 in resultado.advertencias
    assert paso(resultado, "Deducción del art. 9 ap. 2 de la Ley 24.463").norma == (
        "Ley 24.463 art. 9 ap. 2 · Ley 25.239 art. 25 · Res. SSS 33/2005 art. 8"
    )


@pytest.mark.parametrize("regimen", CON_LIMITE)
def test_magistrado_y_servicio_exterior_no_tienen_deduccion_ni_maximo(noviembre, regimen):
    datos = replace(CARGO, base=Decimal("5000000.00"))

    resultado = calcular_haber_inicial(solicitud(regimen, datos), noviembre)

    assert "deduccion" not in especial(resultado)
    assert resultado.haber_inicial == Decimal("4100000.00")
    assert resultado.tope_aplicado == "ninguno"
    assert "Deducción del art. 9 ap. 2 de la Ley 24.463" not in nombres(resultado)


# --- Título de ejecución ----------------------------------------------------------------------


def test_titulo_sin_deduccion(noviembre):
    datos = replace(DOCENTE, base=Decimal("4000000.00"), titulo=TITULO)

    resultado = calcular_haber_inicial(solicitud(datos=datos), noviembre)

    assert especial(resultado)["titulo_ejecucion"] == ["sin_deduccion"]
    assert resultado.regimen_especial.deduccion == Decimal("0.00")
    assert resultado.haber_inicial == Decimal("3280000.00")
    titulo = paso(resultado, "Título de ejecución")
    assert (titulo.valor, titulo.unidad, titulo.fuente) == (
        "sin_deduccion",
        "texto",
        "Punto resolutivo 2 de la sentencia (ficticia)",
    )
    assert titulo.formula == (
        "Sentencia del 15/05/2026, firme desde el 03/08/2026: sin la deducción del art. 9 ap. 2 "
        "de la Ley 24.463"
    )
    assert titulo.norma == f"{TITULO.tribunal} · {TITULO.autos}"
    assert paso(resultado, "Deducción del art. 9 ap. 2 de la Ley 24.463").formula == (
        "Excluida por el título de ejecución"
    )
    assert aviso_titulo(("sin_deduccion",)) in resultado.advertencias
    assert nombres(resultado).index("Título de ejecución") == 6  # primero de los especiales


def test_titulo_sin_tope_maximo_otorga_el_haber_general_entero(noviembre):
    datos = replace(DOCENTE, titulo=replace(TITULO, alcance=("sin_tope_maximo",)))

    resultado = calcular_haber_inicial(
        solicitud(datos=datos, promedio_actualizado=Decimal("10000000.00")), noviembre
    )

    assert resultado.haber_inicial == Decimal("4853182.22")
    assert resultado.tope_aplicado == "ninguno"
    assert "haber_general_otorgado" not in especial(resultado)
    assert paso(resultado, "Haber del régimen general otorgado").formula == (
        "máx($ 444.158,46; $ 4.853.182,22), sin haber máximo por el título de ejecución"
    )


def test_titulo_con_los_dos_alcances(noviembre):
    titulo = replace(TITULO, alcance=("sin_deduccion", "sin_tope_maximo"))
    datos = replace(DOCENTE, base=Decimal("7000000.00"), titulo=titulo)  # 82 % = $ 5.740.000

    resultado = calcular_haber_inicial(
        solicitud(datos=datos, promedio_actualizado=Decimal("10000000.00")), noviembre
    )

    assert resultado.regimen_especial.suplemento == Decimal("886817.78")  # − $ 4.853.182,22
    assert resultado.haber_inicial == Decimal("5740000.00")
    assert aviso_titulo(titulo.alcance) == (
        "Rige un título de ejecución (sin la deducción del art. 9 ap. 2 de la Ley 24.463; sin el "
        "haber máximo); el resto del cálculo sigue la ley."
    )
    assert aviso_titulo(titulo.alcance) in resultado.advertencias


@pytest.mark.parametrize(
    ("regimen", "titulo", "mensaje"),
    [
        ("docente", replace(TITULO, fecha_firmeza=date(2026, 5, 14)), "firme antes de dictarse"),
        ("docente", replace(TITULO, alcance=()), "no puede estar vacío"),
        ("docente", replace(TITULO, alcance=("sin_deduccion",) * 2), "ni repetido"),
        ("magistrado", TITULO, "no tiene la deducción"),
        ("servicio_exterior", TITULO, "no tiene la deducción"),
    ],
)
def test_titulo_de_ejecucion_incoherente(noviembre, regimen, titulo, mensaje):
    datos = replace(DATOS[regimen], titulo=titulo)

    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        calcular_haber_inicial(solicitud(regimen, datos), noviembre)


# --- Límite del cargo -------------------------------------------------------------------------


@pytest.mark.parametrize("regimen", CON_LIMITE)
def test_limite_del_cargo_al_cese_neto_del_aporte(noviembre, regimen):
    datos = replace(CARGO, remuneracion_cargo_cese=Decimal("1500000.00"))

    resultado = calcular_haber_inicial(solicitud(regimen, datos), noviembre)

    assert especial(resultado)["limite"] == "1230000.00"  # 82 % de $ 1.500.000
    assert resultado.regimen_especial.haber_regimen == Decimal("1230000.00")
    assert resultado.regimen_especial.suplemento == Decimal("422317.78")
    assert resultado.haber_inicial == Decimal("1230000.00")
    assert paso(resultado, "Límite del haber del régimen").formula == (
        "$ 1.500.000,00 del cargo al cese − 18 % de aporte personal"
    )
    assert paso(resultado, "Haber del régimen especial").formula == (
        "mín(82 % × $ 1.600.000,00; $ 1.230.000,00)"
    )
    assert paso(resultado, "Haber inicial").formula == (
        "Haber total, sin haber máximo ni deducción: el límite es el del cargo"
    )
    assert AVISO_SIN_LIMITE not in resultado.advertencias


@pytest.mark.parametrize("regimen", CON_LIMITE)
def test_sin_remuneracion_del_cargo_no_hay_limite_y_se_avisa(noviembre, regimen):
    resultado = calcular_haber_inicial(solicitud(regimen), noviembre)

    assert "limite" not in especial(resultado)
    assert AVISO_SIN_LIMITE in resultado.advertencias
    assert AVISO_PROMEDIO in resultado.advertencias


def test_limite_con_cargos_usa_los_cargos_al_cese(noviembre):
    """(72 × $ 12.000.000 + 48 × $ 9.000.000) / 120 = $ 10.800.000; 82 % del cargo al cese."""
    cargos = (
        cargo("Juez de Cámara", "2016-11-01", "2022-10-31", "12000000.00"),
        cargo("Juez de Primera Instancia", "2022-11-01", "2026-10-31", "9000000.00"),
    )
    datos = replace(CARGO, base=None, cargos=cargos, anios_servicios_regimen=10)

    resultado = calcular_haber_inicial(solicitud("magistrado", datos), noviembre)

    contrato = especial(resultado)
    assert (contrato["base"], contrato["limite"]) == ("10800000.00", "7380000.00")
    assert contrato["haber_regimen"] == "7380000.00"  # 82 % del promedio: $ 8.856.000
    assert resultado.haber_inicial == Decimal("7380000.00")


# --- Base por cargos --------------------------------------------------------------------------


def test_docente_suma_los_cargos_asignados_al_cese(noviembre):
    cargos = (
        cargo("Maestra de grado", "2000-03-01", "2015-12-31", "1000000.00"),
        cargo("Directora", "2016-03-01", "2026-10-31", "1200000.00"),
        cargo("Horas cátedra", "2020-03-01", "2026-10-31", "400000.00"),
    )
    datos = replace(DOCENTE, base=None, cargos=cargos)

    resultado = calcular_haber_inicial(solicitud(datos=datos), noviembre)

    assert resultado.regimen_especial.base == Decimal("1600000.00")
    assert resultado.haber_inicial == Decimal("1312000.00")
    assert nombres(resultado)[6:9] == [
        "Cargo: Directora",
        "Cargo: Horas cátedra",
        "Remuneración del cargo al cese",
    ]
    assert paso(resultado, "Cargo: Directora").formula == "Asignado al cese desde el 01/03/2016"
    assert paso(resultado, "Remuneración del cargo al cese").formula == (
        "$ 1.200.000,00 + $ 400.000,00"
    )
    assert AVISO_CARGOS in resultado.advertencias
    assert AVISO_CARGO not in resultado.advertencias


@pytest.mark.parametrize(
    ("titular_desde", "adjunto_hasta", "base", "paso_base"),
    [
        ("2021-11-01", "2021-10-31", "1500000.00", "Remuneración del cargo al cese"),  # 60 meses
        # 59 meses: (1 × $ 1.000.000 + 59 × $ 1.500.000) / 60.
        (
            "2021-12-01",
            "2021-11-30",
            "1491666.67",
            "Promedio de los cargos de los últimos 60 meses",
        ),
        # (24 × $ 1.000.000 + 36 × $ 1.500.000) / 60.
        (
            "2023-11-01",
            "2023-10-31",
            "1300000.00",
            "Promedio de los cargos de los últimos 60 meses",
        ),
        # Los 12 meses sin cargo no cuentan: (12 × $ 1.000.000 + 36 × $ 1.500.000) / 48.
        (
            "2023-11-01",
            "2022-10-31",
            "1375000.00",
            "Promedio de los cargos de los últimos 60 meses",
        ),
    ],
)
def test_universitario_cargo_al_cese_con_60_meses_o_promedio(
    noviembre, titular_desde, adjunto_hasta, base, paso_base
):
    cargos = (
        cargo("Profesor adjunto", "2015-03-01", adjunto_hasta, "1000000.00"),
        cargo("Profesor titular", titular_desde, "2026-10-31", "1500000.00"),
    )
    datos = replace(UNIVERSITARIO, base=None, cargos=cargos)

    resultado = calcular_haber_inicial(solicitud("docente_universitario", datos), noviembre)

    assert resultado.regimen_especial.base == Decimal(base)
    assert paso(resultado, paso_base).valor == base


def test_universitario_promedio_detalla_los_meses_de_cada_cargo(noviembre):
    cargos = (
        cargo("Profesor adjunto", "2015-03-01", "2023-10-31", "1000000.00"),
        cargo("Profesor titular", "2023-11-01", "2026-10-31", "1500000.00"),
    )
    datos = replace(UNIVERSITARIO, base=None, cargos=cargos)

    resultado = calcular_haber_inicial(solicitud("docente_universitario", datos), noviembre)

    assert paso(resultado, "Cargo: Profesor adjunto").formula == "24 meses de los últimos 60"
    assert paso(resultado, "Promedio de los cargos de los últimos 60 meses").formula == (
        "(24 × $ 1.000.000,00 + 36 × $ 1.500.000,00) / 60 meses con cargo: ningún cargo al cese "
        "llega a 60 meses"
    )


def test_universitario_con_un_solo_cargo_de_60_meses_al_cese_usa_ese_cargo(noviembre):
    """Revisión de antigravity en #171: con dos cargos al cese y uno solo con 60 meses, la
    Circular GP 11/11 toma ese cargo; el promedio queda para cuando ninguno llega."""
    cargos = (
        cargo("Profesor adjunto", "2015-03-01", "2026-10-31", "1000000.00"),
        cargo("Profesor titular", "2023-11-01", "2026-10-31", "1500000.00"),
    )
    datos = replace(UNIVERSITARIO, base=None, cargos=cargos)

    resultado = calcular_haber_inicial(solicitud("docente_universitario", datos), noviembre)

    assert resultado.regimen_especial.base == Decimal("1000000.00")
    assert paso(resultado, "Cargo: Profesor titular").formula == (
        "36 meses en el cargo, al cese: no llega a 60 y no entra en la base (Circular GP 11/11)"
    )
    assert paso(resultado, "Remuneración del cargo al cese").norma.endswith("Circular GP 11/11")
    assert AVISO_CARGOS_SIN_60 in resultado.advertencias


def test_universitario_suma_varios_cargos_al_cese_con_60_meses(noviembre):
    cargos = (
        cargo("Profesor titular", "2016-03-01", "2026-10-31", "1500000.00"),
        cargo("Profesor adjunto simple", "2018-03-01", "2026-10-31", "300000.00"),
    )
    datos = replace(UNIVERSITARIO, base=None, cargos=cargos)

    resultado = calcular_haber_inicial(solicitud("docente_universitario", datos), noviembre)

    assert resultado.regimen_especial.base == Decimal("1800000.00")


@pytest.mark.parametrize(
    ("cargos", "base", "detalle"),
    [
        (
            (
                cargo("Investigador principal", "2015-01-01", "2024-10-31", "1600000.00"),
                cargo("Investigador superior", "2024-11-01", "2026-10-31", "2000000.00"),
            ),
            "2000000.00",
            "24 meses consecutivos hasta el cese (24 como mínimo)",
        ),
        (
            (
                cargo("Investigador principal", "2015-01-01", "2024-11-30", "1600000.00"),
                cargo("Investigador superior", "2024-12-01", "2026-10-31", "2000000.00"),
            ),
            "1600000.00",
            "El cargo al cese suma 23 meses consecutivos: se toma el anterior, con 119 entre "
            "2015-01 y 2024-11",
        ),
        (  # Filas seguidas del mismo cargo forman una corrida; vale la remuneración al cese.
            (
                cargo("Investigador superior", "2024-11-01", "2025-10-31", "1900000.00"),
                cargo("Investigador superior", "2025-11-01", "2026-10-31", "2000000.00"),
            ),
            "2000000.00",
            "24 meses consecutivos hasta el cese (24 como mínimo)",
        ),
    ],
)
def test_investigador_cargo_con_24_meses_consecutivos(noviembre, cargos, base, detalle):
    datos = replace(CARGO, base=None, cargos=cargos)

    resultado = calcular_haber_inicial(solicitud("investigador", datos), noviembre)

    assert resultado.regimen_especial.base == Decimal(base)
    elegido = next(p for p in resultado.trazabilidad if p.paso.startswith("Cargo: "))
    assert (elegido.valor, elegido.formula) == (base, detalle)


def test_magistrado_promedia_las_ultimas_120_remuneraciones(noviembre):
    cargos = (
        cargo("Secretario de juzgado", "2008-01-01", "2014-10-31", "5000000.00"),
        cargo("Juez de Primera Instancia", "2014-11-01", "2020-10-31", "9000000.00"),
        cargo("Juez de Cámara", "2020-11-01", "2026-10-31", "11000000.00"),
    )
    datos = replace(CARGO, base=None, cargos=cargos)

    resultado = calcular_haber_inicial(solicitud("magistrado", datos), noviembre)

    assert resultado.regimen_especial.base == Decimal("10200000.00")
    assert "Cargo: Secretario de juzgado" not in nombres(resultado)
    assert paso(resultado, "Cargo: Juez de Primera Instancia").formula == (
        "48 meses entre 2016-11 y 2020-10, al salario del cargo vigente al cese"
    )
    assert paso(resultado, "Promedio de las últimas 120 remuneraciones").formula == (
        "(48 × $ 9.000.000,00 + 72 × $ 11.000.000,00) / 120"
    )
    assert resultado.regimen_especial.limite == Decimal("9020000.00")
    assert resultado.haber_inicial == Decimal("8364000.00")
    assert not any(a.startswith("Solo hay") for a in resultado.advertencias)


def test_con_menos_de_120_meses_promedia_los_que_hay(noviembre):
    cargos = (cargo("Juez de Cámara", "2020-11-01", "2026-10-31", "11000000.00"),)
    datos = replace(CARGO, base=None, cargos=cargos)

    resultado = calcular_haber_inicial(solicitud("magistrado", datos), noviembre)

    assert resultado.regimen_especial.base == Decimal("11000000.00")
    assert aviso_menos_de_120(72) in resultado.advertencias
    assert paso(resultado, "Promedio de las últimas 120 remuneraciones").formula == (
        "(72 × $ 11.000.000,00) / 72"
    )
    assert resultado.haber_inicial == Decimal("9020000.00")  # 82 % = límite


def test_cargos_del_mismo_mes_se_suman(noviembre):
    """(120 × $ 6.000.000 + 24 × $ 1.000.000) / 120 = $ 6.200.000; límite 82 % de $ 7.000.000."""
    cargos = (
        cargo("Consejero", "2016-11-01", "2026-10-31", "6000000.00"),
        cargo("Agregado cultural", "2024-11-01", "2026-10-31", "1000000.00"),
    )
    datos = replace(CARGO, base=None, cargos=cargos)

    resultado = calcular_haber_inicial(solicitud("servicio_exterior", datos), noviembre)

    assert resultado.regimen_especial.base == Decimal("6200000.00")
    assert resultado.regimen_especial.limite == Decimal("5740000.00")
    assert resultado.haber_inicial == Decimal("5084000.00")


# --- Simultaneidad universitaria --------------------------------------------------------------


def simultaneidad(desde="1999-03-01", horas=10, mejor_desde="2006-03-01", periodos=None):
    return Simultaneidad(
        mejor_cargo=cargo(
            "Profesora adjunta, dedicación simple", mejor_desde, "2026-10-31", "700000.00"
        ),
        horas_semanales=horas,
        periodos=periodos or ((date.fromisoformat(desde), CESE),),
    )


def con_simultaneidad(**cambios) -> DatosRegimenEspecial:
    return replace(UNIVERSITARIO, base=None, simultaneidad=simultaneidad(**cambios))


def test_simultaneidad_suma_el_adicional_al_haber_general(noviembre):
    resultado = calcular_haber_inicial(
        solicitud("docente_universitario", con_simultaneidad()), noviembre
    )

    assert especial(resultado) == {
        "regimen": "docente_universitario",
        "porcentaje": "82",
        "base": "700000.00",
        "haber_regimen": "423606.83",
        "haber_general": str(HABER_GENERAL),
        "suplemento": "423606.83",
        "deduccion": "0.00",
        "escala_deduccion": "res_sss_6_2009",
        "metodo": "simultaneidad",
        "simultaneidad": {
            "anios": 27,
            "porcentaje": "60.515262",
            "remuneracion_mejor_cargo": "700000.00",
            "adicional": "423606.83",
        },
    }
    assert resultado.haber_inicial == HABER_GENERAL + Decimal("423606.83")
    assert AVISO_SIMULTANEIDAD in resultado.advertencias
    assert paso(resultado, "Adicional por servicios simultáneos").formula == (
        "mín(27 × 2,7333 % × 82 %; 82 %) = 60,515262 % × $ 700.000,00"
    )
    assert requisitos(resultado)["Dedicación simultánea de hasta 20 horas"] is True
    assert requisitos(resultado)["Mejor cargo con 60 meses continuos"] is True


def test_simultaneidad_exige_la_jubilacion_ordinaria_del_regimen_general(noviembre):
    """Revisión de antigravity en #171: el adicional va con la jubilación ordinaria del régimen
    general (Res. SSS 33/2009 anexo art. 1 inc. b); se suman los servicios del art. 1 inc. a ap. 1
    de la Ley 26.508, sin la edad del régimen ni el último cese en la universidad."""
    datos = replace(con_simultaneidad(), ultimo_cese_en_regimen=None)

    joven = calcular_haber_inicial(solicitud("docente_universitario", datos), noviembre)
    con_60 = calcular_haber_inicial(
        solicitud("docente_universitario", datos, nacimiento=date(1966, 3, 12)), noviembre
    )

    assert list(requisitos(joven)) == [
        "Edad",
        "Servicios con aportes",
        "Servicios docentes universitarios",
        "Servicios frente a alumnos",
        "Dedicación simultánea de hasta 20 horas",
        "Mejor cargo con 60 meses continuos",
    ]
    assert detalles(joven)["Edad"] == "58 años al cese; se exigen 60 (mujer)."
    assert requisitos(joven)["Edad"] is False
    assert AVISO_REQUISITOS in joven.advertencias
    assert all(requisitos(con_60).values())
    assert AVISO_REQUISITOS not in con_60.advertencias


def test_simultaneidad_sin_los_25_anios_universitarios_no_cumple(noviembre):
    datos = replace(con_simultaneidad(), anios_servicios_regimen=24, anios_frente_a_alumnos=12)

    resultado = calcular_haber_inicial(
        solicitud("docente_universitario", datos, nacimiento=date(1966, 3, 12)), noviembre
    )

    assert requisitos(resultado)["Servicios docentes universitarios"] is False
    assert requisitos(resultado)["Edad"] is True


def test_simultaneidad_es_el_2_7333_por_ciento_del_82(noviembre):
    """Ley 26.508 art. 1 inc. b: «el 2.7333% del 82% del mejor cargo» por año. Con el ejemplo de
    antigravity en #88 ($ 1.000.000 y 10 años) da $ 224.130,60, no los $ 273.330,00 de leer 2,7333
    puntos del cargo por año; y sin aviso de otra lectura."""
    datos = replace(
        con_simultaneidad(desde="2016-03-01"),
        simultaneidad=replace(
            simultaneidad(desde="2016-03-01"),
            mejor_cargo=cargo("Titular", "2006-03-01", "2026-10-31", "1000000.00"),
        ),
    )

    resultado = calcular_haber_inicial(solicitud("docente_universitario", datos), noviembre)

    assert resultado.regimen_especial.simultaneidad.adicional == Decimal("224130.60")
    assert resultado.regimen_especial.simultaneidad.porcentaje == Decimal("22.41306")
    assert not any("lectura literal" in aviso for aviso in resultado.advertencias)


@pytest.mark.parametrize(
    ("desde", "anios", "porcentaje", "adicional"),
    [
        ("1996-03-01", 30, "67.23918", "470674.26"),
        ("1995-03-01", 31, "69.480486", "486363.40"),
        ("1989-03-01", 37, "82", "574000.00"),  # 82,928322 % se acota al 82 %
        ("2010-03-01", 16, "35.860896", "251026.27"),
    ],
)
def test_simultaneidad_hasta_el_82_por_ciento(noviembre, desde, anios, porcentaje, adicional):
    resultado = calcular_haber_inicial(
        solicitud("docente_universitario", con_simultaneidad(desde=desde)), noviembre
    )

    assert especial(resultado)["simultaneidad"] == {
        "anios": anios,
        "porcentaje": porcentaje,
        "remuneracion_mejor_cargo": "700000.00",
        "adicional": adicional,
    }


def test_simultaneidad_de_menos_de_un_anio_no_suma(noviembre):
    resultado = calcular_haber_inicial(
        solicitud("docente_universitario", con_simultaneidad(desde="2026-01-01")), noviembre
    )

    assert resultado.regimen_especial.simultaneidad.anios == 0
    assert resultado.regimen_especial.suplemento == Decimal("0.00")
    assert resultado.haber_inicial == HABER_GENERAL


@pytest.mark.parametrize(
    ("periodos", "anios", "texto"),
    [
        (
            ((date(1999, 3, 1), date(2015, 12, 31)), (date(2010, 1, 1), CESE)),
            27,
            "27 años completos en 1 período sin superposición",
        ),
        (
            ((date(1999, 3, 1), date(2005, 2, 28)), (date(2010, 3, 1), CESE)),
            22,
            "22 años completos en 2 períodos sin superposición",
        ),
    ],
)
def test_periodos_simultaneos_superpuestos_se_cuentan_una_vez(noviembre, periodos, anios, texto):
    datos = con_simultaneidad(periodos=periodos)

    resultado = calcular_haber_inicial(solicitud("docente_universitario", datos), noviembre)

    assert resultado.regimen_especial.simultaneidad.anios == anios
    assert paso(resultado, "Años de servicios simultáneos").formula == texto


@pytest.mark.parametrize(
    ("horas", "mejor_desde", "dedicacion", "meses"),
    [
        (20, "2021-11-01", True, "60 meses continuos; se exigen 60."),
        (21, "2021-11-01", False, "60 meses continuos; se exigen 60."),
        (20, "2021-12-01", True, "59 meses continuos; se exigen 60."),
    ],
)
def test_requisitos_de_la_simultaneidad(noviembre, horas, mejor_desde, dedicacion, meses):
    datos = con_simultaneidad(horas=horas, mejor_desde=mejor_desde)

    resultado = calcular_haber_inicial(solicitud("docente_universitario", datos), noviembre)

    cumple, detalle = requisitos(resultado), detalles(resultado)
    assert cumple["Dedicación simultánea de hasta 20 horas"] is dedicacion
    assert detalle["Dedicación simultánea de hasta 20 horas"] == (
        f"{horas} horas semanales; se admiten hasta 20."
    )
    assert cumple["Mejor cargo con 60 meses continuos"] is meses.startswith("60")
    assert detalle["Mejor cargo con 60 meses continuos"] == meses
    # La docente tiene 58 años: la edad (60) ya falta.
    assert AVISO_REQUISITOS in resultado.advertencias


def test_simultaneidad_con_haber_general_sobre_el_maximo_paga_la_deduccion(noviembre):
    """Haber general $ 2.993.182,22, otorgado al máximo; adicional 60,515262 % de $ 1.000.000."""
    datos = replace(
        con_simultaneidad(),
        simultaneidad=replace(
            simultaneidad(), mejor_cargo=cargo("Titular", "2006-03-01", "2026-10-31", "1000000.00")
        ),
    )

    resultado = calcular_haber_inicial(
        solicitud("docente_universitario", datos, promedio_actualizado=Decimal("6000000.00")),
        noviembre,
    )

    contrato = especial(resultado)
    assert contrato["haber_general_otorgado"] == str(MAXIMO)
    assert contrato["suplemento"] == "605152.62"
    assert resultado.haber_sin_topes == Decimal("3593918.44")
    assert contrato["deduccion"] == "90772.89"  # 15 % × $ 605.152,62
    assert resultado.haber_inicial == Decimal("3503145.55")


@pytest.mark.parametrize(
    ("regimen", "datos", "mensaje"),
    [
        (
            "docente",
            replace(DOCENTE, base=None, simultaneidad=simultaneidad()),
            "solo va con el régimen docente universitario",
        ),
        (
            "docente_universitario",
            replace(UNIVERSITARIO, simultaneidad=simultaneidad()),
            "una sola forma",
        ),
        (
            "docente_universitario",
            con_simultaneidad(mejor_desde="2026-11-01"),
            "El mejor cargo de la simultaneidad",
        ),
        (
            "docente_universitario",
            con_simultaneidad(periodos=((date(1999, 3, 1), date(2026, 11, 30)),)),
            "Un período simultáneo termina después del cese",
        ),
    ],
)
def test_simultaneidad_incoherente(noviembre, regimen, datos, mensaje):
    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        calcular_haber_inicial(solicitud(regimen, datos), noviembre)


# --- Requisitos -------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("sexo", "nacimiento", "anios", "frente", "edad", "servicios"),
    [
        ("mujer", date(1968, 3, 12), 27, 18, True, True),  # 58 años; 25 con 10 frente a alumnos
        ("mujer", date(1970, 3, 12), 27, 18, False, True),  # 56 años: no compensa con servicios
        ("varon", date(1968, 3, 12), 27, 18, False, True),  # 58 años; el varón necesita 60
        ("varon", date(1966, 1, 1), 30, 0, True, True),  # 30 años docentes
        ("mujer", date(1968, 3, 12), 25, 10, True, True),
        ("mujer", date(1968, 3, 12), 25, 9, True, False),
        ("mujer", date(1968, 3, 12), 24, 24, True, False),
    ],
)
def test_requisitos_docente(noviembre, sexo, nacimiento, anios, frente, edad, servicios):
    """Con servicios solo docentes; con otros servicios, `test_prorrateo_docente.py`."""
    datos = replace(DOCENTE, anios_servicios_regimen=anios, anios_frente_a_alumnos=frente)
    servicio = Servicio(date(CESE.year - anios, 11, 1), CESE, "dependencia")

    resultado = calcular_haber_inicial(
        solicitud(datos=datos, sexo=sexo, nacimiento=nacimiento, servicios=(servicio,)), noviembre
    )

    assert requisitos(resultado) == {"Edad": edad, "Servicios docentes": servicios}
    assert (AVISO_REQUISITOS in resultado.advertencias) is not (edad and servicios)


def test_requisitos_docente_universitario(noviembre):
    datos = replace(UNIVERSITARIO, anios_frente_a_alumnos=9, ultimo_cese_en_regimen=False)

    resultado = calcular_haber_inicial(solicitud("docente_universitario", datos), noviembre)

    assert requisitos(resultado) == {
        "Edad": False,  # 58 años; la mujer necesita 60
        "Servicios docentes universitarios": True,
        "Servicios frente a alumnos": False,
        "Último cese en la universidad": False,
    }
    assert resultado.requisitos[3].detalle == (
        "El último cese no fue en la universidad; la Ley 26.508 lo exige."
    )
    assert AVISO_REQUISITOS in resultado.advertencias


INVESTIGADOR = replace(
    CARGO,
    anios_servicios_regimen=20,
    ultimos_cinco_anios_en_el_pais=True,
    ultimo_cese_en_regimen=True,
)


@pytest.mark.parametrize(
    ("sexo", "nacimiento", "edad"),
    [
        ("mujer", date(1966, 10, 31), True),  # 60 años
        ("mujer", date(1966, 11, 1), False),  # 59 años
        ("varon", date(1961, 10, 31), True),  # 65 años
        ("varon", date(1961, 11, 1), False),  # 64 años
    ],
)
def test_requisitos_investigador(noviembre, sexo, nacimiento, edad):
    resultado = calcular_haber_inicial(
        solicitud("investigador", INVESTIGADOR, sexo=sexo, nacimiento=nacimiento), noviembre
    )

    assert requisitos(resultado) == {
        "Edad": edad,
        "Servicios con aportes": True,
        "Servicios en investigación": True,
        "Últimos 5 años en el país": True,
        "Cese en la investigación": True,
    }
    assert (AVISO_REQUISITOS in resultado.advertencias) is not edad


@pytest.mark.parametrize(
    ("regimen", "nombre", "anios", "continuos", "cumple", "detalle"),
    [
        ("investigador", "Servicios en investigación", 20, None, True, "20 años"),
        ("investigador", "Servicios en investigación", 19, 15, True, "19 años, 15 continuos"),
        ("investigador", "Servicios en investigación", 19, 14, False, "19 años, 14 continuos"),
        (
            "investigador",
            "Servicios en investigación",
            19,
            None,
            False,
            "19 años y falta cuántos son continuos",
        ),
        (
            "investigador",
            "Servicios en investigación",
            None,
            None,
            False,
            "Faltan los años de servicios en el régimen",
        ),
        ("magistrado", "Servicios en cargos del régimen", 15, None, True, "15 años"),
        ("magistrado", "Servicios en cargos del régimen", 14, 10, True, "14 años, 10 continuos"),
        ("magistrado", "Servicios en cargos del régimen", 14, 9, False, "14 años, 9 continuos"),
        ("servicio_exterior", "Servicios en el Servicio Exterior", 20, None, True, "20 años"),
        (
            "servicio_exterior",
            "Servicios en el Servicio Exterior",
            19,
            15,
            True,
            "19 años, 15 continuos",
        ),
        (
            "servicio_exterior",
            "Servicios en el Servicio Exterior",
            19,
            14,
            False,
            "19 años, 14 continuos",
        ),
    ],
)
def test_anios_en_el_regimen_continuos_o_discontinuos(
    noviembre, regimen, nombre, anios, continuos, cumple, detalle
):
    datos = replace(CARGO, anios_servicios_regimen=anios, anios_continuos_regimen=continuos)
    exigencia = {"investigador": (15, 20), "magistrado": (10, 15), "servicio_exterior": (15, 20)}
    seguidos, total = exigencia[regimen]

    resultado = calcular_haber_inicial(solicitud(regimen, datos), noviembre)

    assert requisitos(resultado)[nombre] is cumple
    assert detalles(resultado)[nombre] == (
        f"{detalle}; se exigen {seguidos} continuos o {total} discontinuos."
    )


@pytest.mark.parametrize(
    ("regimen", "nombre", "campo", "valor", "detalle"),
    [
        (
            "investigador",
            "Últimos 5 años en el país",
            "ultimos_cinco_anios_en_el_pais",
            None,
            "Falta indicar si los últimos 5 años fueron en el país; la Ley 22.929 art. 3 exige "
            "que los 5 años previos al cese sean en el país.",
        ),
        (
            "investigador",
            "Últimos 5 años en el país",
            "ultimos_cinco_anios_en_el_pais",
            False,
            "No; la Ley 22.929 art. 3 exige que los 5 años previos al cese sean en el país.",
        ),
        (
            "investigador",
            "Cese en la investigación",
            "ultimo_cese_en_regimen",
            None,
            "Falta indicar si cesó en la actividad de investigación; la Res. SSS 41/2005 art. 2 "
            "exige el cese en esa actividad.",
        ),
        (
            "magistrado",
            "Último cese en los cargos del régimen",
            "ultimo_cese_en_regimen",
            None,
            "Falta indicar si el último cese fue en un cargo del régimen; la Ley 24.018 art. 9 y "
            "la Res. SSS 10/2020 (anexo I pt. 2) lo exigen.",
        ),
        (
            "magistrado",
            "Último cese en los cargos del régimen",
            "ultimo_cese_en_regimen",
            True,
            "El último cese fue en un cargo del Anexo I.",
        ),
    ],
)
def test_dato_que_falta_deja_el_requisito_sin_cumplir(
    noviembre, regimen, nombre, campo, valor, detalle
):
    datos = replace(CARGO, anios_servicios_regimen=20, **{campo: valor})

    resultado = calcular_haber_inicial(solicitud(regimen, datos), noviembre)

    assert requisitos(resultado)[nombre] is (valor is True)
    assert detalles(resultado)[nombre] == detalle


@pytest.mark.parametrize(
    ("sexo", "cese", "edad", "aclaracion"),
    [
        ("varon", date(2020, 4, 7), 60, "varón, escala de la Ley 27.546 para 2020"),
        ("varon", date(2021, 12, 31), 61, "varón, escala de la Ley 27.546 para 2021"),
        ("varon", date(2022, 6, 30), 62, "varón, escala de la Ley 27.546 para 2022"),
        ("varon", date(2023, 1, 31), 63, "varón, escala de la Ley 27.546 para 2023"),
        ("varon", date(2024, 12, 31), 64, "varón, escala de la Ley 27.546 para 2024"),
        ("varon", date(2025, 1, 1), 65, "varón"),
        ("varon", date(2026, 10, 31), 65, "varón"),
        ("mujer", date(2021, 5, 31), 60, "mujer"),
        ("mujer", date(2026, 10, 31), 60, "mujer"),
    ],
)
def test_edad_de_los_magistrados_por_el_anio_del_cese(sexo, cese, edad, aclaracion):
    """Ley 27.546 art. 15: la escala transitoria es solo de los varones."""
    assert edad_magistrado(sexo, cese) == (edad, aclaracion)


@pytest.mark.parametrize(
    ("nacimiento", "cumple"), [(date(1960, 12, 31), True), (date(1961, 1, 1), False)]
)
def test_magistrado_con_cese_en_2022_necesita_62(montos_de, nacimiento, cumple):
    s = replace(
        con_alta(solicitud("magistrado", sexo="varon"), "2023-01", date(2022, 12, 31)),
        afiliado=Afiliado("varon", nacimiento),
    )

    resultado = calcular_haber_inicial(s, montos_de("2023-01"))

    assert requisitos(resultado)["Edad"] is cumple
    edad = 62 if cumple else 61
    assert detalles(resultado)["Edad"] == (
        f"{edad} años al cese; se exigen 62 (varón, escala de la Ley 27.546 para 2022)."
    )


@pytest.mark.parametrize(
    ("regimen", "sexo", "nacimiento", "cumple", "detalle"),
    [
        ("magistrado", "mujer", date(1966, 10, 31), True, "se exigen 60 (mujer)."),
        ("magistrado", "mujer", date(1966, 11, 1), False, "se exigen 60 (mujer)."),
        ("magistrado", "varon", date(1961, 10, 31), True, "se exigen 65 (varón)."),
        ("magistrado", "varon", date(1961, 11, 1), False, "se exigen 65 (varón)."),
        (
            "servicio_exterior",
            "mujer",
            date(1961, 10, 31),
            True,
            "se exigen 65 (sin distinción de sexo).",
        ),
        (
            "servicio_exterior",
            "mujer",
            date(1961, 11, 1),
            False,
            "se exigen 65 (sin distinción de sexo).",
        ),
    ],
)
def test_edad_de_magistrados_y_servicio_exterior(
    noviembre, regimen, sexo, nacimiento, cumple, detalle
):
    resultado = calcular_haber_inicial(
        solicitud(regimen, sexo=sexo, nacimiento=nacimiento), noviembre
    )

    assert requisitos(resultado)["Edad"] is cumple
    assert detalles(resultado)["Edad"].endswith(detalle)


@pytest.mark.parametrize("regimen", ["investigador", "magistrado", "servicio_exterior"])
@pytest.mark.parametrize(
    ("desde", "cumple", "detalle"),
    [
        (date(1996, 3, 1), True, "30 años; se exigen 30."),
        (date(1997, 3, 1), False, "29 años; se exigen 30."),
    ],
)
def test_servicios_con_aportes_30_anios(noviembre, regimen, desde, cumple, detalle):
    s = solicitud(regimen, servicios=(Servicio(desde, CESE, "dependencia"),))

    resultado = calcular_haber_inicial(s, noviembre)

    assert requisitos(resultado)["Servicios con aportes"] is cumple
    assert detalles(resultado)["Servicios con aportes"] == detalle


@pytest.mark.parametrize(("desde", "cumple"), [("2020-04-06", True), ("2020-04-07", False)])
def test_servicio_exterior_designado_antes_de_la_ley_27546(noviembre, desde, cumple):
    cargos = (cargo("Secretario de embajada", desde, "2026-10-31", "4000000.00"),)
    datos = replace(CARGO, base=None, cargos=cargos)

    resultado = calcular_haber_inicial(solicitud("servicio_exterior", datos), noviembre)

    assert requisitos(resultado)["Designación anterior a la Ley 27.546"] is cumple
    fecha = "06/04/2020" if cumple else "07/04/2020"
    assert detalles(resultado)["Designación anterior a la Ley 27.546"] == (
        f"Primer cargo desde el {fecha}; los designados desde el 07/04/2020 van al régimen "
        "general (Ley 27.546 art. 13)."
    )
    assert AVISO_DESIGNACION not in resultado.advertencias
    assert aviso_menos_de_120(79) in resultado.advertencias  # abril 2020 a octubre 2026


def test_servicio_exterior_sin_cargos_supone_la_designacion(noviembre):
    resultado = calcular_haber_inicial(solicitud("servicio_exterior"), noviembre)

    assert "Designación anterior a la Ley 27.546" not in requisitos(resultado)
    assert AVISO_DESIGNACION in resultado.advertencias


# --- Vigencia de cada régimen -----------------------------------------------------------------


@pytest.mark.parametrize(
    ("regimen", "fuera", "dentro", "norma"),
    [
        ("docente", "2005-04", "2005-05", "Decreto 137/05 art. 6"),
        ("investigador", "2005-05", "2005-06", "Decreto 160/05 art. 6"),
        ("docente_universitario", "2009-09", "2009-10", "Res. SSS 33/2009 art. 8"),
    ],
)
def test_regimen_rige_desde_su_reglamentacion(montos_de, regimen, fuera, dentro, norma):
    def para(periodo):
        cese = date.fromisoformat(f"{periodo}-01") - timedelta(days=1)  # fin del mes anterior
        return con_alta(solicitud(regimen), periodo, cese)

    with pytest.raises(ErrorDeSolicitud, match=rf"rige para altas desde {dentro} \({norma}\)"):
        calcular_haber_inicial(para(fuera), montos_de(fuera))
    assert calcular_haber_inicial(para(dentro), montos_de(dentro)).regimen_especial is not None


@pytest.mark.parametrize("regimen", CON_LIMITE)
def test_cese_anterior_a_la_ley_27546_no_se_modela(montos_de, regimen):
    antes = con_alta(solicitud(regimen), "2020-04", date(2020, 4, 6))
    desde = con_alta(solicitud(regimen), "2020-05", date(2020, 4, 7))

    with pytest.raises(ErrorDeSolicitud, match="vigente desde el 07/04/2020"):
        calcular_haber_inicial(antes, montos_de("2020-04"))
    assert calcular_haber_inicial(desde, montos_de("2020-05")).regimen_especial is not None


# --- Advertencias y trazabilidad --------------------------------------------------------------


@pytest.mark.parametrize(
    ("regimen", "aviso"),
    [
        ("docente", AVISO_CARGO),
        ("docente_universitario", AVISO_CARGO),
        ("investigador", AVISO_CARGO),
        ("magistrado", AVISO_PROMEDIO),
        ("servicio_exterior", AVISO_PROMEDIO),
    ],
)
def test_avisa_el_dato_informado(noviembre, regimen, aviso):
    resultado = calcular_haber_inicial(solicitud(regimen), noviembre)

    assert aviso in resultado.advertencias
    assert AVISO_CARGOS not in resultado.advertencias


def test_trazabilidad_del_suplemento_y_la_deduccion(noviembre):
    resultado = calcular_haber_inicial(solicitud(), noviembre)

    assert nombres(resultado)[-7:] == [
        "Haber del régimen general",
        "Remuneración del cargo al cese",
        "Haber del régimen especial",
        "Suplemento del régimen especial",
        "Haber total",
        "Deducción del art. 9 ap. 2 de la Ley 24.463",
        "Haber inicial",
    ]


def test_trazabilidad_del_limite(noviembre):
    datos = replace(CARGO, remuneracion_cargo_cese=Decimal("1500000.00"))

    resultado = calcular_haber_inicial(solicitud("magistrado", datos), noviembre)

    assert nombres(resultado)[-7:] == [
        "Haber del régimen general",
        "Promedio de las últimas 120 remuneraciones",
        "Límite del haber del régimen",
        "Haber del régimen especial",
        "Suplemento del régimen especial",
        "Haber total",
        "Haber inicial",
    ]


def test_regimen_general_no_trae_desglose_especial(noviembre):
    resultado = calcular_haber_inicial(
        solicitud("general", datos=None, regimen_especial=None), noviembre
    )

    assert resultado.regimen_especial is None
    assert "regimen_especial" not in resultado.a_contrato()
    assert [r.requisito for r in resultado.requisitos] == ["Edad", "Servicios con aportes"]


# --- Solicitudes incoherentes -----------------------------------------------------------------


@pytest.mark.parametrize(
    ("cambios", "mensaje"),
    [
        ({"regimen_especial": None}, "Faltan los datos del régimen docente"),
        ({"prestacion": "edad_avanzada"}, "con la jubilación ordinaria"),
        ({"regimen_especial": replace(DOCENTE, base=Decimal(0))}, "mayor que cero"),
        ({"regimen_especial": replace(DOCENTE, anios_frente_a_alumnos=None)}, "docentes exigen"),
        (
            {"regimen": "docente_universitario", "regimen_especial": DOCENTE},
            "si el último cese fue en el régimen",
        ),
        ({"regimen_especial": replace(DOCENTE, base=None)}, "una sola forma"),
        (
            {
                "regimen_especial": replace(
                    DOCENTE, cargos=(cargo("Directora", "2016-03-01", "2026-10-31", "1.00"),)
                )
            },
            "una sola forma",
        ),
        (
            {"regimen_especial": replace(DOCENTE, remuneracion_cargo_cese=Decimal(1))},
            "solo va con el promedio de magistrados o del Servicio Exterior",
        ),
        (
            {"regimen_especial": replace(DOCENTE, anios_continuos_regimen=10)},
            "no se informan los años continuos",
        ),
        (
            {"regimen_especial": replace(DOCENTE, ultimos_cinco_anios_en_el_pais=True)},
            "solo en el régimen de investigadores",
        ),
        (
            {"regimen_especial": replace(DOCENTE, ultimo_cese_en_regimen=True)},
            "no se informa si el último cese fue en el régimen",
        ),
    ],
)
def test_solicitud_incoherente(noviembre, cambios, mensaje):
    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        calcular_haber_inicial(replace(solicitud(), **cambios), noviembre)


@pytest.mark.parametrize(
    ("regimen", "cargos", "mensaje"),
    [
        (
            "docente",
            (cargo("Directora", "2026-10-31", "2026-10-01", "1.00"),),
            r"termina \(2026-10-01\) antes de empezar",
        ),
        (
            "docente",
            (cargo("Directora", "2016-03-01", "2026-11-30", "1.00"),),
            "termina después del cese",
        ),
        ("docente", (cargo("Directora", "2016-03-01", "2026-10-31", "0.00"),), "mayor que cero"),
        (
            "docente",
            (
                cargo("Directora", "2016-03-01", "2020-03-15", "1.00"),
                cargo("Directora", "2020-03-20", "2026-10-31", "1.00"),
            ),
            "comparten meses",
        ),
        (
            "docente",
            (cargo("Directora", "2016-03-01", "2026-09-30", "1.00"),),
            "Ningún cargo llega al mes del cese",
        ),
        (
            "investigador",
            (
                cargo("Investigador principal", "2015-01-01", "2026-10-31", "1.00"),
                cargo("Docente con dedicación", "2015-01-01", "2026-10-31", "1.00"),
            ),
            "un solo cargo al cese",
        ),
        (
            "investigador",
            (
                cargo("Investigador adjunto", "2023-02-01", "2024-12-31", "1.00"),
                cargo("Investigador principal", "2025-01-01", "2026-10-31", "1.00"),
            ),
            "Ningún cargo acredita 24 meses consecutivos",
        ),
    ],
)
def test_cargos_incoherentes(noviembre, regimen, cargos, mensaje):
    datos = replace(DATOS[regimen], base=None, cargos=cargos)

    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        calcular_haber_inicial(solicitud(regimen, datos), noviembre)


@pytest.mark.parametrize(
    ("regimen", "datos", "mensaje"),
    [
        (
            "magistrado",
            replace(
                CARGO,
                base=None,
                cargos=(cargo("Juez de Cámara", "2016-11-01", "2026-10-31", "1.00"),),
                remuneracion_cargo_cese=Decimal(1),
            ),
            "solo va con el promedio",
        ),
        (
            "investigador",
            replace(CARGO, anios_servicios_regimen=14, anios_continuos_regimen=15),
            "no pueden superar",
        ),
        (
            "servicio_exterior",
            replace(CARGO, ultimo_cese_en_regimen=True),
            "no se informa si el último cese fue en el régimen",
        ),
        (
            "magistrado",
            replace(CARGO, ultimos_cinco_anios_en_el_pais=True),
            "solo en el régimen de investigadores",
        ),
    ],
)
def test_datos_que_no_van_con_el_regimen(noviembre, regimen, datos, mensaje):
    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        calcular_haber_inicial(solicitud(regimen, datos), noviembre)


@pytest.mark.parametrize("regimen", CON_LIMITE)
@pytest.mark.parametrize("remuneracion", ["0.00", "-1500000.00"])
def test_remuneracion_del_cargo_para_el_limite_mayor_que_cero(noviembre, regimen, remuneracion):
    """Sin esta validación el límite saldría en cero o negativo (revisión de antigravity, #171)."""
    datos = replace(CARGO, remuneracion_cargo_cese=Decimal(remuneracion))

    with pytest.raises(ErrorDeSolicitud, match="cargo al cese tiene que ser mayor que cero"):
        calcular_haber_inicial(solicitud(regimen, datos), noviembre)
