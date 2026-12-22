"""Constancias selladas y verificación pública (T-59, #197; contrato T-58).

El servidor corre el motor con la misma función que el endpoint público del cálculo, así que la
respuesta sellada es idéntica a la que daría `POST /v1/haber-inicial` (o el que corresponda). Las
constancias se agregan a la cadena del estudio y nunca cambian; ver `persistencia/constancias.py`.

Una constancia se puede reproducir con el motor y los datos actuales, y dos del mismo caso se
pueden comparar (T-62, #205; contrato T-61). Las diferencias salen de `api/diferencias.py`.
"""

import sqlite3
from collections.abc import Callable
from typing import Annotated, Any, Literal

from documentos.pdf import documento_pdf
from documentos.planilla import documento_xlsx
from fastapi import APIRouter, Path, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from motor import VERSION_MOTOR
from motor.tipos import dentro_de
from persistencia import constancias as cadena
from persistencia.base import instante
from persistencia.sellos import canonico, huella
from pydantic import BaseModel, ValidationError

from api.casos import NO_ENCONTRADA, IdCaso, _buscar, citada
from api.cuentas import _Estricto
from api.diferencias import (
    diferencias_de_datos,
    diferencias_de_motor,
    diferencias_de_respuesta,
    diferencias_de_solicitud,
)
from api.errores import ErrorApi
from api.estudio import PATRON_ID
from api.rutas import (
    calcular_haber,
    calcular_movilidad_legal,
    calcular_pension_por_fallecimiento,
    calcular_retiro,
    liquidar,
    planificar,
)
from api.sesion import Servicios, autenticar, exigir_suscripcion, ip, limitar, servicios
from api.solicitudes import (
    HaberInicialEntrada,
    LiquidacionEntrada,
    MoratoriaEntrada,
    MovilidadEntrada,
    PensionEntrada,
    RetiroInvalidezEntrada,
)

Calculo = Literal[
    "haber_inicial", "retiro_invalidez", "pension", "movilidad", "liquidacion", "moratoria"
]
IdConstancia = Annotated[str, Path(pattern=PATRON_ID)]

CALCULOS: dict[str, tuple[type[BaseModel], Callable[[Request, Any], dict], str]] = {
    "haber_inicial": (HaberInicialEntrada, calcular_haber, "/v1/haber-inicial"),
    "retiro_invalidez": (RetiroInvalidezEntrada, calcular_retiro, "/v1/retiro-invalidez"),
    "pension": (PensionEntrada, calcular_pension_por_fallecimiento, "/v1/pension"),
    "movilidad": (MovilidadEntrada, calcular_movilidad_legal, "/v1/movilidad"),
    "liquidacion": (LiquidacionEntrada, liquidar, "/v1/liquidacion"),
    "moratoria": (MoratoriaEntrada, planificar, "/v1/moratoria"),
}
"""Cada cálculo sellable: su esquema de entrada, la función del endpoint público y su ruta."""

NOMBRES: dict[str, str] = {
    "haber_inicial": "haber inicial",
    "retiro_invalidez": "retiro por invalidez",
    "pension": "pensión",
    "movilidad": "movilidad",
    "liquidacion": "liquidación",
    "moratoria": "moratoria",
}

VERIFICACIONES_POR_MINUTO = 30
CODIGO_INVALIDO = "No hay una constancia con ese código. Revisá que esté completo y sin errores."
NO_SE_REPRODUJO = (
    "Con la misma versión del motor y los mismos datos, la respuesta no salió idéntica a la "
    "sellada. La constancia vale por lo que selló; avisá a soporte para revisar el motor."
)

constancias = APIRouter(prefix="/v1", tags=["constancias"])


class ConstanciaSolicitudEntrada(_Estricto):
    calculo: Calculo
    solicitud: dict[str, Any]


def huella_de_los_datos(request: Request) -> str:
    return f"sha256:{request.app.state.manifiesto.huella}"


