"""Operaciones del contrato de T-112 (#321), pendientes de T-113 (#322).

Hasta T-113 responden 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1")


def _pendiente() -> None:
    raise SinDatos("El registro de criterios llega con T-113 (#322).")


pendientes.add_api_route(
    "/criterios", _pendiente, methods=["GET"], operation_id="listarCriterios", tags=["datos"]
)
