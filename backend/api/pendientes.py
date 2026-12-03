"""Operación del contrato de T-39 (#153), pendiente de T-40 (#154).

Hasta T-40 responde 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1")


def _pendiente() -> None:
    raise SinDatos("El planificador de moratoria llega con T-40 (#154).")


pendientes.add_api_route(
    "/moratoria", _pendiente, methods=["POST"], operation_id="planificarMoratoria"
)
