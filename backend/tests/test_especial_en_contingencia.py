"""Retiro por invalidez y pensión en los regímenes especiales (T-136, T-137).

Las reglas están en el esquema RegimenEspecialContingencia del contrato. Los datos son ficticios.
"""

from dataclasses import replace
from datetime import date
from decimal import Decimal

import pytest

from motor import Afiliado, ErrorDeSolicitud, criterios
from motor.especial_en_contingencia import (
    AVISO_CIRCULAR,
    AVISO_HABER_DEL_CAUSANTE,
    NORMAS,
    aviso_condicion,
    aviso_en_funciones,
    aviso_sin_funciones,
)
from motor.pension import (
    AVISO_TOPE_GRUPO,
    Beneficiario,
    Causante,
    SolicitudPension,
    calcular_pension,
)
from motor.regimenes_especiales import AVISO_DESIGNACION, AVISO_ESCALA_LEY_25239, aviso_titulo
from motor.retiro_invalidez import (
    AVISO_CONDICION,
    AVISO_REQUISITOS,
    SolicitudRetiroInvalidez,
    calcular_retiro_invalidez,
)
from motor.tipos import CargoEspecial, DatosContingencia, TituloEjecucion
from tablas import cargar_montos
from tablas.garantias import cargar_bonos, cargar_smvm
from tablas.montos_historicos import (
    cargar_bases_anteriores,
    cargar_montos_anteriores,
    cargar_montos_historicos,
    montos_del_mes,
)
from tests.contrato import ejemplo, errores_contra

RETIROS = ("retiro-invalidez-docente", "retiro-invalidez-magistrado")
PENSIONES = ("pension-docente", "pension-magistrado")
MINIMO = Decimal("444158.46")
MAXIMO = Decimal("2988765.82")
INVALIDEZ = date(2026, 9, 30)
MUERTE = date(2026, 10, 15)
REGIMENES = tuple(NORMAS)
CON_DEDUCCION = ("docente", "docente_universitario", "investigador")
SIN_DEDUCCION = ("magistrado", "servicio_exterior")
CARGO = DatosContingencia(en_funciones=True, base=Decimal("1600000.00"))
TITULO = TituloEjecucion(
    tribunal="Juzgado Federal de la Seguridad Social N.º 99 (ficticio)",
    autos="Afiliada Ficticia c/ ANSES s/ reajustes varios (ficticio)",
    fecha_sentencia=date(2026, 5, 15),
    fecha_firmeza=date(2026, 8, 3),
    alcance=("sin_deduccion",),
    fuente="Punto resolutivo 2 de la sentencia (ficticia)",
)
CONYUGE = Beneficiario("conyuge")
HIJO = Beneficiario("hijo", fecha_nacimiento=date(2015, 1, 1))
HIJO_MAYOR = Beneficiario("hijo", fecha_nacimiento=date(2000, 1, 1))


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


@pytest.fixture(scope="module")
def montos_de():
    montos, historicos = cargar_montos(), cargar_montos_historicos()
    anteriores = cargar_montos_anteriores(cargar_bases_anteriores())
    return lambda periodo: montos_del_mes(periodo, montos, historicos, anteriores)


def cargo(nombre: str, desde: str, hasta: str, remuneracion: str) -> CargoEspecial:
    return CargoEspecial(
        nombre, date.fromisoformat(desde), date.fromisoformat(hasta), Decimal(remuneracion)
    )


def con_cargos(*cargos: CargoEspecial, **otros) -> DatosContingencia:
    return DatosContingencia(en_funciones=True, cargos=cargos, **otros)


def retiro(
    regimen: str = "docente", datos: DatosContingencia | None = CARGO, **otros
) -> SolicitudRetiroInvalidez:
    base = SolicitudRetiroInvalidez(
        periodo_alta="2026-11",
        fecha_invalidez=INVALIDEZ,
        condicion_aportante="regular",
        porcentaje_incapacidad=Decimal(70),
        afiliado=Afiliado("mujer", date(1983, 4, 18)),
        ingreso_base=Decimal("1600000.00"),
        regimen=regimen,
        regimen_especial=datos,
    )
    return replace(base, **otros)


def pension(causante: Causante, *beneficiarios: Beneficiario, **otros) -> SolicitudPension:
    base = SolicitudPension("2026-11", MUERTE, causante, beneficiarios or (CONYUGE,))
    return replace(base, **otros)


def activo(regimen: str = "docente", datos: DatosContingencia | None = CARGO, **otros) -> Causante:
    base = Causante(
        "en_actividad",
        condicion_aportante="regular",
        ingreso_base=Decimal("1600000.00"),
        regimen=regimen,
        regimen_especial=datos,
    )
    return replace(base, **otros)


