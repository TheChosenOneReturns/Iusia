"""Tareas, agenda y vencimientos de cada caso (E4-04, T-206, #533).

Una tarea es de un caso y sigue sus permisos (`api/permisos.py`): se ve si se ve el caso y se cambia
si se puede cambiar el caso. La persona responsable también la puede completar.

Un vencimiento es una tarea con fecha. La fecha la pone una persona, y queda quién la puso, cuándo y
de dónde sale: acá no se calcula ni se sugiere ningún plazo legal.
"""

import base64
import binascii
import json
import sqlite3
from datetime import date, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Header, Path, Query, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BeforeValidator, Field, StringConstraints

from api.casos import IdCaso, _buscar, version_pedida
from api.cuentas import _Estricto
from api.errores import ErrorApi
from api.estudio import PATRON_ID
from api.permisos import NIVEL_PROPIO, VE_EL_CASO, exigir, permisos_de, soltar_tareas, visibles
from api.problemas import una_linea
from api.sesion import Contexto, Servicios, autenticar, exigir_suscripcion, servicios
from persistencia.base import instante
from persistencia.cifrado import Cifrador
from persistencia.secretos import nuevo_id

NO_ENCONTRADA = "No encontramos esa tarea."
CONFLICTO = "Otra persona del estudio cambió esta tarea. Revisá cómo quedó antes de guardar."
MAXIMO_POR_CASO = 200
DIAS_PROXIMOS = 7

Origen = Literal["estudio", "notificacion", "turno", "expediente"]
Titulo = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=200),
    BeforeValidator(una_linea),
]
Nota = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
Detalle = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=200),
    BeforeValidator(una_linea),
]
IdPersona = Annotated[str, Field(pattern=PATRON_ID)]
IdTarea = Annotated[str, Path(pattern=PATRON_ID)]

tareas = APIRouter(prefix="/v1", tags=["tareas"])


class VencimientoEntrada(_Estricto):
    fecha: date
    origen: Origen
    detalle: Detalle | None = None


class TareaCreacionEntrada(_Estricto):
    tipo: Literal["tarea", "revision"] = "tarea"
    titulo: Titulo
    nota: Nota | None = None
    responsable_id: IdPersona | None = None
    vencimiento: VencimientoEntrada | None = None


class TareaModificacionEntrada(_Estricto):
    titulo: Titulo | None = None
    nota: Nota | None = None
    responsable_id: IdPersona | None = None
    vencimiento: VencimientoEntrada | None = None


def _invalida(mensaje: str) -> ErrorApi:
    return ErrorApi(422, "SOLICITUD_INVALIDA", mensaje)


def _iso(valor: str) -> str:
    return instante(datetime.fromisoformat(valor))


def lugar_de_la_tarea(tarea_id: str) -> str:
    return f"{tarea_id}:tarea"


def _contenido(cifrador: Cifrador, tarea_id: str, **textos: str | None) -> bytes:
    """El título, la nota y el detalle de la fecha, cifrados juntos."""
    con_valor = {clave: valor for clave, valor in textos.items() if valor is not None}
    return cifrador.cifrar(con_valor, lugar_de_la_tarea(tarea_id))


# --- Lectura ----------------------------------------------------------------------------------


def situacion(vence: str | None, hecha: bool, hoy: date) -> str:
    """Esquema `SituacionTarea`."""
    if hecha:
        return "hecha"
    if vence is None:
        return "sin_fecha"
    dias = (date.fromisoformat(vence) - hoy).days
    if dias < 0:
        return "vencida"
    if dias == 0:
        return "hoy"
    return "proxima" if dias <= DIAS_PROXIMOS else "mas_adelante"


def _seleccionar(ctx: Contexto) -> tuple[str, list[object]]:
    """Las tareas de los casos que la persona puede ver."""
    ve, valores = visibles(ctx)
    personas = ("responsable_id", "puesto_por", "hecha_por", "creada_por")
    nombres = ", ".join(
        f"(SELECT nombre FROM usuarios WHERE id = t.{p}) AS {p}_nombre" for p in personas
    )
    return (
        f"SELECT t.*, {nombres}, c.nombre AS caso_nombre, c.responsable_id AS lleva_id, "
        "(SELECT nombre FROM usuarios WHERE id = c.responsable_id) AS lleva_nombre, "
        f"cl.id AS cliente_id, cl.nombre AS cliente_nombre, {NIVEL_PROPIO} "
        "FROM tareas t JOIN casos c ON c.id = t.caso_id "
        f"LEFT JOIN clientes cl ON cl.id = c.cliente_id WHERE c.estudio_id = ? AND {ve}",
        [ctx.usuario["id"], ctx.estudio["id"], *valores],
    )


