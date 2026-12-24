"""La cuenta de la sesión: nombre, contraseña y baja (T-36, #144)."""

import sqlite3
from datetime import datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints

from api.errores import ErrorApi
from api.esquemas import Correo
from api.problemas import una_linea
from api.sesion import (
    SIN_CONTRASENA,
    Contexto,
    autenticar,
    borrar_cookie,
    integrantes,
    limitar,
    servicios,
)
from persistencia.secretos import hashear_contrasena, verificar_contrasena

CONTRASENA_INCORRECTA = "La contraseña no coincide con la de tu cuenta."
FALTA_CONTRASENA = "Escribí la contraseña de tu cuenta."
CONFIRMACION_INCORRECTA = "Escribí el correo de tu cuenta para confirmar {que}."
REINGRESO_REQUERIDO = "Por seguridad, volvé a ingresar con Google y repetí la acción."
TITULAR_CON_INTEGRANTES = (
    "El estudio tiene otros integrantes. Quitalos antes de dar de baja la cuenta del titular."
)
MINUTOS = 60

cuenta = APIRouter(prefix="/v1", tags=["cuentas"])


class _Estricto(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CuentaModificacionEntrada(_Estricto):
    nombre: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=120),
        BeforeValidator(una_linea),
    ]


ContrasenaEscrita = Annotated[str, Field(min_length=1, max_length=128)]


class CambioContrasenaEntrada(_Estricto):
    actual: ContrasenaEscrita | None = None
    nueva: Annotated[str, Field(min_length=10, max_length=128)]


class ConfirmacionEntrada(_Estricto):
    """Esquemas `ConfirmacionIdentidad` y `BajaSolicitud`."""

    contrasena: ContrasenaEscrita | None = None
    correo: Correo | None = None


def _confirmar_contrasena(request: Request, ctx: Contexto, contrasena: str | None) -> None:
    """403 si falta o no coincide. Los fallos cuentan para 429, como en el ingreso."""
    if contrasena is None:
        raise ErrorApi(403, "CONTRASENA_INCORRECTA", FALTA_CONTRASENA)
    regla = (f"contrasena:{ctx.usuario['id']}", 5, 15 * MINUTOS)
    limitar(request, regla, registrar=False)
    if not verificar_contrasena(contrasena, ctx.usuario["hash_contrasena"]):
        servicios(request).limitador.registrar(regla[0])
        raise ErrorApi(403, "CONTRASENA_INCORRECTA", CONTRASENA_INCORRECTA)
    servicios(request).limitador.olvidar(regla[0])


def _tiene_contrasena(ctx: Contexto) -> bool:
    return ctx.usuario["hash_contrasena"] != SIN_CONTRASENA


def _exigir_ingreso_reciente(request: Request, ctx: Contexto) -> None:
    """Una cuenta sin contraseña no tiene nada que confirmar: vale haber ingresado hace poco (T-88).

    Así, quien se lleve la cookie de una sesión vieja no puede ponerle una contraseña ni borrarla.
    """
    srv = servicios(request)
    creada = datetime.fromisoformat(ctx.sesion["creada"])
    if srv.ahora() - creada > timedelta(minutes=srv.config.minutos_reingreso):
        raise ErrorApi(403, "REINGRESO_REQUERIDO", REINGRESO_REQUERIDO)


def confirmar_identidad(
    request: Request, ctx: Contexto, datos: ConfirmacionEntrada, que: str
) -> None:
    """403 si quien pide no prueba ser la persona de la cuenta: tener la sesión no alcanza.

    Con contraseña, la escribe. Sin contraseña (T-88), escribe su correo y tiene que haber ingresado
    hace poco. `que` completa el mensaje: «la baja», «la descarga».
    """
    if _tiene_contrasena(ctx):
        _confirmar_contrasena(request, ctx, datos.contrasena)
        return
    if datos.correo != ctx.usuario["correo"]:
        raise ErrorApi(403, "CONFIRMACION_INCORRECTA", CONFIRMACION_INCORRECTA.format(que=que))
    _exigir_ingreso_reciente(request, ctx)


