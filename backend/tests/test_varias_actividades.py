"""Aeronavegantes, Antártida y casos con más de una actividad diferencial (T-139, T-140, #94).

Las reglas están en el esquema RegimenDiferencial del contrato. Los datos son ficticios.
"""

from dataclasses import replace
from datetime import date
from decimal import Decimal

import pytest

from motor import criterios
from motor.fechas_de_cese import AVISO_HORAS_DE_VUELO as AVISO_HORAS_CORTADAS
from motor.haber_inicial import calcular_haber_inicial
from motor.regimenes_diferenciales import (
    AVISO_REQUISITOS_DECLARADOS,
    AVISO_SIN_HORAS_DE_VUELO,
)
from motor.tipos import (
    Afiliado,
    ErrorDeSolicitud,
    HorasVuelo,
    RequisitosDiferenciales,
    Servicio,
    SolicitudHaberInicial,
)
from motor.varias_actividades import (
    AVISO_ACTIVIDADES_SIMULTANEAS,
    AVISO_CONSTRUCCION_CON_OTRAS,
    agrupar,
)
from tablas import cargar_montos
from tests.contrato import ejemplo, errores_contra

EJEMPLOS = (
    "haber-inicial-aeronavegante",
    "haber-inicial-antartida",
    "haber-inicial-dos-diferenciales",
)
CESE = date(2026, 10, 31)
CAMIONERO, MINAS, PETROLERO = "ley_20740_dependencia", "decreto_4257_art2_b", "decreto_2136_74"
ESTIBA, OTRA_DE_30 = "decreto_4257_art1_a", "decreto_4257_art1_c"  # 55 o 52 años y 30
AERONAVEGANTE, ANTARTIDA = "decreto_4257_art3", "decreto_4257_art4"


