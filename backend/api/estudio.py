"""Estudio de la sesión: datos, integrantes e invitaciones (T-34, #139)."""

import sqlite3
from datetime import datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Path, Request, Response

from api import correo
from api.cuentas import CorreoEntrada, Nombre, _Estricto, crear_estudio
from api.errores import ErrorApi
from api.permisos import soltar_tareas
from api.sesion import (
    Servicios,
    autenticar,
    exigir_suscripcion,
    exigir_titular,
    integrantes,
    limitar,
    servicios,
    suscripcion,
)
from persistencia.base import instante
from persistencia.secretos import hash_token, nuevo_id, nuevo_token

PATRON_ID = r"^[a-z]+_[A-Za-z0-9]{6,40}$"
Identificador = Annotated[str, Path(pattern=PATRON_ID)]
DIAS_INVITACION = 7

estudio = APIRouter(prefix="/v1", tags=["estudio"])


class EstudioModificacionEntrada(_Estricto):
    nombre: Nombre


def _iso(valor: str) -> str:
    return instante(datetime.fromisoformat(valor))


def _estudio_a_contrato(request: Request, con: sqlite3.Connection, fila: sqlite3.Row) -> dict:
    return {
        "id": fila["id"],
        "nombre": fila["nombre"],
        "integrantes": integrantes(con, fila["id"]),
        "suscripcion": suscripcion(fila, servicios(request).hoy()),
        "creado": _iso(fila["creado"]),
    }


def _invitacion_a_contrato(fila: sqlite3.Row) -> dict:
    return {
        "id": fila["id"],
        "correo": fila["correo"],
        "creada": _iso(fila["creada"]),
        "vence": _iso(fila["vence"]),
    }


def integrantes_de(con: sqlite3.Connection, estudio_id: str) -> list[dict]:
    """El titular primero; después, por fecha de ingreso."""
    filas = con.execute(
        "SELECT * FROM usuarios WHERE estudio_id = ? ORDER BY rol = 'titular' DESC, desde, nombre",
        (estudio_id,),
    ).fetchall()
    return [
        {
            "id": f["id"],
            "nombre": f["nombre"],
            "correo": f["correo"],
            "rol": f["rol"],
            "desde": _iso(f["desde"]),
        }
        for f in filas
    ]


def invitaciones_de(srv: Servicios, con: sqlite3.Connection, estudio_id: str) -> list[dict]:
    """Las que siguen pendientes, la última primero."""
    filas = con.execute(
        "SELECT * FROM invitaciones WHERE estudio_id = ? AND estado = 'pendiente' "
        "AND vence > ? ORDER BY creada DESC, id DESC",
        (estudio_id, srv.ahora().isoformat()),
    ).fetchall()
    return [_invitacion_a_contrato(f) for f in filas]


@estudio.get("/estudio", operation_id="obtenerEstudio")
def obtener_estudio(request: Request):
    with servicios(request).almacen.transaccion() as con:
        ctx = autenticar(request, con)
        return _estudio_a_contrato(request, con, ctx.estudio)


@estudio.patch("/estudio", operation_id="modificarEstudio")
def modificar_estudio(request: Request, datos: EstudioModificacionEntrada):
    with servicios(request).almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir_titular(ctx)
        con.execute(
            "UPDATE estudios SET nombre = ? WHERE id = ?", (datos.nombre, ctx.estudio["id"])
        )
        fila = con.execute("SELECT * FROM estudios WHERE id = ?", (ctx.estudio["id"],)).fetchone()
        return _estudio_a_contrato(request, con, fila)


@estudio.get("/estudio/integrantes", operation_id="listarIntegrantes")
def listar_integrantes(request: Request):
    with servicios(request).almacen.transaccion() as con:
        ctx = autenticar(request, con)
        return {"integrantes": integrantes_de(con, ctx.estudio["id"])}


