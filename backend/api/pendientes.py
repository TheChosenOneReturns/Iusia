"""Operaciones del contrato de T-199 (#525), pendientes de T-200.

Hasta T-200 responden 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1", tags=["clientes"])


def _pendiente() -> None:
    raise SinDatos("Los clientes del estudio llegan con T-200 (#525).")


for metodo, ruta, operacion in (
    ("GET", "/clientes", "listarClientes"),
    ("POST", "/clientes", "crearCliente"),
    ("GET", "/clientes/{cliente_id}", "obtenerCliente"),
    ("PATCH", "/clientes/{cliente_id}", "modificarCliente"),
    ("DELETE", "/clientes/{cliente_id}", "borrarCliente"),
):
    pendientes.add_api_route(ruta, _pendiente, methods=[metodo], operation_id=operacion)
