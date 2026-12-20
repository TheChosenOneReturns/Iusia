"""Contrato del recibo de ANSES (T-148). El motor llega con T-149."""

from decimal import Decimal

import pytest

from tests.contrato import contrato, ejemplo, errores_contra

EJEMPLOS = ("recibo", "recibo-para-revisar")


def _suma(conceptos, destino):
    return sum(
        Decimal(c["monto"]) * (1 if c["signo"] == "suma" else -1)
        for c in conceptos
        if c["destino"] == destino
    )


@pytest.mark.parametrize("nombre", EJEMPLOS)
def test_los_ejemplos_cumplen_el_contrato(nombre):
    assert errores_contra("ReciboSolicitud", ejemplo(f"{nombre}.solicitud.json")) == []
    assert errores_contra("ReciboResultado", ejemplo(f"{nombre}.resultado.json")) == []


@pytest.mark.parametrize("nombre", EJEMPLOS)
def test_la_aritmetica_de_los_ejemplos(nombre):
    resultado = ejemplo(f"{nombre}.resultado.json")
    conceptos = resultado["conceptos"]

    for destino, total in resultado["totales"].items():
        signo = -1 if destino == "descuentos" else 1
        assert Decimal(total) == signo * _suma(conceptos, destino), destino
    control = resultado["control_neto"]
    assert Decimal(control["calculado"]) == Decimal(control["cobros"]) - Decimal(
        control["descuentos"]
    )
    assert control["coincide"] is (control["calculado"] == control["informado"])


def test_sin_clasificar_no_hay_haber_cobrado():
    listo = ejemplo("recibo.resultado.json")
    pendiente = ejemplo("recibo-para-revisar.resultado.json")

    assert listo["cobrado"]["monto"] == listo["totales"]["haber_ordinario"]
    assert "cobrado" not in pendiente
    assert {c["destino"] for c in pendiente["conceptos"]} >= {"sin_clasificar"}


def test_los_totales_tienen_todos_los_destinos():
    esquemas = contrato()["components"]["schemas"]

    assert esquemas["TotalesRecibo"]["required"] == esquemas["DestinoConcepto"]["enum"]


def test_hasta_t149_la_operacion_responde_sin_datos(cliente):
    respuesta = cliente.post("/v1/recibo", json=ejemplo("recibo.solicitud.json"))

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"
