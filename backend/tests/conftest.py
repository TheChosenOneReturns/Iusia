from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from api.config import Configuracion
from api.correo import CorreoEnRegistro
from api.main import crear_app
from tests.contrato import VERSION_DATOS_DORADA

CLAVE_DE_PRUEBA = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
"""32 bytes ficticios en base64, solo para los tests."""


@pytest.fixture
def config(tmp_path) -> Configuracion:
    return Configuracion(
        version_datos=VERSION_DATOS_DORADA,
        origenes_cors=("http://localhost:5173",),
        entorno="desarrollo",
        ruta_base_datos=tmp_path / "iusia.sqlite3",
        clave_datos=CLAVE_DE_PRUEBA,
        url_frontend="http://localhost:5173",
        costo_scrypt=2**10,
    )


@pytest.fixture
def correo() -> CorreoEnRegistro:
    return CorreoEnRegistro()


@pytest.fixture
def app(config, correo):
    """Con los cálculos abiertos, como la demostración: así probar uno no necesita una cuenta.
    Que la pidan se prueba en `test_calculos_con_cuenta.py`, con la configuración normal."""
    return crear_app(replace(config, calculos_sin_cuenta=True), correo=correo)


@pytest.fixture
def cliente(app) -> TestClient:
    # https: el navegador (y httpx) solo manda la cookie `Secure` por conexiones seguras.
    return TestClient(app, base_url="https://testserver")