def _caso_de(fila: sqlite3.Row) -> dict:
    """Lo que `api/permisos.py` mira de un caso."""
    return {
        "responsable_id": fila["lleva_id"],
        "responsable_nombre": fila["lleva_nombre"],
        "nivel_propio": fila["nivel_propio"],
    }


def _persona(fila: sqlite3.Row, campo: str) -> dict | None:
    return {"id": fila[campo], "nombre": fila[f"{campo}_nombre"]} if fila[campo] else None


def _a_contrato(srv: Servicios, ctx: Contexto, fila: sqlite3.Row, hoy: date) -> dict:
    """Esquema `Tarea`."""
    textos = srv.cifrador.descifrar(fila["contenido"], lugar_de_la_tarea(fila["id"]))
    editar = permisos_de(ctx, _caso_de(fila))["editar"]
    return {
        "id": fila["id"],
        "tipo": fila["tipo"],
        "caso": {
            "id": fila["caso_id"],
            "nombre": fila["caso_nombre"],
            "cliente": {"id": fila["cliente_id"], "nombre": fila["cliente_nombre"]}
            if fila["cliente_id"]
            else None,
        },
        "titulo": textos["titulo"],
        **({"nota": textos["nota"]} if "nota" in textos else {}),
        "responsable": _persona(fila, "responsable_id"),
        "vencimiento": {
            "fecha": fila["vence"],
            "origen": fila["origen"],
            **({"detalle": textos["detalle"]} if "detalle" in textos else {}),
            "puesto_por": _persona(fila, "puesto_por"),
            "puesto_el": _iso(fila["puesto_el"]),
        }
        if fila["vence"]
        else None,
        "situacion": situacion(fila["vence"], fila["hecha_el"] is not None, hoy),
        "hecha": {"por": _persona(fila, "hecha_por"), "cuando": _iso(fila["hecha_el"])}
        if fila["hecha_el"]
        else None,
        "permisos": {
            "editar": editar,
            "completar": editar or fila["responsable_id"] == ctx.usuario["id"],
        },
        "version": fila["version"],
        "creada_por": _persona(fila, "creada_por"),
        "creada": _iso(fila["creada"]),
        "modificada": _iso(fila["modificada"]),
    }


def _traer(con: sqlite3.Connection, ctx: Contexto, tarea_id: str) -> sqlite3.Row:
    """La tarea, si la persona ve su caso. Si no, 404, como una que no existe."""
    consulta, valores = _seleccionar(ctx)
    fila = con.execute(f"{consulta} AND t.id = ?", (*valores, tarea_id)).fetchone()
    if fila is None:
        raise ErrorApi(404, "NO_ENCONTRADO", NO_ENCONTRADA)
    return fila


def _respuesta(
    srv: Servicios, con: sqlite3.Connection, ctx: Contexto, tarea_id: str, estado: int = 200
) -> JSONResponse:
    tarea = _a_contrato(srv, ctx, _traer(con, ctx, tarea_id), srv.hoy())
    return JSONResponse(tarea, status_code=estado, headers={"ETag": f'"{tarea["version"]}"'})


# --- Agenda -----------------------------------------------------------------------------------

ORDEN = {
    "pendiente": (
        "(t.vence IS NULL, coalesce(t.vence, ''), t.creada, t.id)",
        ">",
        "t.vence IS NULL, t.vence, t.creada, t.id",
    ),
    "hecha": ("(t.hecha_el, t.id)", "<", "t.hecha_el DESC, t.id DESC"),
}
"""Por estado: el lugar de cada tarea, hacia dónde sigue la página y el orden."""


def _lugar(estado: str, fila: sqlite3.Row) -> list:
    if estado == "hecha":
        return [fila["hecha_el"], fila["id"]]
    return [int(fila["vence"] is None), fila["vence"] or "", fila["creada"], fila["id"]]


def _cursor(estado: str, fila: sqlite3.Row) -> str:
    """Lleva el lugar y no solo el id: la última tarea se pudo completar mientras tanto."""
    texto = json.dumps(_lugar(estado, fila), separators=(",", ":"))
    return base64.urlsafe_b64encode(texto.encode()).decode().rstrip("=")


def _despues_de(estado: str, cursor: str) -> list:
    tipos = (str, str) if estado == "hecha" else (int, str, str, str)
    try:
        lugar = json.loads(base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4)))
    except (binascii.Error, ValueError):
        lugar = None
    if (
        not isinstance(lugar, list)
        or len(lugar) != len(tipos)
        or not all(type(v) is t for v, t in zip(lugar, tipos, strict=True))
    ):
        raise _invalida("El cursor no es válido. Pedí la lista desde el principio.")
    return lugar


