"""Ingreso con Google (contrato T-88, #259; backend T-89, #260).

El navegador va y vuelve por redirecciones: `iniciarIngresoGoogle` lo manda a Google con
`state`, `nonce` y el desafío PKCE; `completarIngresoGoogle` valida todo, vincula la cuenta y abre
la misma sesión por cookie que `ingresar`. Lo que dura el viaje (`state`, `nonce`, el verificador
y `volver`) va en la cookie `iusia_google`, cifrada con la clave de datos: el navegador no lo puede
leer ni cambiar, y no hace falta guardarlo en la base.
"""

import base64
import binascii
import logging
import re
import sqlite3
from datetime import datetime, timedelta
from urllib.parse import urlencode

from fastapi import APIRouter, Request, Response
from fastapi.responses import RedirectResponse

from api.cuentas import crear_estudio
from api.errores import ErrorApi
from api.esquemas import PATRON_CORREO
from api.oidc import (
    FalloProveedor,
    IdentidadExterna,
    canjear,
    leer_id_token,
    url_autorizacion,
    validar_id_token,
    verificador_pkce,
)
from api.sesion import SIN_CONTRASENA, Servicios, abrir_sesion, ip, limitar, servicios
from persistencia.secretos import hash_token, iguales, nuevo_id, nuevo_token

NO_DISPONIBLE = "El ingreso con Google no está disponible en este servidor."
COOKIE = "iusia_google"
RUTA_COOKIE = "/v1/cuentas/google"
LUGAR = "ingreso-google"
"""Datos asociados del cifrado: un valor cifrado para otra cosa no sirve como esta cookie."""
MINUTOS_VIAJE = 10
VOLVER_POR_DEFECTO = "/inicio"
MAX_VOLVER = 512
MINUTOS = 60

google = APIRouter(prefix="/v1", tags=["cuentas"])
registro = logging.getLogger("iusia.google")


def ruta_segura(volver: str | None) -> str:
    """Solo rutas relativas del frontend: nunca una redirección abierta."""
    if not volver or len(volver) > MAX_VOLVER:
        return VOLVER_POR_DEFECTO
    if not volver.startswith("/") or volver.startswith("//") or "\\" in volver:
        return VOLVER_POR_DEFECTO
    if any(ord(caracter) < 0x20 or ord(caracter) == 0x7F for caracter in volver):
        return VOLVER_POR_DEFECTO
    return volver


def _exigir_configuracion(srv: Servicios) -> None:
    if not srv.config.google_configurado:
        raise ErrorApi(404, "NO_DISPONIBLE", NO_DISPONIBLE)


def _sin_cache(respuesta: RedirectResponse) -> RedirectResponse:
    respuesta.headers["Cache-Control"] = "no-store"
    respuesta.headers["Referrer-Policy"] = "no-referrer"
    return respuesta


def _borrar_cookie(respuesta: Response) -> None:
    respuesta.delete_cookie(COOKIE, path=RUTA_COOKIE, secure=True, httponly=True, samesite="lax")


def _al_acceso(srv: Servicios, volver: str, codigo: str) -> RedirectResponse:
    """`/ingresar?volver=…#error=<código>`. El fragmento no llega a ningún servidor."""
    consulta = "" if volver == VOLVER_POR_DEFECTO else "?" + urlencode({"volver": volver})
    respuesta = RedirectResponse(
        f"{srv.config.url_frontend}/ingresar{consulta}#error={codigo}", status_code=302
    )
    _borrar_cookie(respuesta)
    return _sin_cache(respuesta)


def _sellar(srv: Servicios, viaje: dict) -> str:
    return base64.urlsafe_b64encode(srv.cifrador.cifrar(viaje, LUGAR)).decode("ascii")


def _abrir(srv: Servicios, valor: str | None) -> dict | None:
    """El viaje de la cookie, si se puede descifrar y no venció."""
    if not valor:
        return None
    try:
        viaje = srv.cifrador.descifrar(base64.urlsafe_b64decode(valor.encode("ascii")), LUGAR)
        vence = datetime.fromisoformat(viaje["vence"])
    except (binascii.Error, ValueError, UnicodeEncodeError, TypeError, KeyError):
        return None
    return viaje if vence > srv.ahora() else None


@google.get("/cuentas/metodos", operation_id="listarMetodosIngreso")
def listar_metodos_ingreso(request: Request):
    return {"contrasena": True, "google": servicios(request).config.google_configurado}


@google.get("/cuentas/google", operation_id="iniciarIngresoGoogle")
def iniciar_ingreso_google(request: Request, volver: str | None = None, correo: str | None = None):
    srv = servicios(request)
    _exigir_configuracion(srv)
    destino = ruta_segura(volver)
    try:
        limitar(request, (f"google-ip:{ip(request)}", 30, 15 * MINUTOS))
    except ErrorApi:
        return _al_acceso(srv, destino, "DEMASIADOS_INTENTOS")
    pista = correo.strip().lower() if correo else None
    if pista and (len(pista) > 254 or not re.fullmatch(PATRON_CORREO, pista)):
        pista = None
    viaje = {
        "state": nuevo_token(),
        "nonce": nuevo_token(),
        "verificador": verificador_pkce(),
        "volver": destino,
        "vence": (srv.ahora() + timedelta(minutes=MINUTOS_VIAJE)).isoformat(),
    }
    respuesta = RedirectResponse(
        url_autorizacion(srv.config, viaje["state"], viaje["nonce"], viaje["verificador"], pista),
        status_code=302,
    )
    respuesta.set_cookie(
        COOKIE,
        _sellar(srv, viaje),
        max_age=MINUTOS_VIAJE * 60,
        path=RUTA_COOKIE,
        secure=True,
        httponly=True,
        samesite="lax",
    )
    return _sin_cache(respuesta)


