"""Ayudas para los tests de sesión, estudio y casos: cuentas ficticias por la API real."""

import re
from datetime import datetime, timedelta

from fastapi.testclient import TestClient

from persistencia.base import ZONA_ARGENTINA

CONTRASENA = "contrasena-ficticia-2026"


class Reloj:
    """Reloj que los tests adelantan a mano."""

    def __init__(self, inicio: datetime | None = None):
        self.actual = inicio or datetime(2026, 12, 3, 10, 0, tzinfo=ZONA_ARGENTINA)

    def __call__(self) -> datetime:
        return self.actual

    def adelantar(self, **delta) -> None:
        self.actual += timedelta(**delta)


def token_del_ultimo_correo(correo, para: str) -> str:
    mensaje = next(m for m in reversed(correo.enviados) if m.para == para)
    return re.search(r"#token=([\w-]+)", mensaje.texto).group(1)


def nuevo_cliente(app) -> TestClient:
    return TestClient(app, base_url="https://testserver")


def crear_titular(
    app,
    correo,
    nombre: str = "Laura Ficticia",
    direccion: str = "laura@ejemplo.test",
    estudio: str | None = "Estudio Ficticio",
) -> tuple[TestClient, dict]:
    """Crea la cuenta, la verifica con el enlace del correo y devuelve el cliente con su sesión."""
    cliente = nuevo_cliente(app)
    datos = {"nombre": nombre, "correo": direccion, "contrasena": CONTRASENA}
    datos["acepta_terminos"] = True
    if estudio:
        datos["nombre_estudio"] = estudio
    assert cliente.post("/v1/cuentas", json=datos).status_code == 202
    token = token_del_ultimo_correo(correo, direccion)
    respuesta = cliente.post("/v1/cuentas/verificacion/confirmacion", json={"token": token})
    assert respuesta.status_code == 200, respuesta.text
    sesion = respuesta.json()
    cliente.headers["X-CSRF-Token"] = sesion["csrf"]
    return cliente, sesion


def sumar_integrante(
    app,
    correo,
    titular: TestClient,
    nombre: str = "Tomás Ficticio",
    direccion: str = "tomas@ejemplo.test",
) -> tuple[TestClient, dict]:
    """El titular invita; la persona crea su cuenta con el enlace e ingresa."""
    assert titular.post("/v1/estudio/invitaciones", json={"correo": direccion}).status_code == 201
    token = token_del_ultimo_correo(correo, direccion)
    cliente = nuevo_cliente(app)
    datos = {"nombre": nombre, "correo": direccion, "contrasena": CONTRASENA}
    datos |= {"acepta_terminos": True, "invitacion": token}
    assert cliente.post("/v1/cuentas", json=datos).status_code == 202
    respuesta = cliente.post("/v1/sesion", json={"correo": direccion, "contrasena": CONTRASENA})
    assert respuesta.status_code == 200, respuesta.text
    sesion = respuesta.json()
    cliente.headers["X-CSRF-Token"] = sesion["csrf"]
    return cliente, sesion
