from fastapi.testclient import TestClient
from pydantic import BaseModel, Field

from tests.contrato import errores_contra


def test_ruta_inexistente_devuelve_error_del_contrato(cliente):
    respuesta = cliente.get("/v1/no-existe")

    assert respuesta.status_code == 404
    assert errores_contra("Error", respuesta.json()) == []
    assert respuesta.json()["codigo"] == "SIN_DATOS"


def test_validacion_devuelve_422_con_detalles_por_campo(app):
    class Solicitud(BaseModel):
        periodo_alta: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")

    @app.post("/prueba/validacion")
    def ruta_de_prueba(solicitud: Solicitud) -> dict:
        return {}

    respuesta = TestClient(app).post("/prueba/validacion", json={"periodo_alta": "2026-13"})

    assert respuesta.status_code == 422
    cuerpo = respuesta.json()
    assert errores_contra("Error", cuerpo) == []
    assert cuerpo["codigo"] == "SOLICITUD_INVALIDA"
    assert cuerpo["detalles"][0]["campo"] == "periodo_alta"
