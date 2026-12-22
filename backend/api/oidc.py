"""OpenID Connect con Google, del lado del servidor (T-89, #260): PKCE, canje del código y ID token.

Sin dependencias nuevas: la biblioteca estándar alcanza. El ID token llega directo del endpoint de
tokens de Google, por TLS y con el secreto del cliente, así que no hace falta verificar su firma:
alcanza con validar sus claims (OIDC Core 3.1.3.7, punto 6; developers.google.com/identity).
"""

import base64
import binascii
import hashlib
import json
import re
import secrets
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from persistencia.secretos import iguales

from api.config import Configuracion
from api.esquemas import PATRON_CORREO

EMISORES = frozenset({"https://accounts.google.com", "accounts.google.com"})
"""Los dos valores de `iss` que usa Google en sus ID tokens."""
MARGEN_RELOJ = 60
"""Segundos de tolerancia entre el reloj del servidor y el de Google."""
ALCANCE = "openid email profile"
MAX_RESPUESTA = 1_000_000

Transporte = Callable[[str, dict[str, str]], dict]
"""POST de un formulario a una URL que devuelve JSON. Los tests lo cambian por un Google falso."""


class FalloProveedor(Exception):
    """El ingreso con Google no se pudo completar. `codigo` es un `ErrorIngresoGoogle`."""

    def __init__(self, motivo: str, codigo: str = "GOOGLE_FALLO"):
        super().__init__(motivo)
        self.codigo = codigo


@dataclass(frozen=True)
class IdentidadExterna:
    sujeto: str
    correo: str
    nombre: str


def verificador_pkce() -> str:
    """64 caracteres de `[A-Za-z0-9_-]` (RFC 7636 §4.1 pide entre 43 y 128)."""
    return secrets.token_urlsafe(48)


def desafio_pkce(verificador: str) -> str:
    """`S256`: BASE64URL(SHA256(verificador)) sin relleno (RFC 7636 §4.2)."""
    resumen = hashlib.sha256(verificador.encode("ascii")).digest()
    return base64.urlsafe_b64encode(resumen).rstrip(b"=").decode("ascii")


def url_autorizacion(
    config: Configuracion, state: str, nonce: str, verificador: str, pista: str | None = None
) -> str:
    parametros = {
        "client_id": config.google_client_id,
        "redirect_uri": config.google_url_retorno,
        "response_type": "code",
        "scope": ALCANCE,
        "state": state,
        "nonce": nonce,
        "code_challenge": desafio_pkce(verificador),
        "code_challenge_method": "S256",
        "prompt": "select_account",
    }
    if pista:
        parametros["login_hint"] = pista
    return f"{config.google_url_autorizacion}?{urlencode(parametros)}"


def transporte_http(url: str, datos: dict[str, str]) -> dict:
    """POST al endpoint de tokens. `urlopen` verifica el certificado con el almacén del sistema."""
    pedido = Request(
        url,
        data=urlencode(datos).encode(),
        headers={"Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json"},
        method="POST",
    )
    try:
        with urlopen(pedido, timeout=10) as respuesta:
            return json.loads(respuesta.read(MAX_RESPUESTA))
    except HTTPError as error:
        # 400 `invalid_grant`: el código venció, ya se usó o el verificador PKCE no coincide.
        raise FalloProveedor(f"El endpoint de tokens respondió {error.code}.") from error
    except (URLError, TimeoutError, OSError, ValueError) as error:
        raise FalloProveedor(f"No se pudo canjear el código: {type(error).__name__}.") from error


def canjear(config: Configuracion, codigo: str, verificador: str, transporte: Transporte) -> str:
    """Canjea el código de autorización y devuelve el ID token."""
    respuesta = transporte(
        config.google_url_tokens,
        {
            "grant_type": "authorization_code",
            "code": codigo,
            "redirect_uri": config.google_url_retorno,
            "client_id": config.google_client_id,
            "client_secret": config.google_client_secret,
            "code_verifier": verificador,
        },
    )
    id_token = respuesta.get("id_token") if isinstance(respuesta, dict) else None
    if not isinstance(id_token, str):
        raise FalloProveedor("La respuesta del endpoint de tokens no trae id_token.")
    return id_token


def leer_id_token(id_token: str) -> dict:
    """Los claims del JWT, sin verificar la firma (ver el docstring del módulo)."""
    partes = id_token.split(".")
    if len(partes) != 3:
        raise FalloProveedor("El ID token no tiene tres partes.")
    try:
        carga = base64.urlsafe_b64decode(partes[1] + "=" * (-len(partes[1]) % 4))
        claims = json.loads(carga)
    except (binascii.Error, ValueError) as error:
        raise FalloProveedor("El ID token no se puede leer.") from error
    if not isinstance(claims, dict):
        raise FalloProveedor("El ID token no trae un objeto.")
    return claims


def _numero(claims: dict, nombre: str) -> float:
    valor = claims.get(nombre)
    if isinstance(valor, bool) or not isinstance(valor, int | float):
        raise FalloProveedor(f"El ID token no trae {nombre}.")
    return valor


def validar_id_token(claims: dict, client_id: str, nonce: str, ahora: datetime) -> IdentidadExterna:
    """Los claims que pide OIDC Core 3.1.3.7, en orden. El correo sin verificar se informa al final:
    un token que no pasó lo demás no merece un mensaje propio."""
    if claims.get("iss") not in EMISORES:
        raise FalloProveedor("El emisor del ID token no es Google.")
    audiencia = claims.get("aud")
    audiencias = audiencia if isinstance(audiencia, list) else [audiencia]
    if client_id not in audiencias:
        raise FalloProveedor("El ID token es para otro cliente.")
    azp = claims.get("azp")
    if (len(audiencias) > 1 or azp is not None) and azp != client_id:
        raise FalloProveedor("El ID token fue emitido para otra parte (azp).")
    instante = ahora.timestamp()
    if _numero(claims, "exp") + MARGEN_RELOJ <= instante:
        raise FalloProveedor("El ID token venció.")
    if _numero(claims, "iat") - MARGEN_RELOJ > instante:
        raise FalloProveedor("El ID token se emitió en el futuro.")
    recibido = claims.get("nonce")
    if not isinstance(recibido, str) or not iguales(recibido, nonce):
        raise FalloProveedor("El nonce del ID token no es el de este ingreso.")
    sujeto = claims.get("sub")
    if not isinstance(sujeto, str) or not 0 < len(sujeto) <= 255:
        raise FalloProveedor("El ID token no trae sub.")
    correo = claims.get("email")
    correo = correo.strip().lower() if isinstance(correo, str) else ""
    if len(correo) > 254 or not re.fullmatch(PATRON_CORREO, correo):
        raise FalloProveedor("El ID token no trae un correo.")
    if claims.get("email_verified") not in (True, "true"):
        raise FalloProveedor("Google no verificó el correo.", "GOOGLE_CORREO_SIN_VERIFICAR")
    nombre = claims.get("name")
    nombre = " ".join(nombre.split())[:120] if isinstance(nombre, str) else ""
    return IdentidadExterna(sujeto, correo, nombre or correo.split("@")[0])
