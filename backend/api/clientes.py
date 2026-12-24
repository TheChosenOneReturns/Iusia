"""Clientes del estudio (T-200, #525).

Un cliente puede tener varios casos; cada caso es uno de sus asuntos. El nombre queda en claro para
buscar. El CUIL, el teléfono, el correo y la nota van cifrados. Para que un CUIL no se repita en el
estudio sin tenerlo en claro se guarda un índice: un HMAC que solo se puede calcular con la clave.
"""

import base64
import binascii
import sqlite3
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Header, Path, Query, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BeforeValidator, Field, StringConstraints, model_validator

from api.casos import normalizar, patron_de_busqueda, version_pedida
from api.cuentas import _Estricto
from api.errores import ErrorApi
from api.esquemas import Correo
from api.estudio import PATRON_ID
from api.permisos import visibles
from api.problemas import PATRON_CUIL, incoherente, una_linea
from api.sesion import (
    Contexto,
    Servicios,
    autenticar,
    exigir_suscripcion,
    exigir_titular,
    servicios,
)
from persistencia.base import instante
from persistencia.cifrado import Cifrador
from persistencia.secretos import nuevo_id

NO_ENCONTRADO = "No encontramos ese cliente."
CONFLICTO = "Otra persona del estudio cambió este cliente. Abrilo de nuevo antes de guardar."
CUIL_REPETIDO = "Ya hay un cliente con ese CUIL en el estudio."
CUIL_INVALIDO = "El CUIL no es válido: revisá los números."

PRIVADOS = ("cuil", "telefono", "correo", "nota")
"""Los datos que se guardan cifrados, juntos, en `clientes.datos`."""


def cuil_valido(cuil: str) -> bool:
    """El dígito verificador del CUIL (módulo 11 con pesos 5432765432)."""
    suma = sum(int(d) * p for d, p in zip(cuil, (5, 4, 3, 2, 7, 6, 5, 4, 3, 2), strict=False))
    return (11 - suma % 11) % 11 == int(cuil[10])


Cuil = Annotated[str, Field(pattern=PATRON_CUIL)]
Nombre = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=200),
    BeforeValidator(una_linea),
]
Telefono = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=60),
    BeforeValidator(una_linea),
]
Nota = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
IdCliente = Annotated[str, Path(pattern=PATRON_ID)]

clientes = APIRouter(prefix="/v1", tags=["clientes"])


class _DatosDelCliente(_Estricto):
    nombre: Nombre | None = None
    cuil: Cuil | None = None
    telefono: Telefono | None = None
    correo: Correo | None = None
    nota: Nota | None = None

    @model_validator(mode="after")
    def _digito_del_cuil(self):
        if self.cuil and not cuil_valido(self.cuil):
            raise incoherente("cuil", CUIL_INVALIDO)
        return self


class ClienteCreacionEntrada(_DatosDelCliente):
    nombre: Nombre


class ClienteModificacionEntrada(_DatosDelCliente):
    pass


def _invalida(mensaje: str) -> ErrorApi:
    return ErrorApi(422, "SOLICITUD_INVALIDA", mensaje)


def _iso(valor: str) -> str:
    return instante(datetime.fromisoformat(valor))


# --- Contenido cifrado ------------------------------------------------------------------------


def lugar_de_los_datos(cliente_id: str) -> str:
    return f"{cliente_id}:datos"


def indice_del_cuil(cifrador: Cifrador, estudio_id: str, cuil: str | None) -> str | None:
    """Lleva el estudio adentro: el mismo CUIL en dos estudios no se puede relacionar."""
    return cifrador.indice(cuil, f"{estudio_id}:cuil") if cuil else None


def _privados(cifrador: Cifrador, fila: sqlite3.Row) -> dict:
    if fila["datos"] is None:
        return {}
    return cifrador.descifrar(fila["datos"], lugar_de_los_datos(fila["id"]))


def _cifrar(cifrador: Cifrador, cliente_id: str, privados: dict) -> bytes | None:
    return cifrador.cifrar(privados, lugar_de_los_datos(cliente_id)) if privados else None


