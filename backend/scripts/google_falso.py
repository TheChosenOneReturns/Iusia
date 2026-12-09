"""Un Google falso para probar el ingreso con Google sin Google (T-89, #260). Solo para desarrollo.

Imita la pantalla de cuentas y el endpoint de tokens de OpenID Connect: valida el cliente, la URI de
retorno y PKCE, y entrega un ID token con cuentas ficticias. El token no lleva firma, como no la
revisa el backend (el ID token llega por TLS del endpoint de tokens; ver `api/oidc.py`).

Los tests lo usan como transporte (`GoogleFalso`). Para recorrerlo en el navegador (desde backend/):

    python -m scripts.google_falso --puerto 4300

y el backend con las mismas variables, que el Google falso también lee:

    IUSIA_GOOGLE_CLIENT_ID=cliente-falso.apps.googleusercontent.test
    IUSIA_GOOGLE_CLIENT_SECRET=secreto-falso-solo-local
    IUSIA_GOOGLE_URL_RETORNO=http://localhost:8000/v1/cuentas/google/retorno
    IUSIA_GOOGLE_URL_AUTORIZACION=http://localhost:4300/o/oauth2/v2/auth
    IUSIA_GOOGLE_URL_TOKENS=http://localhost:4300/token

El backend en producción no acepta endpoints sin https: este servidor es solo para una PC local.
"""

import argparse
import base64
import html
import json
import os
import secrets
import time
from collections.abc import Callable
from dataclasses import dataclass
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlencode, urlsplit

from api.oidc import ALCANCE, FalloProveedor, desafio_pkce


@dataclass(frozen=True)
class CuentaFalsa:
    sub: str
    correo: str
    nombre: str
    verificado: bool = True


CUENTAS = (
    CuentaFalsa("100000000000000000001", "sofia@ejemplo.test", "Sofía Ficticia"),
    CuentaFalsa("100000000000000000002", "laura@ejemplo.test", "Laura Ficticia"),
    CuentaFalsa(
        "100000000000000000003", "sin-verificar@ejemplo.test", "Correo Sin Verificar", False
    ),
)
"""Datos ficticios: nunca personas reales."""


