"""El contrato de T-181: el magistrado sin los años en el cargo, a prorrata tempore."""

from decimal import ROUND_HALF_UP, Decimal

from tests.contrato import contrato, ejemplo, errores_contra

DORADO = "haber-inicial-magistrado-prorrata"


def test_el_ejemplo_cumple_el_esquema():
    assert errores_contra("HaberInicialSolicitud", ejemplo(f"{DORADO}.solicitud.json")) == []
    assert errores_contra("HaberInicialResultado", ejemplo(f"{DORADO}.resultado.json")) == []


def test_el_suplemento_es_el_pleno_por_6_de_36_anios():
    resultado = ejemplo(f"{DORADO}.resultado.json")
    especial = resultado["regimen_especial"]
    prorrata = especial["prorrata_tempore"]
    pleno = Decimal(especial["haber_regimen"]) - Decimal(especial["haber_general"])
    parte = (pleno * 6 / 36).quantize(Decimal("0.01"), ROUND_HALF_UP)

    assert Decimal(prorrata["suplemento_pleno"]) == pleno
    assert Decimal(especial["suplemento"]) == parte
    assert Decimal(resultado["haber_inicial"]) == Decimal(especial["haber_general"]) + parte


def test_la_prorrata_es_opcional_y_tiene_su_metodo():
    esquema = contrato()["components"]["schemas"]["RegimenEspecialResultado"]

    assert "prorrata_tempore" in esquema["properties"]["metodo"]["enum"]
    assert "prorrata_tempore" not in esquema["required"]