def jubilado(regimen: str, haber: str, suplemento: str | None = None, **otros) -> Causante:
    datos = (
        DatosContingencia(suplemento=Decimal(suplemento), **otros)
        if suplemento is not None
        else None
    )
    return Causante("jubilado", haber=Decimal(haber), regimen=regimen, regimen_especial=datos)


def especial(resultado, esquema: str) -> dict:
    contrato = resultado.a_contrato()
    assert errores_contra(esquema, contrato) == []
    return contrato["regimen_especial"]


def paso(resultado, nombre: str):
    return next(p for p in resultado.trazabilidad if p.paso == nombre)


def nombres(resultado) -> list[str]:
    return [p.paso for p in resultado.trazabilidad]


def requisitos(resultado) -> dict[str, bool]:
    return {r.requisito: r.cumple for r in resultado.requisitos}


def usados(calcular) -> set[str]:
    with criterios.registrar() as marcados:
        calcular()
    return set(marcados)


# --- Ejemplos dorados -------------------------------------------------------------------------


@pytest.mark.parametrize("nombre", [*RETIROS, *PENSIONES])
def test_los_ejemplos_cumplen_el_contrato(nombre):
    esquema = "RetiroInvalidez" if nombre in RETIROS else "Pension"

    assert errores_contra(f"{esquema}Solicitud", ejemplo(f"{nombre}.solicitud.json")) == []
    assert errores_contra(f"{esquema}Resultado", ejemplo(f"{nombre}.resultado.json")) == []


@pytest.mark.parametrize("nombre", [*RETIROS, *PENSIONES])
def test_los_ejemplos_dorados_salen_exactos(cliente, nombre):
    ruta = "/v1/retiro-invalidez" if nombre in RETIROS else "/v1/pension"

    respuesta = cliente.post(ruta, json=ejemplo(f"{nombre}.solicitud.json"))

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json() == ejemplo(f"{nombre}.resultado.json")


# --- Retiro: suplemento y deducción -----------------------------------------------------------


@pytest.mark.parametrize("regimen", REGIMENES)
def test_el_retiro_llega_al_porcentaje_del_regimen(noviembre, regimen):
    """70 % de $ 1.600.000 = $ 1.120.000; el suplemento lo lleva al 82 % (85 % el investigador)."""
    resultado = calcular_retiro_invalidez(retiro(regimen), noviembre)

    haber = "1360000.00" if regimen == "investigador" else "1312000.00"
    detalle = especial(resultado, "RetiroInvalidezResultado")
    assert str(resultado.haber_inicial) == haber
    assert detalle["haber_general"] == "1120000.00"
    assert detalle["haber_regimen"] == haber
    assert Decimal(detalle["suplemento"]) == Decimal(haber) - Decimal("1120000.00")
    assert ("deduccion" in detalle) == (regimen in CON_DEDUCCION)
    assert "limite" not in detalle
    assert resultado.tope_aplicado == "ninguno"
    assert resultado.haber_sin_topes == resultado.haber_inicial


def test_los_pasos_van_del_haber_general_al_inicial(noviembre):
    resultado = calcular_retiro_invalidez(retiro(), noviembre)

    assert nombres(resultado) == [
        "Ingreso base (IB)",
        "Porcentaje del ingreso base",
        "Haber del retiro por invalidez",
        "Remuneración del cargo al cese",
        "Haber del régimen especial",
        "Suplemento del régimen especial",
        "Haber total",
        "Deducción del art. 9 ap. 2 de la Ley 24.463",
        "Haber inicial",
    ]


@pytest.mark.parametrize("regimen", CON_DEDUCCION)
def test_la_deduccion_es_el_15_por_ciento_de_lo_que_pasa_el_maximo(noviembre, regimen):
    datos = replace(CARGO, base=Decimal("5000000.00"))

    resultado = calcular_retiro_invalidez(retiro(regimen, datos), noviembre)

    total = Decimal("4250000.00") if regimen == "investigador" else Decimal("4100000.00")
    deduccion = ((total - MAXIMO) * Decimal("0.15")).quantize(Decimal("0.01"))
    detalle = especial(resultado, "RetiroInvalidezResultado")
    assert detalle["deduccion"] == str(deduccion)
    assert resultado.haber_sin_topes == total
    assert resultado.haber_inicial == total - deduccion


