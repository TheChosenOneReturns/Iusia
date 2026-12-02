import pytest
from fastapi.testclient import TestClient

from api.config import Configuracion
from api.main import crear_app


@pytest.fixture
def config() -> Configuracion:
    return Configuracion(version_datos="2026-12", origenes_cors=("http://localhost:5173",))


@pytest.fixture
def app(config):
    return crear_app(config)


@pytest.fixture
def cliente(app) -> TestClient:
    return TestClient(app)
