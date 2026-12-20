"""T-163: sin los requisitos de un régimen especial, la vía del régimen general."""

from decimal import Decimal

from tests.contrato import ejemplo, errores_contra

DORADO = "haber-inicial-docente-general"


def test_el_ejemplo_cumple_el_contrato_y_su_cuenta_cierra():
    assert errores_contra("HaberInicialSolicitud", ejemplo(f"{DORADO}.solicitud.json")) == []
    resultado = ejemplo(f"{DORADO}.resultado.json")
    assert errores_contra("HaberInicialResultado", resultado) == []

    general = resultado["alternativas"][0]
    anios, promedio = resultado["anios_computados"]["total"], Decimal(1_300_000)
    assert not all(r["cumple"] for r in resultado["requisitos"])
    assert general["regimen"] == "general" and general["disponible"]
    # PBU + 1,5 % del promedio por cada año de PC y de PAP, sin el suplemento docente.
    assert (
        Decimal(general["haber"])
        == Decimal(resultado["componentes"]["pbu"]) + anios * promedio * 3 / 200
    )