@pytest.mark.parametrize("regimen", SIN_DEDUCCION)
def test_magistrados_y_diplomaticos_no_tienen_deduccion_ni_maximo(noviembre, regimen):
    datos = replace(CARGO, base=Decimal("9000000.00"))

    resultado = calcular_retiro_invalidez(retiro(regimen, datos), noviembre)

    assert resultado.haber_inicial == Decimal("7380000.00") > MAXIMO
    assert "sin haber máximo ni deducción" in paso(resultado, "Haber inicial").formula


def test_sin_suplemento_rige_el_haber_general_con_su_maximo(noviembre):
    resultado = calcular_retiro_invalidez(retiro(ingreso_base=Decimal("5000000.00")), noviembre)

    detalle = especial(resultado, "RetiroInvalidezResultado")
    assert resultado.haber_inicial == MAXIMO
    assert resultado.haber_sin_topes == Decimal("3500000.00")
    assert resultado.tope_aplicado == "maximo"
    assert detalle["haber_general_otorgado"] == str(MAXIMO)
    assert (detalle["suplemento"], detalle["deduccion"]) == ("0.00", "0.00")


def test_el_general_otorgado_no_baja_del_minimo_y_el_suplemento_se_mide_contra_el(noviembre):
    """70 % de $ 600.000 = $ 420.000, que sube al mínimo; el 82 % del cargo es $ 492.000."""
    datos = replace(CARGO, base=Decimal("600000.00"))
    s = retiro(datos=datos, ingreso_base=Decimal("600000.00"))

    resultado = calcular_retiro_invalidez(s, noviembre)

    detalle = especial(resultado, "RetiroInvalidezResultado")
    assert detalle["haber_general_otorgado"] == str(MINIMO)
    assert detalle["suplemento"] == "47841.54"
    assert resultado.haber_inicial == Decimal("492000.00")
    assert criterios.TOPES_EN_RETIRO_Y_PENSION in usados(
        lambda: calcular_retiro_invalidez(s, noviembre)
    )


def test_antes_de_marzo_2009_rige_la_escala_de_la_ley_25239(montos_de):
    s = retiro(
        periodo_alta="2008-06",
        fecha_invalidez=date(2008, 4, 30),
        afiliado=Afiliado("mujer", date(1960, 4, 18)),
        ingreso_base=Decimal("3000.00"),
        datos=replace(CARGO, base=Decimal("6000.00")),
    )

    resultado = calcular_retiro_invalidez(s, montos_de("2008-06"))

    detalle = especial(resultado, "RetiroInvalidezResultado")
    assert detalle["haber_regimen"] == "4920.00"
    assert (detalle["deduccion"], detalle["escala_deduccion"]) == ("364.00", "ley_25239")
    assert AVISO_ESCALA_LEY_25239 in resultado.advertencias


# --- Retiro: condición de aportante, requisitos y avisos --------------------------------------


@pytest.mark.parametrize("regimen", ["docente", "investigador"])
def test_en_funciones_cuentan_como_regulares(noviembre, regimen):
    resultado = calcular_retiro_invalidez(
        retiro(regimen, condicion_aportante="irregular_con_derecho"), noviembre
    )

    assert resultado.condicion_aportante == "regular"
    assert resultado.porcentaje_aplicado == 70
    assert aviso_condicion(regimen, "irregular_con_derecho") in resultado.advertencias
    assert "aunque la solicitud dice" in aviso_condicion(regimen, "irregular_con_derecho")
    assert "aunque la solicitud dice" not in aviso_condicion(regimen, "regular")


@pytest.mark.parametrize("regimen", ["docente_universitario", *SIN_DEDUCCION])
def test_en_los_demas_la_condicion_solo_cambia_el_suplemento(noviembre, regimen):
    regular = calcular_retiro_invalidez(retiro(regimen), noviembre)
    irregular = calcular_retiro_invalidez(
        retiro(regimen, condicion_aportante="irregular_con_derecho"), noviembre
    )

    assert irregular.condicion_aportante == "irregular_con_derecho"
    assert irregular.haber_inicial == regular.haber_inicial
    assert irregular.regimen_especial.suplemento == Decimal("512000.00")
    assert aviso_condicion(regimen, "regular") in regular.advertencias


@pytest.mark.parametrize("regimen", REGIMENES)
def test_sin_funciones_el_calculo_es_el_general(noviembre, regimen):
    datos = DatosContingencia(en_funciones=False)
    s = retiro(regimen, datos, condicion_aportante="irregular_con_derecho")

    resultado = calcular_retiro_invalidez(s, noviembre).a_contrato()
    general = calcular_retiro_invalidez(
        replace(s, regimen="general", regimen_especial=None), noviembre
    ).a_contrato()

    assert resultado["advertencias"] == [aviso_sin_funciones(regimen), *general["advertencias"]]
    assert AVISO_CONDICION.format(condicion="irregular con derecho") in resultado["advertencias"]
    assert resultado | {"advertencias": []} == general | {"advertencias": []}


