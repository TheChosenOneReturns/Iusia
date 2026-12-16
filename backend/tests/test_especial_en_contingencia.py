"""Retiro por invalidez y pensión en los regímenes especiales (T-136, T-137).

Las reglas están en el esquema RegimenEspecialContingencia del contrato. Los datos son ficticios.
"""

import pytest

from tests.contrato import ejemplo, errores_contra

RETIROS = ("retiro-invalidez-docente", "retiro-invalidez-magistrado")
PENSIONES = ("pension-docente", "pension-magistrado")


@pytest.mark.parametrize("nombre", [*RETIROS, *PENSIONES])
def test_los_ejemplos_cumplen_el_contrato(nombre):
    esquema = "RetiroInvalidez" if nombre in RETIROS else "Pension"

    assert errores_contra(f"{esquema}Solicitud", ejemplo(f"{nombre}.solicitud.json")) == []
    assert errores_contra(f"{esquema}Resultado", ejemplo(f"{nombre}.resultado.json")) == []
