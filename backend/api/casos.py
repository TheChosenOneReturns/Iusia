"""Casos guardados del estudio (T-34, #139).

Cada caso guarda el borrador del formulario y, por etapa, la solicitud y la respuesta de un
cálculo tal como llegaron: el backend no recalcula. El contenido se cifra en reposo; el nombre
queda en claro para buscar. El `estado` se calcula en cada lectura contra la `version_datos` de
`/v1/salud`.
"""

import base64
import binascii
import json
import sqlite3
import unicodedata
from datetime import datetime, timedelta
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Header, Path, Query, Request, Response
from fastapi.responses import JSONResponse
from pydantic import AfterValidator, BeforeValidator, Field, StringConstraints

from api.cuentas import _Estricto
from api.errores import ErrorApi
from api.estudio import PATRON_ID
from api.permisos import NIVEL_PROPIO, Accion, exigir, permisos_de, soltar_tareas, visibles
from api.problemas import que_se_guarde, una_linea
from api.sesion import (
    Contexto,
    Servicios,
    autenticar,
    exigir_suscripcion,
    servicios,
)
from persistencia.base import instante
from persistencia.constancias import lugar_del_contenido
from persistencia.secretos import nuevo_id
from persistencia.sellos import contiene

Tramite = Literal["jubilacion_ordinaria", "retiro_invalidez", "pension", "movilidad", "liquidacion"]
Etapa = Literal[
    "haber_inicial", "comparacion", "retiro_invalidez", "pension", "movilidad", "liquidacion"
]
ETAPAS: tuple[str, ...] = Etapa.__args__
EstadoFiltro = Literal["borrador", "calculado", "desactualizado", "archivado"]
NombreCaso = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=200),
    BeforeValidator(una_linea),
]
Objeto = Annotated[dict[str, Any], AfterValidator(que_se_guarde)]
IdEntrada = Annotated[str, Field(pattern=PATRON_ID)]
Periodo = Annotated[str, Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")]
IdCaso = Annotated[str, Path(pattern=PATRON_ID)]

MAX_BORRADOR = 512 * 1024
MAX_RESULTADO = 2 * 1024 * 1024

NO_ENCONTRADO = "No encontramos ese caso."
NO_ENCONTRADA = "No encontramos esa constancia en el caso."
CONFLICTO = "Otra persona del estudio cambió este caso. Abrilo de nuevo antes de guardar."

casos = APIRouter(prefix="/v1", tags=["casos"])


class CasoCreacionEntrada(_Estricto):
    nombre: NombreCaso
    tramite: Tramite
    responsable_id: IdEntrada | None = None
    cliente_id: IdEntrada | None = None
    reservado: bool = False
    borrador: Objeto | None = None


class CasoModificacionEntrada(_Estricto):
    nombre: NombreCaso | None = None
    responsable_id: IdEntrada | None = None
    cliente_id: IdEntrada | None = None
    borrador: Objeto | None = None


class ResultadoEntrada(_Estricto):
    solicitud: Objeto
    resultado: Objeto
    version_datos: Periodo
    constancias: Annotated[list[IdEntrada], Field(max_length=4)] = []


def _invalida(mensaje: str) -> ErrorApi:
    return ErrorApi(422, "SOLICITUD_INVALIDA", mensaje)


def _tamano(valor: object) -> int:
    return len(json.dumps(valor, ensure_ascii=False, separators=(",", ":")).encode())


def normalizar(texto: str) -> str:
    """Para buscar sin distinguir mayúsculas ni acentos."""
    descompuesto = unicodedata.normalize("NFKD", texto)
    return "".join(c for c in descompuesto if not unicodedata.combining(c)).casefold()


def patron_de_busqueda(texto: str) -> str:
    """Para `LIKE ? ESCAPE '\\'` sobre una columna normalizada: el texto en cualquier parte."""
    patron = normalizar(texto).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{patron}%"


def _iso(valor: str) -> str:
    return instante(datetime.fromisoformat(valor))


# --- Constancias citadas (T-59) ---------------------------------------------------------------


def citada(srv: Servicios, fila: sqlite3.Row) -> dict:
    """Esquema `ConstanciaCitada`."""
    codigo = srv.sellador.codigo(fila["id"])
    return {
        "id": fila["id"],
        "codigo_verificacion": codigo,
        "verificacion_url": f"{srv.config.url_frontend}/verificacion/{codigo}",
        "calculo": fila["calculo"],
        "creada": fila["creada"],
    }


def respuesta_sellada(
    srv: Servicios, con: sqlite3.Connection, caso_id: str, ids: list[str]
) -> dict:
    """La respuesta de cada constancia citada, para comprobar que está dentro del resultado."""
    respuestas = {}
    for constancia_id in ids:
        guardado = con.execute(
            "SELECT cc.contenido FROM constancias c JOIN constancias_contenido cc "
            "ON cc.constancia_id = c.id WHERE c.id = ? AND c.caso_id = ?",
            (constancia_id, caso_id),
        ).fetchone()
        if guardado is None:
            raise ErrorApi(404, "NO_ENCONTRADO", NO_ENCONTRADA)
        contenido = srv.cifrador.descifrar(
            guardado["contenido"], lugar_del_contenido(caso_id, constancia_id)
        )
        respuestas[constancia_id] = contenido["respuesta"]
    return respuestas


def citadas(srv: Servicios, con: sqlite3.Connection, guardadas: str | None) -> list[dict]:
    """`ResultadoGuardado.constancias` a partir de los ids guardados con el resultado."""
    ids = json.loads(guardadas) if guardadas else []
    filas = (
        {
            f["id"]: f
            for f in con.execute(
                f"SELECT * FROM constancias WHERE id IN ({','.join('?' * len(ids))})", ids
            ).fetchall()
        }
        if ids
        else {}
    )
    return [citada(srv, filas[i]) for i in ids if i in filas]


# --- Lectura ----------------------------------------------------------------------------------

SELECT_CASO = f"""
    SELECT c.*, {NIVEL_PROPIO}, u.nombre AS responsable_nombre, cl.nombre AS cliente_nombre,
        (SELECT group_concat(r.etapa) FROM resultados r WHERE r.caso_id = c.id) AS etapas_guardadas,
        (SELECT min(r.version_datos) FROM resultados r WHERE r.caso_id = c.id) AS version_minima,
        (SELECT max(r.calculado) FROM resultados r WHERE r.caso_id = c.id) AS ultimo_resultado,
        (SELECT max(e.cuando) FROM entregas e WHERE e.caso_id = c.id) AS ultima_entrega,
        EXISTS (SELECT 1 FROM tareas t WHERE t.caso_id = c.id AND t.tipo = 'revision'
            AND t.hecha_el IS NULL) AS en_revision
    FROM casos c JOIN usuarios u ON u.id = c.responsable_id
        LEFT JOIN clientes cl ON cl.id = c.cliente_id
"""
"""El primer valor es el id de la persona, por `NIVEL_PROPIO`."""


DETENIDO = timedelta(days=7)
ENTREGADO_HACE = timedelta(days=30)


def senales(fila: sqlite3.Row, ahora: datetime) -> list[str]:
    """Esquema `SenalCaso`, en su orden. Los instantes se comparan como texto (`Servicios.ahora`).

    Es el único lugar donde se decide qué cuenta cada número de la actividad del estudio (E4-05).
    """
    if fila["archivado"]:
        return []
    ultimo, entrega = fila["ultimo_resultado"], fila["ultima_entrega"]
    valen = {
        "borrador_detenido": ultimo is None
        and fila["modificado"] <= (ahora - DETENIDO).isoformat(),
        "en_revision": bool(fila["en_revision"]),
        "sin_entregar": ultimo is not None and (entrega is None or entrega < ultimo),
        "entregado": entrega is not None and entrega >= (ahora - ENTREGADO_HACE).isoformat(),
    }
    return [senal for senal, vale in valen.items() if vale]


def _resumen(srv: Servicios, ctx: Contexto, fila: sqlite3.Row) -> dict:
    vigente = srv.config.version_datos
    guardadas = set((fila["etapas_guardadas"] or "").split(",")) - {""}
    if not guardadas:
        estado = "borrador"
    elif fila["version_minima"] < vigente:
        estado = "desactualizado"
    else:
        estado = "calculado"
    return {
        "id": fila["id"],
        "nombre": fila["nombre"],
        "tramite": fila["tramite"],
        "cliente": {"id": fila["cliente_id"], "nombre": fila["cliente_nombre"]}
        if fila["cliente_id"]
        else None,
        "responsable": {"id": fila["responsable_id"], "nombre": fila["responsable_nombre"]},
        "reservado": bool(fila["reservado"]),
        "permisos": permisos_de(ctx, fila),
        "estado": estado,
        "senales": senales(fila, srv.ahora()),
        "archivado": bool(fila["archivado"]),
        "etapas": [e for e in ETAPAS if e in guardadas],
        "version": fila["version"],
        "creado": _iso(fila["creado"]),
        "modificado": _iso(fila["modificado"]),
    }


def _leer(
    con: sqlite3.Connection, ctx: Contexto, caso_id: str, condicion: str, valores: list[object]
) -> sqlite3.Row:
    fila = con.execute(
        f"{SELECT_CASO} WHERE c.id = ? AND c.estudio_id = ? AND {condicion}",
        (ctx.usuario["id"], caso_id, ctx.estudio["id"], *valores),
    ).fetchone()
    if fila is None:
        raise ErrorApi(404, "NO_ENCONTRADO", NO_ENCONTRADO)
    return fila


def _buscar(
    con: sqlite3.Connection, ctx: Contexto, caso_id: str, accion: Accion | None = None
) -> sqlite3.Row:
    """El caso, si la persona puede verlo (404) y hacer `accion` (403). Toda ruta pasa por acá."""
    fila = _leer(con, ctx, caso_id, *visibles(ctx))
    if accion:
        exigir(ctx, fila, accion)
    return fila


def borrador_de(srv: Servicios, fila: sqlite3.Row) -> dict | None:
    if fila["borrador"] is None:
        return None
    return srv.cifrador.descifrar(fila["borrador"], f"{fila['id']}:borrador")


def resultados_de(srv: Servicios, con: sqlite3.Connection, caso_id: str) -> dict[str, dict]:
    """Los resultados guardados por etapa (esquema `ResultadoGuardado`), en el orden del hilo."""
    vigente = srv.config.version_datos
    resultados = {}
    filas = con.execute(
        "SELECT r.*, u.nombre AS guardado_por_nombre FROM resultados r "
        "JOIN usuarios u ON u.id = r.guardado_por WHERE r.caso_id = ?",
        (caso_id,),
    ).fetchall()
    for r in sorted(filas, key=lambda r: ETAPAS.index(r["etapa"])):
        contenido = srv.cifrador.descifrar(r["contenido"], f"{caso_id}:resultado:{r['etapa']}")
        resultados[r["etapa"]] = {
            "solicitud": contenido["solicitud"],
            "resultado": contenido["resultado"],
            "version_datos": r["version_datos"],
            "calculado": _iso(r["calculado"]),
            "desactualizado": r["version_datos"] < vigente,
            "guardado_por": {"id": r["guardado_por"], "nombre": r["guardado_por_nombre"]},
        }
        if r["constancias"]:
            resultados[r["etapa"]]["constancias"] = citadas(srv, con, r["constancias"])
    return resultados


def _completo(srv: Servicios, con: sqlite3.Connection, ctx: Contexto, fila: sqlite3.Row) -> dict:
    return {
        **_resumen(srv, ctx, fila),
        "borrador": borrador_de(srv, fila),
        "resultados": resultados_de(srv, con, fila["id"]),
    }


def _respuesta(
    srv: Servicios, con: sqlite3.Connection, ctx: Contexto, caso_id: str, estado: int = 200
) -> JSONResponse:
    """El caso después de leerlo o cambiarlo: ya se comprobó el permiso.

    No vuelve a filtrar por `visibles`: quien pasa un caso reservado a otra persona deja de verlo, y
    el cambio igual tiene que confirmarse.
    """
    caso = _completo(srv, con, ctx, _leer(con, ctx, caso_id, "1", []))
    encabezados = {"ETag": f'"{caso["version"]}"'}
    if estado == 201:
        encabezados["Location"] = f"/v1/casos/{caso_id}"
    return JSONResponse(caso, status_code=estado, headers=encabezados)


# --- Escritura --------------------------------------------------------------------------------


def version_pedida(if_match: str | None) -> int | None:
    if if_match is None:
        return None
    valor = if_match.strip().removeprefix("W/").strip('"')
    if not valor.isdigit():
        raise _invalida('If-Match tiene que ser la versión entre comillas, como "4".')
    return int(valor)


def _tocar(srv: Servicios, con: sqlite3.Connection, fila: sqlite3.Row, version: int | None) -> None:
    """Sube la versión. Si llegó `If-Match` y otra persona cambió el caso, 409 sin tocar nada."""
    if version is not None and version != fila["version"]:
        raise ErrorApi(409, "CONFLICTO", CONFLICTO)
    cambiadas = con.execute(
        "UPDATE casos SET version = version + 1, modificado = ? WHERE id = ? AND version = ?",
        (srv.ahora().isoformat(), fila["id"], fila["version"]),
    ).rowcount
    if not cambiadas:
        raise ErrorApi(409, "CONFLICTO", CONFLICTO)


def _verificar_responsable(con: sqlite3.Connection, ctx: Contexto, usuario_id: str) -> None:
    integrante = con.execute(
        "SELECT 1 FROM usuarios WHERE id = ? AND estudio_id = ?", (usuario_id, ctx.estudio["id"])
    ).fetchone()
    if integrante is None:
        raise _invalida("El responsable tiene que ser integrante del estudio.")


def _verificar_cliente(con: sqlite3.Connection, ctx: Contexto, cliente_id: str) -> None:
    cliente = con.execute(
        "SELECT 1 FROM clientes WHERE id = ? AND estudio_id = ?", (cliente_id, ctx.estudio["id"])
    ).fetchone()
    if cliente is None:
        raise _invalida("El cliente tiene que ser del estudio.")


def _verificar_borrador(borrador: dict | None) -> None:
    if borrador is not None and _tamano(borrador) > MAX_BORRADOR:
        raise _invalida("El borrador supera los 512 KiB.")


# --- Rutas ------------------------------------------------------------------------------------


@casos.get("/casos", operation_id="listarCasos")
def listar_casos(
    request: Request,
    estado: EstadoFiltro | None = None,
    tramite: Tramite | None = None,
    responsable: Annotated[str | None, Query(pattern=PATRON_ID)] = None,
    cliente: Annotated[str | None, Query(pattern=PATRON_ID)] = None,
    sin_cliente: bool = False,
    q: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    cursor: Annotated[str | None, Query(max_length=200)] = None,
    limite: Annotated[int, Query(ge=1, le=100)] = 50,
):
    if cliente and sin_cliente:
        raise _invalida("Pedí los casos de un cliente o los que no tienen, no las dos cosas.")
    srv = servicios(request)
    vigente = srv.config.version_datos
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        ve, valores_ve = visibles(ctx)
        condiciones = ["c.estudio_id = ?", "c.archivado = ?", ve]
        valores: list[object] = [ctx.estudio["id"], int(estado == "archivado"), *valores_ve]
        hay = "EXISTS (SELECT 1 FROM resultados r WHERE r.caso_id = c.id)"
        vieja = "EXISTS (SELECT 1 FROM resultados r WHERE r.caso_id = c.id AND r.version_datos < ?)"
        if estado == "borrador":
            condiciones.append(f"NOT {hay}")
        elif estado == "calculado":
            condiciones += [hay, f"NOT {vieja}"]
            valores.append(vigente)
        elif estado == "desactualizado":
            condiciones.append(vieja)
            valores.append(vigente)
        if tramite:
            condiciones.append("c.tramite = ?")
            valores.append(tramite)
        if responsable:
            condiciones.append("c.responsable_id = ?")
            valores.append(responsable)
        if cliente:
            condiciones.append("c.cliente_id = ?")
            valores.append(cliente)
        if sin_cliente:
            condiciones.append("c.cliente_id IS NULL")
        if q:
            condiciones.append(
                "(c.nombre_busqueda LIKE ? ESCAPE '\\' OR cl.nombre_busqueda LIKE ? ESCAPE '\\')"
            )
            valores += [patron_de_busqueda(q)] * 2
        if cursor:
            modificado, ultimo_id = _leer_cursor(cursor)
            condiciones.append("(c.modificado < ? OR (c.modificado = ? AND c.id < ?))")
            valores += [modificado, modificado, ultimo_id]
        filas = con.execute(
            SELECT_CASO
            + " WHERE "
            + " AND ".join(condiciones)
            + " ORDER BY c.modificado DESC, c.id DESC LIMIT ?",
            (ctx.usuario["id"], *valores, limite + 1),
        ).fetchall()
    pagina = filas[:limite]
    siguiente = _cursor(pagina[-1]) if len(filas) > limite else None
    return {"casos": [_resumen(srv, ctx, f) for f in pagina], "siguiente": siguiente}


def _cursor(fila: sqlite3.Row) -> str:
    crudo = json.dumps([fila["modificado"], fila["id"]], separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(crudo).decode().rstrip("=")


def _leer_cursor(cursor: str) -> tuple[str, str]:
    try:
        crudo = base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4))
        modificado, ultimo_id = json.loads(crudo)
        if isinstance(modificado, str) and isinstance(ultimo_id, str):
            return modificado, ultimo_id
    except (binascii.Error, ValueError, TypeError):
        pass
    raise _invalida("El cursor no es válido. Pedí la lista desde el principio.")