def test_la_edad_en_cada_regimen(noviembre):
    """65 años cumplidos: solo el docente y el Servicio Exterior tienen tope de edad."""
    mayor = Afiliado("mujer", date(1961, 1, 10))
    cumple = {
        regimen: requisitos(calcular_retiro_invalidez(retiro(regimen, afiliado=mayor), noviembre))[
            "Edad"
        ]
        for regimen in REGIMENES
    }

    assert cumple == {
        "docente": False,
        "docente_universitario": True,
        "investigador": True,
        "magistrado": True,
        "servicio_exterior": False,
    }


def test_en_el_servicio_exterior_la_edad_es_65_tambien_en_la_mujer(noviembre):
    s = retiro("servicio_exterior", afiliado=Afiliado("mujer", date(1963, 1, 10)))

    resultado = calcular_retiro_invalidez(s, noviembre)

    edad = next(r for r in resultado.requisitos if r.requisito == "Edad")
    assert edad.cumple
    assert edad.detalle == (
        "63 años a la invalidez; no alcanzó los 65 de la jubilación ordinaria (sin distinción de "
        "sexo)."
    )


def test_con_poca_incapacidad_el_haber_es_solo_una_referencia(noviembre):
    resultado = calcular_retiro_invalidez(retiro(porcentaje_incapacidad=Decimal(50)), noviembre)

    assert requisitos(resultado) == {"Incapacidad": False, "Edad": True, "En funciones": True}
    assert AVISO_REQUISITOS in resultado.advertencias


def test_avisos_del_retiro(noviembre):
    docente = calcular_retiro_invalidez(retiro(), noviembre).advertencias
    magistrado = calcular_retiro_invalidez(retiro("magistrado"), noviembre).advertencias
    diplomatico = calcular_retiro_invalidez(retiro("servicio_exterior"), noviembre).advertencias

    assert docente[0] == aviso_en_funciones("docente", "incapacitarse")
    assert AVISO_CIRCULAR in docente
    assert any("es transitorio" in a for a in docente)
    assert AVISO_CIRCULAR not in magistrado
    assert any("definitiva desde el comienzo" in a for a in magistrado)
    assert AVISO_DESIGNACION in diplomatico


# --- Base por cargos --------------------------------------------------------------------------


@pytest.mark.parametrize("regimen", ["docente", "docente_universitario"])
def test_docentes_suman_los_cargos_al_cese_sin_antiguedad(noviembre, regimen):
    """El universitario no necesita 60 meses en el cargo (Res. SSS 33/2009 anexo art. 1 inc. f)."""
    datos = con_cargos(
        cargo("Profesora titular", "2026-03-01", "2026-09-30", "1000000.00"),
        cargo("Ayudante", "2020-03-01", "2026-09-30", "400000.00"),
        cargo("Preceptora", "2010-03-01", "2019-12-31", "900000.00"),
    )

    resultado = calcular_retiro_invalidez(retiro(regimen, datos), noviembre)

    assert especial(resultado, "RetiroInvalidezResultado")["base"] == "1400000.00"


def test_investigador_con_el_cargo_de_24_meses(noviembre):
    """Ley 22.929 art. 5: sin 24 meses en el último, va el anterior que los tenga."""
    datos = con_cargos(
        cargo("Investigador adjunto", "2018-01-01", "2025-12-31", "1500000.00"),
        cargo("Investigador principal", "2026-01-01", "2026-09-30", "2500000.00"),
    )
    s = retiro("investigador", datos)

    resultado = calcular_retiro_invalidez(s, noviembre)

    assert especial(resultado, "RetiroInvalidezResultado")["base"] == "1500000.00"
    assert criterios.INVESTIGADOR_SIN_24_MESES not in usados(
        lambda: calcular_retiro_invalidez(s, noviembre)
    )


def test_investigador_sin_24_meses_en_ningun_cargo_toma_el_ultimo(noviembre):
    datos = con_cargos(
        cargo("Becario", "2025-01-01", "2025-12-31", "900000.00"),
        cargo("Investigador asistente", "2026-01-01", "2026-09-30", "1300000.00"),
    )
    s = retiro("investigador", datos)

    resultado = calcular_retiro_invalidez(s, noviembre)

    assert especial(resultado, "RetiroInvalidezResultado")["base"] == "1300000.00"
    assert "ningún cargo llega a 24" in paso(resultado, "Cargo: Investigador asistente").formula
    assert criterios.INVESTIGADOR_SIN_24_MESES in usados(
        lambda: calcular_retiro_invalidez(s, noviembre)
    )


