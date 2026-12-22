"""Comparativo de escenarios (T-70 y T-71): compone el haber inicial y la liquidación del motor."""

from decimal import Decimal

import pytest

from motor.comparativo import proponer_escenarios
from motor.tipos import Afiliado, Remuneracion, Servicio, SolicitudHaberInicial
from tests.contrato import ejemplo, errores_contra, sin_criterios, sin_insumos
from tests.test_api_contrato import caso_cese_2015, caso_elliff

FECHAS = {"fecha_reclamo": "2026-03-31", "fecha_liquidacion": "2026-11-30"}


def _comparar(cliente, cuerpo: dict, estado: int = 200) -> dict:
    respuesta = cliente.post("/v1/comparativo", json=cuerpo)
    assert respuesta.status_code == estado, respuesta.text
    datos = respuesta.json()
    if estado == 200:
        assert errores_contra("ComparativoResultado", datos) == []
    return datos


def _por_nombre(resultado: dict) -> dict:
    return {e["nombre"]: e for e in resultado["escenarios"]}


def test_reproduce_el_ejemplo_dorado(cliente):
    assert _comparar(cliente, ejemplo("comparativo.solicitud.json")) == ejemplo(
        "comparativo.resultado.json"
    )


def test_cada_escenario_es_la_liquidacion_de_su_haber_contra_el_calculo_legal(cliente):
    caso = caso_cese_2015("oficial")
    resultado = _comparar(cliente, {"haber_inicial": caso, **FECHAS})
    escenarios = _por_nombre(resultado)

    legal = cliente.post("/v1/haber-inicial", json=caso).json()
    isbic = cliente.post(
        "/v1/haber-inicial", json=caso | {"criterio_actualizacion": "judicial_isbic"}
    )
    movilidad = cliente.post(
        "/v1/movilidad",
        json={
            "haber": legal["haber_inicial"],
            "periodo_base": "2015-09",
            "periodo_hasta": "2026-11",
        },
    ).json()
    cobrado = [{"periodo": "2015-09", "monto": legal["haber_inicial"]}] + [
        {"periodo": m["periodo"], "monto": m["haber"]} for m in movilidad["meses"]
    ]
    assert resultado["cobrado_final"] == movilidad["haber_final"]

    tramo = escenarios["ISBIC y Ley 27.426 en 2020"]["tramos_sentencia"]
    assert tramo == [{"desde": "2020-01", "hasta": "2020-12", "formula": "ley_27426"}]
    liquidacion = cliente.post(
        "/v1/liquidacion",
        json={
            "periodo_alta": "2015-09",
            **FECHAS,
            "haber_inicial_judicial": isbic.json()["haber_inicial"],
            "tramos_sentencia": tramo,
            "cobrado": cobrado,
        },
    ).json()
    escenario = escenarios["ISBIC y Ley 27.426 en 2020"]
    assert escenario["haber_inicial"] == isbic.json()["haber_inicial"]
    assert escenario["totales"] == liquidacion["totales"]
    assert escenario["haber_final"] == liquidacion["meses"][-1]["haber_reajustado"]
    assert escenario["advertencias"] == sin_criterios(liquidacion)["advertencias"]
    assert escenario["trazabilidad"][-len(liquidacion["trazabilidad"]) :] == sin_insumos(
        liquidacion["trazabilidad"]
    )
    # El cálculo legal es lo que se estimó como cobrado: no da diferencias.
    assert escenarios["Cálculo legal"]["totales"]["total"] == "0.00"
    assert escenarios["Cálculo legal"]["diferencia_porcentual"] == "0.00"


def test_sin_fechas_reclama_al_ultimo_dia_con_tasa_pasiva(cliente, app):
    resultado = _comparar(cliente, {"haber_inicial": caso_cese_2015("oficial")})
    ultima = app.state.tasa_pasiva.ultima_fecha
    assert resultado["fecha_liquidacion"] == ultima.isoformat()
    assert resultado["fecha_reclamo"] == ultima.isoformat()
    assert resultado["periodo_hasta"] == f"{ultima:%Y-%m}"
    assert any("Sin fecha de reclamo" in a for a in resultado["advertencias"])
    assert any("Sin fecha de liquidación" in a for a in resultado["advertencias"])