def _correr(request: Request, calculo: str, solicitud: dict) -> tuple[dict, str]:
    """Valida la solicitud con el esquema de su cálculo y corre el motor como el endpoint."""
    entrada_cls, funcion, endpoint = CALCULOS[calculo]
    try:
        entrada = entrada_cls.model_validate(solicitud)
    except ValidationError as error:
        raise RequestValidationError(
            [{**e, "loc": ("solicitud", *e["loc"])} for e in error.errors(include_url=False)]
        ) from error
    with dentro_de("solicitud"):
        return jsonable_encoder(funcion(request, entrada)), endpoint


def _a_contrato(srv: Servicios, fila: sqlite3.Row) -> dict:
    """Esquema `Constancia`."""
    calculado_por = (
        {"id": fila["calculado_por"], "nombre": fila["calculado_por_nombre"]}
        if fila["calculado_por_nombre"] is not None
        else None
    )
    return {
        **citada(srv, fila),
        "endpoint": CALCULOS[fila["calculo"]][2],
        "secuencia": fila["secuencia"],
        "calculado_por": calculado_por,
        "version_motor": fila["version_motor"],
        "commit": fila["commit_motor"],
        "version_datos": fila["version_datos"],
        "huella_datos": fila["huella_datos"],
        "huella_solicitud": fila["huella_solicitud"],
        "huella_respuesta": fila["huella_respuesta"],
        "huella_anterior": fila["huella_anterior"],
        "huella_registro": fila["huella_registro"],
        "firma": fila["firma"],
    }


SELECT_CONSTANCIA = """
    SELECT c.*, u.nombre AS calculado_por_nombre
    FROM constancias c LEFT JOIN usuarios u ON u.id = c.calculado_por
"""


def _leer(
    srv: Servicios, con: sqlite3.Connection, caso_id: str, constancia_id: str
) -> tuple[sqlite3.Row, dict]:
    """La fila de la constancia del caso y su contenido descifrado (`solicitud` y `respuesta`)."""
    fila = con.execute(
        SELECT_CONSTANCIA + " WHERE c.id = ? AND c.caso_id = ?", (constancia_id, caso_id)
    ).fetchone()
    guardado = con.execute(
        "SELECT contenido FROM constancias_contenido WHERE constancia_id = ? AND caso_id = ?",
        (constancia_id, caso_id),
    ).fetchone()
    if fila is None or guardado is None:
        raise ErrorApi(404, "NO_ENCONTRADO", NO_ENCONTRADA)
    contenido = srv.cifrador.descifrar(
        guardado["contenido"], cadena.lugar_del_contenido(caso_id, constancia_id)
    )
    return fila, contenido


def _lado(srv: Servicios, fila: sqlite3.Row) -> dict:
    """Esquema `LadoComparado`."""
    return {
        "id": fila["id"],
        "codigo_verificacion": srv.sellador.codigo(fila["id"]),
        "secuencia": fila["secuencia"],
        "creada": fila["creada"],
        "version_motor": fila["version_motor"],
        "commit": fila["commit_motor"],
        "version_datos": fila["version_datos"],
        "huella_datos": fila["huella_datos"],
        "huella_solicitud": fila["huella_solicitud"],
        "huella_respuesta": fila["huella_respuesta"],
    }


def _version_datos(srv: Servicios, respuesta: dict) -> str:
    """La que declara la respuesta (casi todos los cálculos) o, si no declara, la del servicio."""
    declarada = respuesta.get("version_datos")
    return declarada if isinstance(declarada, str) else srv.config.version_datos


def _tablas_actuales(request: Request) -> list[dict]:
    return request.app.state.manifiesto.a_dict()["tablas"]


