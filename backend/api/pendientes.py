"""Operaciones del contrato de T-205 (#533), pendientes de T-206.

Hasta T-206 responden 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1", tags=["tareas"])


def _pendiente() -> None:
    raise SinDatos("La agenda llega con T-206 (#533).")


for metodo, ruta, operacion in (
    ("GET", "/tareas", "listarTareas"),
    ("PATCH", "/tareas/{tarea_id}", "modificarTarea"),
    ("DELETE", "/tareas/{tarea_id}", "borrarTarea"),
    ("POST", "/tareas/{tarea_id}/completada", "completarTarea"),
    ("DELETE", "/tareas/{tarea_id}/completada", "reabrirTarea"),
    ("GET", "/casos/{caso_id}/tareas", "listarTareasDelCaso"),
    ("POST", "/casos/{caso_id}/tareas", "crearTarea"),
):
    pendientes.add_api_route(ruta, _pendiente, methods=[metodo], operation_id=operacion)
