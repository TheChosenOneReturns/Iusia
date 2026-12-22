"""Manda un correo de prueba con la configuración del servidor, y si falla dice por qué.

Uso (en el servidor):
    docker compose -f despliegue/compose.yaml exec api python -m scripts.probar_correo vos@tu-correo

Conviene hacerlo antes de crear la primera cuenta: sin correo no llega el enlace para verificarla.
"""

import argparse
import smtplib
import ssl

from api.correo import CorreoSmtp, Mensaje, correo_desde_entorno

PRUEBA = "Si te llegó este correo, Iusia puede enviar los enlaces de las cuentas.\n— Iusia"


def motivo(error: Exception) -> str:
    """Qué revisar. No repite la clave ni lo que contestó el servidor sobre ella."""
    if isinstance(error, ssl.SSLCertVerificationError):
        detalle = getattr(error, "verify_message", "") or "no se pudo comprobar"
        return f"el certificado no vale ({detalle}). Revisá IUSIA_SMTP_HOST."
    if isinstance(error, smtplib.SMTPAuthenticationError):
        return "no aceptó IUSIA_SMTP_USUARIO e IUSIA_SMTP_CONTRASENA."
    if isinstance(error, smtplib.SMTPNotSupportedError):
        return "no ofrece STARTTLS o el ingreso con usuario. Revisá IUSIA_SMTP_PUERTO (587)."
    if isinstance(error, smtplib.SMTPSenderRefused):
        return "no deja enviar con IUSIA_SMTP_REMITENTE. Verificá ese dominio en el servicio."
    if isinstance(error, smtplib.SMTPRecipientsRefused):
        return "no aceptó la dirección de destino."
    if isinstance(error, smtplib.SMTPException):
        return f"contestó algo que no esperábamos ({type(error).__name__})."
    return (
        f"no se pudo conectar ({error}). Revisá IUSIA_SMTP_HOST, IUSIA_SMTP_PUERTO y el firewall."
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("para", help="a qué dirección mandarlo")
    args = parser.parse_args()
    correo = correo_desde_entorno("produccion")
    assert isinstance(correo, CorreoSmtp)
    try:
        correo.enviar(Mensaje(args.para, "Prueba de correo de Iusia", PRUEBA))
    except (OSError, smtplib.SMTPException) as error:
        raise SystemExit(f"El correo no salió: {correo.host} {motivo(error)}") from None
    print(f"{correo.host} aceptó el correo. Fijate que haya llegado, también en spam.")


if __name__ == "__main__":
    main()
