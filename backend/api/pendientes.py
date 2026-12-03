"""Operaciones de sesión, estudio y casos del contrato (T-33, #138), pendientes de T-34 (#139).

Hasta T-34 responden 404 `SIN_DATOS`, como los endpoints de cálculo antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

OPERACIONES = [
    ("POST", "/sesion", "ingresar"),
    ("GET", "/sesion", "obtenerSesion"),
    ("DELETE", "/sesion", "salir"),
    ("POST", "/cuentas", "crearCuenta"),
    ("POST", "/cuentas/invitacion", "leerInvitacion"),
    ("POST", "/cuentas/verificacion", "reenviarVerificacion"),
    ("POST", "/cuentas/verificacion/confirmacion", "verificarCuenta"),
    ("POST", "/cuentas/recuperacion", "pedirRecuperacion"),
    ("POST", "/cuentas/recuperacion/confirmacion", "restablecerContrasena"),
    ("GET", "/estudio", "obtenerEstudio"),
    ("PATCH", "/estudio", "modificarEstudio"),
    ("GET", "/estudio/integrantes", "listarIntegrantes"),
    ("DELETE", "/estudio/integrantes/{usuario_id}", "quitarIntegrante"),
    ("GET", "/estudio/invitaciones", "listarInvitaciones"),
    ("POST", "/estudio/invitaciones", "invitarIntegrante"),
    ("DELETE", "/estudio/invitaciones/{invitacion_id}", "cancelarInvitacion"),
    ("GET", "/casos", "listarCasos"),
    ("POST", "/casos", "crearCaso"),
    ("GET", "/casos/{caso_id}", "obtenerCaso"),
    ("PATCH", "/casos/{caso_id}", "modificarCaso"),
    ("DELETE", "/casos/{caso_id}", "borrarCaso"),
    ("PUT", "/casos/{caso_id}/resultados/{etapa}", "guardarResultado"),
    ("DELETE", "/casos/{caso_id}/resultados/{etapa}", "borrarResultado"),
    ("POST", "/casos/{caso_id}/archivo", "archivarCaso"),
    ("DELETE", "/casos/{caso_id}/archivo", "restaurarCaso"),
]

pendientes = APIRouter(prefix="/v1")


def _pendiente() -> None:
    raise SinDatos("Sesión, estudio y casos guardados llegan con T-34 (#139).")


for metodo, ruta, operacion in OPERACIONES:
    pendientes.add_api_route(ruta, _pendiente, methods=[metodo], operation_id=operacion)
