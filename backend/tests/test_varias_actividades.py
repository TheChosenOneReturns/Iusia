"""Aeronavegantes, Antártida y casos con más de una actividad diferencial (T-139, T-140, #94).

Las reglas están en el esquema RegimenDiferencial del contrato. Los datos son ficticios.
"""

import pytest

from tests.contrato import ejemplo, errores_contra

EJEMPLOS = (
    "haber-inicial-aeronavegante",
    "haber-inicial-antartida",
    "haber-inicial-dos-diferenciales",
)


@pytest.mark.parametrize("nombre", EJEMPLOS)
def test_los_ejemplos_cumplen_el_contrato(nombre):
    assert errores_contra("HaberInicialSolicitud", ejemplo(f"{nombre}.solicitud.json")) == []
    assert errores_contra("HaberInicialResultado", ejemplo(f"{nombre}.resultado.json")) == []
