"""Tasas de interés de ARCA en la calculadora y la liquidación (T-100 y T-101).

Los casos "calculadora de ARCA" se calcularon el 12/12/2026 con la función `calc` de la calculadora
oficial (serviciosweb.afip.gob.ar/genericos/calculoInteres, funciones_resar.js y funciones_puni.js)
y la tabla de tasas de su página. En 12.024 casos al azar de 1991 a 2026, la API dio lo mismo que
esa calculadora salvo en los tramos cuyo interés termina justo en medio centavo, que ARCA redondea
en coma flotante (hasta 4 centavos en importes de millones).
"""

import calendar
from datetime import date
from decimal import Decimal

import pytest
from motor.criterios_interes import (
    AVISO_ARCA,
    TasaDeArca,
    meses_y_dias,
    sumar_meses_a_fecha,
)
from motor.pagos_a_cuenta import imputar_pagos
from tablas import SinDatos
from tablas.frescura import REGLAS, por_norma
from tablas.tasas_arca import cargar_tasas_arca

from tests.contrato import ejemplo, errores_contra, sin_criterios

TABLA = cargar_tasas_arca()
RESARCITORIO = TasaDeArca(TABLA, "arca_resarcitorio")
PUNITORIO = TasaDeArca(TABLA, "arca_punitorio")


# --- La tabla -----------------------------------------------------------------------------------


def test_la_tabla_empieza_en_el_regimen_actual_y_la_ultima_fila_sigue_vigente():
    filas = list(TABLA)
    assert len(filas) == 38
    assert filas[0].desde == date(1991, 4, 2)
    assert filas[-1].hasta is None
    for anterior, siguiente in zip(filas, filas[1:], strict=False):
        assert (siguiente.desde - anterior.hasta).days == 1


@pytest.mark.parametrize(
    ("desde", "resarcitorio", "punitorio", "norma"),
    [
        # Res. ME 559/2022 arts. 1 y 2 (BO 25/08/2022): 5,91 % y 7,37 % desde el 01/09/2022.
        (date(2022, 9, 1), "5.91", "7.37", "Res. ME 559/2022"),
        # Res. ME 199/2025 arts. 1 y 2 (BO 28/02/2025): 4 % y 5 % desde el 01/03/2025.
        (date(2025, 3, 1), "4.00", "5.00", "Res. ME 199/2025"),
        # Res. ME 823/2025 arts. 1 y 2 (BO 25/06/2025): 2,75 % y 3,50 % desde el 01/07/2025.
        (date(2025, 7, 1), "2.75", "3.50", "Res. ME 823/2025"),
        # Res. MH 598/2019 (BO 18/07/2019) surte efectos desde el 01/08/2019 (art. 10).
        (date(2019, 8, 1), "4.73", "5.76", "Res. MH 598/2019"),
    ],
)
def test_las_tasas_fijadas_por_las_resoluciones_leidas(desde, resarcitorio, punitorio, norma):
    (fila,) = TABLA.vigentes(desde, desde)
    assert fila.desde == desde
    assert (fila.resarcitorio, fila.punitorio) == (Decimal(resarcitorio), Decimal(punitorio))
    assert norma in fila.norma


def test_la_tabla_cambia_solo_con_una_norma():
    assert REGLAS["tasas_arca.csv"] is por_norma


# --- Meses y días, como la calculadora de ARCA ----------------------------------------------------


@pytest.mark.parametrize(
    ("desde", "hasta", "esperado"),
    [
        (date(2025, 1, 15), date(2025, 3, 20), (2, 5)),
        (date(2025, 1, 31), date(2025, 3, 1), (1, 1)),  # 31/01 + 1 mes = 28/02
        (date(2024, 7, 31), date(2024, 9, 30), (1, 30)),  # 31/07 + 1 mes = 31/08
        (date(2025, 1, 31), date(2025, 2, 28), (0, 28)),
        (date(2025, 6, 30), date(2026, 11, 30), (17, 0)),
    ],
)
def test_meses_y_dias(desde, hasta, esperado):
    assert meses_y_dias(desde, hasta) == esperado