def _verificar_repetido(
    con: sqlite3.Connection, ctx: Contexto, indice: str | None, cliente_id: str | None = None
) -> None:
    if indice is None:
        return
    otro = con.execute(
        "SELECT id FROM clientes WHERE estudio_id = ? AND indice_cuil = ?",
        (ctx.estudio["id"], indice),
    ).fetchone()
    if otro is not None and otro["id"] != cliente_id:
        raise ErrorApi(409, "CONFLICTO", CUIL_REPETIDO)


# --- Lectura ----------------------------------------------------------------------------------


def _seleccionar(ctx: Contexto) -> tuple[str, list[object]]:
    """Los clientes del estudio, con cuántos casos activos puede ver la persona de cada uno."""
    ve, valores = visibles(ctx)
    return (
        "SELECT cl.*, (SELECT count(*) FROM casos c WHERE c.cliente_id = cl.id "
        f"AND c.archivado = 0 AND {ve}) AS casos FROM clientes cl WHERE cl.estudio_id = ?",
        [*valores, ctx.estudio["id"]],
    )


def _a_contrato(srv: Servicios, fila: sqlite3.Row, campos: tuple[str, ...] = PRIVADOS) -> dict:
    """Esquema `Cliente`; con solo el CUIL, `ClienteResumen`."""
    privados = _privados(srv.cifrador, fila)
    return {
        "id": fila["id"],
        "nombre": fila["nombre"],
        **{campo: privados[campo] for campo in campos if campo in privados},
        "casos": fila["casos"],
        "version": fila["version"],
        "creado": _iso(fila["creado"]),
        "modificado": _iso(fila["modificado"]),
    }


def _buscar(con: sqlite3.Connection, ctx: Contexto, cliente_id: str) -> sqlite3.Row:
    consulta, valores = _seleccionar(ctx)
    fila = con.execute(f"{consulta} AND cl.id = ?", (*valores, cliente_id)).fetchone()
    if fila is None:
        raise ErrorApi(404, "NO_ENCONTRADO", NO_ENCONTRADO)
    return fila


def _respuesta(
    srv: Servicios, con: sqlite3.Connection, ctx: Contexto, cliente_id: str, estado: int = 200
) -> JSONResponse:
    cliente = _a_contrato(srv, _buscar(con, ctx, cliente_id))
    encabezados = {"ETag": f'"{cliente["version"]}"'}
    if estado == 201:
        encabezados["Location"] = f"/v1/clientes/{cliente_id}"
    return JSONResponse(cliente, status_code=estado, headers=encabezados)


# --- Rutas ------------------------------------------------------------------------------------


def _cursor(cliente_id: str) -> str:
    return base64.urlsafe_b64encode(cliente_id.encode()).decode().rstrip("=")


def _despues_de(con: sqlite3.Connection, ctx: Contexto, cursor: str) -> tuple[str, str]:
    """El lugar del último cliente de la página anterior: solo viaja su id, no su nombre."""
    try:
        cliente_id = base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4)).decode()
    except (binascii.Error, ValueError):
        cliente_id = ""
    fila = con.execute(
        "SELECT nombre_busqueda, id FROM clientes WHERE id = ? AND estudio_id = ?",
        (cliente_id, ctx.estudio["id"]),
    ).fetchone()
    if fila is None:
        raise _invalida("El cursor no es válido. Pedí la lista desde el principio.")
    return fila["nombre_busqueda"], fila["id"]


@clientes.get("/clientes", operation_id="listarClientes")
def listar_clientes(
    request: Request,
    q: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    cursor: Annotated[str | None, Query(max_length=200)] = None,
    limite: Annotated[int, Query(ge=1, le=100)] = 50,
):
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        consulta, valores = _seleccionar(ctx)
        if q:
            consulta += " AND cl.nombre_busqueda LIKE ? ESCAPE '\\'"
            valores.append(patron_de_busqueda(q))
        if cursor:
            nombre, ultimo_id = _despues_de(con, ctx, cursor)
            consulta += " AND (cl.nombre_busqueda, cl.id) > (?, ?)"
            valores += [nombre, ultimo_id]
        filas = con.execute(
            f"{consulta} ORDER BY cl.nombre_busqueda, cl.id LIMIT ?",
            (*valores, limite + 1),
        ).fetchall()
    pagina = filas[:limite]
    return {
        "clientes": [_a_contrato(srv, f, ("cuil",)) for f in pagina],
        "siguiente": _cursor(pagina[-1]["id"]) if len(filas) > limite else None,
    }