@estudio.delete(
    "/estudio/integrantes/{usuario_id}", operation_id="quitarIntegrante", status_code=204
)
def quitar_integrante(request: Request, usuario_id: Identificador):
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir_titular(ctx)
        quitado = con.execute(
            "SELECT * FROM usuarios WHERE id = ? AND estudio_id = ?",
            (usuario_id, ctx.estudio["id"]),
        ).fetchone()
        if quitado is None:
            raise ErrorApi(404, "NO_ENCONTRADO", "No encontramos a esa persona en el estudio.")
        if quitado["id"] == ctx.usuario["id"]:
            raise ErrorApi(409, "CONFLICTO", "El titular no puede quitarse del estudio.")
        ahora = srv.ahora()
        propio = crear_estudio(
            con, f"Estudio de {quitado['nombre']}", "vencida", ahora.date().isoformat(), ahora
        )
        con.execute(
            "UPDATE usuarios SET estudio_id = ?, rol = 'titular', desde = ? WHERE id = ?",
            (propio, ahora.isoformat(), quitado["id"]),
        )
        con.execute(
            "UPDATE casos SET responsable_id = ? WHERE estudio_id = ? AND responsable_id = ?",
            (ctx.usuario["id"], ctx.estudio["id"], quitado["id"]),
        )
        # Si vuelve al estudio, empieza sin los accesos que tenía.
        con.execute(
            "DELETE FROM accesos_caso WHERE usuario_id = ? "
            "AND caso_id IN (SELECT id FROM casos WHERE estudio_id = ?)",
            (quitado["id"], ctx.estudio["id"]),
        )
        soltar_tareas(con, ctx.estudio["id"])
        con.execute("DELETE FROM sesiones WHERE usuario_id = ?", (quitado["id"],))
    return Response(status_code=204)


@estudio.get("/estudio/invitaciones", operation_id="listarInvitaciones")
def listar_invitaciones(request: Request):
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir_titular(ctx)
        return {"invitaciones": invitaciones_de(srv, con, ctx.estudio["id"])}


@estudio.post("/estudio/invitaciones", operation_id="invitarIntegrante", status_code=201)
def invitar_integrante(request: Request, datos: CorreoEntrada):
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir_titular(ctx)
        exigir_suscripcion(request, ctx)
        limitar(request, (f"invitar:{ctx.estudio['id']}", 20, 24 * 3600))
        con.execute(
            "UPDATE invitaciones SET estado = 'cancelada' "
            "WHERE estudio_id = ? AND correo = ? AND estado = 'pendiente'",
            (ctx.estudio["id"], datos.correo),
        )
        ahora = srv.ahora()
        token = nuevo_token()
        invitacion_id = nuevo_id("inv")
        con.execute(
            "INSERT INTO invitaciones (id, estudio_id, correo, hash_token, creada, vence, estado) "
            "VALUES (?, ?, ?, ?, ?, ?, 'pendiente')",
            (
                invitacion_id,
                ctx.estudio["id"],
                datos.correo,
                hash_token(token),
                ahora.isoformat(),
                (ahora + timedelta(days=DIAS_INVITACION)).isoformat(),
            ),
        )
        fila = con.execute("SELECT * FROM invitaciones WHERE id = ?", (invitacion_id,)).fetchone()
        mensaje = correo.invitacion(
            datos.correo,
            ctx.estudio["nombre"],
            ctx.usuario["nombre"],
            srv.enlace("invitacion", token),
        )
    srv.correo.enviar(mensaje)
    return _invitacion_a_contrato(fila)


@estudio.delete(
    "/estudio/invitaciones/{invitacion_id}", operation_id="cancelarInvitacion", status_code=204
)
def cancelar_invitacion(request: Request, invitacion_id: Identificador):
    with servicios(request).almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir_titular(ctx)
        cambiadas = con.execute(
            "UPDATE invitaciones SET estado = 'cancelada' "
            "WHERE id = ? AND estudio_id = ? AND estado = 'pendiente'",
            (invitacion_id, ctx.estudio["id"]),
        ).rowcount
        if not cambiadas:
            raise ErrorApi(404, "NO_ENCONTRADO", "No encontramos esa invitación pendiente.")
    return Response(status_code=204)
