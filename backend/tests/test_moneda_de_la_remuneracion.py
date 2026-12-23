"""La moneda de cada remuneración (T-237 y T-238, #579)."""

from decimal import Decimal

import pytest

from tests.contrato import ejemplo, errores_contra

SOLICITUD = "haber-inicial-monedas.solicitud.json"
RESULTADO = "haber-inicial-monedas.resultado.json"


def test_el_ejemplo_cumple_el_contrato():
    assert errores_contra("HaberInicialSolicitud", ejemplo(SOLICITUD)) == []
    assert errores_contra("HaberInicialResultado", ejemplo(RESULTADO)) == []


def test_el_detalle_del_ejemplo_se_puede_rehacer():
    """tomada_exacta × coeficiente da la actualizada: con el valor al centavo daría cero."""
    meses = ejemplo(RESULTADO)["detalle_promedio"]["meses"]
    assert [m["periodo"] for m in meses if "originales" not in m] == ["1992-03"]
    for mes in meses[:-1]:
        exacta = Decimal(mes["tomada_exacta"])
        original = sum(
            (Decimal(o["remuneracion"]) - Decimal(o.get("sac", 0)))
            / Decimal(o["unidades_por_peso"])
            for o in mes["originales"]
        )
        assert exacta == original, mes["periodo"]
        actualizada = exacta * Decimal(mes["coeficiente"])
        assert abs(actualizada - Decimal(mes["actualizada"])) <= Decimal("0.005"), mes["periodo"]


@pytest.mark.parametrize(("moneda", "valido"), [("australes", True), ("dolares", False)])
def test_la_moneda_es_una_del_contrato(moneda, valido):
    fila = {"periodo": "1988-05", "monto": "3500.00", "moneda": moneda}
    assert (errores_contra("Remuneracion", fila) == []) is valido
