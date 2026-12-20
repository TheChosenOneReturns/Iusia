"""El contrato de T-175: los ejemplos con otra caja en el retiro y la pensión."""

from decimal import ROUND_HALF_UP, Decimal

from tests.contrato import contrato, ejemplo, errores_contra

RETIRO = "retiro-invalidez-caja-profesional"
PENSION = "pension-jubilado-en-proporcion"


def test_los_ejemplos_cumplen_el_esquema():
    assert errores_contra("RetiroInvalidezSolicitud", ejemplo(f"{RETIRO}.solicitud.json")) == []
    assert errores_contra("RetiroInvalidezResultado", ejemplo(f"{RETIRO}.resultado.json")) == []
    assert errores_contra("PensionSolicitud", ejemplo(f"{PENSION}.solicitud.json")) == []
    assert errores_contra("PensionResultado", ejemplo(f"{PENSION}.resultado.json")) == []


def test_el_retiro_es_la_referencia_en_proporcion():
    """El 70 % del mismo ingreso base que el ejemplo sin otra caja, por 240 / 384 meses."""
    completo = ejemplo("retiro-invalidez.resultado.json")
    parte = ejemplo(f"{RETIRO}.resultado.json")
    esperado = Decimal(completo["haber_sin_topes"]) * 240 / 384

    assert Decimal(parte["haber_inicial"]) == esperado.quantize(Decimal("0.01"), ROUND_HALF_UP)
    assert parte["reciprocidad"]["prorrata"]["porcentaje"] == "62.50"


def test_la_pension_del_jubilado_no_sube_al_minimo():
    parte = ejemplo(f"{PENSION}.resultado.json")

    assert Decimal(parte["total_pensiones"]) < Decimal(parte["haber_minimo"])
    assert parte["parte_de_anses"] == "62.50"


def test_los_campos_nuevos_son_opcionales():
    esquemas = contrato()["components"]["schemas"]
    for esquema, campos in (
        ("RetiroInvalidezSolicitud", {"meses_anses", "otras_cajas"}),
        ("CausantePension", {"meses_anses", "otras_cajas", "porcentaje_anses"}),
    ):
        assert campos <= esquemas[esquema]["properties"].keys()
        assert not campos & set(esquemas[esquema].get("required", []))
