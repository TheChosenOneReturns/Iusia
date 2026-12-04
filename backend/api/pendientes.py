"""Operación del contrato de T-48 (#94), pendiente de T-49.

Hasta T-49 responde 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1")


def _pendiente() -> None:
    raise SinDatos("El catálogo de regímenes diferenciales llega con T-49 (#94).")


pendientes.add_api_route(
    "/regimenes-diferenciales",
    _pendiente,
    methods=["GET"],
    operation_id="listarRegimenesDiferenciales",
)
