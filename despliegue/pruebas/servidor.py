"""Controla Iusia publicada desde afuera: https, cabeceras, archivos, límites y quién es quién.

    python despliegue/pruebas/servidor.py https://localhost
    python despliegue/pruebas/servidor.py https://localhost --limites

Solo usa la biblioteca estándar. `--limites` va aparte: gasta los intentos de crear cuentas de
esta IP: el correo tiene que ir al registro (despliegue/pruebas/compose.yaml).
"""

import http.client
import json
import re
import ssl
import subprocess
import sys
import uuid
from urllib.parse import urlsplit

URL = urlsplit(sys.argv[1])
SIN_CONTROLAR = ssl._create_unverified_context()
"""En el ensayo, el certificado es del propio Caddy."""

fallas: list[str] = []


def controlar(que: str, cumple: bool, detalle: object = "") -> None:
    print(("ok   " if cumple else "FALLA") + f" {que}" + ("" if cumple else f": {detalle}"))
    if not cumple:
        fallas.append(que)


def pedir(ruta: str, metodo: str = "GET", cuerpo: object = None, https: bool = True, **cabeceras):
    if https:
        con = http.client.HTTPSConnection(URL.hostname, 443, timeout=20, context=SIN_CONTROLAR)
    else:
        con = http.client.HTTPConnection(URL.hostname, 80, timeout=20)
    datos = None if cuerpo is None else json.dumps(cuerpo).encode()
    enviadas = {k.replace("_", "-"): v for k, v in cabeceras.items()}
    if datos is not None:
        enviadas["Content-Type"] = "application/json"
    con.request(metodo, ruta, datos, enviadas)
    respuesta = con.getresponse()
    return respuesta, respuesta.read()


def cuenta(**cabeceras) -> int:
    datos = {
        "nombre": "Prueba Ficticia",
        "correo": f"{uuid.uuid4().hex[:12]}@ejemplo.test",
        "contrasena": f"Ficticia-{uuid.uuid4().hex}",
        "acepta_terminos": True,
    }
    return pedir("/v1/cuentas", "POST", datos, **cabeceras)[0].status


def cabeceras_y_archivos() -> None:
    r, _ = pedir("/casos", https=False)
    controlar(
        "http pasa a https",
        r.status in (301, 308) and r.getheader("Location") == f"https://{URL.hostname}/casos",
        (r.status, r.getheader("Location")),
    )

    pagina, html = pedir("/inicio")
    controlar("la aplicación no va a los buscadores", pagina.getheader("X-Robots-Tag") == "noindex")
    for ruta in ("/casos/caso_x", "/verificacion/ABC"):
        r, cuerpo = pedir(ruta)
        controlar(f"{ruta} abre la aplicación", r.status == 200 and cuerpo == html, r.status)
    controlar("la página no se guarda", pagina.getheader("Cache-Control") == "no-cache")
    archivo = re.search(rb'src="(/assets/[^"]+\.js)"', html).group(1).decode()
    for ruta in ("/", "/inicio", "/v1/salud", archivo):
        r, _ = pedir(ruta)
        for nombre, valor in {
            "Strict-Transport-Security": "max-age=31536000",
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
            "Referrer-Policy": "no-referrer",
        }.items():
            recibido = r.headers.get_all(nombre)
            controlar(f"{ruta.split('-')[0]} lleva {nombre} una vez", recibido == [valor], recibido)
        controlar(f"{ruta.split('-')[0]} no dice qué servidor es", r.getheader("Server") is None)
    politicas = {
        "/": "default-src 'none'; script-src 'self' 'sha256-",
        "/inicio": "default-src 'none'; script-src 'self' 'wasm-unsafe-eval' 'sha256-",
        "/v1/salud": "default-src 'none'; frame-ancestors",
    }
    for ruta, comienzo in politicas.items():
        recibido = pedir(ruta)[0].headers.get_all("Content-Security-Policy") or []
        cumple = len(recibido) == 1 and recibido[0].startswith(comienzo)
        controlar(f"{ruta} lleva su política", cumple, recibido)

    r, comprimido = pedir(archivo, Accept_Encoding="gzip")
    controlar("los archivos se guardan un año", "immutable" in (r.getheader("Cache-Control") or ""))
    controlar("los archivos van comprimidos", r.getheader("Content-Encoding") == "gzip")
    r, _ = pedir("/assets/no-esta-123.js")
    controlar(
        "un archivo que no está es 404 y no se guarda",
        r.status == 404 and "immutable" not in (r.getheader("Cache-Control") or ""),
        (r.status, r.getheader("Cache-Control")),
    )
    r, _ = pedir("/v1/sesion", Accept_Encoding="gzip")
    controlar("la sesión no se comprime", r.getheader("Content-Encoding") is None)
    r, _ = pedir("/v1/criterios", Accept_Encoding="gzip")
    controlar("los demás datos van comprimidos", r.getheader("Content-Encoding") == "gzip")


