"""Lo cobrado mes por mes desde los recibos (T-240 y T-241, guía del backend B-19)."""

from decimal import ROUND_HALF_UP, Decimal

import pytest

from tests.contrato import ejemplo, errores_contra

UN_RECIBO = "haberes-cobrados"
PARA_REVISAR = "haberes-cobrados-para-revisar"


@pytest.mark.parametrize("nombre", [UN_RECIBO, PARA_REVISAR])
def test_los_ejemplos_cumplen_el_contrato(nombre):
    pedido, resultado = ejemplo(f"{nombre}.solicitud.json"), ejemplo(f"{nombre}.resultado.json")
    assert errores_contra("HaberesCobradosSolicitud", pedido) == []
    assert errores_contra("HaberesCobradosResultado", resultado) == []
    periodos = [m["periodo"] for m in resultado["meses"]]
    assert (periodos[0], periodos[-1]) == (pedido["desde"], pedido["hasta"])
    assert periodos == sorted(set(periodos))
    # Un mes trae su haber o dice por qué no.
    assert all(("haber" in m) != ("motivo" in m) for m in resultado["meses"])


def test_cada_mes_del_ejemplo_es_el_anterior_con_la_movilidad():
    """Leído para adelante, lo que se armó para atrás desde noviembre 2026 vuelve al recibo."""
    meses = ejemplo(f"{UN_RECIBO}.resultado.json")["meses"]
    for antes, mes in zip(meses, meses[1:], strict=False):
        esperado = Decimal(antes["haber"]) * (1 + Decimal(mes["movilidad"]) / 100)
        assert Decimal(mes["haber"]) == esperado.quantize(Decimal("0.01"), ROUND_HALF_UP)
    recibo = ejemplo("recibo.resultado.json")["cobrado"]
    assert {"periodo": "2026-11", "haber": recibo["monto"], "origen": "recibo"}.items() <= next(
        m for m in meses if m["periodo"] == recibo["periodo"]
    ).items()