def test_sumar_meses_recorta_el_dia():
    assert sumar_meses_a_fecha(date(2024, 1, 31), 1) == date(2024, 2, 29)
    assert sumar_meses_a_fecha(date(2025, 1, 31), 1) == date(2025, 2, 28)


# --- Intereses, contra la calculadora oficial ----------------------------------------------------


@pytest.mark.parametrize(
    ("tasa", "desde", "hasta", "monto", "oficial"),
    [
        (RESARCITORIO, date(2025, 1, 31), date(2025, 3, 1), "100000.00", "6909.33"),
        (RESARCITORIO, date(2024, 7, 31), date(2024, 9, 30), "100000.00", "12820.00"),
        (RESARCITORIO, date(2019, 3, 15), date(2019, 9, 20), "250000.00", "66127.50"),
        (RESARCITORIO, date(1991, 4, 1), date(1991, 12, 31), "1000.00", "498.67"),
        (RESARCITORIO, date(2023, 11, 30), date(2026, 12, 31), "500000.00", "964901.66"),
        (RESARCITORIO, date(2024, 1, 31), date(2024, 2, 29), "10000.00", "1476.10"),
        (RESARCITORIO, date(2025, 9, 30), date(2025, 11, 30), "1000.00", "55.00"),
        (PUNITORIO, date(2022, 6, 30), date(2026, 11, 30), "123456.78", "430203.66"),
        (PUNITORIO, date(2025, 1, 31), date(2025, 3, 1), "100000.00", "7988.00"),
    ],
)
def test_reproduce_la_calculadora_de_arca(tasa, desde, hasta, monto, oficial):
    assert tasa.interes(Decimal(monto), desde, hasta) == Decimal(oficial)


def test_la_tasa_diaria_es_la_mensual_dividida_por_30():
    """Res. MH 598/2019 art. 7 y Res. ME 3/2024 art. 7: un día al 2,75 % mensual."""
    un_dia = RESARCITORIO.interes(Decimal("3000.00"), date(2025, 10, 1), date(2025, 10, 2))
    assert un_dia == Decimal("2.75")  # 3.000 × 2,75 % / 30


def test_cada_periodo_lleva_su_tasa():
    """Res. MH 598/2019 art. 8: del 31/01 al 01/03/2025, 28 días al 7,26 % y 1 día al 4 %."""
    tramos = RESARCITORIO.tramos(date(2025, 1, 31), date(2025, 3, 1))
    assert [(t.meses, t.dias, t.tasa) for t in tramos] == [
        (0, 28, Decimal("7.26")),
        (0, 1, Decimal("4.00")),
    ]
    assert RESARCITORIO.coeficiente(date(2025, 1, 31), date(2025, 3, 1)) == Decimal("1.069093")


def test_sin_dias_no_hay_interes():
    assert RESARCITORIO.interes(Decimal("1000.00"), date(2025, 5, 5), date(2025, 5, 5)) == 0
    assert RESARCITORIO.coeficiente(date(2025, 5, 5), date(2025, 5, 5)) == 1


def test_antes_del_regimen_actual_no_hay_tasa():
    with pytest.raises(SinDatos):
        RESARCITORIO.interes(Decimal("1000.00"), date(1991, 3, 31), date(1991, 6, 30))


def test_los_pagos_a_cuenta_devengan_con_la_misma_tasa():
    """Sin pagos, la imputación devenga la suma del interés de cada diferencia."""
    diferencias = [(date(2025, 1, 31), Decimal("1000.00")), (date(2025, 2, 28), Decimal("1000.00"))]
    final = date(2026, 11, 30)
    imputacion = imputar_pagos(diferencias, (), final, RESARCITORIO.interes)
    assert imputacion.intereses_devengados == sum(
        RESARCITORIO.interes(capital, vence, final) for vence, capital in diferencias
    )