def _detalle(srv: Servicios, con: sqlite3.Connection, caso_id: str, constancia_id: str) -> dict:
    fila, contenido = _leer(srv, con, caso_id, constancia_id)
    return {
        **_a_contrato(srv, fila),
        "solicitud": contenido["solicitud"],
        "resultado": contenido["respuesta"],
    }


# --- Rutas con sesión -------------------------------------------------------------------------


@constancias.post("/casos/{caso_id}/constancias", operation_id="emitirConstancia", status_code=201)
def emitir_constancia(request: Request, caso_id: IdCaso, datos: ConstanciaSolicitudEntrada):
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        exigir_suscripcion(request, ctx)
        _buscar(con, ctx, caso_id, "emitir")
        respuesta, _ = _correr(request, datos.calculo, datos.solicitud)
        sello = cadena.Sello(
            calculo=datos.calculo,
            solicitud=datos.solicitud,
            respuesta=respuesta,
            version_motor=VERSION_MOTOR,
            commit=srv.config.commit,
            version_datos=_version_datos(srv, respuesta),
            huella_datos=huella_de_los_datos(request),
        )
        creada = instante(srv.ahora())
        cadena.registrar_manifiesto(con, sello.huella_datos, _tablas_actuales(request), creada)
        constancia_id = cadena.emitir(
            con,
            srv.sellador,
            srv.cifrador,
            estudio_id=ctx.estudio["id"],
            caso_id=caso_id,
            usuario_id=ctx.usuario["id"],
            creada=creada,
            sello=sello,
        )
        cuerpo = _detalle(srv, con, caso_id, constancia_id)
    return JSONResponse(
        cuerpo,
        status_code=201,
        headers={"Location": f"/v1/casos/{caso_id}/constancias/{constancia_id}"},
    )


@constancias.get("/casos/{caso_id}/constancias", operation_id="listarConstancias")
def listar_constancias(request: Request, caso_id: IdCaso):
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        _buscar(con, ctx, caso_id)
        filas = con.execute(
            SELECT_CONSTANCIA
            + " WHERE c.caso_id = ? AND c.estudio_id = ? ORDER BY c.secuencia DESC",
            (caso_id, ctx.estudio["id"]),
        ).fetchall()
        return {"constancias": [_a_contrato(srv, f) for f in filas]}


@constancias.get("/casos/{caso_id}/constancias/{constancia_id}", operation_id="obtenerConstancia")
def obtener_constancia(request: Request, caso_id: IdCaso, constancia_id: IdConstancia):
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        _buscar(con, ctx, caso_id)
        return _detalle(srv, con, caso_id, constancia_id)


DOCUMENTOS: dict[str, tuple[str, Callable[[dict], bytes]]] = {
    "pdf": ("application/pdf", documento_pdf),
    "xlsx": ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", documento_xlsx),
}
"""Cada formato del documento de entrega (B-15): su tipo y quién lo arma."""
MAXIMO_DOCUMENTO = 10 * 1024 * 1024
"""Lo más grande que acepta la verificación de un archivo: 10 MB."""


@constancias.get(
    "/casos/{caso_id}/constancias/{constancia_id}/documento",
    operation_id="descargarDocumentoConstancia",
)
def descargar_documento(
    request: Request,
    caso_id: IdCaso,
    constancia_id: IdConstancia,
    formato: Literal["pdf", "xlsx"] = "pdf",
):
    """El PDF/A o el Excel de la constancia. Guarda su huella para `verificarDocumento`."""
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        _buscar(con, ctx, caso_id)
        detalle = _detalle(srv, con, caso_id, constancia_id)
    tipo, armar = DOCUMENTOS[formato]
    archivo = armar(detalle)
    huella_archivo = huella(archivo)
    with srv.almacen.transaccion() as con:
        con.execute(
            "INSERT OR IGNORE INTO documentos_emitidos (huella, constancia_id, formato, emitido) "
            "VALUES (?, ?, ?, ?)",
            (huella_archivo, constancia_id, formato, instante(srv.ahora())),
        )
    nombre = f"iusia-{detalle['codigo_verificacion']}.{formato}"
    return Response(
        archivo,
        media_type=tipo,
        headers={
            "Content-Disposition": f'attachment; filename="{nombre}"',
            "X-Iusia-Huella": huella_archivo,
        },
    )