def ceder_al_titular(con: sqlite3.Connection, usuario_id: str) -> None:
    """Los casos y resultados de la persona pasan al titular del estudio de cada caso.

    Vale para todos los estudios: quien fue quitado de un estudio pudo guardar resultados ahí.
    """
    titular = (
        "(SELECT u.id FROM casos c JOIN usuarios u ON u.estudio_id = c.estudio_id "
        "AND u.rol = 'titular' WHERE c.id = {caso})"
    )
    con.execute(
        f"UPDATE casos SET responsable_id = {titular.format(caso='casos.id')} "
        "WHERE responsable_id = ?",
        (usuario_id,),
    )
    con.execute(
        f"UPDATE resultados SET guardado_por = {titular.format(caso='resultados.caso_id')} "
        "WHERE guardado_por = ?",
        (usuario_id,),
    )


def borrar_estudio_vacio(con: sqlite3.Connection, estudio_id: str) -> None:
    """Borra un estudio sin integrantes: sus casos (con sus resultados), clientes e invitaciones."""
    con.execute("DELETE FROM casos WHERE estudio_id = ?", (estudio_id,))
    con.execute("DELETE FROM clientes WHERE estudio_id = ?", (estudio_id,))
    con.execute("DELETE FROM estudios WHERE id = ?", (estudio_id,))


@cuenta.patch("/cuenta", operation_id="modificarCuenta")
def modificar_cuenta(request: Request, datos: CuentaModificacionEntrada):
    with servicios(request).almacen.transaccion() as con:
        ctx = autenticar(request, con)
        con.execute(
            "UPDATE usuarios SET nombre = ? WHERE id = ?", (datos.nombre, ctx.usuario["id"])
        )
    return {"id": ctx.usuario["id"], "nombre": datos.nombre, "correo": ctx.usuario["correo"]}


@cuenta.post("/cuenta/contrasena", operation_id="cambiarContrasena", status_code=204)
def cambiar_contrasena(request: Request, datos: CambioContrasenaEntrada):
    srv = servicios(request)
    with srv.almacen.transaccion() as con:
        ctx = autenticar(request, con)
        if _tiene_contrasena(ctx):
            _confirmar_contrasena(request, ctx, datos.actual)
        else:
            _exigir_ingreso_reciente(request, ctx)
        usuario_id = ctx.usuario["id"]
        con.execute(
            "UPDATE usuarios SET hash_contrasena = ? WHERE id = ?",
            (hashear_contrasena(datos.nueva, srv.config.costo_scrypt), usuario_id),
        )
        con.execute(
            "DELETE FROM sesiones WHERE usuario_id = ? AND hash_token != ?",
            (usuario_id, ctx.sesion["hash_token"]),
        )
        con.execute(
            "UPDATE enlaces SET usado = 1 WHERE usuario_id = ? AND tipo = 'recuperacion'",
            (usuario_id,),
        )
    return Response(status_code=204)


@cuenta.post("/cuenta/baja", operation_id="darDeBaja", status_code=204)
def dar_de_baja(request: Request, datos: ConfirmacionEntrada):
    with servicios(request).almacen.transaccion() as con:
        ctx = autenticar(request, con)
        confirmar_identidad(request, ctx, datos, "la baja")
        usuario_id, estudio_id = ctx.usuario["id"], ctx.estudio["id"]
        solo = integrantes(con, estudio_id) == 1
        if ctx.es_titular and not solo:
            raise ErrorApi(409, "CONFLICTO", TITULAR_CON_INTEGRANTES)
        # Orden por las claves foráneas: casos del estudio, cuenta y, al final, el estudio.
        if ctx.es_titular:
            con.execute("DELETE FROM casos WHERE estudio_id = ?", (estudio_id,))
        ceder_al_titular(con, usuario_id)
        con.execute("DELETE FROM usuarios WHERE id = ?", (usuario_id,))
        if ctx.es_titular:
            borrar_estudio_vacio(con, estudio_id)
    respuesta = Response(status_code=204)
    borrar_cookie(respuesta)
    return respuesta
