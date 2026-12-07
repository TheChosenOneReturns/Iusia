"""Operación del contrato de T-70 (#223), pendiente de T-71 (#224).

Hasta T-71 responde 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1")


def _pendiente() -> None:
    raise SinDatos("El comparativo de escenarios llega con T-71 (#224).")


pendientes.add_api_route(
    "/comparativo", _pendiente, methods=["POST"], operation_id="compararEscenarios"
)
