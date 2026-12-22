"""Prorrateo docente con servicios comunes y bonificación de 4 por 3 (T-131, Ley 24.016 art. 3).

Las cuentas salen de la norma y de un caso resuelto publicado, no del motor: ver
`docs/regimenes-especiales.md`, sección 6.1.
"""

from dataclasses import replace
from datetime import date
from decimal import Decimal

import pytest
from motor import (
    Afiliado,
    ErrorDeSolicitud,
    Servicio,
    SolicitudHaberInicial,
    calcular_haber_inicial,
    criterios,
)
from motor.haber_inicial import AVISO_REQUISITOS
from motor.prorrateo_docente import (
    AVISO_BONIFICACION,
    AVISO_FRENTE_CON_BONIFICACION,
    AVISO_MENOS_DE_10,
    AVISO_MINIMO_CON_BONIFICACION,
    AVISO_MORATORIA,
    AVISO_PRORRATEO,
    PASO_BONIFICACION,
    PASO_COMPENSACION,
    PASO_EDAD,
    PASO_EQUIVALENTES,
    REQUISITO_PRORRATEO,
)
from motor.tipos import DatosRegimenEspecial
from tablas import cargar_montos

from tests.contrato import ejemplo, errores_contra

CESE = date(2026, 10, 31)
DORADOS = (
    "haber-inicial-docente-prorrateo",
    "haber-inicial-docente-bonificacion",
    "haber-inicial-docente-compensacion",
)


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


