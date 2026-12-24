"""Tope del cuerpo de una solicitud, declarado o no.

Con `Content-Length` se rechaza sin leer. Sin él (`Transfer-Encoding: chunked`) se cuenta lo que
llega y se corta al pasar el tope: si no, alcanzaría con no decir cuánto mide para llenar la
memoria.
"""

import re

from fastapi.exceptions import HTTPException
from starlette.types import ASGIApp, Message, Receive, Scope, Send

MIB = 1024 * 1024
MAX_CUERPO = 4 * MIB
"""Un resultado guardado puede llegar a 2 MiB."""
MAX_DOCUMENTO = 10 * MIB
"""Lo más grande que acepta la verificación de un archivo (`verificarDocumento`)."""
RUTA_DE_DOCUMENTO = re.compile(r"^/v1/verificacion/[^/]+/documento$")


def tope_de(ruta: str) -> tuple[int, str]:
    if RUTA_DE_DOCUMENTO.match(ruta):
        return MAX_DOCUMENTO, "El archivo pesa más de 10 MB."
    return MAX_CUERPO, "La solicitud supera los 4 MiB."


class LimiteDeCuerpo:
    """Middleware ASGI puro: el corte llega a la ruta como un 422 del contrato."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        tope, mensaje = tope_de(scope["path"])
        declarado = next((v for n, v in scope["headers"] if n == b"content-length"), b"")
        demasiado = declarado.isdigit() and int(declarado) > tope
        recibido = 0

        async def recibir() -> Message:
            nonlocal recibido
            if demasiado:
                raise HTTPException(422, mensaje)
            parte = await receive()
            recibido += len(parte.get("body", b""))
            if recibido > tope:
                raise HTTPException(422, mensaje)
            return parte

        await self.app(scope, recibir, send)