@constancias.post(
    "/casos/{caso_id}/constancias/{constancia_id}/reproduccion",
    operation_id="reproducirConstancia",
)
def reproducir_constancia(request: Request, caso_id: IdCaso, constancia_id: IdConstancia):
    """Vuelve a correr la solicitud sellada. No emite una constancia ni cambia el caso."""
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        _buscar(con, ctx, caso_id)
        fila, contenido = _leer(srv, con, caso_id, constancia_id)
        tablas_selladas = cadena.tablas_del_manifiesto(con, fila["huella_datos"])
    # Afuera de la transacción: el motor no necesita la base, y así no la bloquea mientras corre.
    respuesta, _ = _correr(request, fila["calculo"], contenido["solicitud"])
    huella_respuesta = huella(canonico(respuesta))
    identica = huella_respuesta == fila["huella_respuesta"]
    huella_actual = huella_de_los_datos(request)
    motor = diferencias_de_motor(fila["version_motor"], VERSION_MOTOR)
    datos = diferencias_de_datos(
        fila["huella_datos"], huella_actual, tablas_selladas, _tablas_actuales(request)
    )
    # Con el mismo motor y los mismos datos tiene que dar idéntico: si no, es un problema del motor.
    anomala = not identica and motor["igual"] and datos["igual"]
    return {
        "calculo": fila["calculo"],
        "constancia": _lado(srv, fila),
        "actual": {
            "version_motor": VERSION_MOTOR,
            "commit": srv.config.commit,
            "version_datos": _version_datos(srv, respuesta),
            "huella_datos": huella_actual,
            "huella_respuesta": huella_respuesta,
        },
        "identica": identica,
        "motor": motor,
        "datos": datos,
        "respuesta": diferencias_de_respuesta(fila["calculo"], contenido["respuesta"], respuesta),
        "resultado": respuesta,
        "advertencias": [NO_SE_REPRODUJO] if anomala else [],
    }


@constancias.get(
    "/casos/{caso_id}/constancias/{constancia_id}/diferencias/{comparada_id}",
    operation_id="compararConstancias",
)
def comparar_constancias(
    request: Request, caso_id: IdCaso, constancia_id: IdConstancia, comparada_id: IdConstancia
):
    """A es la constancia de la ruta y B, la comparada; las diferencias son B − A."""
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        _buscar(con, ctx, caso_id)
        fila_a, contenido_a = _leer(srv, con, caso_id, constancia_id)
        fila_b, contenido_b = _leer(srv, con, caso_id, comparada_id)
        if fila_a["calculo"] != fila_b["calculo"]:
            raise ErrorApi(
                422,
                "SOLICITUD_INVALIDA",
                "Solo se comparan constancias del mismo cálculo: una es de "
                f"{NOMBRES[fila_a['calculo']]} y la otra, de {NOMBRES[fila_b['calculo']]}.",
            )
        tablas_a = cadena.tablas_del_manifiesto(con, fila_a["huella_datos"])
        tablas_b = cadena.tablas_del_manifiesto(con, fila_b["huella_datos"])
    calculo = fila_a["calculo"]
    return {
        "calculo": calculo,
        "a": _lado(srv, fila_a),
        "b": _lado(srv, fila_b),
        "motor": diferencias_de_motor(fila_a["version_motor"], fila_b["version_motor"]),
        "datos": diferencias_de_datos(
            fila_a["huella_datos"], fila_b["huella_datos"], tablas_a, tablas_b
        ),
        "solicitud": diferencias_de_solicitud(contenido_a["solicitud"], contenido_b["solicitud"]),
        "respuesta": diferencias_de_respuesta(
            calculo, contenido_a["respuesta"], contenido_b["respuesta"]
        ),
    }