@casos.post("/casos", operation_id="crearCaso", status_code=201)
def crear_caso(request: Request, datos: CasoCreacionEntrada):
    if "borrador" in datos.model_fields_set and datos.borrador is None:
        raise _invalida("borrador tiene que ser un objeto; para no enviarlo, omitilo.")
    if "cliente_id" in datos.model_fields_set and datos.cliente_id is None:
        raise _invalida("cliente_id no puede ser null; para un caso sin cliente, omitilo.")
    _verificar_borrador(datos.borrador)
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir_suscripcion(request, ctx)
        responsable = datos.responsable_id or ctx.usuario["id"]
        _verificar_responsable(con, ctx, responsable)
        if datos.cliente_id:
            _verificar_cliente(con, ctx, datos.cliente_id)
        caso_id = nuevo_id("caso")
        ahora = srv.ahora().isoformat()
        borrador = (
            srv.cifrador.cifrar(datos.borrador, f"{caso_id}:borrador")
            if datos.borrador is not None
            else None
        )
        con.execute(
            "INSERT INTO casos (id, estudio_id, nombre, nombre_busqueda, tramite, responsable_id, "
            "cliente_id, reservado, version, creado, modificado, borrador) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)",
            (
                caso_id,
                ctx.estudio["id"],
                datos.nombre,
                normalizar(datos.nombre),
                datos.tramite,
                responsable,
                datos.cliente_id,
                int(datos.reservado),
                ahora,
                ahora,
                borrador,
            ),
        )
        return _respuesta(srv, con, ctx, caso_id, estado=201)


