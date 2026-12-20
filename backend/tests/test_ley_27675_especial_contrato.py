"""El contrato de T-178: la jubilación de la Ley 27.675 con un régimen especial."""

from decimal import Decimal

from tests.contrato import contrato, ejemplo, errores_contra

DORADO = "haber-inicial-ley-27675-docente"


def test_el_ejemplo_cumple_el_esquema():
    assert errores_contra("HaberInicialSolicitud", ejemplo(f"{DORADO}.solicitud.json")) == []
    assert errores_contra("HaberInicialResultado", ejemplo(f"{DORADO}.resultado.json")) == []


def test_suma_el_suplemento_hasta_el_82_por_ciento_del_cargo():
    solicitud = ejemplo(f"{DORADO}.solicitud.json")
    resultado = ejemplo(f"{DORADO}.resultado.json")
    especial = resultado["regimen_especial"]

    cargo = Decimal(solicitud["regimen_especial"]["remuneracion_cargo"])
    assert Decimal(resultado["haber_inicial"]) == cargo * Decimal("0.82")
    assert Decimal(especial["haber_general"]) + Decimal(especial["suplemento"]) == Decimal(
        resultado["haber_inicial"]
    )


def test_los_requisitos_son_los_de_la_ley_y_los_del_regimen_sin_la_edad():
    resultado = ejemplo(f"{DORADO}.resultado.json")
    nombres = [r["requisito"] for r in resultado["requisitos"]]

    assert nombres == [
        "Edad",
        "Servicios con aportes",
        "Antigüedad del diagnóstico",
        "Servicios docentes",
    ]
    assert "Ley 27.675" in resultado["requisitos"][0]["detalle"]
    assert [c["id"] for c in resultado["criterios"]] == ["LEY_27675_CON_SUPLEMENTO_ESPECIAL"]


def test_la_alternativa_sin_regimen_es_del_mismo_regimen():
    esquema = contrato()["components"]["schemas"]["AlternativaPrestacion"]["properties"]["regimen"]
    assert "Sin el campo, la alternativa es del mismo régimen" in esquema["description"]