# --- API ------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("ruta", "nombre", "esquema"),
    [
        ("/v1/intereses", "intereses-arca", "InteresesResultado"),
        ("/v1/liquidacion", "liquidacion-arca", "LiquidacionResultado"),
    ],
)
def test_reproduce_los_ejemplos_dorados(cliente, ruta, nombre, esquema):
    respuesta = cliente.post(ruta, json=ejemplo(f"{nombre}.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(f"{nombre}.resultado.json")
    assert errores_contra(esquema, respuesta.json()) == []


def test_el_ejemplo_de_la_liquidacion_es_coherente():
    """Cada mes: interés de ARCA desde el último día del mes; total = capital + intereses."""
    resultado = ejemplo("liquidacion-arca.resultado.json")
    for mes in resultado["meses"]:
        anio, numero = map(int, mes["periodo"].split("-"))
        vence = date(anio, numero, calendar.monthrange(anio, numero)[1])
        interes = RESARCITORIO.interes(Decimal(mes["diferencia"]), vence, date(2026, 11, 30))
        assert Decimal(mes["interes"]) == interes
    totales = resultado["totales"]
    assert Decimal(totales["total"]) == Decimal(totales["capital"]) + Decimal(totales["intereses"])
    assert sin_criterios(resultado)["advertencias"][-1] == AVISO_ARCA


def test_calculadora_y_liquidacion_dan_lo_mismo_con_arca(cliente):
    liquidacion = cliente.post(
        "/v1/liquidacion", json=ejemplo("liquidacion-arca.solicitud.json")
    ).json()
    mes = liquidacion["meses"][1]  # 2025-02
    cuerpo = cliente.post(
        "/v1/intereses",
        json={
            "fecha_liquidacion": "2026-11-30",
            "tasa": "arca_resarcitorio",
            "importes": [{"fecha": "2025-02-28", "monto": mes["diferencia"]}],
        },
    ).json()
    assert cuerpo["importes"][0]["coeficiente"] == mes["coeficiente_interes"]
    assert cuerpo["importes"][0]["interes"] == mes["interes"]


def test_sin_la_tasa_la_liquidacion_no_cambia(cliente):
    solicitud = ejemplo("liquidacion-pagos.solicitud.json")
    con_pasiva = cliente.post("/v1/liquidacion", json=solicitud | {"tasa": "pasiva_bcra"}).json()
    assert con_pasiva == ejemplo("liquidacion-pagos.resultado.json")


def test_punitorio_en_la_calculadora(cliente):
    cuerpo = cliente.post(
        "/v1/intereses",
        json={
            "fecha_liquidacion": "2026-11-30",
            "tasa": "arca_punitorio",
            "importes": [{"fecha": "2022-06-30", "monto": "123456.78"}],
        },
    ).json()
    assert cuerpo["tasa"] == "arca_punitorio"
    assert cuerpo["importes"][0]["interes"] == "430203.66"
    assert cuerpo["trazabilidad"][0]["paso"] == "Tasa punitoria de ARCA a la liquidación"
    assert errores_contra("InteresesResultado", cuerpo) == []


@pytest.mark.parametrize("ruta", ["/v1/intereses", "/v1/liquidacion"])
def test_una_tasa_desconocida_es_422(cliente, ruta):
    solicitud = ejemplo(
        "intereses-arca.solicitud.json"
        if ruta == "/v1/intereses"
        else "liquidacion-arca.solicitud.json"
    )
    assert cliente.post(ruta, json=solicitud | {"tasa": "activa_bna"}).status_code == 422


def test_un_importe_anterior_a_1991_es_404(cliente):
    respuesta = cliente.post(
        "/v1/intereses",
        json={
            "fecha_liquidacion": "2026-11-30",
            "tasa": "arca_resarcitorio",
            "importes": [{"fecha": "1990-12-31", "monto": "1000.00"}],
        },
    )
    assert respuesta.status_code == 404