@casos.get("/casos/{caso_id}", operation_id="obtenerCaso")
def obtener_caso(request: Request, caso_id: IdCaso):
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        _buscar(con, ctx, caso_id)
        return _respuesta(srv, con, ctx, caso_id)


@casos.patch("/casos/{caso_id}", operation_id="modificarCaso")
def modificar_caso(
    request: Request,
    caso_id: IdCaso,
    datos: CasoModificacionEntrada,
    if_match: Annotated[str | None, Header(alias="If-Match")] = None,
):
    campos = datos.model_fields_set
    if not campos:
        raise _invalida("No llegó ningún campo para cambiar.")
    for campo in ("nombre", "responsable_id"):
        if campo in campos and getattr(datos, campo) is None:
            raise _invalida(f"{campo} no puede ser null.")
    _verificar_borrador(datos.borrador)
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir_suscripcion(request, ctx)
        fila = _buscar(con, ctx, caso_id, "editar")
        if "responsable_id" in campos:
            exigir(ctx, fila, "gestionar")
        if if_match is None:
            raise ErrorApi(
                428,
                "PRECONDICION_REQUERIDA",
                "Falta el encabezado If-Match con la versión del caso.",
            )
        _tocar(srv, con, fila, version_pedida(if_match))
        if "nombre" in campos:
            con.execute(
                "UPDATE casos SET nombre = ?, nombre_busqueda = ? WHERE id = ?",
                (datos.nombre, normalizar(datos.nombre), caso_id),
            )
        if "responsable_id" in campos:
            _verificar_responsable(con, ctx, datos.responsable_id)
            con.execute(
                "UPDATE casos SET responsable_id = ? WHERE id = ?", (datos.responsable_id, caso_id)
            )
            # Quien lleva el caso ya puede todo: un acceso más chico quedaría para cuando lo deje.
            con.execute(
                "DELETE FROM accesos_caso WHERE caso_id = ? AND usuario_id = ?",
                (caso_id, datos.responsable_id),
            )
            soltar_tareas(con, ctx.estudio["id"])
        if "cliente_id" in campos:
            if datos.cliente_id is not None:
                _verificar_cliente(con, ctx, datos.cliente_id)
            con.execute("UPDATE casos SET cliente_id = ? WHERE id = ?", (datos.cliente_id, caso_id))
        if "borrador" in campos:
            borrador = (
                srv.cifrador.cifrar(datos.borrador, f"{caso_id}:borrador")
                if datos.borrador is not None
                else None
            )
            con.execute("UPDATE casos SET borrador = ? WHERE id = ?", (borrador, caso_id))
        return _respuesta(srv, con, ctx, caso_id)


