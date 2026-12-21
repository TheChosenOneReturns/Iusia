"""El contrato de T-184: el docente que compensa con la edad y el aviso de los 12 meses."""

from decimal import Decimal

from tests.contrato import ejemplo, errores_contra

DORADO = "haber-inicial-docente-compensacion"


def test_el_ejemplo_cumple_el_esquema():
    assert errores_contra("HaberInicialSolicitud", ejemplo(f"{DORADO}.solicitud.json")) == []
    assert errores_contra("HaberInicialResultado", ejemplo(f"{DORADO}.resultado.json")) == []


def test_la_edad_compensa_el_anio_que_falta():
    resultado = ejemplo(f"{DORADO}.resultado.json")
    paso = next(
        p for p in resultado["trazabilidad"] if p["paso"] == "Compensación por exceso de edad"
    )

    assert paso["valor"] == "1"
    assert all(r["cumple"] for r in resultado["requisitos"])


def test_el_haber_sigue_el_cargo_al_cese_y_avisa_la_otra_base():
    solicitud = ejemplo(f"{DORADO}.solicitud.json")
    resultado = ejemplo(f"{DORADO}.resultado.json")
    al_cese = Decimal(solicitud["regimen_especial"]["cargos"][-1]["remuneracion"])

    assert Decimal(resultado["haber_inicial"]) == al_cese * Decimal("0.82")
    assert any("PREV-11-51 de ANSES toma" in a for a in resultado["advertencias"])