@tareas.get("/tareas", operation_id="listarTareas")
def listar_tareas(
    request: Request,
    estado: Literal["pendiente", "hecha"] = "pendiente",
    responsable: Annotated[str | None, Query(pattern=PATRON_ID)] = None,
    sin_responsable: bool = False,
    cursor: Annotated[str | None, Query(max_length=200)] = None,
    limite: Annotated[int, Query(ge=1, le=100)] = 50,
):
    if responsable and sin_responsable:
        raise _invalida("Pedí las de una persona o las que no tienen responsable, no las dos.")
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        consulta, valores = _seleccionar(ctx)
        consulta += " AND c.archivado = 0 AND t.hecha_el IS " + (
            "NOT NULL" if estado == "hecha" else "NULL"
        )
        if sin_responsable:
            consulta += " AND t.responsable_id IS NULL"
        elif responsable:
            consulta += " AND t.responsable_id = ?"
            valores.append(responsable)
        lugar, sentido, orden = ORDEN[estado]
        if cursor:
            anterior = _despues_de(estado, cursor)
            consulta += f" AND {lugar} {sentido} ({', '.join('?' * len(anterior))})"
            valores += anterior
        filas = con.execute(
            f"{consulta} ORDER BY {orden} LIMIT ?", (*valores, limite + 1)
        ).fetchall()
        hoy = srv.hoy()
        pagina = filas[:limite]
        return {
            "hoy": hoy.isoformat(),
            "tareas": [_a_contrato(srv, ctx, f, hoy) for f in pagina],
            "siguiente": _cursor(estado, pagina[-1]) if len(filas) > limite else None,
        }


def tareas_del_caso(
    srv: Servicios, con: sqlite3.Connection, ctx: Contexto, caso_id: str
) -> list[dict]:
    """Las pendientes, por vencimiento; después las hechas, la última primero."""
    consulta, valores = _seleccionar(ctx)
    filas = con.execute(
        f"{consulta} AND t.caso_id = ? ORDER BY t.hecha_el IS NOT NULL, t.hecha_el DESC, "
        f"{ORDEN['pendiente'][2]}",
        (*valores, caso_id),
    ).fetchall()
    hoy = srv.hoy()
    return [_a_contrato(srv, ctx, f, hoy) for f in filas]


@tareas.get("/casos/{caso_id}/tareas", operation_id="listarTareasDelCaso")
def listar_tareas_del_caso(request: Request, caso_id: IdCaso):
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        _buscar(con, ctx, caso_id)
        return {"hoy": srv.hoy().isoformat(), "tareas": tareas_del_caso(srv, con, ctx, caso_id)}


# --- Cambios ----------------------------------------------------------------------------------


def _verificar_responsable(
    con: sqlite3.Connection, ctx: Contexto, caso_id: str, persona_id: str | None
) -> None:
    """Una tarea no queda a nombre de alguien que no puede ver el caso."""
    if persona_id is None:
        return
    persona = con.execute(
        f"SELECT u.nombre, {VE_EL_CASO} AS ve FROM usuarios u JOIN casos c ON c.id = ? "
        "WHERE u.id = ? AND u.estudio_id = ?",
        (caso_id, persona_id, ctx.estudio["id"]),
    ).fetchone()
    if persona is None:
        raise _invalida("La persona responsable tiene que ser del estudio.")
    if not persona["ve"]:
        raise _invalida(
            f"{persona['nombre']} no puede ver este caso: dale acceso antes de asignarle la tarea."
        )


@tareas.post("/casos/{caso_id}/tareas", operation_id="crearTarea", status_code=201)
def crear_tarea(request: Request, caso_id: IdCaso, datos: TareaCreacionEntrada):
    for campo in datos.model_fields_set:
        if getattr(datos, campo) is None:
            raise _invalida(f"{campo} no puede ser null; para no enviarlo, omitilo.")
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir_suscripcion(request, ctx)
        _buscar(con, ctx, caso_id, "editar")
        _verificar_responsable(con, ctx, caso_id, datos.responsable_id)
        cuantas = con.execute(
            "SELECT count(*) FROM tareas WHERE caso_id = ?", (caso_id,)
        ).fetchone()[0]
        if cuantas >= MAXIMO_POR_CASO:
            raise _invalida(f"El caso ya tiene {MAXIMO_POR_CASO} tareas: borrá las que no sirvan.")
        tarea_id, yo, ahora = nuevo_id("tar"), ctx.usuario["id"], srv.ahora().isoformat()
        vence = datos.vencimiento
        con.execute(
            "INSERT INTO tareas (id, caso_id, tipo, contenido, responsable_id, vence, origen, "
            "puesto_por, puesto_el, version, creada_por, creada, modificada) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)",
            (
                tarea_id,
                caso_id,
                datos.tipo,
                _contenido(
                    srv.cifrador,
                    tarea_id,
                    titulo=datos.titulo,
                    nota=datos.nota,
                    detalle=vence and vence.detalle,
                ),
                datos.responsable_id,
                vence and vence.fecha.isoformat(),
                vence and vence.origen,
                vence and yo,
                vence and ahora,
                yo,
                ahora,
                ahora,
            ),
        )
        return _respuesta(srv, con, ctx, tarea_id, estado=201)