# --- Rutas públicas ---------------------------------------------------------------------------


@constancias.get("/constancias/clave-publica", operation_id="obtenerClavePublica")
def obtener_clave_publica(request: Request):
    return servicios(request).sellador.a_contrato()


@constancias.get("/verificacion/{codigo}", operation_id="verificarConstancia")
def verificar_constancia(
    request: Request, codigo: Annotated[str, Path(min_length=8, max_length=40)]
):
    """Sin datos personales ni importes. Cuenta también las consultas con códigos que no existen."""
    srv = servicios(request)
    limitar(request, (f"verificacion-ip:{ip(request)}", VERIFICACIONES_POR_MINUTO, 60))
    constancia_id = srv.sellador.id_del_codigo(codigo)
    with srv.almacen.transaccion() as con:
        fila = (
            con.execute("SELECT * FROM constancias WHERE id = ?", (constancia_id,)).fetchone()
            if constancia_id
            else None
        )
        if fila is None:
            raise ErrorApi(404, "NO_ENCONTRADO", CODIGO_INVALIDO)
        return {
            "codigo_verificacion": srv.sellador.codigo(fila["id"]),
            "calculo": fila["calculo"],
            "creada": fila["creada"],
            "version_motor": fila["version_motor"],
            "commit": fila["commit_motor"],
            "version_datos": fila["version_datos"],
            "huella_datos": fila["huella_datos"],
            "huella_solicitud": fila["huella_solicitud"],
            "huella_respuesta": fila["huella_respuesta"],
            "huella_anterior": fila["huella_anterior"],
            "huella_registro": fila["huella_registro"],
            "firma": fila["firma"],
            "registro_integro": cadena.registro_integro(con, fila),
            "firma_valida": cadena.firma_valida(srv.sellador, fila),
        }


@constancias.post("/verificacion/{codigo}/documento", operation_id="verificarDocumento")
async def verificar_documento(
    request: Request, codigo: Annotated[str, Path(min_length=8, max_length=40)]
):
    """¿Es este archivo, byte a byte, uno que el servidor entregó para la constancia? (B-13)"""
    srv = servicios(request)
    limitar(request, (f"verificacion-ip:{ip(request)}", VERIFICACIONES_POR_MINUTO, 60))
    declarado = request.headers.get("content-length")
    if declarado and declarado.isdigit() and int(declarado) > MAXIMO_DOCUMENTO:
        raise ErrorApi(422, "SOLICITUD_INVALIDA", "El archivo pesa más de 10 MB.")
    archivo = await request.body()
    if not archivo or len(archivo) > MAXIMO_DOCUMENTO:
        raise ErrorApi(
            422, "SOLICITUD_INVALIDA", "Mandá el archivo descargado de Iusia, de hasta 10 MB."
        )
    constancia_id = srv.sellador.id_del_codigo(codigo)
    huella_archivo = huella(archivo)
    with srv.almacen.transaccion() as con:
        existe = (
            con.execute("SELECT 1 FROM constancias WHERE id = ?", (constancia_id,)).fetchone()
            if constancia_id
            else None
        )
        if existe is None:
            raise ErrorApi(404, "NO_ENCONTRADO", CODIGO_INVALIDO)
        emitido = con.execute(
            "SELECT formato, emitido FROM documentos_emitidos "
            "WHERE huella = ? AND constancia_id = ?",
            (huella_archivo, constancia_id),
        ).fetchone()
    cuerpo = {
        "codigo_verificacion": srv.sellador.codigo(constancia_id),
        "huella": huella_archivo,
        "coincide": emitido is not None,
    }
    if emitido is not None:
        cuerpo |= {"formato": emitido["formato"], "emitido": emitido["emitido"]}
    return cuerpo
