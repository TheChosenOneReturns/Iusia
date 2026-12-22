"""Operaciones del contrato de T-202 (#529), pendientes de T-203.

Hasta T-203 responden 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1", tags=["casos"])


def _pendiente() -> None:
    raise SinDatos("Los permisos por caso llegan con T-203 (#529).")


for metodo, ruta, operacion in (
    ("GET", "/casos/{caso_id}/accesos", "obtenerAccesos"),
    ("PUT", "/casos/{caso_id}/accesos/{usuario_id}", "darAcceso"),
    ("DELETE", "/casos/{caso_id}/accesos/{usuario_id}", "quitarAcceso"),
    ("POST", "/casos/{caso_id}/reserva", "reservarCaso"),
    ("DELETE", "/casos/{caso_id}/reserva", "abrirCaso"),
):
    pendientes.add_api_route(ruta, _pendiente, methods=[metodo], operation_id=operacion)
