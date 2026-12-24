"""Traduce los errores de FastAPI al esquema `Error` del contrato."""

from decimal import InvalidOperation

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from api.esquemas import DetalleError, Error
from api.problemas import campo_de, problema_de
from motor import DatosFaltantes, ErrorDeSolicitud
from tablas import SinDatos

CODIGOS_POR_ESTADO = {404: "SIN_DATOS", 405: "METODO_NO_PERMITIDO", 422: "SOLICITUD_INVALIDA"}


class ErrorApi(Exception):
    """Error de sesión, estudio o casos con su código del contrato (401, 402, 403, 404, 409...)."""

    def __init__(self, estado: int, codigo: str, mensaje: str, encabezados: dict | None = None):
        super().__init__(mensaje)
        self.estado = estado
        self.codigo = codigo
        self.mensaje = mensaje
        self.encabezados = encabezados or {}


def _respuesta(estado: int, error: Error) -> JSONResponse:
    return JSONResponse(status_code=estado, content=error.model_dump(exclude_none=True))


async def _validacion(_: Request, exc: RequestValidationError) -> JSONResponse:
    detalles = [DetalleError(campo=campo_de(e), problema=problema_de(e)) for e in exc.errors()]
    error = Error(
        codigo="SOLICITUD_INVALIDA",
        mensaje="La solicitud no cumple el contrato.",
        detalles=detalles,
    )
    return _respuesta(422, error)


async def _http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
    if exc.status_code == 400:
        # El cuerpo no se pudo leer (JSON mal formado o mal codificado): para el contrato es una
        # solicitud inválida, como cualquier otra.
        error = Error(codigo="SOLICITUD_INVALIDA", mensaje="El cuerpo no es JSON válido en UTF-8.")
        return _respuesta(422, error)
    codigo = CODIGOS_POR_ESTADO.get(exc.status_code, "ERROR")
    mensaje = exc.detail if isinstance(exc.detail, str) else "Error en la solicitud."
    if exc.status_code == 404 and mensaje == "Not Found":
        mensaje = "No existe el recurso pedido."
    return _respuesta(exc.status_code, Error(codigo=codigo, mensaje=mensaje))


async def _sin_datos(_: Request, exc: Exception) -> JSONResponse:
    """Faltan tablas oficiales para el período o el cálculo pedido."""
    return _respuesta(404, Error(codigo="SIN_DATOS", mensaje=str(exc)))


async def _solicitud_incoherente(_: Request, exc: ErrorDeSolicitud) -> JSONResponse:
    """La solicitud cumple el esquema pero no permite calcular. Si se sabe qué dato corregir,
    va en `detalles`."""
    detalles = [DetalleError(campo=exc.campo, problema=str(exc))] if exc.campo else None
    return _respuesta(422, Error(codigo="SOLICITUD_INVALIDA", mensaje=str(exc), detalles=detalles))


RESULTADO_ENORME = (
    "Los números cargados son demasiado grandes: el resultado no entra en el cálculo. "
    "Revisá las cifras de los importes."
)


async def _desborde(_: Request, exc: InvalidOperation) -> JSONResponse:
    """Una cuenta que pasa las 28 cifras de precisión, por ejemplo un importe enorme por un índice.

    Solo ese caso: `decimal` marca aparte la división indefinida o un texto que no es un número, que
    serían una falla del motor y tienen que seguir viéndose como un 500."""
    if exc.args != ([InvalidOperation],):
        raise exc
    return _respuesta(422, Error(codigo="SOLICITUD_INVALIDA", mensaje=RESULTADO_ENORME))


async def _error_api(_: Request, exc: ErrorApi) -> JSONResponse:
    respuesta = _respuesta(exc.estado, Error(codigo=exc.codigo, mensaje=exc.mensaje))
    respuesta.headers.update(exc.encabezados)
    return respuesta


def registrar_manejadores(app: FastAPI) -> None:
    app.add_exception_handler(ErrorApi, _error_api)
    app.add_exception_handler(RequestValidationError, _validacion)
    app.add_exception_handler(StarletteHTTPException, _http)
    app.add_exception_handler(SinDatos, _sin_datos)
    app.add_exception_handler(DatosFaltantes, _sin_datos)
    app.add_exception_handler(ErrorDeSolicitud, _solicitud_incoherente)
    app.add_exception_handler(InvalidOperation, _desborde)