def test_magistrado_con_mas_de_120_meses_toma_los_ultimos(noviembre):
    datos = con_cargos(
        cargo("Secretario", "2010-01-01", "2019-09-30", "3000000.00"),
        cargo("Juez", "2019-10-01", "2026-09-30", "6000000.00"),
    )

    resultado = calcular_retiro_invalidez(retiro("magistrado", datos), noviembre)

    # 84 meses de juez y 36 de secretario: (84 × 6.000.000 + 36 × 3.000.000) / 120.
    assert especial(resultado, "RetiroInvalidezResultado")["base"] == "5100000.00"
    promedio = paso(resultado, "Promedio de las últimas 120 remuneraciones")
    assert "se promedian los que hay" not in promedio.formula


def test_con_menos_de_120_meses_no_usa_el_criterio_de_la_ordinaria(noviembre):
    """En la invalidez lo dice la ley (Ley 24.018 art. 30): no es un criterio."""
    datos = con_cargos(cargo("Juez", "2021-10-01", "2026-09-30", "6000000.00"))
    marcados = usados(lambda: calcular_retiro_invalidez(retiro("magistrado", datos), noviembre))

    assert criterios.ESPECIAL_MENOS_DE_120_MESES not in marcados
    assert criterios.LIMITE_DEL_CARGO_SOLO_EN_LA_ORDINARIA in marcados


def test_el_cese_puede_ser_posterior_a_la_invalidez(noviembre):
    """La circular toma el sueldo del día en que dejó de cobrar, por ejemplo tras una licencia."""
    datos = con_cargos(
        cargo("Maestra", "2015-03-01", "2026-10-31", "1700000.00"), fecha_cese=date(2026, 10, 31)
    )

    resultado = calcular_retiro_invalidez(retiro(datos=datos), noviembre)

    assert especial(resultado, "RetiroInvalidezResultado")["base"] == "1700000.00"
    with pytest.raises(ErrorDeSolicitud, match="cese"):
        calcular_retiro_invalidez(retiro(datos=replace(datos, fecha_cese=None)), noviembre)


# --- Título de ejecución ----------------------------------------------------------------------


def test_un_titulo_saca_la_deduccion_del_retiro(noviembre):
    datos = replace(CARGO, base=Decimal("5000000.00"), titulo=TITULO)

    resultado = calcular_retiro_invalidez(retiro(datos=datos), noviembre)

    detalle = especial(resultado, "RetiroInvalidezResultado")
    assert resultado.haber_inicial == Decimal("4100000.00")
    assert (detalle["deduccion"], detalle["titulo_ejecucion"]) == ("0.00", ["sin_deduccion"])
    assert aviso_titulo(TITULO.alcance) in resultado.advertencias


def test_un_titulo_saca_el_maximo_del_haber_general(noviembre):
    titulo = replace(TITULO, alcance=("sin_tope_maximo",))
    s = retiro("magistrado", replace(CARGO, titulo=titulo), ingreso_base=Decimal("5000000.00"))

    resultado = calcular_retiro_invalidez(s, noviembre)

    assert resultado.haber_inicial == Decimal("3500000.00")
    assert resultado.regimen_especial.suplemento == 0


# --- Garantías y zona austral sobre el haber que resulta --------------------------------------


def test_la_zona_austral_y_las_garantias_miran_el_haber_final(noviembre):
    s = retiro(datos=replace(CARGO, base=Decimal("5000000.00")), zona_austral="chubut")

    resultado = calcular_retiro_invalidez(
        s, noviembre, smvm=cargar_smvm().vigente("2026-11"), bono=cargar_bonos().de("2026-11")
    )

    haber = resultado.haber_inicial
    contrato = resultado.a_contrato()
    assert contrato["bono_previsional"]["haber_considerado"] == str(haber)
    bonificacion = Decimal(contrato["bonificacion_zona_austral"]["monto"])
    assert bonificacion == (haber * Decimal("0.40")).quantize(Decimal("0.01"))


# --- Pensión de quien estaba en actividad -----------------------------------------------------


