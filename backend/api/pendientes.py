"""Operación del contrato de T-97 (#283), pendiente de T-98 (#284).

Hasta T-98 responde 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1")


def _pendiente() -> None:
    raise SinDatos("La comparación de fechas de cese llega con T-98 (#284).")


pendientes.add_api_route(
    "/haber-inicial/fechas-de-cese",
    _pendiente,
    methods=["POST"],
    operation_id="compararFechasDeCese",
)
