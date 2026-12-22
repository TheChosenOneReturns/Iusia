"""Sesión por cookie, CSRF, permisos y suscripción, compartidos por cuentas, estudio y casos."""

import logging
import sqlite3
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path

from fastapi import Request, Response

from api.config import Configuracion
from api.correo import Correo
from api.errores import ErrorApi
from api.limites import Limitador
from api.oidc import Transporte, transporte_http
from persistencia import Almacen, Cifrador, ahora
from persistencia.base import ZONA_ARGENTINA, instante
from persistencia.cifrado import generar_clave
from persistencia.secretos import hash_token, iguales, nuevo_token
from persistencia.sellos import Sellador, generar_clave_firma

COOKIE = "iusia_sesion"
ENCABEZADO_CSRF = "X-CSRF-Token"
METODOS_QUE_ESCRIBEN = {"POST", "PUT", "PATCH", "DELETE"}
SIN_CONTRASENA = ""
"""`usuarios.hash_contrasena` de una cuenta que solo ingresa con Google (T-89)."""

MENSAJES = {
    "SIN_SESION": "Ingresá para ver y guardar casos.",
    "SESION_VENCIDA": (
        "Tu sesión venció. Volvé a ingresar para seguir; lo que cargaste queda como está."
    ),
    "CSRF_INVALIDO": "La sesión cambió en otra pestaña. Volvé a intentar.",
    "SIN_PERMISO": "Solo el titular del estudio puede hacer esto.",
    "SUSCRIPCION_VENCIDA": (
        "La suscripción del estudio está vencida: podés ver los casos, pero no guardar cambios."
    ),
    "DEMASIADOS_INTENTOS": "Demasiados intentos seguidos. Esperá unos minutos y volvé a probar.",
}

registro = logging.getLogger("iusia.sesion")


@dataclass
class Servicios:
    """Lo que usan las rutas con sesión. Vive en `app.state.servicios`; los tests lo cambian."""

    config: Configuracion
    almacen: Almacen
    correo: Correo
    limitador: Limitador = field(default_factory=Limitador)
    reloj: Callable[[], datetime] = ahora
    transporte_google: Transporte = transporte_http
    """El POST al endpoint de tokens de Google. Los tests lo cambian por `scripts.google_falso`."""
    _cifrador: Cifrador | None = None
    _sellador: Sellador | None = None

    @property
    def cifrador(self) -> Cifrador:
        if self._cifrador is None:
            self._cifrador = Cifrador(clave_de_datos(self.config))
        return self._cifrador

    @property
    def sellador(self) -> Sellador:
        if self._sellador is None:
            self._sellador = Sellador(clave_de_firma(self.config))
        return self._sellador

    def ahora(self) -> datetime:
        """En hora argentina y al segundo: los instantes se guardan y comparan como texto."""
        return self.reloj().astimezone(ZONA_ARGENTINA).replace(microsecond=0)

    def hoy(self) -> date:
        return self.ahora().date()

    def enlace(self, ruta: str, token: str) -> str:
        return f"{self.config.url_frontend}/{ruta}#token={token}"


def ruta_clave_de_desarrollo(config: Configuracion) -> Path:
    return Path(config.ruta_base_datos).with_name("clave-datos.dev")


def clave_de_datos(config: Configuracion) -> str:
    """`IUSIA_CLAVE_DATOS`; solo en desarrollo, una clave junto a la base para no perder casos."""
    if config.clave_datos:
        return config.clave_datos
    if config.entorno == "produccion":
        raise RuntimeError("En producción hace falta IUSIA_CLAVE_DATOS.")
    ruta = ruta_clave_de_desarrollo(config)
    if not ruta.exists():
        ruta.parent.mkdir(parents=True, exist_ok=True)
        ruta.write_text(generar_clave(), encoding="utf-8")
        registro.warning("Sin IUSIA_CLAVE_DATOS: se generó una clave de desarrollo en %s", ruta)
    return ruta.read_text(encoding="utf-8")


