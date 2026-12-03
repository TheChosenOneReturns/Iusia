"""SAC informado aparte en las remuneraciones (T-38, contrato T-37)."""

import copy
from decimal import Decimal

import pytest

from tests.contrato import ejemplo, errores_contra

SAC = Decimal("60000.00")


def _con_sac(solicitud: dict, indice: int, sac: Decimal = SAC) -> dict:
    """La misma solicitud, con el SAC sumado al monto de una remuneración e informado en `sac`."""
    otra = copy.deepcopy(solicitud)
    fila = otra["remuneraciones"][indice]
    fila["monto"] = str(Decimal(fila["monto"]) + sac)
    fila["sac"] = str(sac)
    return otra


def _paso(resultado: dict, nombre: str) -> dict:
    return next(p for p in resultado["trazabilidad"] if p["paso"] == nombre)


def test_retiro_con_sac_da_lo_mismo_que_sin_sac(cliente):
    solicitud = ejemplo("retiro-invalidez.solicitud.json")
    base = cliente.post("/v1/retiro-invalidez", json=solicitud).json()

    respuesta = cliente.post("/v1/retiro-invalidez", json=_con_sac(solicitud, -1))

    assert respuesta.status_code == 200
    resultado = respuesta.json()
    assert errores_contra("RetiroInvalidezResultado", resultado) == []
    assert resultado["ingreso_base"] == base["ingreso_base"]
    assert resultado["haber_inicial"] == base["haber_inicial"]
    paso = next(
        p for p in resultado["trazabilidad"] if "Promedio" in p["paso"] or "Ingreso" in p["paso"]
    )
    assert "sin el SAC informado en 1 mes" in paso["formula"]


def test_haber_inicial_con_sac_da_lo_mismo_que_sin_sac(cliente):
    from tests.test_api_contrato import caso_cese_2015

    solicitud = caso_cese_2015("oficial")
    base = cliente.post("/v1/haber-inicial", json=solicitud).json()
    indices = [
        i for i, r in enumerate(solicitud["remuneraciones"]) if r["periodo"][5:] in ("06", "12")
    ]

    con_sac = solicitud
    for indice in indices:
        con_sac = _con_sac(con_sac, indice, Decimal("1000.00"))
    respuesta = cliente.post("/v1/haber-inicial", json=con_sac)

    assert respuesta.status_code == 200
    resultado = respuesta.json()
    assert resultado["haber_inicial"] == base["haber_inicial"]
    paso = _paso(resultado, "Promedio de remuneraciones actualizado")
    assert f"sin el SAC informado en {len(indices)} meses" in paso["formula"]
    assert "SAC" not in _paso(base, "Promedio de remuneraciones actualizado")["formula"]


@pytest.mark.parametrize(
    "cambio",
    [
        {"sac": "999999999.00"},  # supera el monto
        {"sac": "-1.00"},
        {"sac": "10.00", "tipo": "autonomo"},
        {"sac": "10.0"},  # no es un Monto
    ],
)
def test_sac_invalido(cliente, cambio):
    solicitud = ejemplo("retiro-invalidez.solicitud.json")
    solicitud["remuneraciones"][0] |= cambio

    respuesta = cliente.post("/v1/retiro-invalidez", json=solicitud)

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"
