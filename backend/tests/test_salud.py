from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from api.config import Configuracion
from api.main import crear_app
from persistencia.base import ZONA_ARGENTINA
from tablas import cargar_montos
from tablas.manifiesto import Manifiesto, TablaDeDatos
from tests.contrato import VERSION_DATOS_DORADA, contrato, ejemplo, errores_contra


def fijar_hoy(app, anio: int, mes: int, dia: int) -> None:
    app.state.servicios.reloj = lambda: datetime(anio, mes, dia, 12, tzinfo=ZONA_ARGENTINA)


@pytest.fixture
def cliente(app, cliente):
    """Con los datos del repo al día: el estado depende de la fecha (tablas/frescura.py)."""
    fijar_hoy(app, 2026, 12, 5)
    return cliente


def test_salud_responde_ok(cliente):
    respuesta = cliente.get("/v1/salud")

    assert respuesta.status_code == 200
    assert respuesta.json()["estado"] == "ok"


def test_salud_cumple_el_contrato(cliente):
    cuerpo = cliente.get("/v1/salud").json()

    assert errores_contra("Salud", cuerpo) == []


def test_salud_informa_la_version_del_contrato(cliente):
    cuerpo = cliente.get("/v1/salud").json()

    assert cuerpo["version_api"] == contrato()["info"]["version"]


def test_salud_informa_la_version_de_datos_del_ultimo_periodo_de_la_tabla(monkeypatch):
    monkeypatch.delenv("IUSIA_VERSION_DATOS", raising=False)
    cliente = TestClient(crear_app(Configuracion()))

    cuerpo = cliente.get("/v1/salud").json()

    assert cuerpo["version_datos"] == cargar_montos().ultimo_periodo


def test_salud_coincide_con_el_ejemplo_del_contrato(app, cliente):
    """La huella cambia con cada tabla nueva: se compara con la del manifiesto que cargó la app."""
    cuerpo = cliente.get("/v1/salud").json()
    esperado = ejemplo("salud.json")

    assert cuerpo.pop("huella_datos") == f"sha256:{app.state.manifiesto.huella}"
    assert cuerpo.pop("version_datos") == VERSION_DATOS_DORADA
    esperado.pop("huella_datos")
    esperado.pop("version_datos")  # el ejemplo quedó en 2026-11; los cálculos, en 2026-12
    assert cuerpo == esperado


def test_salud_degradada_si_vencio_una_tabla(app, cliente):
    """Sin actualizar los montos de ANSES, el servicio calcula pero avisa que está degradado."""
    fijar_hoy(app, 2027, 6, 1)

    cuerpo = cliente.get("/v1/salud").json()

    assert cuerpo["estado"] == "degradado"
    assert errores_contra("Salud", cuerpo) == []


def test_salud_con_solo_avisos_sigue_ok(app, cliente):
    """El 26/12 todavía faltan los montos de enero (aviso), pero nada venció."""
    montos = TablaDeDatos("montos_mensuales.csv", "0" * 64, 30, "2024-07", "2026-12")
    app.state.manifiesto = Manifiesto((montos,))
    fijar_hoy(app, 2026, 12, 26)

    assert cliente.get("/v1/salud").json()["estado"] == "ok"
