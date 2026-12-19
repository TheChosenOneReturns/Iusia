"""Jubilación especial de la Ley 27.675 (T-134): requisitos a la solicitud y haber general.

Los casos salen del art. 25 de la ley y del art. 1 de la Res. SSS 42/2022. Los datos son ficticios.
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
from motor.ley_27675 import (
    AVISO_HEPATITIS,
    AVISO_HIJOS,
    AVISO_INCOMPATIBLE,
    AVISO_SERVICIOS,
    PRESTACION,
)
from motor.tipos import DatosRegimenEspecial, Hijos
from tablas import cargar_montos
from tests.contrato import ejemplo, errores_contra

CESE = date(2026, 10, 31)
DORADO = "haber-inicial-ley-27675"
DORADOS = (DORADO, "haber-inicial-ley-27675-hijos")


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


def caso(
    edad: int,
    servicios: int,
    diagnostico: int,
    sexo: str = "varon",
    hijos: Hijos | None = None,
    **otros,
) -> SolicitudHaberInicial:
    """Con `edad` años, `servicios` años hasta el cese y el diagnóstico hace `diagnostico` años."""
    base = SolicitudHaberInicial(
        periodo_alta="2026-11",
        fecha_cese=CESE,
        prestacion=PRESTACION,
        afiliado=Afiliado(sexo, date(CESE.year - edad, 5, 20), hijos or Hijos()),
        servicios=(Servicio(date(CESE.year - servicios, 11, 1), CESE, "dependencia"),),
        promedio_actualizado=Decimal("1200000.00"),
        fecha_solicitud=CESE,
        fecha_diagnostico=date(CESE.year - diagnostico, 3, 15),
    )
    return replace(base, **otros)


def cumplidos(resultado) -> dict[str, bool]:
    return {r.requisito: r.cumple for r in resultado.requisitos}


@pytest.mark.parametrize(
    ("solicitud", "no_cumple"),
    [
        (caso(52, 22, 12), set()),
        (caso(50, 20, 10), set()),
        (caso(49, 22, 12), {"Edad"}),
        (caso(52, 19, 12), {"Servicios con aportes"}),
        (caso(52, 22, 9), {"Antigüedad del diagnóstico"}),
        # El exceso de edad no compensa por pasar los 50, sino por pasar los 65 o los 60.
        (caso(64, 18, 12), {"Servicios con aportes"}),
        (caso(64, 18, 12, sexo="mujer"), set()),
        (caso(63, 18, 12, sexo="mujer"), {"Servicios con aportes"}),
        (caso(69, 18, 12), set()),
    ],
)
def test_requisitos_del_articulo_25(noviembre, solicitud, no_cumple):
    resultado = calcular_haber_inicial(solicitud, noviembre)
    assert {r for r, cumple in cumplidos(resultado).items() if not cumple} == no_cumple
    assert (AVISO_REQUISITOS in resultado.advertencias) == bool(no_cumple)


def test_los_requisitos_se_miden_a_la_solicitud_y_no_al_cese(noviembre):
    """Cesó con 48 años y 8 desde el diagnóstico; la pide dos años después."""
    al_cese = caso(48, 22, 8)
    assert not cumplidos(calcular_haber_inicial(al_cese, noviembre))["Edad"]
    despues = replace(al_cese, fecha_solicitud=date(2028, 10, 31))
    assert all(cumplidos(calcular_haber_inicial(despues, noviembre)).values())


def test_el_dia_justo_de_los_50_y_de_los_10_anios(noviembre):
    base = caso(52, 22, 12)
    justo = replace(
        base,
        afiliado=Afiliado("varon", date(1976, 10, 31)),
        fecha_diagnostico=date(2016, 10, 31),
    )
    assert all(cumplidos(calcular_haber_inicial(justo, noviembre)).values())
    un_dia_menos = replace(justo, fecha_solicitud=date(2026, 10, 30))
    cumple = cumplidos(calcular_haber_inicial(un_dia_menos, noviembre))
    assert not cumple["Edad"]
    assert not cumple["Antigüedad del diagnóstico"]


def test_el_haber_es_el_de_la_jubilacion_ordinaria(noviembre):
    especial = calcular_haber_inicial(caso(52, 22, 12), noviembre)
    ordinaria = calcular_haber_inicial(
        caso(52, 22, 12, prestacion="jubilacion_ordinaria", fecha_diagnostico=None), noviembre
    )
    assert especial.haber_inicial == ordinaria.haber_inicial == Decimal("599182.22")
    assert (especial.pbu, especial.pc, especial.pap) == (ordinaria.pbu, ordinaria.pc, ordinaria.pap)
    paso = next(p for p in especial.trazabilidad if p.paso == "Haber sin topes")
    assert paso.norma == "Ley 27.675 art. 25 · Ley 24.241 art. 17"


def test_la_moratoria_vale_para_los_20_anios(noviembre):
    """Res. SSS 42/2022 art. 1 inc. c. El haber sube solo con los años aportados."""
    plan = Servicio(
        date(2000, 11, 1),
        date(2006, 10, 31),
        "autonomo",
        moratoria=True,
        regimen_moratoria="ley_27705",
    )
    sin_plan = caso(52, 16, 12)
    con_plan = replace(sin_plan, servicios=(*sin_plan.servicios, plan))
    resultado = calcular_haber_inicial(con_plan, noviembre)
    assert all(cumplidos(resultado).values())
    assert resultado.anios_pap == 16


def test_los_anios_por_hijos_cuentan_con_su_criterio_y_su_aviso(noviembre):
    solicitud = caso(52, 18, 12, sexo="mujer", hijos=Hijos(nacidos=2))
    with criterios.registrar() as usados:
        resultado = calcular_haber_inicial(solicitud, noviembre)
    assert all(cumplidos(resultado).values())
    assert "18 años + 2 por hijos; se exigen 20" in resultado.requisitos[1].detalle
    assert AVISO_HIJOS in resultado.advertencias
    assert criterios.HIJOS_EN_LA_LEY_27675 in usados


def test_sin_usar_anios_por_hijos_no_hay_criterio_ni_aviso(noviembre):
    solicitud = caso(52, 22, 12, sexo="mujer", hijos=Hijos(nacidos=2))
    with criterios.registrar() as usados:
        resultado = calcular_haber_inicial(solicitud, noviembre)
    assert AVISO_HIJOS not in resultado.advertencias
    assert criterios.HIJOS_EN_LA_LEY_27675 not in usados


def test_avisa_lo_que_no_puede_evaluar(noviembre):
    avisos = calcular_haber_inicial(caso(52, 22, 12), noviembre).advertencias
    for aviso in (AVISO_INCOMPATIBLE, AVISO_HEPATITIS, AVISO_SERVICIOS):
        assert aviso in avisos


def test_el_resultado_no_repite_la_fecha_del_diagnostico(noviembre):
    """Es un dato de salud: el resultado informa los años cumplidos, no la fecha."""
    texto = str(calcular_haber_inicial(caso(52, 22, 12), noviembre))
    assert "15/03/2014" not in texto
    assert "2014-03-15" not in texto
    assert "date(2014, 3, 15)" not in texto


def test_antes_de_la_publicacion_de_la_ley_no_hay_derecho(noviembre):
    solicitud = caso(52, 22, 12, fecha_solicitud=date(2022, 7, 17))
    assert cumplidos(calcular_haber_inicial(solicitud, noviembre))["Vigencia"] is False
    publicada = caso(60, 22, 20, fecha_solicitud=date(2022, 7, 18))
    assert "Vigencia" not in cumplidos(calcular_haber_inicial(publicada, noviembre))


def test_si_no_se_cumple_ofrece_las_otras_vias(noviembre):
    """66 años, 31 de servicios y diagnóstico reciente: le corresponde la ordinaria."""
    resultado = calcular_haber_inicial(caso(66, 31, 3), noviembre)
    vias = {a.prestacion: a.disponible for a in resultado.alternativas}
    assert vias == {"jubilacion_ordinaria": True, "edad_avanzada": False, "puam": True}


def test_si_se_cumple_no_hay_otras_vias(noviembre):
    assert calcular_haber_inicial(caso(52, 22, 12), noviembre).alternativas == ()


def test_la_ordinaria_no_sugiere_la_ley_27675(noviembre):
    """La API no sabe si hay un diagnóstico y no lo pregunta en un resultado."""
    solicitud = caso(52, 22, 12, prestacion="jubilacion_ordinaria", fecha_diagnostico=None)
    resultado = calcular_haber_inicial(solicitud, noviembre)
    assert PRESTACION not in {a.prestacion for a in resultado.alternativas}


@pytest.mark.parametrize(
    ("cambios", "campo", "mensaje"),
    [
        ({"fecha_solicitud": None}, "fecha_solicitud", "exige la fecha de la solicitud"),
        ({"fecha_diagnostico": None}, "fecha_diagnostico", "exige la fecha del diagnóstico"),
        ({"fecha_diagnostico": date(2026, 11, 1)}, "fecha_diagnostico", "posterior"),
        ({"fecha_diagnostico": date(1974, 5, 19)}, "fecha_diagnostico", "nacimiento"),
        ({"prestacion": "jubilacion_ordinaria"}, "fecha_diagnostico", "solo va con"),
        ({"prestacion": "edad_avanzada"}, "fecha_diagnostico", "solo va con"),
        (
            {
                "regimen": "docente",
                "regimen_especial": DatosRegimenEspecial(
                    base=Decimal("1600000.00"),
                    anios_servicios_regimen=25,
                    anios_frente_a_alumnos=25,
                ),
            },
            "prestacion",
            "no se combina",
        ),
        (
            {
                "servicios": (
                    Servicio(
                        date(2004, 11, 1), CESE, "dependencia", regimen_diferencial="construccion"
                    ),
                )
            },
            "prestacion",
            "no se combina",
        ),
    ],
)
def test_rechaza_datos_incoherentes(noviembre, cambios, campo, mensaje):
    with pytest.raises(ErrorDeSolicitud, match=mensaje) as error:
        calcular_haber_inicial(replace(caso(52, 22, 12), **cambios), noviembre)
    assert error.value.campo == campo


def test_un_diagnostico_al_nacer_es_valido(noviembre):
    solicitud = caso(52, 22, 12, fecha_diagnostico=date(1974, 5, 20))
    assert all(cumplidos(calcular_haber_inicial(solicitud, noviembre)).values())


@pytest.mark.parametrize("nombre", DORADOS)
def test_reproduce_los_ejemplos_dorados(cliente, nombre):
    respuesta = cliente.post("/v1/haber-inicial", json=ejemplo(f"{nombre}.solicitud.json"))
    assert respuesta.status_code == 200, respuesta.text
    cuerpo = respuesta.json()
    assert errores_contra("HaberInicialResultado", cuerpo) == []
    assert cuerpo == ejemplo(f"{nombre}.resultado.json")


@pytest.mark.parametrize(
    "cambios",
    [
        {"fecha_diagnostico": None},
        {"prestacion": "jubilacion_ordinaria"},
        {
            "regimen": "docente",
            "regimen_especial": {
                "remuneracion_cargo": "1600000.00",
                "anios_servicios_regimen": 25,
                "anios_frente_a_alumnos": 25,
            },
        },
    ],
)
def test_la_api_rechaza_datos_incoherentes(cliente, cambios):
    solicitud = {**ejemplo(f"{DORADO}.solicitud.json"), **cambios}
    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)
    assert respuesta.status_code == 422, respuesta.text
    assert errores_contra("Error", respuesta.json()) == []


def test_el_comparativo_acepta_la_prestacion(cliente):
    respuesta = cliente.post(
        "/v1/comparativo",
        json={
            "haber_inicial": ejemplo(f"{DORADO}.solicitud.json"),
            "fecha_liquidacion": "2026-11-30",
        },
    )
    assert respuesta.status_code == 200, respuesta.text
    legal = respuesta.json()["escenarios"][0]
    assert legal["haber_inicial"] == ejemplo(f"{DORADO}.resultado.json")["haber_inicial"]


def test_las_fechas_de_cese_miden_los_requisitos_a_la_solicitud(cliente):
    """Con la ordinaria, mayo no cumple la edad. Acá la edad es la de la solicitud."""
    solicitud = ejemplo("fechas-de-cese.solicitud.json")
    solicitud["haber_inicial"] |= {
        "prestacion": PRESTACION,
        "fecha_solicitud": "2026-11-27",
        "fecha_diagnostico": "2014-03-15",
    }
    respuesta = cliente.post("/v1/haber-inicial/fechas-de-cese", json=solicitud)
    assert respuesta.status_code == 200, respuesta.text
    fechas = respuesta.json()["fechas"]
    assert all(r["cumple"] for f in fechas for r in f["requisitos"])
