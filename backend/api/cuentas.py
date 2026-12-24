"""Sesión, alta de cuenta, verificación del correo y recuperación de la contraseña (T-34, #139)."""

import sqlite3
from datetime import datetime, timedelta
from functools import cache
from typing import Annotated, Literal

from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints

from api import correo
from api.cuenta import borrar_estudio_vacio
from api.errores import ErrorApi
from api.esquemas import Correo
from api.problemas import una_linea
from api.sesion import (
    COOKIE,
    SIN_CONTRASENA,
    Contexto,
    abrir_sesion,
    autenticar,
    borrar_cookie,
    integrantes,
    ip,
    limitar,
    servicios,
    sesion_a_contrato,
)
from persistencia.secretos import (
    hash_token,
    hashear_contrasena,
    nuevo_id,
    nuevo_token,
    verificar_contrasena,
)

Contrasena = Annotated[str, Field(min_length=10, max_length=128)]
Token = Annotated[str, Field(min_length=20, max_length=200)]
Nombre = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=120),
    BeforeValidator(una_linea),
]

AVISO_CUENTA = (
    "Si el correo es correcto, te enviamos un enlace para seguir. Revisá tu bandeja de entrada."
)
AVISO_CORREO = (
    "Si hay una cuenta con ese correo, te enviamos un enlace. Revisá tu bandeja de entrada."
)
CREDENCIALES_INVALIDAS = "El correo o la contraseña no coinciden."
CUENTA_SIN_VERIFICAR = (
    "Todavía no verificaste tu correo. Buscá el enlace que te enviamos o pedí uno nuevo."
)
ENLACE_VENCIDO = "El enlace venció o ya se usó. Pedí uno nuevo."
INVITACION_DE_OTRO_CORREO = (
    "La invitación es para otro correo. Ingresá con esa cuenta para aceptarla."
)
ESTUDIO_CON_INTEGRANTES = (
    "Tu estudio actual tiene otros integrantes. Quitalos antes de sumarte a otro."
)
EN_OTRO_ESTUDIO = "Ya sos parte de otro estudio. Pedile a su titular que te quite antes de sumarte."
ESTUDIO_CON_CLIENTES = (
    "Tu estudio actual tiene clientes. Borralos o pedí la invitación con otro correo."
)
ESTUDIO_CON_CASOS = "Tu estudio actual tiene casos. Borralos o pedí la invitación con otro correo."

HORAS_VERIFICACION = 48
HORAS_RECUPERACION = 1
MINUTOS = 60
HORA = 3600

cuentas = APIRouter(prefix="/v1", tags=["cuentas"])


class _Estricto(BaseModel):
    model_config = ConfigDict(extra="forbid")


class IngresoEntrada(_Estricto):
    correo: Correo
    contrasena: Annotated[str, Field(min_length=1, max_length=128)]


class CuentaEntrada(_Estricto):
    nombre: Nombre
    correo: Correo
    contrasena: Contrasena
    acepta_terminos: Literal[True]
    nombre_estudio: Nombre | None = None
    invitacion: Token | None = None


class CorreoEntrada(_Estricto):
    correo: Correo


class TokenEntrada(_Estricto):
    token: Token


class NuevaContrasenaEntrada(_Estricto):
    token: Token
    contrasena: Contrasena


@cache
def _hash_de_relleno(costo: int) -> str:
    """Se verifica contra este hash cuando el correo no existe, para que tarde lo mismo."""
    return hashear_contrasena("relleno-sin-cuenta", costo)


def _aviso(request: Request, mensaje: str, correos: list[correo.Mensaje]) -> JSONResponse:
    """Lo mismo, haya o no una cuenta: también en lo que tarda, porque el correo sale después."""
    despues = correo.enviar_despues(servicios(request).correo, correos)
    return JSONResponse({"mensaje": mensaje}, status_code=202, background=despues)


def _usuario_por_correo(con: sqlite3.Connection, correo_: str) -> sqlite3.Row | None:
    return con.execute("SELECT * FROM usuarios WHERE correo = ?", (correo_,)).fetchone()


def crear_estudio(
    con: sqlite3.Connection, nombre: str, estado: str, vence: str, creado: datetime
) -> str:
    estudio_id = nuevo_id("est")
    con.execute(
        "INSERT INTO estudios (id, nombre, suscripcion_estado, suscripcion_vence, creado) "
        "VALUES (?, ?, ?, ?, ?)",
        (estudio_id, nombre, estado, vence, creado.isoformat()),
    )
    return estudio_id


