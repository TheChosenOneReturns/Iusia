"""Bonificación por zona austral en el retiro, la pensión y la liquidación (T-76 y T-77)."""

from decimal import ROUND_HALF_UP, Decimal

import pytest

from motor.zona_austral import AVISO_ZONA_AUSTRAL, AVISO_ZONA_RETIRO
from tests.contrato import ejemplo, errores_contra


def _d(texto: str) -> Decimal:
    return Decimal(texto)


def _c(valor: Decimal) -> Decimal:
    """Al centavo, como el motor."""
    return valor.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


# --- Ejemplos dorados ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("ruta", "nombre", "esquema"),
    [
        ("/v1/retiro-invalidez", "retiro-invalidez-zona-austral", "RetiroInvalidezResultado"),
        ("/v1/pension", "pension-zona-austral", "PensionResultado"),
        ("/v1/liquidacion", "liquidacion-zona-austral", "LiquidacionResultado"),
    ],
)
def test_reproduce_el_ejemplo_dorado(cliente, ruta, nombre, esquema):
    respuesta = cliente.post(ruta, json=ejemplo(f"{nombre}.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(f"{nombre}.resultado.json")
    assert errores_contra(esquema, respuesta.json()) == []


# --- Retiro por invalidez -----------------------------------------------------------------------


def test_retiro_suma_la_bonificacion_al_total_sin_cambiar_el_haber(cliente):
    solicitud = ejemplo("retiro-invalidez.solicitud.json")
    sin_zona = cliente.post("/v1/retiro-invalidez", json=solicitud).json()
    con_zona = cliente.post(
        "/v1/retiro-invalidez", json=solicitud | {"zona_austral": "tierra_del_fuego"}
    ).json()

    zona = con_zona["bonificacion_zona_austral"]
    assert con_zona["haber_inicial"] == sin_zona["haber_inicial"]
    assert zona["coeficiente"] == "1.40"
    assert _d(zona["monto"]) == _c(_d(sin_zona["haber_inicial"]) * _d("0.40"))
    assert _d(con_zona["total_mensual"]) == _d(sin_zona["total_mensual"]) + _d(zona["monto"])
    assert AVISO_ZONA_AUSTRAL in con_zona["advertencias"]
    assert AVISO_ZONA_RETIRO in con_zona["advertencias"]
    assert "bonificacion_zona_austral" not in sin_zona


def test_retiro_con_suplemento_bonifica_el_haber_mas_el_suplemento(cliente):
    """Res. SSS 25-E/2017 anexo punto 5: el 82 % del SMVM se incrementa antes en la zona."""
    solicitud = ejemplo("retiro-invalidez.solicitud.json")
    solicitud = {k: v for k, v in solicitud.items() if k != "remuneraciones"}
    # Abril 2024: el 82 % del SMVM ($ 181.262,64) superaba al haber mínimo ($ 171.283,31).
    solicitud |= {
        "periodo_alta": "2024-04",
        "fecha_invalidez": "2024-03-31",
        "ingreso_base": "100000.00",
        "zona_austral": "neuquen",
    }

    cuerpo = cliente.post("/v1/retiro-invalidez", json=solicitud).json()

    suplemento = _d(cuerpo["suplemento_smvm"]["monto"])
    zona = cuerpo["bonificacion_zona_austral"]
    assert suplemento > 0
    assert _d(zona["base"]) == _d(cuerpo["haber_inicial"]) + suplemento
    assert "Res. SSS 25-E/2017" in zona["norma"]


# --- Pensión ------------------------------------------------------------------------------------


def test_pension_sin_zona_no_cambia(cliente):
    assert cliente.post("/v1/pension", json=ejemplo("pension.solicitud.json")).json() == ejemplo(
        "pension.resultado.json"
    )


# --- Liquidación --------------------------------------------------------------------------------


def _liquidacion(**cambios) -> dict:
    solicitud = ejemplo("liquidacion-zona-austral.solicitud.json")
    return solicitud | cambios


def test_liquidacion_con_zona_suma_la_bonificacion_al_capital(cliente):
    solicitud = _liquidacion()
    sin_zona = {k: v for k, v in solicitud.items() if k != "zona_austral"}

    con = cliente.post("/v1/liquidacion", json=solicitud).json()
    sin = cliente.post("/v1/liquidacion", json=sin_zona).json()

    assert _d(con["totales"]["capital"]) == _d(sin["totales"]["capital"]) + _d(
        con["totales"]["bonificacion_zona_austral"]
    )
    assert "bonificacion_zona_austral" not in sin["totales"]
    assert all("bonificacion_zona_austral" not in m for m in sin["meses"])


def test_liquidacion_bonifica_despues_del_suplemento_y_antes_de_los_subsidios(cliente):
    solicitud = _liquidacion(fallo_abarca_subsidios=True)
    solicitud["cobrado"] = [dict(c) for c in solicitud["cobrado"]]
    solicitud["cobrado"][1] |= {"suplemento": "10000.00", "subsidios": "5000.00"}

    mes = cliente.post("/v1/liquidacion", json=solicitud).json()["meses"][1]

    ordinaria = _d(mes["haber_reajustado"]) - _d(mes["haber_cobrado"])
    neta = ordinaria - _d(mes["descuento_suplemento"])
    bonificacion = _c(neta * _d("0.40"))
    assert _d(mes["bonificacion_zona_austral"]) == bonificacion
    assert _d(mes["diferencia"]) == neta + bonificacion - _d(mes["descuento_subsidios"])


def test_liquidacion_usa_el_coeficiente_de_cada_mes(cliente):
    """1,20 hasta septiembre 2008 y 1,40 desde octubre (Decreto 1472/2008 art. 15)."""
    cuerpo = cliente.post(
        "/v1/liquidacion",
        json={
            "periodo_alta": "2008-08",
            "fecha_reclamo": "2008-09-15",
            "fecha_liquidacion": "2010-01-31",
            "haber_inicial_judicial": "2000.00",
            "cobrado": [
                {"periodo": p, "monto": "1500.00"} for p in ("2008-08", "2008-09", "2008-10")
            ],
            "incluir_aguinaldo": False,
            "tope_declarado_inconstitucional": True,
            "zona_austral": "santa_cruz",
        },
    ).json()

    for mes in cuerpo["meses"]:
        ordinaria = _d(mes["haber_reajustado"]) - _d(mes["haber_cobrado"])
        adicional = _d("0.40") if mes["periodo"] >= "2008-10" else _d("0.20")
        assert _d(mes["bonificacion_zona_austral"]) == _c(ordinaria * adicional)
    paso = next(p for p in cuerpo["trazabilidad"] if p["paso"] == "Bonificación por zona austral")
    assert "0,20 de agosto 2008 a septiembre 2008" in paso["formula"]
    assert "0,40 de octubre 2008" in paso["formula"]


def test_liquidacion_sin_bonificacion_antes_de_que_la_zona_la_tuviera(cliente):
    """La Pampa la tiene desde diciembre 2004 (Ley 25.955): antes, bonificación cero."""
    cuerpo = cliente.post(
        "/v1/liquidacion",
        json={
            "periodo_alta": "2004-10",
            "fecha_reclamo": "2004-11-15",
            "fecha_liquidacion": "2006-01-31",
            "haber_inicial_judicial": "1000.00",
            "cobrado": [
                {"periodo": "2004-10", "monto": "800.00"},
                {"periodo": "2004-11", "monto": "800.00"},
                {"periodo": "2004-12", "monto": "800.00"},
            ],
            "incluir_aguinaldo": False,
            "zona_austral": "la_pampa",
        },
    ).json()

    bonificaciones = {m["periodo"]: m["bonificacion_zona_austral"] for m in cuerpo["meses"]}
    assert bonificaciones["2004-10"] == "0.00"
    assert bonificaciones["2004-11"] == "0.00"
    assert _d(bonificaciones["2004-12"]) > 0


def test_liquidacion_con_aporte_lo_calcula_sobre_el_haber_bonificado(cliente):
    """Criterio: el aporte del ex autónomo es el 6 % de la diferencia, con la bonificación."""
    cuerpo = cliente.post("/v1/liquidacion", json=_liquidacion(aporte_inssjp="ex_autonomo")).json()

    for mes in cuerpo["meses"]:
        assert _d(mes["aporte_inssjp"]) == _c(_d(mes["diferencia"]) * _d("0.06"))


def test_una_zona_fuera_del_contrato_es_422_en_las_tres_rutas(cliente):
    retiro = ejemplo("retiro-invalidez.solicitud.json") | {"zona_austral": "mendoza"}
    pension = ejemplo("pension.solicitud.json")
    pension["beneficiarios"] = [dict(b) for b in pension["beneficiarios"]]
    pension["beneficiarios"][0]["zona_austral"] = "mendoza"
    liquidacion = _liquidacion(zona_austral="mendoza")

    assert cliente.post("/v1/retiro-invalidez", json=retiro).status_code == 422
    assert cliente.post("/v1/pension", json=pension).status_code == 422
    assert cliente.post("/v1/liquidacion", json=liquidacion).status_code == 422
