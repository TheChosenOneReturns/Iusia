"""Adicional mensual que ordena la sentencia sobre la tasa pasiva (T-109 y T-110, issue #290).

El coeficiente de la tasa pasiva suma porcentaje × (meses + días / 30) / 100, desde la fecha de
cada importe (en la liquidación, el último día de cada mes) o desde la que fija la sentencia.
"""

from datetime import date
from decimal import Decimal

import pytest

from motor.criterios_interes import (
    AVISO_ADICIONAL,
    AdicionalDelTitulo,
    TasaPasivaBcra,
    TasaPasivaConAdicional,
)
from tests.contrato import ejemplo, errores_contra, sin_criterios

SENTENCIA = "Juzgado ficticio N.º 0, sentencia de prueba"
ADICIONAL = {"porcentaje_mensual": "1", "sentencia": SENTENCIA}


class _TablaFija:
    """Índice 200 hasta 2025 y 250 después: la pasiva da 1,25 entre esas fechas."""

    def indice(self, dia: date) -> Decimal:
        return Decimal(200) if dia.year < 2026 else Decimal(250)


def _con_adicional(porcentaje: str, desde: date | None = None) -> TasaPasivaConAdicional:
    return TasaPasivaConAdicional(
        TasaPasivaBcra(_TablaFija()),  # type: ignore[arg-type]
        AdicionalDelTitulo(Decimal(porcentaje), SENTENCIA, desde),
    )


def test_suma_el_porcentaje_por_mes_al_coeficiente_de_la_pasiva():
    tasa = _con_adicional("1")
    # Del 31/12/2025 al 31/03/2026: 3 meses, 1,25 + 0,03.
    assert tasa.coeficiente(date(2025, 12, 31), date(2026, 3, 31)) == Decimal("1.280000")
    assert tasa.interes(Decimal("1000.00"), date(2025, 12, 31), date(2026, 3, 31)) == Decimal(
        "280.00"
    )


def test_los_dias_van_en_proporcion():
    # Del 15/12/2025 al 30/01/2026: 1 mes y 15 días = 1,5 meses al 2 % = 0,03.
    assert _con_adicional("2").coeficiente(date(2025, 12, 15), date(2026, 1, 30)) == Decimal(
        "1.280000"
    )


def test_corre_desde_la_fecha_que_fija_la_sentencia():
    tasa = _con_adicional("1", desde=date(2026, 1, 31))
    # El importe es anterior: el adicional corre del 31/01 al 31/03/2026, 2 meses.
    assert tasa.coeficiente(date(2025, 12, 31), date(2026, 3, 31)) == Decimal("1.270000")
    # Si la fecha de la sentencia es posterior a la liquidación, no hay adicional.
    tardio = _con_adicional("1", desde=date(2026, 6, 1))
    assert tardio.coeficiente(date(2025, 12, 31), date(2026, 3, 31)) == Decimal("1.250000")


def test_reproduce_el_ejemplo_dorado(cliente):
    respuesta = cliente.post(
        "/v1/intereses", json=ejemplo("intereses-adicional-titulo.solicitud.json")
    )

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("intereses-adicional-titulo.resultado.json")
    assert errores_contra("InteresesResultado", respuesta.json()) == []


def test_el_ejemplo_suma_el_adicional_a_la_pasiva(cliente):
    """Mismos importes sin el adicional: cada coeficiente difiere en 1 % × (meses + días / 30)."""
    con = ejemplo("intereses-adicional-titulo.resultado.json")
    solicitud = ejemplo("intereses-adicional-titulo.solicitud.json")
    del solicitud["adicional_titulo"]
    sin = cliente.post("/v1/intereses", json=solicitud).json()
    meses = [Decimal(22) + Decimal(29) / 30, Decimal(17), Decimal("10.5")]
    for a, b, m in zip(sin["importes"], con["importes"], meses, strict=True):
        diferencia = Decimal(b["coeficiente"]) - Decimal(a["coeficiente"])
        assert abs(diferencia - m / 100) <= Decimal("0.000001")
    pasos = [p["paso"] for p in con["trazabilidad"]]
    assert pasos[1] == "Adicional que ordena la sentencia"
    assert con["trazabilidad"][1]["norma"] == solicitud_sentencia()
    assert sin_criterios(con)["advertencias"][-1] == AVISO_ADICIONAL.format(
        sentencia=solicitud_sentencia()
    )


def solicitud_sentencia() -> str:
    return ejemplo("intereses-adicional-titulo.solicitud.json")["adicional_titulo"]["sentencia"]


def test_la_liquidacion_suma_el_adicional_desde_el_fin_de_cada_mes(cliente):
    solicitud = ejemplo("liquidacion.solicitud.json")
    sin = cliente.post("/v1/liquidacion", json=solicitud).json()
    con = cliente.post("/v1/liquidacion", json=solicitud | {"adicional_titulo": ADICIONAL}).json()

    mes_sin, mes_con = sin["meses"][0], con["meses"][0]
    assert mes_sin["periodo"] == "2026-09"
    # Del 30/09 al 30/11/2026: 2 meses al 1 %.
    assert Decimal(mes_con["coeficiente_interes"]) == Decimal(mes_sin["coeficiente_interes"]) + (
        Decimal("0.02")
    )
    assert con["totales"]["capital"] == sin["totales"]["capital"]
    pasos = [p["paso"] for p in con["trazabilidad"]]
    assert pasos.index("Adicional que ordena la sentencia") == pasos.index("Capital") - 1
    assert "el último día de cada mes" in con["trazabilidad"][pasos.index("Capital") - 1]["formula"]
    assert errores_contra("LiquidacionResultado", con) == []


def test_sin_el_campo_nada_cambia(cliente):
    solicitud = ejemplo("liquidacion-pagos.solicitud.json")
    assert cliente.post("/v1/liquidacion", json=solicitud).json() == ejemplo(
        "liquidacion-pagos.resultado.json"
    )


@pytest.mark.parametrize("ruta", ["/v1/intereses", "/v1/liquidacion"])
def test_con_una_tasa_de_arca_es_422(cliente, ruta):
    nombre = "intereses-arca" if ruta == "/v1/intereses" else "liquidacion-arca"
    solicitud = ejemplo(f"{nombre}.solicitud.json") | {"adicional_titulo": ADICIONAL}
    respuesta = cliente.post(ruta, json=solicitud)
    assert respuesta.status_code == 422
    assert errores_contra("Error", respuesta.json()) == []


@pytest.mark.parametrize(
    "adicional",
    [
        {"porcentaje_mensual": "0", "sentencia": SENTENCIA},
        {"porcentaje_mensual": "10.5", "sentencia": SENTENCIA},
        {"porcentaje_mensual": "1", "sentencia": "   "},
        {"porcentaje_mensual": "1"},
        {"porcentaje_mensual": "1,5", "sentencia": SENTENCIA},
    ],
)
def test_un_adicional_invalido_es_422(cliente, adicional):
    solicitud = ejemplo("intereses.solicitud.json") | {"adicional_titulo": adicional}
    assert cliente.post("/v1/intereses", json=solicitud).status_code == 422