def _b64(datos: dict) -> str:
    texto = json.dumps(datos, separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(texto).rstrip(b"=").decode()


def id_token(claims: dict) -> str:
    return f"{_b64({'alg': 'RS256', 'kid': 'falsa', 'typ': 'JWT'})}.{_b64(claims)}.sin-firma"


@dataclass
class _Codigo:
    cuenta: CuentaFalsa
    nonce: str
    desafio: str
    redirect_uri: str
    cambios: dict


class GoogleFalso:
    """La pantalla de cuentas (`autorizar`, `cancelar`) y el endpoint de tokens (llamarlo)."""

    EMISOR = "https://accounts.google.com"

    def __init__(
        self,
        client_id: str,
        client_secret: str,
        url_retorno: str,
        reloj: Callable[[], float] = time.time,
    ):
        self.client_id = client_id
        self.client_secret = client_secret
        self.url_retorno = url_retorno
        self.reloj = reloj
        self.codigos: dict[str, _Codigo] = {}

    def _pedido(self, url_autorizacion: str) -> dict[str, str]:
        consulta = {k: v[0] for k, v in parse_qs(urlsplit(url_autorizacion).query).items()}
        esperado = {
            "client_id": self.client_id,
            "redirect_uri": self.url_retorno,
            "response_type": "code",
            "scope": ALCANCE,
            "code_challenge_method": "S256",
        }
        for clave, valor in esperado.items():
            if consulta.get(clave) != valor:
                raise ValueError(f"Pedido de autorización con {clave} inválido.")
        for clave in ("state", "nonce", "code_challenge"):
            if not consulta.get(clave):
                raise ValueError(f"Pedido de autorización sin {clave}.")
        return consulta

    def autorizar(self, url_autorizacion: str, cuenta: CuentaFalsa, **cambios) -> str:
        """La persona elige `cuenta`: la URL de retorno con `code` y `state`.

        `cambios` reemplaza claims del ID token (por ejemplo `nonce` o `aud`), para los tests.
        """
        pedido = self._pedido(url_autorizacion)
        codigo = secrets.token_urlsafe(24)
        self.codigos[codigo] = _Codigo(
            cuenta, pedido["nonce"], pedido["code_challenge"], pedido["redirect_uri"], cambios
        )
        return f"{pedido['redirect_uri']}?{urlencode({'code': codigo, 'state': pedido['state']})}"

    def cancelar(self, url_autorizacion: str) -> str:
        pedido = self._pedido(url_autorizacion)
        datos = {"error": "access_denied", "state": pedido["state"]}
        return f"{pedido['redirect_uri']}?{urlencode(datos)}"

    def __call__(self, url: str, datos: dict[str, str]) -> dict:
        """El endpoint de tokens. Un pedido inválido es un 400 `invalid_grant`, como en Google."""
        guardado = self.codigos.pop(datos.get("code", ""), None)
        if (
            guardado is None
            or datos.get("grant_type") != "authorization_code"
            or datos.get("client_id") != self.client_id
            or datos.get("client_secret") != self.client_secret
            or datos.get("redirect_uri") != guardado.redirect_uri
            or desafio_pkce(datos.get("code_verifier", "")) != guardado.desafio
        ):
            raise FalloProveedor("El endpoint de tokens respondió 400 (invalid_grant).")
        ahora = int(self.reloj())
        cuenta = guardado.cuenta
        claims = {
            "iss": self.EMISOR,
            "azp": self.client_id,
            "aud": self.client_id,
            "sub": cuenta.sub,
            "email": cuenta.correo,
            "email_verified": cuenta.verificado,
            "name": cuenta.nombre,
            "nonce": guardado.nonce,
            "iat": ahora,
            "exp": ahora + 3600,
        } | guardado.cambios
        return {
            "access_token": "acceso-falso",
            "expires_in": 3599,
            "id_token": id_token(claims),
            "scope": ALCANCE,
            "token_type": "Bearer",
        }


# --- Servidor para el navegador --------------------------------------------------------------


def _pagina(pedido_url: str) -> str:
    consulta = urlsplit(pedido_url).query
    filas = "".join(
        f'<li><a href="/elegir?{html.escape(consulta)}&amp;cuenta={i}">'
        f"<strong>{html.escape(c.nombre)}</strong><span>{html.escape(c.correo)}</span></a></li>"
        for i, c in enumerate(CUENTAS)
    )
    return f"""<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Google falso · elegí una cuenta</title>
<style>
body{{font-family:system-ui,sans-serif;background:#f0f4f9;margin:0;
display:grid;place-items:center;min-height:100vh}}
main{{background:#fff;border-radius:28px;padding:36px 40px;max-width:420px;width:100%;
box-sizing:border-box}}
h1{{font-weight:400;font-size:28px;margin:0 0 4px}} p{{color:#444;margin:0 0 24px}}
ul{{list-style:none;padding:0;margin:0 0 24px}}
li a{{display:grid;padding:12px 8px;border-top:1px solid #ddd;color:#1f1f1f;text-decoration:none}}
li a:hover{{background:#f3f6fb}} span{{color:#555;font-size:14px}}
.aviso{{font-size:13px;color:#8a1c1c}}
</style></head><body><main>
<h1>Elegí una cuenta</h1><p>para continuar a Iusia</p>
<ul>{filas}</ul>
<a href="/cancelar?{html.escape(consulta)}">Cancelar</a>
<p class="aviso">Google falso de desarrollo (scripts/google_falso.py). Cuentas ficticias.</p>
</main></body></html>"""


def servir(falso: GoogleFalso, puerto: int) -> None:
    class Manejador(BaseHTTPRequestHandler):
        def _redirigir(self, destino: str) -> None:
            self.send_response(302)
            self.send_header("Location", destino)
            self.end_headers()

        def _responder(self, estado: int, tipo: str, cuerpo: str) -> None:
            datos = cuerpo.encode()
            self.send_response(estado)
            self.send_header("Content-Type", tipo)
            self.send_header("Content-Length", str(len(datos)))
            self.end_headers()
            self.wfile.write(datos)

        def do_GET(self) -> None:  # noqa: N802 (nombre de http.server)
            partes = urlsplit(self.path)
            consulta = {k: v[0] for k, v in parse_qs(partes.query).items()}
            url = f"http://localhost:{puerto}{self.path}"
            try:
                if partes.path == "/o/oauth2/v2/auth":
                    falso._pedido(url)
                    return self._responder(200, "text/html; charset=utf-8", _pagina(url))
                if partes.path == "/elegir":
                    cuenta = CUENTAS[int(consulta.get("cuenta", "0"))]
                    return self._redirigir(falso.autorizar(url, cuenta))
                if partes.path == "/cancelar":
                    return self._redirigir(falso.cancelar(url))
            except (ValueError, IndexError) as error:
                return self._responder(400, "text/plain; charset=utf-8", str(error))
            self._responder(404, "text/plain; charset=utf-8", "No existe.")

        def do_POST(self) -> None:  # noqa: N802
            if urlsplit(self.path).path != "/token":
                return self._responder(404, "text/plain; charset=utf-8", "No existe.")
            largo = int(self.headers.get("Content-Length") or 0)
            datos = {k: v[0] for k, v in parse_qs(self.rfile.read(largo).decode()).items()}
            try:
                respuesta = falso(self.path, datos)
            except FalloProveedor:
                return self._responder(400, "application/json", '{"error":"invalid_grant"}')
            self._responder(200, "application/json", json.dumps(respuesta))

    servidor = ThreadingHTTPServer(("127.0.0.1", puerto), Manejador)
    print(f"Google falso en http://localhost:{puerto} (Ctrl+C para cortar)", flush=True)
    servidor.serve_forever()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--puerto", type=int, default=4300)
    args = parser.parse_args()
    variables = ("IUSIA_GOOGLE_CLIENT_ID", "IUSIA_GOOGLE_CLIENT_SECRET", "IUSIA_GOOGLE_URL_RETORNO")
    faltan = [nombre for nombre in variables if not os.environ.get(nombre)]
    if faltan:
        raise SystemExit(f"Faltan {', '.join(faltan)}: las mismas que usa el backend.")
    falso = GoogleFalso(*(os.environ[nombre] for nombre in variables))
    servir(falso, args.puerto)


if __name__ == "__main__":
    main()
