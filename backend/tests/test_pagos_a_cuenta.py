"""Pagos a cuenta (CCyC arts. 902, 903 y 770) y aporte al INSSJP (Ley 19.032 art. 8) (T-74)."""

from datetime import date
from decimal import ROUND_HALF_UP, Decimal

import pytest
from motor.pagos_a_cuenta import PagoACuenta, aporte_de_la_diferencia, imputar_pagos

from tests.contrato import ejemplo, errores_contra

UNO = Decimal(1)
SEIS = Decimal("0.000001")
CENTAVO = Decimal("0.01")


# --- Aporte al INSSJP ----------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("cobrado", "diferencia", "esperado"),
    [
        ("90.00", "20.00", "0.90"),  # 3 % de los 10 hasta el mínimo y 6 % de los 10 que lo pasan
        ("80.00", "10.00", "0.30"),  # todo debajo del mínimo: 3 %
        ("100.00", "50.00", "3.00"),  # todo arriba del mínimo: 6 %
    ],
)
def test_aporte_general_con_el_haber_minimo(cobrado, diferencia, esperado):
    d = Decimal(diferencia)
    aporte = aporte_de_la_diferencia("general", Decimal(cobrado), d, d, Decimal(100), UNO)
    assert aporte == Decimal(esperado)


def test_aporte_de_ex_autonomos_es_el_6_por_ciento():
    d = Decimal("20.00")
    assert aporte_de_la_diferencia("ex_autonomo", Decimal(10), d, d, Decimal(100), UNO) == Decimal(
        "1.20"
    )


def test_aporte_del_aguinaldo_con_el_minimo_en_proporcion():
    """Mínimo 100, cobrado 90 y diferencia mensual 20 con 10 de aguinaldo (semestre completo).

    Mes: 3 % × 10 + 6 % × 10 = 0,90. Aguinaldo: mínimo 50, cobrado 45; 3 % × 5 + 6 % × 5 = 0,45.
    """
    total = aporte_de_la_diferencia(
        "general", Decimal(90), Decimal(30), Decimal(20), Decimal(100), UNO
    )
    assert total == Decimal("1.35")


def test_los_descuentos_achican_primero_el_aguinaldo():
    """Diferencia 25 con mensual 20: 20 son del mes y 5 del aguinaldo."""
    total = aporte_de_la_diferencia(
        "general", Decimal(100), Decimal(25), Decimal(20), Decimal(100), UNO
    )
    assert total == Decimal("1.50")


# --- Imputación de los pagos ---------------------------------------------------------------------


def indice_lineal(dia: date) -> Decimal:
    """1 % por mes de 30 días desde el 1/1/2026: índice 100 ese día."""
    return Decimal(100) + Decimal((dia - date(2026, 1, 1)).days) / 30


def interes_lineal(capital: Decimal, desde: date, hasta: date) -> Decimal:
    """El interés de la tasa pasiva con `indice_lineal`: coeficiente a seis decimales."""
    coeficiente = (indice_lineal(hasta) / indice_lineal(desde)).quantize(SEIS, ROUND_HALF_UP)
    return (capital * (coeficiente - 1)).quantize(CENTAVO, ROUND_HALF_UP)


DIFERENCIAS = [(date(2026, 1, 31), Decimal("1000.00")), (date(2026, 2, 28), Decimal("1000.00"))]


def test_sin_pagos_devenga_lo_mismo_que_cada_mes():
    """Los mismos coeficientes de la liquidación, redondeados igual, sobre el mismo capital."""
    imputacion = imputar_pagos(DIFERENCIAS, (), date(2026, 12, 31), interes_lineal)
    final = indice_lineal(date(2026, 12, 31))
    esperado = Decimal(0)
    for vence, capital in DIFERENCIAS:
        coeficiente = (final / indice_lineal(vence)).quantize(SEIS, rounding=ROUND_HALF_UP)
        esperado += (capital * (coeficiente - 1)).quantize(CENTAVO, rounding=ROUND_HALF_UP)

    assert imputacion.intereses_devengados == esperado
    assert imputacion.saldo == Decimal("2000.00") + esperado
    assert imputacion.pagos == ()


