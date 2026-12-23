"""Operación del contrato de T-234 (#575), pendiente de T-235.

Hasta T-235 responde 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter, Depends

from api.sesion import exigir_cuenta
from tablas import SinDatos

pendientes = APIRouter(prefix="/v1", tags=["calculos"], dependencies=[Depends(exigir_cuenta)])


@pendientes.post("/conversion-moneda", operation_id="convertirMoneda")
def convertir_moneda() -> None:
    raise SinDatos("La conversión de monedas anteriores llega con T-235 (#575).")
