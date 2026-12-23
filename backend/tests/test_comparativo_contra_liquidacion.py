"""Cada escenario del comparativo da lo mismo que cargarlo en Liquidación (E3-03, T-196).

Con lo cobrado informado y estimado, y con las alternativas en otro orden: el orden solo puede
cambiar algo cuando lo cobrado se estima, porque sale del primer escenario.
"""

import pytest

from tests.contrato import ejemplo, sin_insumos
from tests.test_api_contrato import caso_cese_2015

FECHAS = {"fecha_reclamo": "2026-03-31", "fecha_liquidacion": "2026-11-30"}
TRAMO = {"desde": "2020-01", "hasta": "2020-12", "formula": "ley_27426"}
ESCENARIOS = [
    {"nombre": "Cálculo legal"},
    {"nombre": "ISBIC", "criterio_actualizacion": "judicial_isbic"},
    {"nombre": "Ley 27.426 en 2020", "tramos_sentencia": [TRAMO]},
    {"nombre": "Sin tope, 2020", "tramos_sentencia": [TRAMO], "tope_haber_maximo": False},
]
CASOS = {
    "sin tope a la vista": lambda: caso_cese_2015("oficial"),
    "con el haber máximo": lambda: ejemplo("comparativo-tope.solicitud.json")["haber_inicial"],
}
ORDENES = {"en orden": 1, "al revés": -1}


def _post(cliente, ruta: str, cuerpo: dict) -> dict:
    respuesta = cliente.post(ruta, json=cuerpo)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def _movido(cliente, haber: str, alta: str, hasta: str) -> list[dict]:
    """Lo que habría pagado ANSES: ese haber inicial con la movilidad legal."""
    cuerpo = {"haber": haber, "periodo_base": alta, "periodo_hasta": hasta}
    meses = _post(cliente, "/v1/movilidad", cuerpo)["meses"]
    return [
        {"periodo": alta, "monto": haber},
        *({"periodo": m["periodo"], "monto": m["haber"]} for m in meses),
    ]


def _escenarios(caso: str, orden: int) -> list[dict]:
    """El ISBIC no aplica al caso con el haber máximo: no tiene remuneraciones viejas."""
    return [e for e in ESCENARIOS if caso != "con el haber máximo" or e["nombre"] != "ISBIC"][
        ::orden
    ]


def _haber_inicial(cliente, caso: dict, escenario: dict) -> dict:
    """El haber del escenario, calculado aparte con su criterio de actualización."""
    criterio = escenario.get("criterio_actualizacion", "oficial")
    return _post(cliente, "/v1/haber-inicial", caso | {"criterio_actualizacion": criterio})


def _es_su_liquidacion(cliente, comparado: dict, escenario: dict, caso: dict, cobrado) -> None:
    haber = _haber_inicial(cliente, caso, escenario)
    con_tope = escenario.get("tope_haber_maximo", True)
    recortado = haber["tope_aplicado"] == "maximo"
    inicial = haber["haber_sin_topes" if recortado and not con_tope else "haber_inicial"]
    assert comparado["haber_inicial"] == inicial

    liquidacion = _post(
        cliente,
        "/v1/liquidacion",
        {
            "periodo_alta": caso["periodo_alta"],
            **FECHAS,
            "haber_inicial_judicial": inicial,
            "tramos_sentencia": escenario.get("tramos_sentencia", []),
            "tope_declarado_inconstitucional": not con_tope,
            "cobrado": cobrado,
        },
    )
    ultimo = liquidacion["meses"][-1]
    assert comparado["totales"] == liquidacion["totales"]
    assert comparado["tope"] == liquidacion["tope"]
    assert comparado["haber_final"] == ultimo["haber_reajustado"]
    pasos = sin_insumos(liquidacion["trazabilidad"])
    assert comparado["trazabilidad"][-len(pasos) :] == pasos


@pytest.mark.parametrize("orden", ORDENES.values(), ids=ORDENES)
@pytest.mark.parametrize("nombre", CASOS)
def test_con_lo_cobrado_informado(cliente, nombre, orden):
    caso = CASOS[nombre]()
    # Recibos ficticios: un haber de $ 4.000 en el alta, con la movilidad legal.
    cobrado = _movido(cliente, "4000.00", caso["periodo_alta"], "2026-11")
    escenarios = _escenarios(nombre, orden)

    resultado = _post(
        cliente,
        "/v1/comparativo",
        {"haber_inicial": caso, **FECHAS, "escenarios": escenarios, "cobrado": cobrado},
    )

    assert resultado["cobrado"] == "informado"
    assert resultado["cobrado_final"] == cobrado[-1]["monto"]
    assert [e["nombre"] for e in resultado["escenarios"]] == [e["nombre"] for e in escenarios]
    for comparado, escenario in zip(resultado["escenarios"], escenarios, strict=True):
        _es_su_liquidacion(cliente, comparado, escenario, caso, cobrado)


@pytest.mark.parametrize("orden", ORDENES.values(), ids=ORDENES)
@pytest.mark.parametrize("nombre", CASOS)
def test_con_lo_cobrado_estimado(cliente, nombre, orden):
    """Lo cobrado sale del haber inicial del primer escenario con sus topes, aunque los invalide."""
    caso = CASOS[nombre]()
    escenarios = _escenarios(nombre, orden)
    de_referencia = _haber_inicial(cliente, caso, escenarios[0])["haber_inicial"]
    cobrado = _movido(cliente, de_referencia, caso["periodo_alta"], "2026-11")

    resultado = _post(
        cliente, "/v1/comparativo", {"haber_inicial": caso, **FECHAS, "escenarios": escenarios}
    )

    assert resultado["cobrado"] == "estimado"
    assert resultado["cobrado_final"] == cobrado[-1]["monto"]
    for comparado, escenario in zip(resultado["escenarios"], escenarios, strict=True):
        _es_su_liquidacion(cliente, comparado, escenario, caso, cobrado)


def test_el_orden_solo_cambia_los_importes_si_lo_cobrado_se_estima(cliente):
    caso = caso_cese_2015("oficial")
    cobrado = _movido(cliente, "4000.00", caso["periodo_alta"], "2026-11")

    def totales(orden: int, **otros) -> dict:
        cuerpo = {"haber_inicial": caso, **FECHAS, "escenarios": ESCENARIOS[::orden], **otros}
        resultado = _post(cliente, "/v1/comparativo", cuerpo)
        return {e["nombre"]: e["totales"] for e in resultado["escenarios"]}

    assert totales(1, cobrado=cobrado) == totales(-1, cobrado=cobrado)
    # Con el ISBIC primero, lo que «pagó ANSES» es más y las diferencias son menores.
    con_legal = totales(1)
    con_isbic = {
        e["nombre"]: e["totales"]
        for e in _post(
            cliente,
            "/v1/comparativo",
            {"haber_inicial": caso, **FECHAS, "escenarios": [ESCENARIOS[1], ESCENARIOS[0]]},
        )["escenarios"]
    }
    assert con_legal["ISBIC"]["total"] != "0.00"
    assert con_isbic["ISBIC"]["total"] == con_isbic["Cálculo legal"]["total"] == "0.00"
