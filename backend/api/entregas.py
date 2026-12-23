"""Entregas registradas de cada caso (E4-05, T-209, #537) y qué decía cada una (E4-03, T-214, #545).

Una entrega dice quién imprimió o descargó qué y cuándo. No comprueba que haya llegado a nadie. De
acá salen las señales `sin_entregar` y `entregado` de `api/casos.py`.

Guarda también una copia cifrada de lo que el caso tenía, para volver a mostrar lo mismo aunque
después se recalcule. No es el archivo: son los datos con que se armó. La copia sale del servidor y
no de la solicitud, así que nadie puede anotar como entregado algo que el caso no decía.
"""

import json
import sqlite3
from datetime import datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Header, Path, Request
from fastapi.responses import JSONResponse
from pydantic import Field, StringConstraints

from api.casos import (
    CONFLICTO,
    IdCaso,
    _buscar,
    _invalida,
    _iso,
    borrador_de,
    citadas,
    resultados_de,
    version_pedida,
)
from api.cuentas import _Estricto
from api.errores import ErrorApi
from api.estudio import PATRON_ID
from api.sesion import Contexto, Servicios, autenticar, servicios
from persistencia.secretos import nuevo_id

A_LA_VISTA = 50
REPETIDA = timedelta(minutes=10)
"""Apretar dos veces «Imprimir» es una sola entrega."""
NO_ENCONTRADA = "No encontramos esa entrega en el caso."

Seccion = Literal[
    "haber_inicial", "retiro_invalidez", "pension", "comparativo", "movilidad", "liquidacion"
]
IdEntrega = Annotated[str, Path(pattern=PATRON_ID)]

entregas = APIRouter(prefix="/v1", tags=["entregas"])


class EntregaEntrada(_Estricto):
    alcance: Literal["resultado", "resumen", "expediente", "ambos"]
    seccion: Seccion | None = None
    formato: Literal["pdf", "xlsx"]
    version_calculo: Annotated[
        str | None, Field(pattern=r"^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$")
    ] = None
    recomendacion: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=600)]
        | None
    ) = None


SELECT_ENTREGA = """
    SELECT e.id, e.caso_id, e.alcance, e.seccion, e.formato, e.version_calculo, e.por, e.cuando,
        e.copia IS NOT NULL AS recuperable,
        (SELECT nombre FROM usuarios WHERE id = e.por) AS por_nombre,
        (SELECT max(r.calculado) FROM resultados r WHERE r.caso_id = e.caso_id) AS ultimo_resultado
    FROM entregas e
"""
"""Sin la copia: la lista trae cincuenta y no la necesita."""


# --- La copia de lo entregado -----------------------------------------------------------------


def lugar_de_la_copia(caso_id: str, entrega_id: str) -> str:
    return f"{caso_id}:entrega:{entrega_id}"


def _copiar(
    srv: Servicios,
    con: sqlite3.Connection,
    ctx: Contexto,
    caso: sqlite3.Row,
    recomendacion: str | None,
) -> dict:
    """El caso como está ahora. De quién guardó cada resultado no queda nada: puede irse."""
    resultados = {}
    for etapa, guardado in resultados_de(srv, con, caso["id"]).items():
        resultados[etapa] = {
            clave: guardado[clave]
            for clave in ("solicitud", "resultado", "version_datos", "calculado")
        }
        if "constancias" in guardado:
            resultados[etapa]["constancias"] = [c["id"] for c in guardado["constancias"]]
    return {
        "recomendacion": recomendacion,
        "caso": {
            "nombre": caso["nombre"],
            "cliente": caso["cliente_nombre"],
            "estudio": ctx.estudio["nombre"],
            "borrador": borrador_de(srv, caso),
            "resultados": resultados,
        },
    }


def _leer_copia(srv: Servicios, con: sqlite3.Connection, entrega: sqlite3.Row) -> dict | None:
    copia = con.execute("SELECT copia FROM entregas WHERE id = ?", (entrega["id"],)).fetchone()[0]
    if copia is None:
        return None
    return srv.cifrador.descifrar(copia, lugar_de_la_copia(entrega["caso_id"], entrega["id"]))


def _a_contrato(fila: sqlite3.Row) -> dict:
    """Esquema `Entrega`."""
    version, seccion = fila["version_calculo"], fila["seccion"]
    return {
        "id": fila["id"],
        "alcance": fila["alcance"],
        **({"seccion": seccion} if seccion else {}),
        "formato": fila["formato"],
        **({"version_calculo": version} if version else {}),
        "por": {"id": fila["por"], "nombre": fila["por_nombre"]} if fila["por"] else None,
        "cuando": _iso(fila["cuando"]),
        "vigente": fila["ultimo_resultado"] is not None
        and fila["cuando"] >= fila["ultimo_resultado"],
        "recuperable": bool(fila["recuperable"]),
    }


