"""Quién puede ver y cambiar cada caso (E4-02, #529).

Decisión del humano (2026-12-22): un caso lo ve todo el estudio, salvo que sea reservado; lo cambian
quien lo lleva, el titular y las personas con acceso de edición. La matriz está en `listarCasos`, en
el contrato, y acá una sola vez: `visibles` para las consultas y `ACCIONES` para lo que cada
persona puede hacer con un caso que ya ve.
"""

import sqlite3
from typing import Literal

from api.errores import ErrorApi
from api.sesion import MENSAJES, Contexto

Accion = Literal["editar", "emitir", "archivar", "gestionar", "borrar"]
Nivel = Literal["lectura", "edicion"]

CAMBIAR: tuple[Accion, ...] = ("editar", "emitir", "archivar")
ACCIONES: dict[str, tuple[Accion, ...]] = {
    "titular": (*CAMBIAR, "gestionar", "borrar"),
    "responsable": (*CAMBIAR, "gestionar"),
    "edicion": CAMBIAR,
    "lectura": (),
    "sin_acceso": (),
}


def visibles(ctx: Contexto) -> tuple[str, list[object]]:
    """Condición SQL sobre `casos c`, con sus valores: los casos que la persona puede ver.

    No reemplaza a `c.estudio_id = ?`: un acceso nunca deja ver un caso de otro estudio.
    """
    if ctx.es_titular:
        return "1", []
    yo = ctx.usuario["id"]
    return (
        "(c.reservado = 0 OR c.responsable_id = ? OR EXISTS (SELECT 1 FROM accesos_caso a "
        "WHERE a.caso_id = c.id AND a.usuario_id = ?))",
        [yo, yo],
    )


NIVEL_PROPIO = (
    "(SELECT a.nivel FROM accesos_caso a WHERE a.caso_id = c.id AND a.usuario_id = ?) "
    "AS nivel_propio"
)
"""Columna que necesita `permisos_de`; el valor es el id de la persona."""


def _acciones(ctx: Contexto, caso: sqlite3.Row) -> tuple[Accion, ...]:
    if ctx.es_titular:
        return ACCIONES["titular"]
    if caso["responsable_id"] == ctx.usuario["id"]:
        return ACCIONES["responsable"]
    return ACCIONES[caso["nivel_propio"] or "sin_acceso"]


def permisos_de(ctx: Contexto, caso: sqlite3.Row) -> dict[str, bool]:
    """Esquema `PermisosCaso`."""
    puede = _acciones(ctx, caso)
    return {accion: accion in puede for accion in ACCIONES["titular"]}


def exigir(ctx: Contexto, caso: sqlite3.Row, accion: Accion) -> None:
    """403 si la persona ve el caso pero no puede hacer eso. Si no lo ve, ya respondió 404."""
    if accion in _acciones(ctx, caso):
        return
    lleva = caso["responsable_nombre"]
    mensaje = {
        "borrar": MENSAJES["SIN_PERMISO"],
        "gestionar": f"Solo {lleva}, que lleva este caso, o el titular del estudio pueden hacerlo.",
    }.get(accion, f"Este caso lo lleva {lleva}: podés verlo, pero no cambiarlo.")
    raise ErrorApi(403, "SIN_PERMISO", mensaje)