@clientes.post("/clientes", operation_id="crearCliente", status_code=201)
def crear_cliente(request: Request, datos: ClienteCreacionEntrada):
    for campo in datos.model_fields_set:
        if getattr(datos, campo) is None:
            raise _invalida(f"{campo} no puede ser null; para no enviarlo, omitilo.")
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir_suscripcion(request, ctx)
        indice = indice_del_cuil(srv.cifrador, ctx.estudio["id"], datos.cuil)
        _verificar_repetido(con, ctx, indice)
        cliente_id = nuevo_id("cli")
        privados = {c: getattr(datos, c) for c in PRIVADOS if getattr(datos, c) is not None}
        ahora = srv.ahora().isoformat()
        con.execute(
            "INSERT INTO clientes (id, estudio_id, nombre, nombre_busqueda, indice_cuil, datos, "
            "version, creado, modificado) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)",
            (
                cliente_id,
                ctx.estudio["id"],
                datos.nombre,
                normalizar(datos.nombre),
                indice,
                _cifrar(srv.cifrador, cliente_id, privados),
                ahora,
                ahora,
            ),
        )
        return _respuesta(srv, con, ctx, cliente_id, estado=201)


@clientes.get("/clientes/{cliente_id}", operation_id="obtenerCliente")
def obtener_cliente(request: Request, cliente_id: IdCliente):
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        return _respuesta(srv, con, ctx, cliente_id)


@clientes.patch("/clientes/{cliente_id}", operation_id="modificarCliente")
def modificar_cliente(
    request: Request,
    cliente_id: IdCliente,
    datos: ClienteModificacionEntrada,
    if_match: Annotated[str | None, Header(alias="If-Match")] = None,
):
    campos = datos.model_fields_set
    if not campos:
        raise _invalida("No llegó ningún campo para cambiar.")
    if "nombre" in campos and datos.nombre is None:
        raise _invalida("nombre no puede ser null.")
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir_suscripcion(request, ctx)
        fila = _buscar(con, ctx, cliente_id)
        if if_match is None:
            raise ErrorApi(
                428,
                "PRECONDICION_REQUERIDA",
                "Falta el encabezado If-Match con la versión del cliente.",
            )
        if version_pedida(if_match) != fila["version"]:
            raise ErrorApi(409, "CONFLICTO", CONFLICTO)
        llegaron = {c: getattr(datos, c) for c in PRIVADOS if c in campos}
        privados = {
            campo: valor
            for campo, valor in (_privados(srv.cifrador, fila) | llegaron).items()
            if valor is not None
        }
        indice = indice_del_cuil(srv.cifrador, ctx.estudio["id"], privados.get("cuil"))
        _verificar_repetido(con, ctx, indice, cliente_id)
        nombre = datos.nombre if "nombre" in campos else fila["nombre"]
        con.execute(
            "UPDATE clientes SET nombre = ?, nombre_busqueda = ?, indice_cuil = ?, datos = ?, "
            "version = version + 1, modificado = ? WHERE id = ?",
            (
                nombre,
                normalizar(nombre),
                indice,
                _cifrar(srv.cifrador, cliente_id, privados),
                srv.ahora().isoformat(),
                cliente_id,
            ),
        )
        return _respuesta(srv, con, ctx, cliente_id)


@clientes.delete("/clientes/{cliente_id}", operation_id="borrarCliente", status_code=204)
def borrar_cliente(request: Request, cliente_id: IdCliente):
    """Sus casos quedan sin cliente por la clave foránea (`ON DELETE SET NULL`)."""
    with servicios(request).almacen.transaccion() as con:
        ctx = autenticar(request, con)
        _buscar(con, ctx, cliente_id)
        exigir_titular(ctx)
        con.execute("DELETE FROM clientes WHERE id = ?", (cliente_id,))
    return Response(status_code=204)