@pytest.mark.parametrize("regimen", REGIMENES)
def test_la_pension_en_actividad_llega_al_porcentaje_del_regimen(noviembre, regimen):
    resultado = calcular_pension(pension(activo(regimen)), noviembre)

    total = "952000.00" if regimen == "investigador" else "918400.00"
    detalle = especial(resultado, "PensionResultado")
    assert str(resultado.total_pensiones) == total
    assert detalle["pension_general"] == "784000.00"
    assert detalle["pension_regimen"] == total
    assert detalle["porcentaje_grupo"] == "70"
    assert resultado.haber_base == Decimal("1120000.00")


def test_es_la_cuenta_por_coparticipe_de_la_circular(noviembre):
    """A cada uno, su parte de la pensión general más la diferencia hasta su parte del 82 %."""
    resultado = calcular_pension(pension(activo(), CONYUGE, HIJO, HIJO), noviembre)

    general, regimen = Decimal("1120000.00"), Decimal("1312000.00")
    esperado = [
        (general * p + max(Decimal(0), regimen * p - general * p)).quantize(Decimal("0.01"))
        for p in (Decimal("0.50"), Decimal("0.20"), Decimal("0.20"))
    ]
    assert [p.haber for p in resultado.partes] == esperado
    assert sum(esperado) == resultado.total_pensiones


def test_la_deduccion_va_sobre_la_pension_del_grupo(noviembre):
    """82 % de $ 4.000.000 = $ 3.280.000, sobre el máximo; el 70 % ($ 2.296.000) ya no lo pasa."""
    datos = replace(CARGO, base=Decimal("4000000.00"))

    sola = calcular_pension(pension(activo(datos=datos)), noviembre)
    grupo = calcular_pension(pension(activo(datos=datos), CONYUGE, HIJO, HIJO, HIJO), noviembre)

    assert sola.regimen_especial.deduccion == 0
    assert sola.total_pensiones == Decimal("2296000.00")
    deduccion = ((Decimal("3280000.00") - MAXIMO) * Decimal("0.15")).quantize(Decimal("0.01"))
    assert grupo.prorrata_aplicada
    assert grupo.regimen_especial.deduccion == deduccion
    assert grupo.total_pensiones == Decimal("3280000.00") - deduccion
    assert sum(p.haber for p in grupo.partes) == grupo.total_pensiones
    assert grupo.partes[0].formula.endswith("(pensión del grupo con el régimen especial)")


@pytest.mark.parametrize("regimen", SIN_DEDUCCION)
def test_la_pension_de_magistrados_en_actividad_no_lleva_maximo(noviembre, regimen):
    s = pension(activo(regimen, replace(CARGO, base=Decimal("9000000.00"))))

    resultado = calcular_pension(s, noviembre)

    assert resultado.total_pensiones == Decimal("5166000.00") > MAXIMO
    marcados = usados(lambda: calcular_pension(s, noviembre))
    assert criterios.PENSION_ESPECIAL_SIN_MAXIMO in marcados
    assert criterios.LIMITE_DEL_CARGO_SOLO_EN_LA_ORDINARIA in marcados


def test_sin_suplemento_la_pension_es_la_general(noviembre):
    """70 % de $ 3.500.000 = $ 2.450.000, más que el 70 % de $ 1.312.000."""
    causante = activo(ingreso_base=Decimal("5000000.00"))

    resultado = calcular_pension(pension(causante), noviembre)
    general = calcular_pension(
        pension(replace(causante, regimen="general", regimen_especial=None)), noviembre
    )

    assert resultado.total_pensiones == general.total_pensiones == Decimal("2450000.00")
    assert resultado.partes == general.partes
    assert resultado.regimen_especial.suplemento == 0


def test_sin_suplemento_rige_el_maximo_general(noviembre):
    resultado = calcular_pension(
        pension(activo(ingreso_base=Decimal("5000000.00")), CONYUGE, HIJO, HIJO), noviembre
    )

    assert resultado.total_pensiones == MAXIMO
    assert resultado.partes[0].formula.endswith("(pensión del grupo con el haber máximo)")
    aviso = AVISO_TOPE_GRUPO["maximo"].split("{")[0]
    assert any(a.startswith(aviso) for a in resultado.advertencias)


def test_el_docente_muerto_en_funciones_cuenta_como_regular(noviembre):
    irregular = activo(condicion_aportante="irregular_con_derecho")

    resultado = calcular_pension(pension(irregular), noviembre)

    assert resultado.haber_base == Decimal("1120000.00")
    assert resultado.advertencias[:2] == (
        aviso_en_funciones("docente", "fallecer"),
        aviso_condicion("docente", "irregular_con_derecho"),
    )