def test_si_el_tope_recorta_suma_el_escenario_sin_tope(cliente):
    caso = ejemplo("haber-inicial.solicitud.json") | {"promedio_actualizado": "9000000.00"}
    haber = cliente.post("/v1/haber-inicial", json=caso).json()
    assert haber["tope_aplicado"] == "maximo"

    resultado = _comparar(cliente, {"haber_inicial": caso, **FECHAS})
    escenarios = _por_nombre(resultado)
    assert list(escenarios) == ["Cálculo legal", "Sin tope del haber máximo"]
    sin_tope = escenarios["Sin tope del haber máximo"]
    assert sin_tope["tope_haber_maximo"] is False
    assert sin_tope["haber_inicial"] == haber["haber_sin_topes"]
    assert Decimal(sin_tope["tope"]["quita_maxima"]) > 15
    assert sin_tope["tope"]["supera_umbral"] is True
    pasos = [p["paso"] for p in sin_tope["trazabilidad"]]
    indice = pasos.index("Haber inicial")
    assert pasos[indice + 1] == "Haber inicial sin el tope del haber máximo"
    assert resultado["mayor_total"] == "Sin tope del haber máximo"
    motivos = {n["nombre"]: n["motivo"] for n in resultado["no_aplican"]}
    assert "modo simulación" in motivos["ISBIC hasta 02/2009"]


def test_elliff_sin_cobrado_pide_lo_que_pago_anses(cliente):
    error = _comparar(cliente, {"haber_inicial": caso_elliff("oficial"), **FECHAS}, 404)
    assert error["codigo"] == "SIN_DATOS"
    assert "cobrado" in error["mensaje"]


def test_elliff_con_cobrado_compara_isbic_y_badaro(cliente):
    movilidad = cliente.post(
        "/v1/movilidad",
        json={"haber": "900.00", "periodo_base": "2005-07", "periodo_hasta": "2026-11"},
    ).json()
    cobrado = [{"periodo": "2005-07", "monto": "900.00"}] + [
        {"periodo": m["periodo"], "monto": m["haber"]} for m in movilidad["meses"]
    ]
    resultado = _comparar(
        cliente, {"haber_inicial": caso_elliff("oficial"), **FECHAS, "cobrado": cobrado}
    )
    escenarios = _por_nombre(resultado)
    assert resultado["cobrado"] == "informado"
    assert resultado["cobrado_final"] == movilidad["haber_final"]
    legal = escenarios["Cálculo legal"]
    assert legal["disponible"] is False
    assert "28/02/2009" in legal["motivo"]
    assert "haber_final" not in legal
    badaro = escenarios["ISBIC y Badaro"]
    assert badaro["tramos_sentencia"] == [
        {"desde": "2005-08", "hasta": "2006-12", "formula": "badaro"}
    ]
    assert Decimal(badaro["totales"]["total"]) > Decimal(
        escenarios["ISBIC hasta 02/2009"]["totales"]["total"]
    )
    assert resultado["mayor_total"] == "ISBIC y Badaro"


def test_escenarios_de_la_solicitud_en_su_orden_y_con_descripcion(cliente):
    caso = caso_cese_2015("oficial")
    resultado = _comparar(
        cliente,
        {
            "haber_inicial": caso,
            **FECHAS,
            "escenarios": [
                {"nombre": "ANSES"},
                {
                    "nombre": "Elliff y Galleta, sin tope",
                    "criterio_actualizacion": "judicial_isbic",
                    "tope_haber_maximo": False,
                    "tramos_sentencia": [
                        {"desde": "2021-01", "hasta": "2024-06", "formula": "ley_27426"}
                    ],
                },
            ],
        },
    )
    assert [e["nombre"] for e in resultado["escenarios"]] == ["ANSES", "Elliff y Galleta, sin tope"]
    assert resultado["no_aplican"] == []
    descripcion = resultado["escenarios"][1]["descripcion"]
    assert "ISBIC hasta 02/2009" in descripcion
    assert "Ley 27.426 de 01/2021 a 06/2024" in descripcion
    assert "Sin el tope del haber máximo" in descripcion
    assert resultado["escenarios"][0]["totales"]["total"] == "0.00"


@pytest.mark.parametrize(
    ("cambio", "mensaje"),
    [
        ({"escenarios": [{"nombre": "A"}, {"nombre": "A"}]}, "mismo nombre"),
        ({"fecha_reclamo": "2026-12-01", "fecha_liquidacion": "2026-11-01"}, "posterior"),
        ({"fecha_liquidacion": "2015-08-31"}, "anterior al alta"),
        (
            {
                "escenarios": [
                    {
                        "nombre": "Badaro fuera de rango",
                        "tramos_sentencia": [
                            {"desde": "2010-01", "hasta": "2011-12", "formula": "badaro"}
                        ],
                    }
                ]
            },
            "Badaro",
        ),
        ({"escenarios": [{"nombre": str(i)} for i in range(9)]}, ""),
        ({"cobrado": [{"periodo": "2015-08", "monto": "100.00"}]}, "anterior al alta"),
    ],
)
def test_solicitudes_incoherentes_son_422(cliente, cambio, mensaje):
    error = _comparar(cliente, {"haber_inicial": caso_cese_2015("oficial")} | cambio, 422)
    assert error["codigo"] == "SOLICITUD_INVALIDA"
    assert mensaje in error["mensaje"]