def test_un_pago_menor_que_los_intereses_no_toca_el_capital():
    pago = PagoACuenta(date(2026, 7, 1), Decimal("10.00"))
    imputacion = imputar_pagos(DIFERENCIAS, (pago,), date(2026, 12, 31), interes_lineal)
    (imputado,) = imputacion.pagos

    assert imputado.intereses_a_la_fecha > Decimal("10.00")
    assert (imputado.a_intereses, imputado.a_capital) == (Decimal("10.00"), Decimal("0.00"))
    assert imputado.capital_pendiente == Decimal("2000.00")
    assert imputado.intereses_pendientes == imputado.intereses_a_la_fecha - Decimal("10.00")


def test_el_capital_se_cancela_a_prorrata_y_deja_de_devengar():
    pago = PagoACuenta(date(2026, 7, 1), Decimal("1500.00"))
    imputacion = imputar_pagos(DIFERENCIAS, (pago,), date(2026, 12, 31), interes_lineal)
    (imputado,) = imputacion.pagos

    assert imputado.a_intereses == imputado.intereses_a_la_fecha
    assert imputado.a_capital == Decimal("1500.00") - imputado.a_intereses
    assert imputado.capital_pendiente == Decimal("2000.00") - imputado.a_capital
    sin_pagos = imputar_pagos(DIFERENCIAS, (), date(2026, 12, 31), interes_lineal)
    assert imputacion.intereses_devengados < sin_pagos.intereses_devengados
    assert imputacion.saldo == imputacion.capital_pendiente + imputacion.intereses_pendientes


def test_un_pago_antes_del_vencimiento_se_aplica_al_vencer_sin_intereses():
    """El 15/02 solo venció enero: el excedente cancela febrero cuando vence."""
    pago = PagoACuenta(date(2026, 2, 15), Decimal("1500.00"))
    imputacion = imputar_pagos(DIFERENCIAS, (pago,), date(2026, 12, 31), interes_lineal)
    (imputado,) = imputacion.pagos

    assert imputado.excedente > 0
    assert imputado.a_capital == Decimal("1000.00")
    # Febrero vence con 1000 − excedente de capital, y solo eso devenga.
    capital_febrero = Decimal("1000.00") - imputado.excedente
    assert imputacion.capital_pendiente == capital_febrero
    assert imputacion.excedente == 0


def test_pagos_que_superan_toda_la_deuda_dejan_saldo_cero():
    pago = PagoACuenta(date(2026, 6, 30), Decimal("5000.00"))
    imputacion = imputar_pagos(DIFERENCIAS, (pago,), date(2026, 12, 31), interes_lineal)

    assert imputacion.saldo == 0
    assert imputacion.excedente > 0


# --- Por la API ----------------------------------------------------------------------------------


def _solicitud(**cambios):
    return ejemplo("liquidacion-pagos.solicitud.json") | cambios


def test_sin_los_campos_nuevos_la_respuesta_no_cambia(cliente):
    solicitud = _solicitud()
    del solicitud["aporte_inssjp"], solicitud["pagos_a_cuenta"]
    cuerpo = cliente.post("/v1/liquidacion", json=solicitud).json()

    assert set(cuerpo["totales"]) == {"capital", "intereses", "total"}
    assert "imputacion_pagos" not in cuerpo
    assert all("aporte_inssjp" not in m for m in cuerpo["meses"])
    dorado = ejemplo("liquidacion-pagos.resultado.json")
    assert cuerpo["meses"] == [
        {k: v for k, v in m.items() if k != "aporte_inssjp"} for m in dorado["meses"]
    ]