@tareas.patch("/tareas/{tarea_id}", operation_id="modificarTarea")
def modificar_tarea(
    request: Request,
    tarea_id: IdTarea,
    datos: TareaModificacionEntrada,
    if_match: Annotated[str | None, Header(alias="If-Match")] = None,
):
    campos = datos.model_fields_set
    if not campos:
        raise _invalida("No llegó ningún campo para cambiar.")
    if "titulo" in campos and datos.titulo is None:
        raise _invalida("titulo no puede ser null.")
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir_suscripcion(request, ctx)
        fila = _traer(con, ctx, tarea_id)
        exigir(ctx, _caso_de(fila), "editar")
        if if_match is None:
            raise ErrorApi(
                428,
                "PRECONDICION_REQUERIDA",
                "Falta el encabezado If-Match con la versión de la tarea.",
            )
        if version_pedida(if_match) != fila["version"]:
            raise ErrorApi(409, "CONFLICTO", CONFLICTO)
        if "responsable_id" in campos:
            _verificar_responsable(con, ctx, fila["caso_id"], datos.responsable_id)
        textos = srv.cifrador.descifrar(fila["contenido"], lugar_de_la_tarea(tarea_id))
        fecha = {c: fila[c] for c in ("vence", "origen", "puesto_por", "puesto_el")}
        ahora = srv.ahora().isoformat()
        if "vencimiento" in campos:
            nuevo = datos.vencimiento
            pedido = nuevo and (nuevo.fecha.isoformat(), nuevo.origen, nuevo.detalle)
            anterior = fila["vence"] and (fila["vence"], fila["origen"], textos.get("detalle"))
            if pedido is None:
                fecha = dict.fromkeys(fecha)
                textos.pop("detalle", None)
            elif pedido != anterior:
                # Con otra fecha u otro origen, quien responde por ella es quien la cambió.
                valores = (*pedido[:2], ctx.usuario["id"], ahora)
                fecha = dict(zip(fecha, valores, strict=True))
                textos["detalle"] = pedido[2]
        textos |= {c: getattr(datos, c) for c in ("titulo", "nota") if c in campos}
        con.execute(
            "UPDATE tareas SET contenido = ?, responsable_id = ?, vence = ?, origen = ?, "
            "puesto_por = ?, puesto_el = ?, version = version + 1, modificada = ? WHERE id = ?",
            (
                _contenido(srv.cifrador, tarea_id, **textos),
                datos.responsable_id if "responsable_id" in campos else fila["responsable_id"],
                *fecha.values(),
                ahora,
                tarea_id,
            ),
        )
        return _respuesta(srv, con, ctx, tarea_id)


@tareas.delete("/tareas/{tarea_id}", operation_id="borrarTarea", status_code=204)
def borrar_tarea(request: Request, tarea_id: IdTarea):
    with servicios(request).almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir(ctx, _caso_de(_traer(con, ctx, tarea_id)), "editar")
        con.execute("DELETE FROM tareas WHERE id = ?", (tarea_id,))
    return Response(status_code=204)


def _marcar(request: Request, tarea_id: str, hecha: bool) -> JSONResponse:
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        fila = _traer(con, ctx, tarea_id)
        if fila["responsable_id"] != ctx.usuario["id"]:
            exigir(ctx, _caso_de(fila), "editar")
        if (fila["hecha_el"] is not None) != hecha:
            ahora = srv.ahora().isoformat()
            con.execute(
                "UPDATE tareas SET hecha_por = ?, hecha_el = ?, version = version + 1, "
                "modificada = ? WHERE id = ?",
                (ctx.usuario["id"], ahora, ahora, tarea_id)
                if hecha
                else (None, None, ahora, tarea_id),
            )
            # Una hecha conserva a su responsable aunque ya no vea el caso; una pendiente, no.
            soltar_tareas(con, ctx.estudio["id"])
        return _respuesta(srv, con, ctx, tarea_id)


@tareas.post("/tareas/{tarea_id}/completada", operation_id="completarTarea")
def completar_tarea(request: Request, tarea_id: IdTarea):
    return _marcar(request, tarea_id, True)


@tareas.delete("/tareas/{tarea_id}/completada", operation_id="reabrirTarea")
def reabrir_tarea(request: Request, tarea_id: IdTarea):
    return _marcar(request, tarea_id, False)