def presentacion() -> None:
    r, entrada = pedir("/")
    controlar("la entrada es la presentación", r.status == 200 and b'href="https://' in entrada)
    enlace = f'href="https://{URL.hostname}/crear-cuenta"'.encode()
    controlar("la presentación lleva a la aplicación de este dominio", enlace in entrada)
    controlar("la presentación va a los buscadores", r.getheader("X-Robots-Tag") is None)
    for ruta in ("/funciones/", "/trazabilidad/", "/privacidad-y-seguridad/"):
        r, cuerpo = pedir(ruta)
        controlar(f"{ruta} es de la presentación", r.status == 200 and enlace in cuerpo, r.status)
    r, _ = pedir("/funciones")
    controlar(
        "sin la barra final lleva a la página",
        r.status in (301, 308) and (r.getheader("Location") or "").endswith("/funciones/"),
        (r.status, r.getheader("Location")),
    )
    archivo = re.search(rb'src="(/_astro/[^"]+\.js)"', entrada)
    r, _ = pedir(archivo.group(1).decode() if archivo else "/_astro/")
    controlar("sus archivos se guardan un año", "immutable" in (r.getheader("Cache-Control") or ""))


def quien_puede() -> None:
    r, _ = pedir("/v1/salud", Origin="http://localhost:5173")
    controlar("otro origen no recibe permiso", r.getheader("Access-Control-Allow-Origin") is None)
    r, _ = pedir("/v1/haber-inicial", "POST", {})
    controlar("sin cuenta no se calcula", r.status == 401, r.status)
    for ruta in ("/v1/montos/2026-11", "/v1/indices/ripte", "/v1/criterios"):
        r, _ = pedir(ruta)
        controlar(f"{ruta} no pide cuenta", r.status == 200, r.status)
    for puerto in (8000, 2019):
        try:
            http.client.HTTPConnection(URL.hostname, puerto, timeout=3).connect()
            abierto = True
        except OSError:
            abierto = False
        controlar(f"el puerto {puerto} no se ve desde afuera", not abierto)


def _una_vez(estados: list[int]) -> bool:
    """Se aceptan las primeras y, desde que se corta, ninguna más."""
    cortadas = [n for n, estado in enumerate(estados) if estado == 429]
    return bool(cortadas) and cortadas == list(range(cortadas[0], len(estados)))


def limites() -> None:
    """Diez cuentas por hora y por IP. El proxy dice la IP: quien pide no la puede inventar."""
    estados = [cuenta(X_Forwarded_For=f"203.0.113.{n}") for n in range(11)]
    controlar("inventar la IP no salta el límite", _una_vez(estados), estados)
    # Otra máquina, por el mismo proxy: si la API viera la del proxy, el límite sería de todos.
    comando = [
        "docker",
        "compose",
        "-f",
        "despliegue/compose.yaml",
        "exec",
        "-T",
        "copias",
        "python",
        "-c",
    ]
    salida = subprocess.run([*comando, OTRA], capture_output=True, text=True, check=True)
    controlar("otra persona no paga ese límite", salida.stdout.strip() == "202", salida.stdout)


OTRA = """
import http.client, json, socket, ssl
con = http.client.HTTPSConnection('localhost', timeout=20)
con.sock = ssl._create_unverified_context().wrap_socket(
    socket.create_connection(('web', 443), 20), server_hostname='localhost')
datos = {'nombre': 'Otra Ficticia', 'correo': 'otra@ejemplo.test',
    'contrasena': 'Ficticia-de-otra-maquina-7', 'acepta_terminos': True}
con.request('POST', '/v1/cuentas', json.dumps(datos), {'Content-Type': 'application/json'})
print(con.getresponse().status)
"""

if "--limites" in sys.argv:
    limites()
else:
    cabeceras_y_archivos()
    presentacion()
    quien_puede()
if fallas:
    sys.exit(f"No cumple: {len(fallas)} de los controles.")