def _crear_enlace(con: sqlite3.Connection, tipo: str, usuario_id: str, vence: datetime) -> str:
    """Invalida los enlaces anteriores del mismo tipo: solo vale el último que se envió."""
    con.execute(
        "UPDATE enlaces SET usado = 1 WHERE usuario_id = ? AND tipo = ?", (usuario_id, tipo)
    )
    token = nuevo_token()
    con.execute(
        "INSERT INTO enlaces (hash_token, tipo, usuario_id, vence) VALUES (?, ?, ?, ?)",
        (hash_token(token), tipo, usuario_id, vence.isoformat()),
    )
    return token


def _usar_enlace(request: Request, con: sqlite3.Connection, tipo: str, token: str) -> sqlite3.Row:
    fila = con.execute(
        "SELECT * FROM enlaces WHERE hash_token = ? AND tipo = ? AND usado = 0 AND vence > ?",
        (hash_token(token), tipo, servicios(request).ahora().isoformat()),
    ).fetchone()
    if fila is None:
        raise ErrorApi(410, "ENLACE_VENCIDO", ENLACE_VENCIDO)
    con.execute(
        "UPDATE enlaces SET usado = 1 WHERE usuario_id = ? AND tipo = ?", (fila["usuario_id"], tipo)
    )
    return fila


# --- Sesión -----------------------------------------------------------------------------------


@cuentas.post("/sesion", operation_id="ingresar")
def ingresar(request: Request, response: Response, datos: IngresoEntrada):
    """El límite corto es por correo y dirección: si fuera solo por correo, cualquiera podría dejar
    afuera a otra persona escribiendo mal su contraseña. El largo, por correo, frena a quien prueba
    desde muchas direcciones."""
    srv = servicios(request)
    de = ip(request)
    propio = (f"ingreso:{datos.correo}:{de}", 5, 15 * MINUTOS)
    fallos = (
        propio,
        (f"ingreso-ip:{de}", 30, 15 * MINUTOS),
        (f"ingreso-correo:{datos.correo}", 50, 15 * MINUTOS),
    )
    limitar(request, *fallos, registrar=False)
    with srv.almacen.lectura() as con:
        usuario = _usuario_por_correo(con, datos.correo)
    # Sin cuenta, o con una cuenta sin contraseña (creada con Google): se verifica contra el
    # relleno, para que tarde lo mismo y no revele cuál de los dos casos es. Va afuera de la
    # transacción: comprobar una contraseña es lento a propósito y nadie más tiene que esperarlo.
    con_contrasena = usuario is not None and usuario["hash_contrasena"] != SIN_CONTRASENA
    guardado = (
        usuario["hash_contrasena"] if con_contrasena else _hash_de_relleno(srv.config.costo_scrypt)
    )
    if not verificar_contrasena(datos.contrasena, guardado) or not con_contrasena:
        for clave, _, _ in fallos:
            srv.limitador.registrar(clave)
        raise ErrorApi(401, "CREDENCIALES_INVALIDAS", CREDENCIALES_INVALIDAS)
    if not usuario["verificado"]:
        raise ErrorApi(403, "CUENTA_SIN_VERIFICAR", CUENTA_SIN_VERIFICAR)
    srv.limitador.olvidar(propio[0])
    with srv.almacen.transaccion() as con:
        # Si la contraseña cambió o la cuenta se dio de baja mientras tanto, ya no vale.
        vigente = _usuario_por_correo(con, datos.correo)
        if vigente is None or vigente["hash_contrasena"] != guardado:
            raise ErrorApi(401, "CREDENCIALES_INVALIDAS", CREDENCIALES_INVALIDAS)
        return abrir_sesion(request, response, con, vigente["id"])


@cuentas.get("/sesion", operation_id="obtenerSesion")
def obtener_sesion(request: Request):
    with servicios(request).almacen.transaccion() as con:
        return sesion_a_contrato(request, con, autenticar(request, con))


@cuentas.delete("/sesion", operation_id="salir", status_code=204)
def salir(request: Request):
    token = request.cookies.get(COOKIE)
    if token:
        with servicios(request).almacen.transaccion() as con:
            con.execute("DELETE FROM sesiones WHERE hash_token = ?", (hash_token(token),))
    respuesta = Response(status_code=204)
    borrar_cookie(respuesta)
    return respuesta


# --- Cuentas ----------------------------------------------------------------------------------