@pytest.mark.parametrize("regimen", REGIMENES)
def test_sin_funciones_la_pension_es_la_general(noviembre, regimen):
    s = pension(activo(regimen, DatosContingencia(en_funciones=False)), CONYUGE, HIJO)
    general = replace(s, causante=replace(s.causante, regimen="general", regimen_especial=None))

    resultado = calcular_pension(s, noviembre).a_contrato()
    esperado = calcular_pension(general, noviembre).a_contrato()

    assert resultado["advertencias"] == [aviso_sin_funciones(regimen), *esperado["advertencias"]]
    assert resultado | {"advertencias": []} == esperado | {"advertencias": []}


def test_los_cargos_llegan_al_mes_de_la_muerte(noviembre):
    datos = con_cargos(cargo("Maestra", "2015-03-01", "2026-10-15", "1600000.00"))

    resultado = calcular_pension(pension(activo(datos=datos)), noviembre)

    assert resultado.total_pensiones == Decimal("918400.00")
    corto = con_cargos(cargo("Maestra", "2015-03-01", "2026-08-31", "1600000.00"))
    with pytest.raises(ErrorDeSolicitud, match="cese"):
        calcular_pension(pension(activo(datos=corto)), noviembre)


def test_sin_beneficiarios_con_derecho_no_hay_desglose(noviembre):
    resultado = calcular_pension(pension(activo(), HIJO_MAYOR), noviembre)

    contrato = resultado.a_contrato()
    assert contrato["total_pensiones"] == "0.00"
    assert "regimen_especial" not in contrato
    assert errores_contra("PensionResultado", contrato) == []


# --- Pensión de un jubilado -------------------------------------------------------------------


def test_los_porcentajes_van_sobre_el_haber_y_el_suplemento(noviembre):
    s = pension(jubilado("docente", "1000000.00", "400000.00"), CONYUGE, HIJO)

    resultado = calcular_pension(s, noviembre)

    detalle = especial(resultado, "PensionResultado")
    assert resultado.haber_base == Decimal("1400000.00")
    assert [str(p.haber) for p in resultado.partes] == ["700000.00", "280000.00"]
    assert resultado.partes[0].formula == "50 % × $ 1.400.000,00"
    assert detalle["pension_general"] == "700000.00"
    assert detalle["suplemento"] == "280000.00"
    assert "porcentaje" not in detalle and "base" not in detalle
    assert AVISO_HABER_DEL_CAUSANTE in resultado.advertencias


@pytest.mark.parametrize("regimen", CON_DEDUCCION)
def test_la_deduccion_se_calcula_de_nuevo_sobre_la_pension(noviembre, regimen):
    """$ 5.000.000 × 70 % = $ 3.500.000, menos el 15 % de lo que pasa el máximo."""
    s = pension(jubilado(regimen, "2900000.00", "2100000.00"))

    resultado = calcular_pension(s, noviembre)

    deduccion = ((Decimal("3500000.00") - MAXIMO) * Decimal("0.15")).quantize(Decimal("0.01"))
    assert resultado.regimen_especial.deduccion == deduccion
    assert resultado.total_pensiones == Decimal("3500000.00") - deduccion
    assert criterios.DEDUCCION_EN_LA_PENSION_DEL_GRUPO in usados(
        lambda: calcular_pension(s, noviembre)
    )


def test_un_titulo_saca_la_deduccion_de_la_pension(noviembre):
    s = pension(jubilado("docente", "2900000.00", "2100000.00", titulo=TITULO))

    resultado = calcular_pension(s, noviembre)

    assert resultado.total_pensiones == Decimal("3500000.00")
    assert especial(resultado, "PensionResultado")["titulo_ejecucion"] == ["sin_deduccion"]


@pytest.mark.parametrize("regimen", SIN_DEDUCCION)
def test_el_haber_de_un_magistrado_llega_junto_o_separado(noviembre, regimen):
    junto = calcular_pension(pension(jubilado(regimen, "6000000.00")), noviembre)
    separado = calcular_pension(pension(jubilado(regimen, "2500000.00", "3500000.00")), noviembre)

    assert junto.total_pensiones == separado.total_pensiones == Decimal("4200000.00")
    assert junto.regimen_especial.suplemento is None
    assert separado.regimen_especial.suplemento == Decimal("2450000.00")


def test_la_pension_de_un_jubilado_no_baja_del_minimo(noviembre):
    resultado = calcular_pension(pension(jubilado("docente", "450000.00", "50000.00")), noviembre)

    assert resultado.total_pensiones == MINIMO
    assert resultado.partes[0].formula.endswith("(pensión del grupo con el haber mínimo)")


