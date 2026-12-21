"""El contrato de T-190: los ejemplos de la conciliación cumplen el esquema y cierran."""

from decimal import Decimal

import pytest

from tests.contrato import contrato, ejemplo, errores_contra

EJEMPLOS = ("conciliacion", "conciliacion-simulado")


@pytest.mark.parametrize("nombre", EJEMPLOS)
def test_los_ejemplos_cumplen_el_esquema(nombre):
    solicitud, resultado = (ejemplo(f"{nombre}.{x}.json") for x in ("solicitud", "resultado"))

    assert errores_contra("ConciliacionSolicitud", solicitud) == []
    assert errores_contra("ConciliacionResultado", resultado) == []


@pytest.mark.parametrize("nombre", EJEMPLOS)
def test_las_causas_suman_la_diferencia(nombre):
    explicacion = ejemplo(f"{nombre}.resultado.json")["explicacion"]
    importes = [Decimal(c["importe"]) for c in explicacion["causas"]]

    assert sum(importes) + Decimal(explicacion["sin_explicar"]) == Decimal(
        explicacion["diferencia"]
    )


def test_el_resumen_cuenta_los_meses():
    resultado = ejemplo("conciliacion.resultado.json")

    assert sum(resultado["resumen_meses"].values()) == len(resultado["meses"]) == 36


def test_todos_los_datos_del_documento_son_opcionales():
    assert "required" not in contrato()["components"]["schemas"]["DetalleBeneficio"]
