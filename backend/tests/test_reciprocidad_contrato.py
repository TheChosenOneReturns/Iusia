"""El contrato de T-172: los ejemplos con otra caja cumplen el esquema y su aritmética cierra."""

from decimal import ROUND_HALF_UP, Decimal

import pytest

from tests.contrato import contrato, ejemplo, errores_contra


def _leer(nombre: str) -> tuple[dict, dict]:
    base = f"haber-inicial-{nombre}"
    return ejemplo(f"{base}.solicitud.json"), ejemplo(f"{base}.resultado.json")


@pytest.mark.parametrize("nombre", ["caja-provincial", "caja-profesional"])
def test_los_ejemplos_cumplen_el_esquema(nombre):
    solicitud, resultado = _leer(nombre)

    assert errores_contra("HaberInicialSolicitud", solicitud) == []
    assert errores_contra("HaberInicialResultado", resultado) == []


def test_la_parte_de_anses_es_el_haber_teorico_en_proporcion():
    """(PBU + 1,5 % × 32 años × promedio) × 240 / 384 meses, al centavo."""
    solicitud, resultado = _leer("caja-profesional")
    prorrata = resultado["reciprocidad"]["prorrata"]
    _, completo = _leer("caja-provincial")  # Los mismos años, todos como propios.
    parte = Decimal(completo["haber_inicial"]) * prorrata["meses_anses"] / prorrata["meses_total"]

    assert Decimal(resultado["haber_inicial"]) == parte.quantize(Decimal("0.01"), ROUND_HALF_UP)
    assert solicitud["promedio_actualizado"] == "1300000.00"


def test_la_caja_de_un_servicio_es_opcional():
    servicio = contrato()["components"]["schemas"]["Servicio"]

    assert {"caja", "caja_nombre"} <= servicio["properties"].keys()
    assert not {"caja", "caja_nombre"} & set(servicio["required"])