def test_la_zona_austral_va_sobre_la_parte_de_cada_uno(noviembre):
    s = pension(
        jubilado("magistrado", "6000000.00"), replace(CONYUGE, zona_austral="neuquen"), HIJO
    )

    contrato = calcular_pension(s, noviembre).a_contrato()

    assert contrato["beneficiarios"][0]["haber"] == "3000000.00"
    assert contrato["total_zona_austral"] == "1200000.00"


# --- Solicitudes que no corresponden ----------------------------------------------------------

CARGOS = (cargo("Cargo", "2015-03-01", "2026-09-30", "1600000.00"),)
NUEVOS = (cargo("Secretario de embajada", "2021-03-01", "2026-09-30", "1600000.00"),)


@pytest.mark.parametrize(
    ("regimen", "datos", "mensaje"),
    [
        ("general", CARGO, "no van con el régimen general"),
        ("docente", None, "Faltan los datos del régimen docente"),
        ("docente", DatosContingencia(base=Decimal(1)), "si la persona ejercía el cargo"),
        ("docente", replace(CARGO, suplemento=Decimal(1)), "causante jubilado"),
        ("docente", replace(CARGO, fecha_cese=INVALIDEZ), "con los cargos"),
        ("docente", replace(CARGO, cargos=CARGOS), "una sola forma"),
        ("docente", DatosContingencia(en_funciones=True), "una sola forma"),
        ("docente", replace(CARGO, base=Decimal(0)), "mayor que cero"),
        ("docente", con_cargos(*CARGOS, fecha_cese=date(2026, 9, 15)), "anterior a la invalidez"),
        ("servicio_exterior", con_cargos(*NUEVOS), "régimen general"),
        ("magistrado", replace(CARGO, titulo=TITULO), "deducción"),
    ],
)
def test_datos_del_retiro_que_no_corresponden(noviembre, regimen, datos, mensaje):
    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        calcular_retiro_invalidez(retiro(regimen, datos), noviembre)


@pytest.mark.parametrize(
    ("causante", "mensaje"),
    [
        (jubilado("general", "1000000.00", "1.00"), "no van con el régimen general"),
        (jubilado("docente", "1000000.00"), "falta el suplemento"),
        (jubilado("docente", "1000000.00", "0.00"), "mayor que cero"),
        (jubilado("docente", "1000000.00", "1.00", en_funciones=True), "si estaba en funciones"),
        (jubilado("docente", "1000000.00", "1.00", base=Decimal(1)), "la base del régimen"),
        (
            jubilado(
                "docente",
                "1000000.00",
                "1.00",
                titulo=replace(TITULO, alcance=("sin_tope_maximo",)),
            ),
            "no puede excluir el haber máximo",
        ),
        (activo(datos=con_cargos(*CARGOS, fecha_cese=MUERTE)), "solo va en el retiro"),
    ],
)
def test_datos_del_causante_que_no_corresponden(noviembre, causante, mensaje):
    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        calcular_pension(pension(causante), noviembre)


@pytest.mark.parametrize("regimen", SIN_DEDUCCION)
def test_antes_de_la_ley_27546_no_se_modela(montos_de, regimen):
    antes, alta = date(2020, 4, 6), "2020-05"
    montos = montos_de(alta)

    with pytest.raises(ErrorDeSolicitud, match="una invalidez anterior"):
        calcular_retiro_invalidez(retiro(regimen, fecha_invalidez=antes, periodo_alta=alta), montos)
    for causante in (activo(regimen), jubilado(regimen, "500000.00")):
        with pytest.raises(ErrorDeSolicitud, match="un fallecimiento anterior"):
            calcular_pension(
                pension(causante, fecha_fallecimiento=antes, periodo_alta=alta), montos
            )


def test_antes_de_la_vigencia_del_regimen(montos_de):
    s = retiro("docente_universitario", periodo_alta="2009-09", fecha_invalidez=date(2009, 8, 1))

    with pytest.raises(ErrorDeSolicitud, match="altas desde 2009-10"):
        calcular_retiro_invalidez(s, montos_de("2009-09"))


@pytest.mark.parametrize(
    ("regimen", "campo"),
    [("docente", "promedio_remuneraciones"), ("magistrado", "remuneracion_cargo")],
)
def test_la_api_rechaza_la_base_de_otro_regimen(cliente, regimen, campo):
    solicitud = ejemplo("retiro-invalidez-docente.solicitud.json") | {
        "regimen": regimen,
        "regimen_especial": {"en_funciones": True, campo: "1600000.00"},
    }

    respuesta = cliente.post("/v1/retiro-invalidez", json=solicitud)

    assert respuesta.status_code == 422
    assert campo in respuesta.text