def _detalle(srv: Servicios, con: sqlite3.Connection, fila: sqlite3.Row) -> dict:
    """Esquema `EntregaDetalle`: con el caso como estaba, si se guardó."""
    copia = _leer_copia(srv, con, fila)
    if copia is None:
        return _a_contrato(fila)
    for guardado in copia["caso"]["resultados"].values():
        if "constancias" in guardado:
            guardado["constancias"] = citadas(srv, con, json.dumps(guardado["constancias"]))
    recomendacion = copia["recomendacion"]
    return {
        **_a_contrato(fila),
        **({"recomendacion": recomendacion} if recomendacion else {}),
        "caso": copia["caso"],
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


@entregas.get("/casos/{caso_id}/entregas/{entrega_id}", operation_id="obtenerEntrega")
def obtener_entrega(request: Request, caso_id: IdCaso, entrega_id: IdEntrega):
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        _buscar(con, ctx, caso_id)
        fila = con.execute(
            f"{SELECT_ENTREGA} WHERE e.id = ? AND e.caso_id = ?", (entrega_id, caso_id)
        ).fetchone()
        if fila is None:
            raise ErrorApi(404, "NO_ENCONTRADO", NO_ENCONTRADA)
        return _detalle(srv, con, fila)


def _revisar(datos: EntregaEntrada) -> None:
    """Lo que no se manda se omite, y cada dato va solo con el alcance que lo lleva."""
    for campo in ("seccion", "version_calculo", "recomendacion"):
        if campo in datos.model_fields_set and getattr(datos, campo) is None:
            raise _invalida(f"{campo} no puede ser null; si no va, omitilo.")
    if datos.seccion and datos.alcance != "resultado":
        raise _invalida("La sección va solo cuando se entrega un resultado.")
    if datos.recomendacion and datos.alcance not in ("resumen", "ambos"):
        raise _invalida("La recomendación va solo en el resumen para el cliente.")


@entregas.post("/casos/{caso_id}/entregas", operation_id="registrarEntrega", status_code=201)
def registrar_entrega(
    request: Request,
    caso_id: IdCaso,
    datos: EntregaEntrada,
    if_match: Annotated[str | None, Header()] = None,
):
    _revisar(datos)
    version = version_pedida(if_match)
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        caso = _buscar(con, ctx, caso_id, "emitir")
        ultimo = caso["ultimo_resultado"]
        if ultimo is None:
            raise _invalida("El caso no tiene resultados guardados para entregar.")
        # Los escenarios viajan en el borrador, que el servidor no interpreta.
        guardadas = {*caso["etapas_guardadas"].split(","), "comparativo"}
        if datos.seccion and datos.seccion not in guardadas:
            raise _invalida("El caso no tiene guardado ese resultado.")
        if version is not None and version != caso["version"]:
            raise ErrorApi(409, "CONFLICTO", CONFLICTO)
        ahora: datetime = srv.ahora()
        datos_entrega = (
            caso_id,
            datos.alcance,
            datos.seccion,
            datos.formato,
            datos.version_calculo,
            ctx.usuario["id"],
        )
        repetida = con.execute(
            f"{SELECT_ENTREGA} WHERE e.caso_id = ? AND e.alcance = ? AND e.seccion IS ? "
            "AND e.formato = ? AND e.version_calculo IS ? AND e.por = ? "
            "AND e.cuando > ? AND e.cuando >= ? ORDER BY e.cuando DESC LIMIT 1",
            (*datos_entrega, (ahora - REPETIDA).isoformat(), ultimo),
        ).fetchone()
        if repetida is not None:
            anterior = _leer_copia(srv, con, repetida)
            if anterior is not None and anterior["recomendacion"] == datos.recomendacion:
                return JSONResponse(_a_contrato(repetida), status_code=200)
        entrega_id = nuevo_id("ent")
        copia = srv.cifrador.cifrar(
            _copiar(srv, con, ctx, caso, datos.recomendacion),
            lugar_de_la_copia(caso_id, entrega_id),
            comprimir=True,
        )
        con.execute(
            "INSERT INTO entregas "
            "(id, caso_id, alcance, seccion, formato, version_calculo, por, cuando, copia) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (entrega_id, *datos_entrega, ahora.isoformat(), copia),
        )
        fila = con.execute(f"{SELECT_ENTREGA} WHERE e.id = ?", (entrega_id,)).fetchone()
        return JSONResponse(
            _a_contrato(fila),
            status_code=201,
            headers={"Location": f"/v1/casos/{caso_id}/entregas/{entrega_id}"},
        )