def _solicitud(periodo_alta: str, remuneraciones=()) -> SolicitudHaberInicial:
    return SolicitudHaberInicial(
        periodo_alta=periodo_alta,
        fecha_cese=None,
        prestacion="jubilacion_ordinaria",
        afiliado=Afiliado(sexo="varon", fecha_nacimiento=None),
        servicios=(Servicio(desde=None, hasta=None, tipo="dependencia", con_aportes=True),),
        remuneraciones=tuple(remuneraciones),
        promedio_actualizado=None if remuneraciones else Decimal("1000.00"),
    )


@pytest.mark.parametrize(
    ("alta", "nombres", "tramos"),
    [
        (
            "2001-05",
            ["Cálculo legal", "Badaro", "Ley 27.426 en 2020", "Ley 27.426 hasta 06/2024"],
            ["2002-01", "2020-01", "2020-01"],
        ),
        (
            "2006-05",
            ["Cálculo legal", "Badaro", "Ley 27.426 en 2020", "Ley 27.426 hasta 06/2024"],
            ["2006-06", "2020-01", "2020-01"],
        ),
        ("2021-03", ["Cálculo legal", "Ley 27.426 hasta 06/2024"], ["2021-04"]),
        ("2025-01", ["Cálculo legal"], []),
    ],
)
def test_la_propuesta_depende_del_alta(alta, nombres, tramos):
    escenarios, no_aplican = proponer_escenarios(_solicitud(alta))
    assert [e.nombre for e in escenarios] == nombres
    assert [e.tramos_sentencia[0].desde for e in escenarios[1:]] == tramos
    assert "ISBIC hasta 02/2009" in {n.nombre for n in no_aplican}


def test_el_isbic_entra_solo_con_remuneraciones_de_dependencia_anteriores_a_marzo_2009():
    antes = [Remuneracion("2009-02", Decimal("100.00"))]
    despues = [Remuneracion("2009-03", Decimal("100.00"))]
    autonomo = [Remuneracion("2008-01", Decimal("100.00"), tipo="autonomo")]

    con_isbic, _ = proponer_escenarios(_solicitud("2015-09", antes))
    assert [e.nombre for e in con_isbic][:3] == [
        "Cálculo legal",
        "ISBIC hasta 02/2009",
        "ISBIC y Ley 27.426 en 2020",
    ]
    assert con_isbic[2].criterio_actualizacion == "judicial_isbic"
    for remuneraciones in (despues, autonomo):
        escenarios, no_aplican = proponer_escenarios(_solicitud("2015-09", remuneraciones))
        assert all(e.criterio_actualizacion == "oficial" for e in escenarios)
        assert "marzo 2009" in {n.nombre: n.motivo for n in no_aplican}["ISBIC hasta 02/2009"]


# --- Criterios de cada escenario (T-157) ------------------------------------------------------


def test_cada_escenario_dice_que_criterios_uso(cliente):
    """El ISBIC y los cuestionamientos al tope son de algunos escenarios, no de todos."""
    cuerpo = cliente.post("/v1/comparativo", json=ejemplo("comparativo.solicitud.json")).json()
    del_calculo = {c["id"] for c in cuerpo["criterios"]}
    por_escenario = {
        e["nombre"]: set(e["criterios_aplicados"]) for e in cuerpo["escenarios"] if e["disponible"]
    }

    assert all(usados and usados <= del_calculo for usados in por_escenario.values())
    assert len({frozenset(u) for u in por_escenario.values()}) > 1
    isbic = {n for n, usados in por_escenario.items() if "ISBIC_HASTA_FEBRERO_2009" in usados}
    assert isbic == {
        e["nombre"] for e in cuerpo["escenarios"] if e["criterio_actualizacion"] == "judicial_isbic"
    }


def test_los_criterios_de_un_escenario_son_los_de_calcularlo_solo(cliente):
    """Pedirlo solo o junto con otros da los mismos: no se mezclan entre escenarios."""
    solicitud = ejemplo("comparativo.solicitud.json")
    todos = cliente.post("/v1/comparativo", json=solicitud).json()
    for escenario in (e for e in todos["escenarios"] if e["disponible"]):
        propio = {
            k: escenario[k]
            for k in ("nombre", "criterio_actualizacion", "tope_haber_maximo", "tramos_sentencia")
        }
        cobrado = [{"periodo": todos["periodo_alta"], "monto": "1.00"}]
        solo = cliente.post(
            "/v1/comparativo", json=solicitud | {"escenarios": [propio], "cobrado": cobrado}
        ).json()
        esperados = set(solo["escenarios"][0]["criterios_aplicados"])

        assert esperados <= set(escenario["criterios_aplicados"])