@casos.delete("/casos/{caso_id}", operation_id="borrarCaso", status_code=204)
def borrar_caso(request: Request, caso_id: IdCaso):
    with servicios(request).almacen.transaccion() as con:
        ctx = autenticar(request, con)
        fila = _buscar(con, ctx, caso_id, "borrar")
        if not fila["archivado"]:
            raise ErrorApi(409, "CONFLICTO", "Archivá el caso antes de borrarlo.")
        con.execute("DELETE FROM casos WHERE id = ?", (caso_id,))
    return Response(status_code=204)


@casos.put("/casos/{caso_id}/resultados/{etapa}", operation_id="guardarResultado")
def guardar_resultado(
    request: Request,
    caso_id: IdCaso,
    etapa: Etapa,
    datos: ResultadoEntrada,
    if_match: Annotated[str | None, Header(alias="If-Match")] = None,
):
    declarada = datos.resultado.get("version_datos")
    if isinstance(declarada, str) and declarada != datos.version_datos:
        raise _invalida(
            f"La versión de los datos ({datos.version_datos}) no coincide con la del resultado "
            f"({declarada})."
        )
    if len(set(datos.constancias)) != len(datos.constancias):
        raise _invalida("Una constancia está repetida en constancias.")
    contenido = {"solicitud": datos.solicitud, "resultado": datos.resultado}
    if _tamano(contenido) > MAX_RESULTADO:
        raise _invalida("La solicitud y el resultado superan los 2 MiB.")
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir_suscripcion(request, ctx)
        fila = _buscar(con, ctx, caso_id, "editar")
        for constancia_id, respuesta in respuesta_sellada(
            srv, con, caso_id, datos.constancias
        ).items():
            if not contiene(datos.resultado, respuesta):
                raise _invalida(
                    f"La respuesta de la constancia {srv.sellador.codigo(constancia_id)} no está "
                    "en el resultado: guardá lo que devolvió el servidor al sellar el cálculo."
                )
        _tocar(srv, con, fila, version_pedida(if_match))
        con.execute(
            "INSERT INTO resultados (caso_id, etapa, contenido, version_datos, calculado, "
            "guardado_por, constancias) VALUES (?, ?, ?, ?, ?, ?, ?) "
            "ON CONFLICT (caso_id, etapa) DO UPDATE SET contenido = excluded.contenido, "
            "version_datos = excluded.version_datos, calculado = excluded.calculado, "
            "guardado_por = excluded.guardado_por, constancias = excluded.constancias",
            (
                caso_id,
                etapa,
                srv.cifrador.cifrar(contenido, f"{caso_id}:resultado:{etapa}"),
                datos.version_datos,
                srv.ahora().isoformat(),
                ctx.usuario["id"],
                json.dumps(datos.constancias) if datos.constancias else None,
            ),
        )
        return _respuesta(srv, con, ctx, caso_id)