def clave_de_firma(config: Configuracion) -> str:
    """`IUSIA_CLAVE_FIRMA`; solo en desarrollo, una clave junto a la base (la cadena sigue)."""
    if config.clave_firma:
        return config.clave_firma
    if config.entorno == "produccion":
        raise RuntimeError("En producción hace falta IUSIA_CLAVE_FIRMA.")
    ruta = Path(config.ruta_base_datos).with_name("clave-firma.dev")
    if not ruta.exists():
        ruta.parent.mkdir(parents=True, exist_ok=True)
        ruta.write_text(generar_clave_firma(), encoding="utf-8")
        registro.warning("Sin IUSIA_CLAVE_FIRMA: se generó una clave de desarrollo en %s", ruta)
    return ruta.read_text(encoding="utf-8")


def servicios(request: Request) -> Servicios:
    return request.app.state.servicios


@dataclass(frozen=True)
class Contexto:
    usuario: sqlite3.Row
    estudio: sqlite3.Row
    sesion: sqlite3.Row

    @property
    def es_titular(self) -> bool:
        return self.usuario["rol"] == "titular"


def _sesion_vigente(
    request: Request, con: sqlite3.Connection, sin_cookie: str = MENSAJES["SIN_SESION"]
) -> sqlite3.Row:
    token = request.cookies.get(COOKIE)
    if not token:
        raise ErrorApi(401, "SIN_SESION", sin_cookie)
    fila = con.execute(
        "SELECT * FROM sesiones WHERE hash_token = ? AND vence > ?",
        (hash_token(token), servicios(request).ahora().isoformat()),
    ).fetchone()
    if fila is None:
        raise ErrorApi(401, "SESION_VENCIDA", MENSAJES["SESION_VENCIDA"])
    return fila


def exigir_cuenta(request: Request) -> None:
    """Dependencia de todos los cálculos (T-226): son para quien tiene cuenta.

    No pide el token CSRF: no guardan nada, y otro sitio no puede leer la respuesta. Con la
    suscripción vencida se sigue calculando, como hasta ahora: lo que no se puede es guardar.
    """
    srv = servicios(request)
    if srv.config.calculos_sin_cuenta:
        return
    with srv.almacen.lectura() as con:
        _sesion_vigente(request, con, "Ingresá a tu cuenta para calcular.")


def autenticar(request: Request, con: sqlite3.Connection) -> Contexto:
    """401 sin sesión válida; en los métodos que escriben, además, 403 sin el token CSRF."""
    fila = _sesion_vigente(request, con)
    usuario = con.execute("SELECT * FROM usuarios WHERE id = ?", (fila["usuario_id"],)).fetchone()
    estudio = con.execute(
        "SELECT * FROM estudios WHERE id = ?", (usuario["estudio_id"],)
    ).fetchone()
    if request.method in METODOS_QUE_ESCRIBEN:
        _verificar_csrf(request, fila["csrf"])
    return Contexto(usuario, estudio, fila)


def _verificar_csrf(request: Request, esperado: str) -> None:
    origen = request.headers.get("origin")
    if origen is not None and origen not in servicios(request).config.origenes_que_escriben:
        raise ErrorApi(403, "CSRF_INVALIDO", MENSAJES["CSRF_INVALIDO"])
    recibido = request.headers.get(ENCABEZADO_CSRF)
    if not recibido or not iguales(recibido, esperado):
        raise ErrorApi(403, "CSRF_INVALIDO", MENSAJES["CSRF_INVALIDO"])


def exigir_titular(ctx: Contexto) -> None:
    if not ctx.es_titular:
        raise ErrorApi(403, "SIN_PERMISO", MENSAJES["SIN_PERMISO"])


def suscripcion(estudio: sqlite3.Row, hoy: date) -> dict:
    estado = estudio["suscripcion_estado"]
    vence = estudio["suscripcion_vence"]
    if estado in ("prueba", "activa") and date.fromisoformat(vence) < hoy:
        estado = "vencida"
    return {"estado": estado, "vence": vence}


