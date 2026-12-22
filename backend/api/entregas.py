"""Entregas registradas de cada caso (E4-05, T-209, #537).

Una entrega dice quién imprimió o descargó qué y cuándo. No guarda el documento ni comprueba que
haya llegado a nadie. De acá salen las señales `sin_entregar` y `entregado` de `api/casos.py`.
"""

import sqlite3
from datetime import datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import Field

from api.casos import IdCaso, _buscar, _invalida, _iso
from api.cuentas import _Estricto
from api.sesion import autenticar, servicios
from persistencia.secretos import nuevo_id

A_LA_VISTA = 50
REPETIDA = timedelta(minutes=10)
"""Apretar dos veces «Imprimir» es una sola entrega."""

entregas = APIRouter(prefix="/v1", tags=["entregas"])


class EntregaEntrada(_Estricto):
    alcance: Literal["resultado", "resumen", "expediente", "ambos"]
    formato: Literal["pdf", "xlsx"]
    version_calculo: Annotated[
        str | None, Field(pattern=r"^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$")
    ] = None


SELECT_ENTREGA = """
    SELECT e.*, (SELECT nombre FROM usuarios WHERE id = e.por) AS por_nombre,
        (SELECT max(r.calculado) FROM resultados r WHERE r.caso_id = e.caso_id) AS ultimo_resultado
    FROM entregas e
"""


def _a_contrato(fila: sqlite3.Row) -> dict:
    """Esquema `Entrega`."""
    version = fila["version_calculo"]
    return {
        "id": fila["id"],
        "alcance": fila["alcance"],
        "formato": fila["formato"],
        **({"version_calculo": version} if version else {}),
        "por": {"id": fila["por"], "nombre": fila["por_nombre"]} if fila["por"] else None,
        "cuando": _iso(fila["cuando"]),
        "vigente": fila["ultimo_resultado"] is not None
        and fila["cuando"] >= fila["ultimo_resultado"],
        "recuperable": False,
    }


@entregas.get("/casos/{caso_id}/entregas", operation_id="listarEntregas")
def listar_entregas(request: Request, caso_id: IdCaso):
    with servicios(request).almacen.transaccion() as con:
        ctx = autenticar(request, con)
        _buscar(con, ctx, caso_id)
        filas = con.execute(
            f"{SELECT_ENTREGA} WHERE e.caso_id = ? ORDER BY e.cuando DESC, e.rowid DESC LIMIT ?",
            (caso_id, A_LA_VISTA),
        ).fetchall()
        return {"entregas": [_a_contrato(f) for f in filas]}


@entregas.post("/casos/{caso_id}/entregas", operation_id="registrarEntrega", status_code=201)
def registrar_entrega(request: Request, caso_id: IdCaso, datos: EntregaEntrada):
    if "version_calculo" in datos.model_fields_set and datos.version_calculo is None:
        raise _invalida("version_calculo no puede ser null; para no enviarla, omitila.")
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        _buscar(con, ctx, caso_id, "emitir")
        ultimo = con.execute(
            "SELECT max(calculado) FROM resultados WHERE caso_id = ?", (caso_id,)
        ).fetchone()[0]
        if ultimo is None:
            raise _invalida("El caso no tiene resultados guardados para entregar.")
        ahora: datetime = srv.ahora()
        datos_entrega = (
            caso_id,
            datos.alcance,
            datos.formato,
            datos.version_calculo,
            ctx.usuario["id"],
        )
        repetida = con.execute(
            f"{SELECT_ENTREGA} WHERE e.caso_id = ? AND e.alcance = ? AND e.formato = ? "
            "AND e.version_calculo IS ? AND e.por = ? AND e.cuando > ? AND e.cuando >= ? "
            "ORDER BY e.cuando DESC LIMIT 1",
            (*datos_entrega, (ahora - REPETIDA).isoformat(), ultimo),
        ).fetchone()
        if repetida is not None:
            return JSONResponse(_a_contrato(repetida), status_code=200)
        entrega_id = nuevo_id("ent")
        con.execute(
            "INSERT INTO entregas (id, caso_id, alcance, formato, version_calculo, por, cuando) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (entrega_id, *datos_entrega, ahora.isoformat()),
        )
        fila = con.execute(f"{SELECT_ENTREGA} WHERE e.id = ?", (entrega_id,)).fetchone()
        return JSONResponse(_a_contrato(fila), status_code=201)
