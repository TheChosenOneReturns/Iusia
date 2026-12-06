"""Constancias selladas y verificación pública (T-59, #197; contrato T-58).

El servidor corre el motor con la misma función que el endpoint público del cálculo, así que la
respuesta sellada es idéntica a la que daría `POST /v1/haber-inicial` (o el que corresponda). Las
constancias se agregan a la cadena del estudio y nunca cambian; ver `persistencia/constancias.py`.
"""

import sqlite3
from collections.abc import Callable
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Path, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ValidationError

from api.casos import NO_ENCONTRADA, IdCaso, _buscar, citada
from api.cuentas import _Estricto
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
from motor import VERSION_MOTOR
from persistencia import constancias as cadena
from persistencia.base import instante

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

VERIFICACIONES_POR_MINUTO = 30
CODIGO_INVALIDO = "No hay una constancia con ese código. Revisá que esté completo y sin errores."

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


def _detalle(srv: Servicios, con: sqlite3.Connection, caso_id: str, constancia_id: str) -> dict:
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
        _buscar(con, ctx, caso_id)
        respuesta, _ = _correr(request, datos.calculo, datos.solicitud)
        declarada = respuesta.get("version_datos")
        sello = cadena.Sello(
            calculo=datos.calculo,
            solicitud=datos.solicitud,
            respuesta=respuesta,
            version_motor=VERSION_MOTOR,
            commit=srv.config.commit,
            version_datos=declarada if isinstance(declarada, str) else srv.config.version_datos,
            huella_datos=huella_de_los_datos(request),
        )
        constancia_id = cadena.emitir(
            con,
            srv.sellador,
            srv.cifrador,
            estudio_id=ctx.estudio["id"],
            caso_id=caso_id,
            usuario_id=ctx.usuario["id"],
            creada=instante(srv.ahora()),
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