def exigir_suscripcion(request: Request, ctx: Contexto) -> None:
    """Decisión del humano (2026-12-03): con la suscripción vencida se lee, pero no se guarda."""
    if suscripcion(ctx.estudio, servicios(request).hoy())["estado"] in ("vencida", "cancelada"):
        raise ErrorApi(402, "SUSCRIPCION_VENCIDA", MENSAJES["SUSCRIPCION_VENCIDA"])


def limitar(request: Request, *reglas: tuple[str, int, float], registrar: bool = True) -> None:
    """Cada regla es (clave, máximo, ventana en segundos). 429 si alguna ya llegó al máximo."""
    limitador = servicios(request).limitador
    for clave, maximo, ventana in reglas:
        espera = limitador.espera(clave, maximo, ventana)
        if espera is not None:
            raise ErrorApi(
                429,
                "DEMASIADOS_INTENTOS",
                MENSAJES["DEMASIADOS_INTENTOS"],
                {"Retry-After": str(espera)},
            )
    if registrar:
        for clave, _, _ in reglas:
            limitador.registrar(clave)


def ip(request: Request) -> str:
    return request.client.host if request.client else "desconocida"


def abrir_sesion(
    request: Request, response: Response, con: sqlite3.Connection, usuario_id: str
) -> dict:
    srv = servicios(request)
    token = nuevo_token()
    creada = srv.ahora()
    vence = creada + timedelta(hours=srv.config.horas_sesion)
    con.execute(
        "INSERT INTO sesiones (hash_token, usuario_id, csrf, creada, vence) VALUES (?, ?, ?, ?, ?)",
        (hash_token(token), usuario_id, nuevo_token(), creada.isoformat(), vence.isoformat()),
    )
    con.execute("DELETE FROM sesiones WHERE vence <= ?", (creada.isoformat(),))
    response.set_cookie(
        COOKIE,
        token,
        max_age=int((vence - creada).total_seconds()),
        path="/v1",
        secure=True,
        httponly=True,
        samesite="lax",
    )
    usuario = con.execute("SELECT * FROM usuarios WHERE id = ?", (usuario_id,)).fetchone()
    estudio = con.execute(
        "SELECT * FROM estudios WHERE id = ?", (usuario["estudio_id"],)
    ).fetchone()
    fila = con.execute(
        "SELECT * FROM sesiones WHERE hash_token = ?", (hash_token(token),)
    ).fetchone()
    return sesion_a_contrato(request, con, Contexto(usuario, estudio, fila))


def borrar_cookie(response: Response) -> None:
    response.delete_cookie(COOKIE, path="/v1", secure=True, httponly=True, samesite="lax")


def integrantes(con: sqlite3.Connection, estudio_id: str) -> int:
    return con.execute(
        "SELECT COUNT(*) FROM usuarios WHERE estudio_id = ?", (estudio_id,)
    ).fetchone()[0]


def metodos_de_ingreso(con: sqlite3.Connection, usuario: sqlite3.Row) -> list[str]:
    metodos = ["contrasena"] if usuario["hash_contrasena"] != SIN_CONTRASENA else []
    if con.execute("SELECT 1 FROM identidades WHERE usuario_id = ?", (usuario["id"],)).fetchone():
        metodos.append("google")
    return metodos


def sesion_a_contrato(request: Request, con: sqlite3.Connection, ctx: Contexto) -> dict:
    usuario, estudio = ctx.usuario, ctx.estudio
    return {
        "usuario": {"id": usuario["id"], "nombre": usuario["nombre"], "correo": usuario["correo"]},
        "estudio": {
            "id": estudio["id"],
            "nombre": estudio["nombre"],
            "integrantes": integrantes(con, estudio["id"]),
        },
        "rol": usuario["rol"],
        "suscripcion": suscripcion(estudio, servicios(request).hoy()),
        "vence": instante(datetime.fromisoformat(ctx.sesion["vence"])),
        "csrf": ctx.sesion["csrf"],
        "metodos": metodos_de_ingreso(con, usuario),
    }