def varon(anios: int, meses: int = 6) -> Afiliado:
    """Un varón con esa edad al cese."""
    total = (2026 - anios) * 12 + 9 - meses
    return Afiliado("varon", date(total // 12, total % 12 + 1, 15))


def servicio(desde: int, hasta: int, actividad=None, regimen="tareas_penosas", **otros) -> Servicio:
    """Del 1 de noviembre de `desde` al 31 de octubre de `hasta`: años enteros hasta el cese."""
    base = Servicio(date(desde, 11, 1), date(hasta, 10, 31), "dependencia")
    if actividad is None and regimen == "tareas_penosas":
        return replace(base, **otros)
    return replace(base, regimen_diferencial=regimen, actividad_diferencial=actividad, **otros)


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


def solicitud(*servicios, afiliado=None, **otros) -> SolicitudHaberInicial:
    return replace(
        SolicitudHaberInicial(
            periodo_alta="2026-11",
            fecha_cese=CESE,
            prestacion="jubilacion_ordinaria",
            afiliado=afiliado or varon(60),
            servicios=servicios,
            promedio_actualizado=Decimal("1500000.00"),
        ),
        **otros,
    )


def calcular(noviembre, *servicios, **otros):
    resultado = calcular_haber_inicial(solicitud(*servicios, **otros), noviembre)
    assert errores_contra("HaberInicialResultado", resultado.a_contrato()) == []
    return resultado


def diferencial(resultado) -> dict:
    return resultado.a_contrato()["regimen_diferencial"]


def cumple(resultado) -> dict[str, bool]:
    return {r.requisito: r.cumple for r in resultado.requisitos}


def paso(resultado, nombre):
    return next(p for p in resultado.trazabilidad if p.paso == nombre)


@pytest.mark.parametrize("nombre", EJEMPLOS)
def test_los_ejemplos_cumplen_el_contrato(nombre):
    assert errores_contra("HaberInicialSolicitud", ejemplo(f"{nombre}.solicitud.json")) == []
    assert errores_contra("HaberInicialResultado", ejemplo(f"{nombre}.resultado.json")) == []


@pytest.mark.parametrize("nombre", EJEMPLOS)
def test_la_api_reproduce_los_ejemplos(cliente, nombre):
    respuesta = cliente.post("/v1/haber-inicial", json=ejemplo(f"{nombre}.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(f"{nombre}.resultado.json")


# --- Aeronavegantes (Decreto 4257/68 art. 3) ------------------------------------------------------


def vuelo(desde, hasta, *horas, **otros) -> Servicio:
    return servicio(desde, hasta, AERONAVEGANTE, horas_vuelo=horas, **otros)


def test_las_horas_de_vuelo_completan_los_30_anios(noviembre):
    sin_horas = calcular(noviembre, vuelo(2004, 2026), afiliado=varon(51))
    con_horas = calcular(
        noviembre, vuelo(2004, 2026, HorasVuelo("pilotos_alternados", 6200)), afiliado=varon(51)
    )

    assert cumple(sin_horas) == {"Edad": False, "Servicios con aportes": False}
    assert AVISO_SIN_HORAS_DE_VUELO in sin_horas.advertencias
    assert cumple(con_horas) == {"Edad": True, "Servicios con aportes": True}  # 22 + 8
    assert diferencial(con_horas)["actividades"] == [
        {
            "regimen": "tareas_penosas",
            "actividad": AERONAVEGANTE,
            "edad": 50,
            "anios_servicios": 30,
            "meses": 264,
            "meses_bonificados": 96,
            "meses_computados": 360,
            "anios_equivalentes": "30.00",
        }
    ]


def test_los_anios_de_vuelo_no_cambian_el_haber(noviembre):
    sin_horas = calcular(noviembre, vuelo(2004, 2026), afiliado=varon(51))
    con_horas = calcular(
        noviembre, vuelo(2004, 2026, HorasVuelo("pilotos_alternados", 6200)), afiliado=varon(51)
    )

    assert con_horas.haber_inicial == sin_horas.haber_inicial
    assert con_horas.anios_pap == 22
    assert con_horas.criterios_judiciales == ()  # con 30 años no hay equivalencia que reclamar


def test_el_tope_de_la_bonificacion_se_avisa(noviembre):
    resultado = calcular(
        noviembre, vuelo(2006, 2026, HorasVuelo("trabajo_aereo", 12552)), afiliado=varon(51)
    )

    bonificacion = paso(resultado, "Bonificación por horas de vuelo")
    assert bonificacion.valor == "25 años, 8 meses y 8 días"
    (aviso,) = [a for a in resultado.advertencias if "llegó al tope del 50 %" in a]
    assert "Con la letra del decreto serían 20 años" in aviso


def test_un_aeronavegante_con_servicios_comunes_prorratea(noviembre):
    """12 comunes y 12 de vuelo con 6 de bonificación: 30 años, y 65 − 15 × 18 / 30 = 56."""
    resultado = calcular(
        noviembre,
        servicio(2002, 2014),
        vuelo(2014, 2026, HorasVuelo("auxiliar", 6000)),
        afiliado=varon(56, 0),
    )

    assert diferencial(resultado)["anios_equivalentes"] == "30.00"
    assert diferencial(resultado)["edad_exigida"] == "56.00"
    assert cumple(resultado) == {"Edad": True, "Servicios con aportes": True}


def test_las_horas_de_un_servicio_sin_aportes_no_cuentan(noviembre):
    resultado = calcular(
        noviembre,
        vuelo(2002, 2004, HorasVuelo("auxiliar", 2000), con_aportes=False),
        vuelo(2004, 2026, HorasVuelo("auxiliar", 1000)),
    )

    assert diferencial(resultado)["actividades"][0]["meses_bonificados"] == 12


# --- Antártida (Decreto 4257/68 art. 4) -----------------------------------------------------------


def test_el_tiempo_en_la_antartida_vale_doble(noviembre):
    resultado = calcular(noviembre, servicio(2011, 2026, ANTARTIDA), afiliado=varon(55, 0))

    assert diferencial(resultado)["anios_equivalentes"] == "30.00"
    assert diferencial(resultado)["edad_exigida"] == "55.00"
    assert cumple(resultado) == {"Edad": True, "Servicios con aportes": True}
    assert resultado.anios_pap == 15
    assert paso(resultado, "Tiempo doble en la Antártida").formula == "15 años × 2"


# --- Dos o más actividades ------------------------------------------------------------------------


def test_lo_que_pasa_de_30_anios_sale_de_la_que_exige_mas(noviembre):
    """15 años con 55 y 30, y 15 con 50 y 25: 33, y la edad con 12 y 15 (Decreto 8525/68)."""
    resultado = calcular(
        noviembre, servicio(1996, 2011, ESTIBA), servicio(2011, 2026, MINAS), afiliado=varon(52, 0)
    )

    assert diferencial(resultado)["anios_equivalentes"] == "33.00"
    assert diferencial(resultado)["edad_exigida"] == "52.00"
    assert cumple(resultado) == {"Edad": True, "Servicios con aportes": True}
    excedente = paso(resultado, "Años que pasan de los exigidos")
    assert excedente.valor == "3.00"
    assert excedente.norma == "Decreto 8525/68 art. 16 incs. a) y c) (t.o. 1975)"
    assert "12 de " in excedente.formula and "15 de minas subterráneas" in excedente.formula


def test_con_un_mes_menos_de_edad_no_cumple(noviembre):
    resultado = calcular(
        noviembre, servicio(1996, 2011, ESTIBA), servicio(2011, 2026, MINAS), afiliado=varon(51, 11)
    )

    assert cumple(resultado) == {"Edad": False, "Servicios con aportes": True}


def test_el_orden_de_los_servicios_no_cambia_la_cuenta(noviembre):
    servicios = [servicio(2000, 2006), servicio(2006, 2016, CAMIONERO), servicio(2016, 2026, MINAS)]
    derecho = diferencial(calcular(noviembre, *servicios))
    reves = diferencial(calcular(noviembre, *reversed(servicios)))

    assert derecho.pop("actividades") == reves.pop("actividades")[::-1]
    assert derecho == reves


def test_la_misma_actividad_en_cada_servicio_es_el_caso_de_siempre(noviembre):
    por_servicio = calcular(
        noviembre, servicio(1996, 2011, MINAS), servicio(2011, 2026, MINAS), afiliado=varon(52)
    )
    de_la_solicitud = calcular(
        noviembre,
        replace(servicio(1996, 2011), regimen_diferencial="tareas_penosas"),
        replace(servicio(2011, 2026), regimen_diferencial="tareas_penosas"),
        afiliado=varon(52),
        actividad_diferencial=MINAS,
    )

    assert por_servicio.a_contrato() == de_la_solicitud.a_contrato()
    assert "actividades" not in diferencial(por_servicio)


def test_la_actividad_de_la_solicitud_vale_para_los_servicios_que_no_la_traen(noviembre):
    resultado = calcular(
        noviembre,
        replace(servicio(1996, 2011), regimen_diferencial="tareas_penosas"),
        servicio(2011, 2026, MINAS),
        actividad_diferencial=CAMIONERO,
    )

    assert [a["actividad"] for a in diferencial(resultado)["actividades"]] == [CAMIONERO, MINAS]


def test_una_actividad_del_catalogo_y_otra_declarada(noviembre):
    resultado = calcular(
        noviembre,
        replace(servicio(2006, 2016), regimen_diferencial="tareas_penosas"),
        servicio(2016, 2026, MINAS),
        requisitos_diferenciales=RequisitosDiferenciales(edad=52, anios_servicios=27),
    )

    declarada, minas = diferencial(resultado)["actividades"]
    assert "actividad" not in declarada
    assert (declarada["edad"], declarada["anios_servicios"]) == (52, 27)
    assert minas["actividad"] == MINAS
    assert AVISO_REQUISITOS_DECLARADOS in resultado.advertencias


def test_rural_con_tareas_penosas_no_compensa_con_la_edad(noviembre):
    """El instructivo PREV-11-32 compensa en rural con servicios comunes, no en la mezcla."""
    resultado = calcular(
        noviembre,
        servicio(2004, 2014, regimen="rural"),
        servicio(2014, 2026, MINAS),
        afiliado=varon(64),
    )

    assert diferencial(resultado)["anios_equivalentes"] == "26.40"  # 12 + 14,4
    assert "anios_compensados" not in diferencial(resultado)
    assert cumple(resultado)["Servicios con aportes"] is False


def test_si_no_alcanza_se_evalua_el_regimen_general(noviembre):
    resultado = calcular(
        noviembre,
        servicio(2003, 2014, ESTIBA),
        servicio(2014, 2026, OTRA_DE_30),
        afiliado=varon(66),
    )
    mayor = calcular(
        noviembre,
        servicio(2003, 2014, ESTIBA),
        servicio(2014, 2026, OTRA_DE_30),
        afiliado=varon(79),
    )

    assert "requisitos_aplicados" not in diferencial(resultado)  # 23 años + 0 de exceso
    assert diferencial(mayor)["requisitos_aplicados"] == "regimen_general"  # 23 + 7
    assert cumple(mayor) == {"Edad": True, "Servicios con aportes": True}


def test_una_mujer_prorratea_desde_los_60(noviembre):
    resultado = calcular(
        noviembre,
        servicio(2000, 2006),
        servicio(2006, 2016, CAMIONERO),
        servicio(2016, 2026, MINAS),
        afiliado=Afiliado("mujer", date(1972, 4, 15)),
    )

    assert diferencial(resultado)["edad_general"] == 60
    assert diferencial(resultado)["edad_exigida"] == "54.00"  # 60 − 5 × 10/25 − 10 × 10/25


# --- Simultaneidad --------------------------------------------------------------------------------


def test_un_dia_en_dos_actividades_cuenta_una_vez_y_en_la_que_mas_vale(noviembre):
    """2014 a 2016 a la vez como camionero (25 y 55) y en minas (25 y 50): van a minas."""
    resultado = calcular(noviembre, servicio(2004, 2016, CAMIONERO), servicio(2014, 2026, MINAS))

    assert [a["meses"] for a in diferencial(resultado)["actividades"]] == [120, 144]
    assert AVISO_ACTIVIDADES_SIMULTANEAS in resultado.advertencias


def test_un_dia_en_la_antartida_va_a_la_antartida(noviembre):
    resultado = calcular(noviembre, servicio(2004, 2026, MINAS), servicio(2010, 2012, ANTARTIDA))

    assert [a["meses"] for a in diferencial(resultado)["actividades"]] == [240, 24]


def test_lo_comun_simultaneo_cuenta_en_la_actividad(noviembre):
    resultado = calcular(
        noviembre,
        servicio(2000, 2010),
        servicio(2006, 2016, CAMIONERO),
        servicio(2016, 2026, MINAS),
    )

    assert diferencial(resultado)["meses_comunes"] == 72


# --- Construcción con otra actividad --------------------------------------------------------------


def test_con_los_144_meses_rigen_los_requisitos_de_la_construccion(noviembre):
    """Ley 26.494: los años en minas cuentan como cualquier otro para los 300 meses."""
    resultado = calcular(
        noviembre, servicio(2000, 2012, MINAS), servicio(2012, 2026, regimen="construccion")
    )

    d = diferencial(resultado)
    assert (d["regimen"], d["metodo"]) == ("construccion", "requisitos_propios")
    assert (d["meses_comunes"], d["meses_en_regimen"]) == (144, 168)
    assert "actividades" not in d
    assert AVISO_CONSTRUCCION_CON_OTRAS in resultado.advertencias
    assert cumple(resultado) == {
        "Edad": True,
        "Servicios con aportes": True,
        "Servicios en la construcción": True,
    }


def test_sin_los_144_meses_la_construccion_se_prorratea(noviembre):
    resultado = calcular(
        noviembre, servicio(2001, 2016, MINAS), servicio(2016, 2026, regimen="construccion")
    )

    d = diferencial(resultado)
    assert d["metodo"] == "prorrateo_subsidiario"
    assert d["meses_en_ventana"] == 120
    assert d["anios_equivalentes"] == "30.00"  # 15 × 30 / 25 + 10 × 30 / 25
    assert d["edad_exigida"] == "52.00"  # 65 − 15 × 15 / 25 − 10 × 10 / 25
    assert "Res. SSS 37/2009" in paso(resultado, "Edad exigida (prorrateo)").norma


# --- Reclamo por los años equivalentes ------------------------------------------------------------


def _reclamos(resultado) -> list[str]:
    return [c.criterio for c in resultado.criterios_judiciales]


def test_el_reclamo_alcanza_a_las_actividades_con_los_mismos_anios(noviembre):
    resultado = calcular(noviembre, servicio(2006, 2016, CAMIONERO), servicio(2016, 2026, MINAS))

    (reclamo,) = resultado.criterios_judiciales
    assert reclamo.criterio == "equivalencia_diferencial"
    assert reclamo.trazabilidad[0].valor == "24"  # 20 × 30 / 25


def test_con_anios_distintos_no_hay_reclamo(noviembre):
    """Con 25 y 27 años no hay un solo 30 / N, y ningún fallo leído trata la mezcla."""
    resultado = calcular(
        noviembre,
        replace(servicio(2006, 2016), regimen_diferencial="tareas_penosas"),
        servicio(2016, 2026, MINAS),
        requisitos_diferenciales=RequisitosDiferenciales(edad=52, anios_servicios=27),
    )

    assert _reclamos(resultado) == []


def test_lo_rural_y_lo_de_30_anios_no_entran_en_el_reclamo(noviembre):
    resultado = calcular(
        noviembre,
        servicio(2000, 2006, regimen="rural"),
        servicio(2006, 2016, ESTIBA),
        servicio(2016, 2026, MINAS),
    )

    (reclamo,) = resultado.criterios_judiciales
    assert reclamo.trazabilidad[0].valor == "28"  # 16 + 10 × 30 / 25


# --- Criterios ------------------------------------------------------------------------------------


def test_los_criterios_de_un_caso_mixto():
    with criterios.registrar() as usados:
        calcular_haber_inicial(
            solicitud(servicio(2004, 2014, MINAS), servicio(2014, 2026, ANTARTIDA)),
            cargar_montos().de("2026-11"),
        )

    assert {criterios.DOS_REGIMENES_DIFERENCIALES, criterios.ANTARTIDA_CON_SERVICIOS_COMUNES} <= (
        usados
    )
    assert criterios.EDAD_PRORRATEADA not in usados


# --- Solicitudes incoherentes ---------------------------------------------------------------------

DECLARADOS = RequisitosDiferenciales(edad=52, anios_servicios=27)
PENOSO = replace(servicio(2006, 2016), regimen_diferencial="tareas_penosas")


@pytest.mark.parametrize(
    ("servicios", "otros", "mensaje"),
    [
        (
            (servicio(2000, 2010, "ley_20888", "ceguera"), servicio(2010, 2026, MINAS)),
            {},
            "no se prorratea con otra",
        ),
        (
            (
                servicio(2000, 2010, "ley_20475_dependencia", "discapacidad"),
                servicio(2010, 2026, regimen="rural"),
            ),
            {},
            "no se prorratea con otra",
        ),
        ((PENOSO, servicio(2016, 2026, MINAS)), {}, "exigen actividad_diferencial o"),
        (
            (PENOSO, servicio(2016, 2026, regimen="ceguera")),
            {"requisitos_diferenciales": DECLARADOS},
            "vale para un solo régimen",
        ),
        (
            (servicio(2006, 2016, CAMIONERO), servicio(2016, 2026, MINAS)),
            {"requisitos_diferenciales": DECLARADOS},
            "requisitos_diferenciales no corresponde",
        ),
        (
            (PENOSO, servicio(2016, 2026, MINAS)),
            {"requisitos_diferenciales": DECLARADOS, "actividad_diferencial": CAMIONERO},
            "cargá la actividad en cada servicio",
        ),
        (
            (servicio(2006, 2016, CAMIONERO), servicio(2016, 2026, MINAS)),
            {"actividad_diferencial": "ley_26727"},
            "no hay servicios de ese régimen",
        ),
        (
            (servicio(2016, 2026, MINAS, "rural"),),
            {},
            "es del régimen tareas_penosas y el servicio es del régimen rural",
        ),
        (
            (
                replace(servicio(2000, 2010), actividad_diferencial=MINAS),
                servicio(2016, 2026, MINAS),
            ),
            {},
            "solo va en servicios con regimen_diferencial",
        ),
        (
            (servicio(2006, 2026, MINAS, horas_vuelo=(HorasVuelo("auxiliar", 100),)),),
            {},
            "horas_vuelo solo va en servicios con la actividad decreto_4257_art3",
        ),
        (
            (
                servicio(2006, 2016, horas_vuelo=(HorasVuelo("auxiliar", 100),)),
                servicio(2016, 2026, AERONAVEGANTE),
            ),
            {},
            "horas_vuelo solo va en servicios con regimen_diferencial",
        ),
        (
            (
                servicio(2006, 2016, CAMIONERO),
                servicio(2016, 2026, AERONAVEGANTE, tipo="autonomo"),
            ),
            {},
            "es para servicios en relación de dependencia",
        ),
        (
            (servicio(2006, 2016, CAMIONERO), servicio(2016, 2026, MINAS, moratoria=True)),
            {},
            "moratoria no acredita tareas",
        ),
    ],
)
def test_las_solicitudes_incoherentes_se_rechazan(noviembre, servicios, otros, mensaje):
    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        calcular_haber_inicial(solicitud(*servicios, **otros), noviembre)


def test_el_camionero_en_relacion_de_dependencia_y_autonomo_van_juntos(noviembre):
    """La Ley 20.740 tiene una actividad para cada modalidad: cada servicio lleva la suya."""
    resultado = calcular(
        noviembre,
        servicio(1996, 2011, CAMIONERO),
        servicio(2011, 2026, "ley_20740_autonomo", tipo="autonomo"),
        afiliado=varon(61),
    )

    assert diferencial(resultado)["anios_equivalentes"] == "33.00"  # 18 + 15
    assert diferencial(resultado)["edad_exigida"] == "57.00"  # 65 − 10 × 15/25 − 5 × 12/30


def test_agrupar_junta_los_servicios_de_cada_actividad():
    grupos = agrupar(
        solicitud(
            servicio(1996, 2000, MINAS),
            servicio(2000, 2004),
            servicio(2004, 2010, regimen="rural"),
            servicio(2010, 2026, MINAS),
        )
    )

    assert [(g.regimen, g.codigo, len(g.servicios)) for g in grupos] == [
        ("tareas_penosas", MINAS, 2),
        ("rural", "ley_26727", 1),
    ]


# --- La API ---------------------------------------------------------------------------------------


def _con(nombre, **cambios) -> dict:
    return ejemplo(f"{nombre}.solicitud.json") | cambios


def _servicio_json(desde, hasta, **otros) -> dict:
    return {
        "desde": f"{desde}-11-01",
        "hasta": f"{hasta}-10-31",
        "tipo": "dependencia",
        "con_aportes": True,
        **otros,
    }


PENOSAS = {"regimen_diferencial": "tareas_penosas"}


@pytest.mark.parametrize(
    "cambios",
    [
        {"servicios": [_servicio_json(2004, 2026, horas_vuelo=[])]},
        {"servicios": [_servicio_json(2004, 2026, actividad_diferencial=MINAS)]},
        {
            "servicios": [
                _servicio_json(
                    2004, 2026, **PENOSAS, horas_vuelo=[{"categoria": "auxiliar", "horas": 0}]
                )
            ]
        },
        {
            "servicios": [
                _servicio_json(
                    2004, 2026, **PENOSAS, horas_vuelo=[{"categoria": "cadete", "horas": 10}]
                )
            ]
        },
        {
            "servicios": [
                _servicio_json(
                    2004, 2026, **PENOSAS, horas_vuelo=[{"categoria": "auxiliar", "horas": 10}]
                )
            ],
            "actividad_diferencial": MINAS,
        },
        {
            "servicios": [
                _servicio_json(2004, 2014, **PENOSAS, actividad_diferencial=MINAS),
                _servicio_json(
                    2014,
                    2026,
                    regimen_diferencial="ceguera",
                    actividad_diferencial="ley_20888",
                ),
            ],
            "actividad_diferencial": None,
        },
    ],
)
def test_la_api_rechaza_las_solicitudes_incoherentes(cliente, cambios):
    cuerpo = {k: v for k, v in _con(EJEMPLOS[0], **cambios).items() if v is not None}

    respuesta = cliente.post("/v1/haber-inicial", json=cuerpo)

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"


def test_el_comparativo_acepta_varias_actividades(cliente):
    cuerpo = {"haber_inicial": _con(EJEMPLOS[2]), "fecha_liquidacion": "2026-11-30"}

    respuesta = cliente.post("/v1/comparativo", json=cuerpo)

    assert respuesta.status_code == 200, respuesta.text


# --- Fechas de cese -------------------------------------------------------------------------------


def _con_remuneraciones(nombre, desde="2024-01", **cambios) -> dict:
    cuerpo = _con(nombre, **cambios)
    cuerpo.pop("promedio_actualizado")
    anio, mes = map(int, desde.split("-"))
    cuerpo["remuneraciones"] = [
        {
            "periodo": f"{anio + (mes - 1 + i) // 12}-{(mes - 1 + i) % 12 + 1:02d}",
            "monto": "1000000.00",
            "tipo": "dependencia",
        }
        for i in range(34)
    ]
    return cuerpo


def test_un_cese_anterior_corta_las_horas_en_proporcion(cliente):
    """22 años y 7.750 horas: con el cese un año antes cuentan 21 años y 7.397 horas."""
    cuerpo = {
        "haber_inicial": _con_remuneraciones(EJEMPLOS[0]),
        "desde": "2025-10",
        "hasta": "2026-10",
    }

    respuesta = cliente.post("/v1/haber-inicial/fechas-de-cese", json=cuerpo)

    assert respuesta.status_code == 200, respuesta.text
    assert AVISO_HORAS_CORTADAS in respuesta.json()["advertencias"]
    primera = respuesta.json()["fechas"][0]
    pasos = {p["paso"]: p for p in primera["trazabilidad"]}
    assert pasos["Bonificación por horas de vuelo"]["formula"].startswith("7.397 h / 775")


def test_un_cese_anterior_puede_dejar_una_sola_actividad(cliente):
    """Con el cese antes de empezar en minas, queda el camionero y el caso es el de siempre."""
    cuerpo = _con_remuneraciones(EJEMPLOS[2])
    cuerpo["servicios"][1]["hasta"] = "2026-05-31"
    cuerpo["servicios"][2]["desde"] = "2026-06-01"

    respuesta = cliente.post(
        "/v1/haber-inicial/fechas-de-cese",
        json={"haber_inicial": cuerpo, "desde": "2026-04", "hasta": "2026-10"},
    )

    assert respuesta.status_code == 200, respuesta.text
