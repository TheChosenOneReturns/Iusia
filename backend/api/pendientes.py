"""Operación del contrato de T-148 (#433), pendiente de T-149.

Hasta T-149 responde 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1")


@pendientes.post("/recibo", tags=["calculos"], operation_id="leerRecibo")
def recibo() -> None:
    raise SinDatos("La lectura de recibos llega con T-149 (#433).")
