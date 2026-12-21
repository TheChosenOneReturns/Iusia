"""El contrato de T-187: el reclamo por dos regímenes especiales simultáneos en el encuadre."""

from decimal import Decimal

from tests.contrato import contrato, ejemplo, errores_contra

DORADO = "encuadre-dos-regimenes"


def test_el_ejemplo_cumple_el_esquema():
    assert errores_contra("EncuadreSolicitud", ejemplo(f"{DORADO}.solicitud.json")) == []
    assert errores_contra("EncuadreResultado", ejemplo(f"{DORADO}.resultado.json")) == []


def test_la_aritmetica_del_ejemplo():
    resultado = ejemplo(f"{DORADO}.resultado.json")
    reclamo = resultado["integracion"]
    haberes = [Decimal(r["haber_regimen"]) for r in reclamo["regimenes"]]
    mejor = next(v for v in resultado["vias"] if v["codigo"] == resultado["mayor_haber"])

    assert Decimal(reclamo["suma"]) == sum(haberes)
    assert Decimal(reclamo["haber"]) == sum(haberes) - Decimal(reclamo["deduccion"])
    assert Decimal(reclamo["diferencia"]) == Decimal(reclamo["haber"]) - Decimal(mejor["haber"])


def test_es_opcional_y_siempre_dice_que_hay_en_contra():
    esquemas = contrato()["components"]["schemas"]

    assert "integracion" not in esquemas["EncuadreResultado"]["required"]
    assert {"a_favor", "en_contra"} <= set(esquemas["IntegracionDeRegimenes"]["required"])
