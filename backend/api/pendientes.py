"""Operaciones del contrato de T-208 (#537), pendientes de T-209.

Hasta T-209 responden 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend. Las señales
de cada caso llegan vacías y toda tarea es de tipo `tarea`.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1", tags=["entregas"])


def _pendiente() -> None:
    raise SinDatos("Las entregas llegan con T-209 (#537).")


for metodo, operacion in (("GET", "listarEntregas"), ("POST", "registrarEntrega")):
    pendientes.add_api_route(
        "/casos/{caso_id}/entregas", _pendiente, methods=[metodo], operation_id=operacion
    )