@cuentas.post("/cuentas", operation_id="crearCuenta", status_code=202)
def crear_cuenta(request: Request, datos: CuentaEntrada):
    if datos.invitacion and datos.nombre_estudio:
        raise ErrorApi(
            422, "SOLICITUD_INVALIDA", "Con una invitación, la cuenta se suma a ese estudio."
        )
    limitar(
        request,
        (f"alta-ip:{ip(request)}", 10, HORA),
        (f"alta:{datos.correo}", 3, HORA),
    )
    srv = servicios(request)
    ahora = srv.ahora()
    mensajes: list[correo.Mensaje] = []
    # Siempre, y antes de tocar la base: así tarda lo mismo si la cuenta ya existe, y nadie espera.
    hash_contrasena = hashear_contrasena(datos.contrasena, srv.config.costo_scrypt)
    with srv.almacen.transaccion() as con:
        existente = _usuario_por_correo(con, datos.correo)
        invitacion = None
        if datos.invitacion:
            invitacion = _invitacion_vigente(con, datos.invitacion, ahora)
            if invitacion["correo"] != datos.correo:
                raise ErrorApi(410, "ENLACE_VENCIDO", ENLACE_VENCIDO)
        if existente is not None:
            mensajes.append(
                correo.cuenta_existente(
                    datos.correo,
                    existente["nombre"],
                    f"{srv.config.url_frontend}/ingresar",
                    srv.enlace("invitacion", datos.invitacion) if invitacion else None,
                    con_google=existente["hash_contrasena"] == SIN_CONTRASENA,
                )
            )
        else:
            usuario_id = nuevo_id("usr")
            if invitacion is not None:
                estudio_id, rol, verificado = invitacion["estudio_id"], "integrante", 1
                con.execute(
                    "UPDATE invitaciones SET estado = 'usada' WHERE id = ?", (invitacion["id"],)
                )
            else:
                vence_prueba = (ahora + timedelta(days=srv.config.dias_prueba)).date()
                estudio_id = crear_estudio(
                    con,
                    datos.nombre_estudio or f"Estudio de {datos.nombre}",
                    "prueba",
                    vence_prueba.isoformat(),
                    ahora,
                )
                rol, verificado = "titular", 0
            con.execute(
                "INSERT INTO usuarios (id, estudio_id, nombre, correo, hash_contrasena, rol, "
                "verificado, creado, desde) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    usuario_id,
                    estudio_id,
                    datos.nombre,
                    datos.correo,
                    hash_contrasena,
                    rol,
                    verificado,
                    ahora.isoformat(),
                    ahora.isoformat(),
                ),
            )
            if not verificado:
                token = _crear_enlace(
                    con, "verificacion", usuario_id, ahora + timedelta(hours=HORAS_VERIFICACION)
                )
                mensajes.append(
                    correo.verificacion(datos.correo, datos.nombre, srv.enlace("verificar", token))
                )
    return _aviso(request, AVISO_CUENTA, mensajes)


def _invitacion_vigente(con: sqlite3.Connection, token: str, ahora: datetime) -> sqlite3.Row:
    """La invitación pendiente y sin vencer de ese token, con el estudio y su titular, o 410."""
    fila = con.execute(
        "SELECT i.*, e.nombre AS estudio, u.nombre AS invita FROM invitaciones i "
        "JOIN estudios e ON e.id = i.estudio_id "
        "JOIN usuarios u ON u.estudio_id = i.estudio_id AND u.rol = 'titular' "
        "WHERE i.hash_token = ? AND i.estado = 'pendiente' AND i.vence > ?",
        (hash_token(token), ahora.isoformat()),
    ).fetchone()
    if fila is None:
        raise ErrorApi(410, "ENLACE_VENCIDO", ENLACE_VENCIDO)
    return fila


@cuentas.post("/cuentas/invitacion", operation_id="leerInvitacion")
def leer_invitacion(request: Request, datos: TokenEntrada):
    """Solo el titular invita, así que `invita` es el titular del estudio."""
    limitar(request, (f"invitacion-ip:{ip(request)}", 30, HORA))
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        fila = _invitacion_vigente(con, datos.token, srv.ahora())
    return {
        "correo": fila["correo"],
        "estudio": fila["estudio"],
        "invita": fila["invita"],
        "vence": fila["vence"],
    }