def caso(
    docentes: int,
    comunes: int,
    *,
    frente: int | None = None,
    desfavorables: int | None = None,
    nacimiento: date = date(1967, 5, 20),
    sexo: str = "mujer",
    meses_comunes: int = 0,
    **otros,
) -> SolicitudHaberInicial:
    """`docentes` años hasta el cese y, antes, `comunes` años y `meses_comunes` de otro empleo."""
    ingreso = date(CESE.year - docentes, 11, 1)
    meses = ingreso.year * 12 + ingreso.month - 1 - comunes * 12 - meses_comunes
    servicios = [Servicio(ingreso, CESE, "dependencia")] if docentes else []
    if comunes or meses_comunes:
        fin = date(ingreso.year, 10, 31)
        servicios.insert(0, Servicio(date(meses // 12, meses % 12 + 1, 1), fin, "dependencia"))
    base = SolicitudHaberInicial(
        periodo_alta="2026-11",
        fecha_cese=CESE,
        prestacion="jubilacion_ordinaria",
        afiliado=Afiliado(sexo, nacimiento),
        servicios=tuple(servicios),
        promedio_actualizado=Decimal("1300000.00"),
        regimen="docente",
        regimen_especial=DatosRegimenEspecial(
            base=Decimal("1600000.00"),
            anios_servicios_regimen=docentes,
            anios_frente_a_alumnos=docentes if frente is None else frente,
            anios_escuelas_desfavorables=desfavorables,
        ),
    )
    return replace(base, **otros)


def cumple(resultado) -> dict[str, bool]:
    return {r.requisito: r.cumple for r in resultado.requisitos}


def detalle(resultado, requisito: str) -> str:
    return next(r.detalle for r in resultado.requisitos if r.requisito == requisito)


def pasos(resultado) -> dict[str, str]:
    return {p.paso: p.valor for p in resultado.trazabilidad}


# --- Contrato ---------------------------------------------------------------------------------


@pytest.mark.parametrize("nombre", DORADOS)
def test_los_dorados_salen_exactos(cliente, nombre):
    respuesta = cliente.post("/v1/haber-inicial", json=ejemplo(f"{nombre}.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(f"{nombre}.resultado.json")


@pytest.mark.parametrize(
    ("regimen", "datos", "mensaje"),
    [
        ("docente", {"anios_escuelas_desfavorables": 16}, "no pueden superar"),
        ("docente", {"anios_escuelas_desfavorables": -1}, None),
        ("docente", {"anios_escuelas_desfavorables": 2.5}, None),
        (
            "docente_universitario",
            {"anios_escuelas_desfavorables": 3, "ultimo_cese_en_regimen": True},
            "solo van con el régimen docente",
        ),
    ],
)
def test_anios_en_escuelas_desfavorables_incoherentes(cliente, regimen, datos, mensaje):
    solicitud = ejemplo("haber-inicial-docente-prorrateo.solicitud.json")
    solicitud["regimen"] = regimen
    solicitud["regimen_especial"] |= datos

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    assert errores_contra("Error", respuesta.json()) == []
    if mensaje:
        assert mensaje in respuesta.json()["mensaje"]


def test_el_motor_tambien_rechaza_mas_anios_desfavorables_que_docentes(noviembre):
    with pytest.raises(
        ErrorDeSolicitud, match="no pueden superar los años de servicios en el régimen"
    ):
        calcular_haber_inicial(caso(15, 14, desfavorables=16), noviembre)


# --- Prorrateo --------------------------------------------------------------------------------


def test_sin_los_servicios_comunes_no_hay_prorrateo_y_con_ellos_si(noviembre):
    """El mismo caso: 15 años docentes solos, y con 14 de comercio."""
    solo = calcular_haber_inicial(caso(15, 0), noviembre)
    mixto = calcular_haber_inicial(caso(15, 14), noviembre)

    assert cumple(solo) == {"Edad": True, "Servicios docentes": False}
    assert AVISO_REQUISITOS in solo.advertencias
    assert cumple(mixto) == {"Edad": True, "Servicios docentes": True, REQUISITO_PRORRATEO: True}
    assert AVISO_REQUISITOS not in mixto.advertencias
    assert AVISO_PRORRATEO in mixto.advertencias
    assert pasos(mixto)[PASO_EQUIVALENTES] == "32.00"  # 14 + 15 × 30 / 25
    assert pasos(mixto)[PASO_EDAD] == "58.17"  # 60 − 3 × 15 / 25 = 58 años, 2 meses y 12 días


def test_el_82_por_ciento_no_se_reduce(noviembre):
    resultado = calcular_haber_inicial(caso(15, 14), noviembre)

    assert resultado.haber_inicial == Decimal("1312000.00")  # 82 % de $ 1.600.000
    assert resultado.regimen_especial.porcentaje == 82


def test_el_caso_resuelto_publicado(noviembre):
    """14 años docentes y 3 meses sobre 25 son el 57 %: con las edades 55 y 60 del ejemplo hacen
    falta 12 años y 9 meses comunes. Acá, con 14 años justos y las edades de la Ley 24.016 para la
    mujer: 30 − 14 × 30 / 25 = 13,2 años (13 años y 3 meses) y 60 − 3 × 14 / 25 = 58,32."""
    justo = calcular_haber_inicial(caso(14, 13, meses_comunes=3), noviembre)
    corto = calcular_haber_inicial(
        caso(14, 13, meses_comunes=2, nacimiento=date(1967, 10, 31)), noviembre
    )

    assert cumple(justo)[REQUISITO_PRORRATEO] is True
    assert pasos(justo)[PASO_EDAD] == "58.25"
    assert cumple(corto)[REQUISITO_PRORRATEO] is False
    assert detalle(corto, REQUISITO_PRORRATEO) == (
        "13,17 comunes + 14 docentes × 30 / 25 = 29 años y 11 meses equivalentes; se exigen 30."
    )


@pytest.mark.parametrize(
    ("sexo", "nacimiento", "edad"),
    [
        ("mujer", date(1968, 8, 31), True),  # 58 años y 2 meses, justo lo exigido
        ("mujer", date(1968, 9, 1), False),  # le falta un día
        ("varon", date(1964, 10, 31), True),  # 65 − 5 × 15 / 25 = 62 años justos
        ("varon", date(1964, 11, 1), False),
    ],
)
def test_la_edad_baja_en_proporcion_a_los_anios_docentes(noviembre, sexo, nacimiento, edad):
    resultado = calcular_haber_inicial(caso(15, 14, sexo=sexo, nacimiento=nacimiento), noviembre)

    assert cumple(resultado)["Edad"] is edad


def test_sin_10_anios_frente_a_alumnos_se_proporciona_sobre_30(noviembre):
    """N es 30: un año docente vale uno común y la edad baja 3 × 15 / 30 = 1,5 años."""
    resultado = calcular_haber_inicial(caso(15, 15, frente=9), noviembre)

    assert cumple(resultado) == {
        "Edad": True,
        "Servicios docentes": True,
        REQUISITO_PRORRATEO: True,
    }
    assert pasos(resultado)[PASO_EDAD] == "58.50"
    assert detalle(resultado, REQUISITO_PRORRATEO) == (
        "15 comunes + 15 docentes = 30 años equivalentes; se exigen 30."
    )


@pytest.mark.parametrize(("docentes", "hay"), [(10, True), (9, False)])
def test_el_minimo_para_prorratear_es_de_10_anios_docentes(noviembre, docentes, hay):
    resultado = calcular_haber_inicial(caso(docentes, 25), noviembre)

    assert (REQUISITO_PRORRATEO in cumple(resultado)) is hay
    assert (AVISO_MENOS_DE_10 in resultado.advertencias) is not hay
    assert cumple(resultado)["Servicios docentes"] is hay


@pytest.mark.parametrize(("meses", "hay"), [(12, True), (11, False)])
def test_menos_de_un_anio_de_otros_servicios_no_prorratea(noviembre, meses, hay):
    """Los años docentes llegan enteros: la diferencia puede ser su propia fracción."""
    resultado = calcular_haber_inicial(caso(24, 0, meses_comunes=meses), noviembre)

    assert (REQUISITO_PRORRATEO in cumple(resultado)) is hay


def test_un_periodo_simultaneo_cuenta_una_vez(noviembre):
    base = caso(15, 14)
    simultaneo = Servicio(date(2015, 1, 1), date(2024, 12, 31), "autonomo")
    resultado = calcular_haber_inicial(
        replace(base, servicios=(*base.servicios, simultaneo)), noviembre
    )

    assert pasos(resultado)[PASO_EQUIVALENTES] == "32.00"


def test_un_servicio_sin_aportes_no_cuenta_como_comun(noviembre):
    base = caso(15, 14)
    comunes = replace(base.servicios[0], con_aportes=False)
    resultado = calcular_haber_inicial(
        replace(base, servicios=(comunes, base.servicios[1])), noviembre
    )

    assert cumple(resultado) == {"Edad": True, "Servicios docentes": False}


def test_la_moratoria_cuenta_como_comun_con_su_aviso(noviembre):
    base = caso(15, 14)
    moratoria = replace(base.servicios[0], moratoria=True)
    resultado = calcular_haber_inicial(
        replace(base, servicios=(moratoria, base.servicios[1])), noviembre
    )

    assert cumple(resultado)[REQUISITO_PRORRATEO] is True
    assert AVISO_MORATORIA in resultado.advertencias
    assert AVISO_MORATORIA not in calcular_haber_inicial(base, noviembre).advertencias


# --- Compensación por exceso de edad ----------------------------------------------------------


@pytest.mark.parametrize(
    ("nacimiento", "compensados", "alcanza"),
    [
        (date(1966, 2, 1), None, False),  # 60 años y 8 meses: falta un mes para los 2 años
        (date(1966, 1, 31), "1", True),  # 60 años y 9 meses: 2 años justos, compensa 1
        (date(1950, 1, 1), "1", True),  # nunca más que lo que falta
    ],
)
def test_el_exceso_de_edad_compensa_sobre_la_edad_prorrateada(
    noviembre, nacimiento, compensados, alcanza
):
    """10 años docentes (frente: 10) son 12; con 17 comunes, 29: falta 1. Edad: 60 − 3 × 10 / 25 =
    58 años y 9 meses; el exceso se mide desde ahí (Decreto 8525/68 art. 16 inc. d)."""
    resultado = calcular_haber_inicial(caso(10, 17, nacimiento=nacimiento), noviembre)
    edad_exigida = pasos(resultado)[PASO_EDAD]

    assert edad_exigida == "58.75"
    assert cumple(resultado)[REQUISITO_PRORRATEO] is alcanza
    assert pasos(resultado).get(PASO_COMPENSACION) == compensados


# --- Compensación sin prorrateo (T-185) -------------------------------------------------------


@pytest.mark.parametrize(
    ("docentes", "nacimiento", "compensados", "alcanza"),
    [
        (24, date(1967, 10, 31), "1", True),  # 59 años justos: 2 sobre los 57
        (24, date(1967, 11, 1), None, False),  # 58 años y 11 meses
        (23, date(1965, 10, 31), "2", True),  # 61 años: 4 compensan 2
        (23, date(1966, 10, 31), "1", False),  # 60 años: 3 compensan 1 y faltan 2
        (24, date(1956, 1, 1), "1", True),  # no compensa más de lo que falta
        (25, date(1956, 1, 1), None, True),  # ya cumple: no hay nada que compensar
    ],
)
def test_sin_otros_servicios_la_edad_compensa_los_anios_docentes(
    noviembre, docentes, nacimiento, compensados, alcanza
):
    with criterios.registrar() as usados:
        resultado = calcular_haber_inicial(caso(docentes, 0, nacimiento=nacimiento), noviembre)

    assert cumple(resultado) == {"Edad": True, "Servicios docentes": alcanza}
    assert pasos(resultado).get(PASO_COMPENSACION) == compensados
    assert (criterios.COMPENSACION_DOCENTE_POR_EDAD in usados) is (compensados is not None)


def test_la_compensacion_no_suple_los_10_anios_frente_a_alumnos(noviembre):
    """Con 9 frente a alumnos se exigen 30: 4 años de edad compensan 2 y faltan 5."""
    resultado = calcular_haber_inicial(
        caso(25, 0, frente=9, nacimiento=date(1965, 10, 31)), noviembre
    )

    assert cumple(resultado)["Servicios docentes"] is False
    assert "más 2 por exceso de edad" in detalle(resultado, "Servicios docentes")


def test_con_menos_de_10_anios_docentes_no_compensa(noviembre):
    resultado = calcular_haber_inicial(caso(9, 0, nacimiento=date(1950, 1, 1)), noviembre)

    assert PASO_COMPENSACION not in pasos(resultado)


def test_si_el_prorrateo_no_alcanza_prueba_con_la_compensacion(noviembre):
    """Varón de 62 con 24 docentes y 1 común: 1 + 24 × 30 / 25 = 29 años y 9 meses, y sobre la edad
    prorrateada (60 años y 2 meses) no hay 2 años. Sobre los 60 docentes sí: 24 + 1 = 25."""
    resultado = calcular_haber_inicial(
        caso(24, 1, sexo="varon", nacimiento=date(1964, 10, 31)), noviembre
    )

    assert cumple(resultado) == {"Edad": True, "Servicios docentes": True}
    assert PASO_EQUIVALENTES not in pasos(resultado)
    assert AVISO_PRORRATEO not in resultado.advertencias


def test_si_el_prorrateo_alcanza_no_se_usa_la_compensacion(noviembre):
    """El mismo caso con 2 comunes: 30,8 años equivalentes. Sigue por el prorrateo, como antes."""
    with criterios.registrar() as usados:
        resultado = calcular_haber_inicial(
            caso(24, 2, sexo="varon", nacimiento=date(1964, 10, 31)), noviembre
        )

    assert cumple(resultado)[REQUISITO_PRORRATEO] is True
    assert criterios.COMPENSACION_DOCENTE_POR_EDAD not in usados
    assert criterios.PRORRATEO_DOCENTE_MIXTO in usados


# --- Bonificación de 4 por 3 ------------------------------------------------------------------


def test_la_bonificacion_completa_los_25_anios(noviembre):
    sin_ella = calcular_haber_inicial(caso(23, 0), noviembre)
    con_ella = calcular_haber_inicial(caso(23, 0, desfavorables=6), noviembre)

    assert cumple(sin_ella)["Servicios docentes"] is False
    assert cumple(con_ella) == {"Edad": True, "Servicios docentes": True}
    assert pasos(con_ella)[PASO_BONIFICACION] == "25.00"
    assert AVISO_BONIFICACION in con_ella.advertencias
    assert con_ella.anios_pap == sin_ella.anios_pap == 23


def test_la_bonificacion_entra_en_el_prorrateo_una_sola_vez(noviembre):
    """15 docentes, 3 en educación especial: 16. Los comunes salen de los 15 sin bonificar."""
    resultado = calcular_haber_inicial(caso(15, 11, desfavorables=3), noviembre)

    assert pasos(resultado)[PASO_EQUIVALENTES] == "30.17"  # 11 + 16 × 30 / 25 = 30,2
    assert pasos(resultado)[PASO_EDAD] == "58.00"  # 60 − 3 × 16 / 25: 58 años y 0,96 meses


@pytest.mark.parametrize(
    ("docentes", "frente", "desfavorables", "exigidos", "avisa"),
    [
        (15, 8, 13, 25, False),  # 6 seguro frente a alumnos: 8 + 2 = 10
        (15, 8, 12, 30, True),  # 5 seguro: 9 años y 8 meses, pero podrían ser 8: 10 y 8 meses
        (15, 7, 6, 30, False),  # ni con los 6 frente a alumnos llega: 9
        (15, 12, 3, 25, False),  # ya tiene los 10
    ],
)
def test_los_anios_frente_a_alumnos_se_bonifican_si_seguro_lo_fueron(
    noviembre, docentes, frente, desfavorables, exigidos, avisa
):
    resultado = calcular_haber_inicial(
        caso(docentes, 14, frente=frente, desfavorables=desfavorables), noviembre
    )

    assert f"No llegan a {exigidos};" in detalle(resultado, "Servicios docentes")
    assert (AVISO_FRENTE_CON_BONIFICACION in resultado.advertencias) is avisa


def test_avisa_si_el_minimo_de_10_se_alcanza_solo_con_la_bonificacion(noviembre):
    resultado = calcular_haber_inicial(caso(8, 22, desfavorables=6), noviembre)

    assert REQUISITO_PRORRATEO in cumple(resultado)
    assert AVISO_MINIMO_CON_BONIFICACION in resultado.advertencias


def test_el_detalle_de_la_bonificacion_concuerda_en_numero(noviembre):
    resultado = calcular_haber_inicial(caso(15, 14, desfavorables=1), noviembre)

    assert detalle(resultado, "Servicios docentes").startswith(
        "15 años, 15 frente a alumnos, más 4 meses por 1 año en escuelas muy desfavorables o de "
        "educación especial: 15 años y 4 meses. "
    )


# --- Criterios y casos que no cambian ---------------------------------------------------------


@pytest.mark.parametrize(
    ("solicitud", "esperados"),
    [
        (caso(27, 0, frente=18), set()),
        (caso(27, 10, frente=18), set()),
        (caso(24, 0), set()),
        (caso(9, 25), set()),
        (caso(15, 14), {criterios.PRORRATEO_DOCENTE_MIXTO}),
        (caso(23, 0, desfavorables=6), {criterios.BONIFICACION_DOCENTE_4_POR_3}),
        (
            caso(15, 11, desfavorables=3),
            {criterios.PRORRATEO_DOCENTE_MIXTO, criterios.BONIFICACION_DOCENTE_4_POR_3},
        ),
    ],
)
def test_los_criterios_salen_solo_si_se_usan(noviembre, solicitud, esperados):
    with criterios.registrar() as usados:
        calcular_haber_inicial(solicitud, noviembre)

    docentes = {criterios.PRORRATEO_DOCENTE_MIXTO, criterios.BONIFICACION_DOCENTE_4_POR_3}
    assert usados & docentes == esperados


@pytest.mark.parametrize(("docentes", "frente"), [(27, 18), (25, 10), (30, 0)])
def test_quien_cumple_con_los_anios_docentes_no_prorratea(noviembre, docentes, frente):
    """Aunque tenga servicios comunes: la respuesta es la de siempre."""
    resultado = calcular_haber_inicial(caso(docentes, 8, frente=frente), noviembre)

    assert [(r.requisito, r.detalle) for r in resultado.requisitos] == [
        ("Edad", "59 años al cese; se exigen 57 (mujer), sin compensar con servicios."),
        (
            "Servicios docentes",
            f"{docentes} años, {frente} frente a alumnos; se exigen 30, o 25 con al menos 10 "
            "frente a alumnos.",
        ),
    ]
    assert not {PASO_BONIFICACION, PASO_EQUIVALENTES, PASO_EDAD} & set(pasos(resultado))
    assert AVISO_PRORRATEO not in resultado.advertencias