def test_solo_el_aporte_da_el_neto_sobre_el_total(cliente):
    cuerpo = cliente.post("/v1/liquidacion", json=_solicitud(pagos_a_cuenta=[])).json()
    totales = cuerpo["totales"]

    assert "saldo" not in totales
    assert Decimal(totales["neto"]) == Decimal(totales["total"]) - Decimal(totales["aporte_inssjp"])
    assert errores_contra("LiquidacionResultado", cuerpo) == []


def test_ex_autonomo_descuenta_el_6_por_ciento(cliente):
    cuerpo = cliente.post("/v1/liquidacion", json=_solicitud(aporte_inssjp="ex_autonomo")).json()
    capital = Decimal(cuerpo["totales"]["capital"])
    assert abs(Decimal(cuerpo["totales"]["aporte_inssjp"]) - capital * Decimal("0.06")) < 1
    assert (
        "inc. b"
        in next(p for p in cuerpo["trazabilidad"] if p["paso"] == "Aporte al INSSJP")["norma"]
    )


def test_los_meses_prescriptos_no_pagan_aporte(cliente):
    """Reclamo del 30/11/2026: julio 2024 queda fuera de los dos años y no paga aporte."""
    solicitud = _solicitud(
        periodo_alta="2024-07",
        fecha_reclamo="2026-11-30",
        haber_inicial_judicial="300000.00",
        cobrado=[{"periodo": "2024-07", "monto": "225000.00"}],
        pagos_a_cuenta=[],
    )
    cuerpo = cliente.post("/v1/liquidacion", json=solicitud).json()

    (mes,) = cuerpo["meses"]
    assert mes["prescripto"] is True
    assert mes["aporte_inssjp"] == "0.00"
    assert cuerpo["totales"]["aporte_inssjp"] == "0.00"


def test_avisos_de_pagos_y_aporte(cliente):
    cuerpo = cliente.post("/v1/liquidacion", json=_solicitud()).json()
    avisos = " ".join(cuerpo["advertencias"])

    assert "No descuenta retenciones de Ganancias." in cuerpo["advertencias"]
    assert "pagos_reconocidos (Reparación Histórica" not in avisos
    assert "art. 16" in avisos
    assert "importe bruto" in avisos


@pytest.mark.parametrize(
    ("cambio", "campo"),
    [
        ({"pagos_a_cuenta": [{"fecha": "2026-12-01", "monto": "1.00"}]}, "posterior"),
        ({"pagos_a_cuenta": [{"fecha": "2025-12-31", "monto": "1.00"}]}, "anterior al alta"),
        ({"pagos_a_cuenta": [{"fecha": "2026-08-01", "monto": "0.00"}]}, "mayor que cero"),
    ],
)
def test_pagos_invalidos_responden_422(cliente, cambio, campo):
    respuesta = cliente.post("/v1/liquidacion", json=_solicitud(**cambio))

    assert respuesta.status_code == 422
    assert campo in respuesta.json()["mensaje"]


def test_mas_de_quince_pagos_o_un_aporte_desconocido_son_422(cliente):
    pago = {"fecha": "2026-08-01", "monto": "1.00"}
    assert (
        cliente.post("/v1/liquidacion", json=_solicitud(pagos_a_cuenta=[pago] * 16)).status_code
        == 422
    )
    assert cliente.post("/v1/liquidacion", json=_solicitud(aporte_inssjp="pami")).status_code == 422


def test_un_pago_mayor_que_la_deuda_lo_avisa(cliente):
    pagos = [{"fecha": "2026-09-30", "monto": "5000000.00", "concepto": "Acuerdo"}]
    cuerpo = cliente.post("/v1/liquidacion", json=_solicitud(pagos_a_cuenta=pagos)).json()

    assert cuerpo["totales"]["saldo"] == "0.00"
    assert cuerpo["totales"]["neto"] == "0.00"
    assert Decimal(cuerpo["imputacion_pagos"]["excedente"]) > 0
    assert any("superan toda la deuda" in a for a in cuerpo["advertencias"])