@google.get("/cuentas/google/retorno", operation_id="completarIngresoGoogle")
def completar_ingreso_google(
    request: Request, code: str | None = None, state: str | None = None, error: str | None = None
):
    srv = servicios(request)
    _exigir_configuracion(srv)
    viaje = _abrir(srv, request.cookies.get(COOKIE))
    volver = viaje["volver"] if viaje else VOLVER_POR_DEFECTO
    try:
        limitar(request, (f"google-retorno-ip:{ip(request)}", 30, 15 * MINUTOS))
    except ErrorApi:
        return _al_acceso(srv, volver, "DEMASIADOS_INTENTOS")
    if viaje is None or not state or not iguales(state, viaje["state"]):
        registro.info("Ingreso con Google rechazado: state ausente, vencido o de otro navegador.")
        return _al_acceso(srv, volver, "GOOGLE_ESTADO_INVALIDO")
    if error:
        codigo = "GOOGLE_CANCELADO" if error == "access_denied" else "GOOGLE_FALLO"
        return _al_acceso(srv, volver, codigo)
    if not code:
        return _al_acceso(srv, volver, "GOOGLE_FALLO")
    try:
        id_token = canjear(srv.config, code, viaje["verificador"], srv.transporte_google)
        identidad = validar_id_token(
            leer_id_token(id_token), srv.config.google_client_id, viaje["nonce"], srv.ahora()
        )
    except FalloProveedor as fallo:
        registro.warning("Ingreso con Google rechazado: %s", fallo)
        return _al_acceso(srv, volver, fallo.codigo)

    respuesta = RedirectResponse(f"{srv.config.url_frontend}{volver}", status_code=302)
    with srv.almacen.transaccion() as con:
        usuario_id = vincular(con, srv, identidad)
        abrir_sesion(request, respuesta, con, usuario_id)
    _borrar_cookie(respuesta)
    return _sin_cache(respuesta)


def vincular(con: sqlite3.Connection, srv: Servicios, identidad: IdentidadExterna) -> str:
    """La cuenta de la identidad: por el `sub` de Google, si no por el correo verificado, o nueva.

    El `sub` se guarda como SHA-256: alcanza para encontrarlo y una copia de la base no lo expone.
    """
    sujeto = hash_token(identidad.sujeto)
    ahora = srv.ahora()
    fila = con.execute(
        "SELECT usuario_id FROM identidades WHERE proveedor = 'google' AND hash_sujeto = ?",
        (sujeto,),
    ).fetchone()
    if fila is not None:
        return fila["usuario_id"]

    usuario = con.execute("SELECT * FROM usuarios WHERE correo = ?", (identidad.correo,)).fetchone()
    if usuario is not None:
        usuario_id = usuario["id"]
        if not usuario["verificado"]:
            # Alguien pudo crear la cuenta con este correo sin tenerlo: su contraseña y sus enlaces
            # dejan de servir antes de que el dueño del correo la use.
            con.execute(
                "UPDATE usuarios SET hash_contrasena = ?, verificado = 1 WHERE id = ?",
                (SIN_CONTRASENA, usuario_id),
            )
            con.execute("UPDATE enlaces SET usado = 1 WHERE usuario_id = ?", (usuario_id,))
            con.execute("DELETE FROM sesiones WHERE usuario_id = ?", (usuario_id,))
        # El correo ya estaba vinculado a otra cuenta de Google (por ejemplo, reciclado en un
        # dominio propio): vale la que hoy prueba el correo, como al recuperar la contraseña.
        con.execute(
            "DELETE FROM identidades WHERE usuario_id = ? AND proveedor = 'google'", (usuario_id,)
        )
    else:
        usuario_id = nuevo_id("usr")
        vence_prueba = (ahora + timedelta(days=srv.config.dias_prueba)).date()
        estudio_id = crear_estudio(
            con, f"Estudio de {identidad.nombre}", "prueba", vence_prueba.isoformat(), ahora
        )
        con.execute(
            "INSERT INTO usuarios (id, estudio_id, nombre, correo, hash_contrasena, rol, "
            "verificado, creado, desde) VALUES (?, ?, ?, ?, ?, 'titular', 1, ?, ?)",
            (
                usuario_id,
                estudio_id,
                identidad.nombre,
                identidad.correo,
                SIN_CONTRASENA,
                ahora.isoformat(),
                ahora.isoformat(),
            ),
        )
    con.execute(
        "INSERT INTO identidades (proveedor, hash_sujeto, usuario_id, vinculada) "
        "VALUES ('google', ?, ?, ?)",
        (sujeto, usuario_id, ahora.isoformat()),
    )
    return usuario_id
