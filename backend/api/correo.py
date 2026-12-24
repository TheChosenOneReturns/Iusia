"""Envío de correos: verificación, recuperación, invitaciones y avisos.

En desarrollo, los correos van al registro (`logging`) y quedan en `enviados`, así los tests
leen los enlaces. Con `IUSIA_SMTP_HOST` se envían por SMTP con STARTTLS.
"""

import logging
import os
import re
import smtplib
import ssl
from dataclasses import dataclass, field
from email.message import EmailMessage
from typing import Protocol

from starlette.background import BackgroundTask

registro = logging.getLogger("iusia.correo")


@dataclass(frozen=True)
class Mensaje:
    para: str
    asunto: str
    texto: str


class Correo(Protocol):
    def enviar(self, mensaje: Mensaje) -> None: ...


@dataclass
class CorreoEnRegistro:
    enviados: list[Mensaje] = field(default_factory=list)

    def enviar(self, mensaje: Mensaje) -> None:
        self.enviados.append(mensaje)
        registro.info("Correo para %s: %s\n%s", mensaje.para, mensaje.asunto, mensaje.texto)


@dataclass(frozen=True)
class CorreoSmtp:
    host: str
    puerto: int
    usuario: str | None
    contrasena: str | None
    remitente: str

    def enviar(self, mensaje: Mensaje) -> None:
        correo = EmailMessage()
        correo["From"] = self.remitente
        correo["To"] = mensaje.para
        correo["Subject"] = mensaje.asunto
        correo.set_content(mensaje.texto)
        with smtplib.SMTP(self.host, self.puerto, timeout=15) as smtp:
            # Sin este contexto, smtplib cifra pero no mira el certificado: alguien en el medio
            # podría hacerse pasar por el servidor y leer la clave y los enlaces.
            smtp.starttls(context=ssl.create_default_context())
            if self.usuario:
                smtp.login(self.usuario, self.contrasena or "")
            smtp.send_message(correo)


def correo_desde_entorno(entorno: str) -> Correo:
    host = os.environ.get("IUSIA_SMTP_HOST")
    if not host:
        if entorno == "produccion":
            raise RuntimeError("En producción hace falta IUSIA_SMTP_HOST para enviar los correos.")
        # uvicorn no muestra INFO de otros registros: sin esto, en desarrollo no se ven los enlaces.
        if not registro.handlers:
            registro.addHandler(logging.StreamHandler())
            registro.setLevel(logging.INFO)
        return CorreoEnRegistro()
    return CorreoSmtp(
        host=host,
        puerto=int(os.environ.get("IUSIA_SMTP_PUERTO", "587")),
        usuario=os.environ.get("IUSIA_SMTP_USUARIO"),
        contrasena=os.environ.get("IUSIA_SMTP_CONTRASENA"),
        remitente=os.environ.get("IUSIA_SMTP_REMITENTE", "Iusia <no-responder@iusia.test>"),
    )


def enviar_despues(correo: Correo, mensajes: list[Mensaje]) -> BackgroundTask | None:
    """Los envía cuando la respuesta ya salió. Hablar con el servidor de correo tarda, y esa demora
    diría que hay una cuenta con esa dirección. Si falla, queda en el registro, sin la dirección."""
    if not mensajes:
        return None

    def enviar() -> None:
        for mensaje in mensajes:
            try:
                correo.enviar(mensaje)
            except Exception:
                registro.exception("No se pudo enviar un correo: %s", mensaje.asunto)

    return BackgroundTask(enviar)


PARECE_DIRECCION = re.compile(r"[/@:\\<>]|\w\.\w|\bwww\b", re.IGNORECASE)


def _citable(nombre: str, si_no: str) -> str:
    """Un nombre que escribió otra persona, para citarlo en un correo. Si parece una dirección, no
    se cita: cualquiera podría usar Iusia para mandar su enlace a quien quiera."""
    return si_no if PARECE_DIRECCION.search(nombre) or len(nombre) > 80 else nombre


def _hola(nombre: str) -> str:
    citable = _citable(nombre, "")
    return f"Hola, {citable}." if citable else "Hola."


FIRMA = "\n\nSi no fuiste vos, ignorá este correo.\n— Iusia"


def verificacion(para: str, nombre: str, enlace: str) -> Mensaje:
    return Mensaje(
        para,
        "Confirmá tu correo en Iusia",
        f"{_hola(nombre)}\n\nPara activar tu cuenta, abrí este enlace dentro de las próximas "
        f"48 horas:\n\n{enlace}{FIRMA}",
    )


def recuperacion(para: str, nombre: str, enlace: str) -> Mensaje:
    return Mensaje(
        para,
        "Elegí una contraseña nueva en Iusia",
        f"{_hola(nombre)}\n\nPara elegir una contraseña nueva, abrí este enlace dentro de la "
        f"próxima hora:\n\n{enlace}{FIRMA}",
    )


def cuenta_existente(
    para: str,
    nombre: str,
    enlace_ingreso: str,
    enlace_invitacion: str | None = None,
    con_google: bool = False,
) -> Mensaje:
    como = (
        "La creaste con Google: ingresá con «Continuar con Google»"
        if con_google
        else "Podés ingresar o recuperar tu contraseña"
    )
    texto = (
        f"{_hola(nombre)}\n\nAlguien intentó crear una cuenta con este correo, pero ya tenés una. "
        f"{como} desde:\n\n{enlace_ingreso}"
    )
    if enlace_invitacion:
        texto += (
            "\n\nSi querés sumarte al estudio que te invitó, ingresá y abrí de nuevo la "
            f"invitación:\n\n{enlace_invitacion}"
        )
    return Mensaje(para, "Ya tenés una cuenta en Iusia", texto + FIRMA)


def invitacion(para: str, estudio: str, quien: str, enlace: str) -> Mensaje:
    estudio, quien = _citable(estudio, "su estudio"), _citable(quien, "Un estudio")
    return Mensaje(
        para,
        f"{quien} te invitó a {estudio} en Iusia",
        f"Hola.\n\n{quien} te invitó a sumarte a {estudio} en Iusia. Para crear tu cuenta, o "
        "sumarte con la que ya tenés, abrí este enlace dentro de los próximos 7 días:"
        f"\n\n{enlace}{FIRMA}",
    )