@cuentas.post("/cuentas/invitacion/aceptacion", operation_id="aceptarInvitacion")
def aceptar_invitacion(request: Request, datos: TokenEntrada):
    """Criterio conservador (T-35): solo pasa una cuenta sin casos ni otros integrantes."""
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        invitacion = _invitacion_vigente(con, datos.token, srv.ahora())
        anterior = ctx.estudio["id"]
        if invitacion["correo"] != ctx.usuario["correo"]:
            raise ErrorApi(409, "CONFLICTO", INVITACION_DE_OTRO_CORREO)
        if invitacion["estudio_id"] == anterior:
            raise ErrorApi(409, "CONFLICTO", "Ya sos parte de ese estudio.")
        if integrantes(con, anterior) > 1:
            mensaje = ESTUDIO_CON_INTEGRANTES if ctx.es_titular else EN_OTRO_ESTUDIO
            raise ErrorApi(409, "CONFLICTO", mensaje)
        if con.execute("SELECT 1 FROM casos WHERE estudio_id = ?", (anterior,)).fetchone():
            raise ErrorApi(409, "CONFLICTO", ESTUDIO_CON_CASOS)
        if con.execute("SELECT 1 FROM clientes WHERE estudio_id = ?", (anterior,)).fetchone():
            raise ErrorApi(409, "CONFLICTO", ESTUDIO_CON_CLIENTES)
        con.execute(
            "UPDATE usuarios SET estudio_id = ?, rol = 'integrante', desde = ?, verificado = 1 "
            "WHERE id = ?",
            (invitacion["estudio_id"], srv.ahora().isoformat(), ctx.usuario["id"]),
        )
        con.execute("UPDATE invitaciones SET estado = 'usada' WHERE id = ?", (invitacion["id"],))
        borrar_estudio_vacio(con, anterior)
        usuario = con.execute(
            "SELECT * FROM usuarios WHERE id = ?", (ctx.usuario["id"],)
        ).fetchone()
        estudio = con.execute(
            "SELECT * FROM estudios WHERE id = ?", (invitacion["estudio_id"],)
        ).fetchone()
        return sesion_a_contrato(request, con, Contexto(usuario, estudio, ctx.sesion))


@cuentas.post("/cuentas/verificacion", operation_id="reenviarVerificacion", status_code=202)
def reenviar_verificacion(request: Request, datos: CorreoEntrada):
    limitar(request, (f"correo-ip:{ip(request)}", 10, HORA), (f"verif:{datos.correo}", 3, HORA))
    srv = servicios(request)
    mensajes: list[correo.Mensaje] = []
    with srv.almacen.transaccion() as con:
        usuario = _usuario_por_correo(con, datos.correo)
        if usuario is not None and not usuario["verificado"]:
            vence = srv.ahora() + timedelta(hours=HORAS_VERIFICACION)
            token = _crear_enlace(con, "verificacion", usuario["id"], vence)
            mensajes.append(
                correo.verificacion(
                    usuario["correo"], usuario["nombre"], srv.enlace("verificar", token)
                )
            )
    return _aviso(request, AVISO_CORREO, mensajes)


@cuentas.post("/cuentas/verificacion/confirmacion", operation_id="verificarCuenta")
def verificar_cuenta(request: Request, response: Response, datos: TokenEntrada):
    with servicios(request).almacen.transaccion() as con:
        enlace = _usar_enlace(request, con, "verificacion", datos.token)
        con.execute("UPDATE usuarios SET verificado = 1 WHERE id = ?", (enlace["usuario_id"],))
        return abrir_sesion(request, response, con, enlace["usuario_id"])


@cuentas.post("/cuentas/recuperacion", operation_id="pedirRecuperacion", status_code=202)
def pedir_recuperacion(request: Request, datos: CorreoEntrada):
    limitar(request, (f"correo-ip:{ip(request)}", 10, HORA), (f"recup:{datos.correo}", 3, HORA))
    srv = servicios(request)
    mensajes: list[correo.Mensaje] = []
    with srv.almacen.transaccion() as con:
        usuario = _usuario_por_correo(con, datos.correo)
        if usuario is not None:
            vence = srv.ahora() + timedelta(hours=HORAS_RECUPERACION)
            token = _crear_enlace(con, "recuperacion", usuario["id"], vence)
            mensajes.append(
                correo.recuperacion(
                    usuario["correo"], usuario["nombre"], srv.enlace("recuperar", token)
                )
            )
    return _aviso(request, AVISO_CORREO, mensajes)


@cuentas.post(
    "/cuentas/recuperacion/confirmacion", operation_id="restablecerContrasena", status_code=204
)
def restablecer_contrasena(request: Request, datos: NuevaContrasenaEntrada):
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        enlace = _usar_enlace(request, con, "recuperacion", datos.token)
        con.execute(
            "UPDATE usuarios SET hash_contrasena = ?, verificado = 1 WHERE id = ?",
            (hashear_contrasena(datos.contrasena, srv.config.costo_scrypt), enlace["usuario_id"]),
        )
        con.execute("DELETE FROM sesiones WHERE usuario_id = ?", (enlace["usuario_id"],))
    return Response(status_code=204)
