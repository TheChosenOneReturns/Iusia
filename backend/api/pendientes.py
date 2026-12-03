"""Operaciones de la cuenta del contrato (T-35, #143), pendientes de T-36 (#144).

Hasta T-36 responden 404 `SIN_DATOS`, como las de T-33 antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

OPERACIONES = [
    ("POST", "/cuentas/invitacion/aceptacion", "aceptarInvitacion"),
    ("PATCH", "/cuenta", "modificarCuenta"),
    ("POST", "/cuenta/contrasena", "cambiarContrasena"),
    ("POST", "/cuenta/baja", "darDeBaja"),
]

pendientes = APIRouter(prefix="/v1")


def _pendiente() -> None:
    raise SinDatos("La cuenta y las invitaciones con cuenta existente llegan con T-36 (#144).")


for metodo, ruta, operacion in OPERACIONES:
    pendientes.add_api_route(ruta, _pendiente, methods=[metodo], operation_id=operacion)