@casos.delete("/casos/{caso_id}/resultados/{etapa}", operation_id="borrarResultado")
def borrar_resultado(
    request: Request,
    caso_id: IdCaso,
    etapa: Etapa,
    if_match: Annotated[str | None, Header(alias="If-Match")] = None,
):
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir_suscripcion(request, ctx)
        fila = _buscar(con, ctx, caso_id, "editar")
        existe = con.execute(
            "SELECT 1 FROM resultados WHERE caso_id = ? AND etapa = ?", (caso_id, etapa)
        ).fetchone()
        if existe:
            _tocar(srv, con, fila, version_pedida(if_match))
            con.execute("DELETE FROM resultados WHERE caso_id = ? AND etapa = ?", (caso_id, etapa))
        elif version_pedida(if_match) not in (None, fila["version"]):
            raise ErrorApi(409, "CONFLICTO", CONFLICTO)
        return _respuesta(srv, con, ctx, caso_id)


def _archivar(request: Request, caso_id: str, archivado: bool) -> JSONResponse:
    """Se puede con la suscripción vencida. Si ya estaba así, no cambia nada."""
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        fila = _buscar(con, ctx, caso_id, "archivar")
        if bool(fila["archivado"]) != archivado:
            _tocar(srv, con, fila, None)
            con.execute("UPDATE casos SET archivado = ? WHERE id = ?", (int(archivado), caso_id))
        return _respuesta(srv, con, ctx, caso_id)


@casos.post("/casos/{caso_id}/archivo", operation_id="archivarCaso")
def archivar_caso(request: Request, caso_id: IdCaso):
    return _archivar(request, caso_id, True)


@casos.delete("/casos/{caso_id}/archivo", operation_id="restaurarCaso")
def restaurar_caso(request: Request, caso_id: IdCaso):
    return _archivar(request, caso_id, False)
