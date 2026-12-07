"""Operaciones del contrato de T-79 (#242), pendientes de T-80 (#243).

Hasta T-80 responden 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1")


def _pendiente() -> None:
    raise SinDatos("Las calculadoras de intereses y actualización llegan con T-80 (#243).")


pendientes.add_api_route(
    "/intereses", _pendiente, methods=["POST"], operation_id="calcularIntereses"
)
pendientes.add_api_route(
    "/actualizacion", _pendiente, methods=["POST"], operation_id="actualizarImportes"
)
