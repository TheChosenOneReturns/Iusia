"""Identificador de solicitud, registro de accesos y cabeceras de seguridad.

Middleware ASGI puro (sin BaseHTTPMiddleware) que envuelve a todo el servicio:

- **X-Request-ID:** acepta el del proxy si es un identificador corto y seguro; si no, genera uno.
  Vuelve en la respuesta y queda en `request.state.id_solicitud`, para cruzar un reclamo con el
  registro.
- **Registro de accesos:** una línea JSON por solicitud en el logger `iusia.acceso`, con método,
  plantilla de la ruta (`/v1/casos/{caso_id}`, nunca el id real), estado, duración e id. No
  registra cuerpos, consultas, cookies, IP ni datos de la cuenta: los casos son datos personales
  (Ley 25.326).
- **Cabeceras de seguridad** en toda respuesta, y `Cache-Control: no-store` en todo /v1 salvo los
  datos públicos (salud, montos, índices, regímenes, manifiesto y clave pública): un cálculo, un
  caso o una verificación no pueden quedar en la
  caché de un proxy ni del navegador.
"""

import json
import logging
import re
import time
import uuid

from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Message, Receive, Scope, Send

CABECERA_ID = "X-Request-ID"
PATRON_ID = re.compile(r"^[A-Za-z0-9._-]{8,64}$")

CABECERAS_SEGURIDAD = (
    ("X-Content-Type-Options", "nosniff"),
    ("Referrer-Policy", "no-referrer"),
    ("X-Frame-Options", "DENY"),
)
CSP_API = "default-src 'none'; frame-ancestors 'none'"
"""Solo para /v1: respuestas JSON que no cargan nada. /docs necesita scripts y queda afuera."""

RUTAS_PUBLICAS = (
    "/v1/salud",
    "/v1/montos/",
    "/v1/indices/",
    "/v1/regimenes-diferenciales",
    "/v1/datos/manifiesto",
    "/v1/constancias/clave-publica",
)
"""Datos oficiales iguales para todos: se pueden guardar en caché."""

registro = logging.getLogger("iusia.acceso")


def id_de_solicitud(entrante: str | None) -> str:
    if entrante and PATRON_ID.match(entrante):
        return entrante
    return uuid.uuid4().hex


def es_privada(metodo: str, ruta: str) -> bool:
    if not ruta.startswith("/v1/"):
        return False
    return not (metodo in ("GET", "HEAD") and ruta.startswith(RUTAS_PUBLICAS))


def plantilla_de_ruta(scope: Scope) -> str:
    """La ruta declarada, sin valores: el id de un caso no va al registro."""
    ruta = scope.get("route")
    return getattr(ruta, "path", None) or "(sin ruta)"


class Observabilidad:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        entrante = None
        for nombre, valor in scope.get("headers", ()):
            if nombre == b"x-request-id":
                entrante = valor.decode("latin-1")
                break
        id_solicitud = id_de_solicitud(entrante)
        scope.setdefault("state", {})["id_solicitud"] = id_solicitud
        metodo = scope["method"]
        privada = es_privada(metodo, scope["path"])
        inicio = time.perf_counter()
        estado = 500

        async def enviar(mensaje: Message) -> None:
            nonlocal estado
            if mensaje["type"] == "http.response.start":
                estado = mensaje["status"]
                cabeceras = MutableHeaders(scope=mensaje)
                cabeceras[CABECERA_ID] = id_solicitud
                for nombre, valor in CABECERAS_SEGURIDAD:
                    cabeceras.setdefault(nombre, valor)
                if scope["path"].startswith("/v1/"):
                    cabeceras.setdefault("Content-Security-Policy", CSP_API)
                if privada:
                    cabeceras["Cache-Control"] = "no-store"
            await send(mensaje)

        excepcion = None
        try:
            await self.app(scope, receive, enviar)
        except Exception as error:
            excepcion = type(error).__name__
            raise
        finally:
            linea = {
                "evento": "solicitud",
                "id": id_solicitud,
                "metodo": metodo,
                "ruta": plantilla_de_ruta(scope),
                "estado": estado,
                "ms": round((time.perf_counter() - inicio) * 1000, 1),
            }
            if excepcion:
                linea["excepcion"] = excepcion
            # Una descarga por partes ya mandó su 200 cuando falla. Que la persona la cancele no es
            # una falla.
            fallo = estado >= 500 or excepcion not in (None, "ClientDisconnect")
            nivel = logging.ERROR if fallo else logging.INFO
            registro.log(nivel, json.dumps(linea, ensure_ascii=False))
