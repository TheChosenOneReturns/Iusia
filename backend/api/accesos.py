"""Accesos y reserva de un caso (T-203, #529). La regla está en `api/permisos.py`.

No cambian la `version` ni el `modificado` del caso: quien lo tiene abierto sigue guardando. Tampoco
piden suscripción vigente: quitarle el acceso a alguien no puede esperar un pago.
"""

import sqlite3
from collections.abc import Callable
from typing import Annotated

from fastapi import APIRouter, Path, Request

from api.casos import IdCaso, _buscar, _invalida, _iso
from api.cuentas import _Estricto
from api.estudio import PATRON_ID
from api.permisos import Nivel, soltar_tareas
from api.sesion import Contexto, Servicios, autenticar, servicios

IdUsuario = Annotated[str, Path(pattern=PATRON_ID)]

accesos = APIRouter(prefix="/v1/casos/{caso_id}", tags=["casos"])


class AccesoEntrada(_Estricto):
    nivel: Nivel


def _a_contrato(con: sqlite3.Connection, ctx: Contexto, caso_id: str) -> dict:
    """Esquema `AccesosCaso`."""
    caso = _buscar(con, ctx, caso_id)
    filas = con.execute(
        "SELECT a.*, u.nombre, o.nombre AS otorgado_por_nombre FROM accesos_caso a "
        "JOIN usuarios u ON u.id = a.usuario_id AND u.estudio_id = ? "
        "LEFT JOIN usuarios o ON o.id = a.otorgado_por "
        "WHERE a.caso_id = ? ORDER BY u.nombre, u.id",
        (ctx.estudio["id"], caso_id),
    ).fetchall()
    return {
        "reservado": bool(caso["reservado"]),
        "responsable": {"id": caso["responsable_id"], "nombre": caso["responsable_nombre"]},
        "accesos": [
            {
                "usuario": {"id": f["usuario_id"], "nombre": f["nombre"]},
                "nivel": f["nivel"],
                "otorgado_por": {"id": f["otorgado_por"], "nombre": f["otorgado_por_nombre"]}
                if f["otorgado_por"]
                else None,
                "desde": _iso(f["desde"]),
            }
            for f in filas
        ],
    }


def _gestionar(
    request: Request,
    caso_id: str,
    cambio: Callable[[Servicios, sqlite3.Connection, Contexto, sqlite3.Row], None],
) -> dict:
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        cambio(srv, con, ctx, _buscar(con, ctx, caso_id, "gestionar"))
        soltar_tareas(con, ctx.estudio["id"])
        return _a_contrato(con, ctx, caso_id)


@accesos.get("/accesos", operation_id="obtenerAccesos")
def obtener_accesos(request: Request, caso_id: IdCaso):
    with servicios(request).almacen.transaccion() as con:
        return _a_contrato(con, autenticar(request, con), caso_id)


@accesos.put("/accesos/{usuario_id}", operation_id="darAcceso")
def dar_acceso(request: Request, caso_id: IdCaso, usuario_id: IdUsuario, datos: AccesoEntrada):
    def cambio(srv, con, ctx, caso):
        persona = con.execute(
            "SELECT * FROM usuarios WHERE id = ? AND estudio_id = ?",
            (usuario_id, ctx.estudio["id"]),
        ).fetchone()
        if persona is None:
            raise _invalida("El acceso se le da a alguien del estudio.")
        if persona["rol"] == "titular":
            raise _invalida(f"{persona['nombre']} es titular del estudio: ya puede cambiarlo.")
        if persona["id"] == caso["responsable_id"]:
            raise _invalida(f"{persona['nombre']} lleva el caso: ya puede cambiarlo.")
        con.execute(
            "INSERT INTO accesos_caso (caso_id, usuario_id, nivel, otorgado_por, desde) "
            "VALUES (?, ?, ?, ?, ?) ON CONFLICT (caso_id, usuario_id) DO UPDATE SET "
            "nivel = excluded.nivel, otorgado_por = excluded.otorgado_por, desde = excluded.desde "
            "WHERE nivel <> excluded.nivel",
            (caso_id, usuario_id, datos.nivel, ctx.usuario["id"], srv.ahora().isoformat()),
        )

    return _gestionar(request, caso_id, cambio)


@accesos.delete("/accesos/{usuario_id}", operation_id="quitarAcceso")
def quitar_acceso(request: Request, caso_id: IdCaso, usuario_id: IdUsuario):
    def cambio(srv, con, ctx, caso):
        con.execute(
            "DELETE FROM accesos_caso WHERE caso_id = ? AND usuario_id = ?", (caso_id, usuario_id)
        )

    return _gestionar(request, caso_id, cambio)


def _reservar(request: Request, caso_id: str, reservado: bool) -> dict:
    def cambio(srv, con, ctx, caso):
        con.execute("UPDATE casos SET reservado = ? WHERE id = ?", (int(reservado), caso_id))

    return _gestionar(request, caso_id, cambio)


@accesos.post("/reserva", operation_id="reservarCaso")
def reservar_caso(request: Request, caso_id: IdCaso):
    return _reservar(request, caso_id, True)


@accesos.delete("/reserva", operation_id="abrirCaso")
def abrir_caso(request: Request, caso_id: IdCaso):
    return _reservar(request, caso_id, False)
