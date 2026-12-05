"""X-Request-ID, registro de accesos sin datos personales y cabeceras de seguridad."""

import json
import logging

import pytest
from fastapi.testclient import TestClient

from api.observabilidad import id_de_solicitud
from api.registro import FormatoJson, configurar_registro

FRONTEND = "http://localhost:5173"


def lineas_de_acceso(caplog) -> list[dict]:
    return [json.loads(r.getMessage()) for r in caplog.records if r.name == "iusia.acceso"]


def test_genera_un_id_si_no_viene(cliente):
    respuesta = cliente.get("/v1/salud")

    identificador = respuesta.headers["X-Request-ID"]
    assert len(identificador) == 32
    assert int(identificador, 16) >= 0
    assert cliente.get("/v1/salud").headers["X-Request-ID"] != identificador


def test_respeta_el_id_del_proxy(cliente):
    respuesta = cliente.get("/v1/salud", headers={"X-Request-ID": "lb-7f3a9c21.e4"})

    assert respuesta.headers["X-Request-ID"] == "lb-7f3a9c21.e4"


@pytest.mark.parametrize("entrante", ["corto", "con espacios 1234", "x" * 65, "a;b=c<script>"])
def test_reemplaza_un_id_invalido(entrante):
    assert id_de_solicitud(entrante) != entrante
    assert len(id_de_solicitud(entrante)) == 32


def test_cabeceras_de_seguridad_en_toda_respuesta(cliente):
    for respuesta in (cliente.get("/v1/salud"), cliente.get("/v1/no-existe")):
        assert respuesta.headers["X-Content-Type-Options"] == "nosniff"
        assert respuesta.headers["Referrer-Policy"] == "no-referrer"
        assert respuesta.headers["X-Frame-Options"] == "DENY"
        assert respuesta.headers["Content-Security-Policy"] == (
            "default-src 'none'; frame-ancestors 'none'"
        )


def test_la_documentacion_no_lleva_la_csp_de_la_api(cliente):
    """/docs carga scripts: la CSP estricta es solo para /v1."""
    respuesta = cliente.get("/openapi.json")

    assert "Content-Security-Policy" not in respuesta.headers
    assert respuesta.headers["X-Content-Type-Options"] == "nosniff"


@pytest.mark.parametrize(
    ("metodo", "ruta"),
    [
        ("GET", "/v1/sesion"),
        ("GET", "/v1/cuenta"),
        ("GET", "/v1/estudio"),
        ("GET", "/v1/casos"),
        ("POST", "/v1/haber-inicial"),
        ("POST", "/v1/liquidacion"),
    ],
)
def test_lo_privado_no_se_guarda_en_cache(cliente, metodo, ruta):
    respuesta = cliente.request(metodo, ruta, json={})

    assert respuesta.headers["Cache-Control"] == "no-store"


@pytest.mark.parametrize(
    "ruta", ["/v1/salud", "/v1/montos/2026-12", "/v1/indices/ipc", "/v1/regimenes-diferenciales"]
)
def test_los_datos_publicos_se_pueden_guardar_en_cache(cliente, ruta):
    respuesta = cliente.get(ruta)

    assert respuesta.status_code == 200
    assert "Cache-Control" not in respuesta.headers


def test_cors_expone_el_id_al_frontend(cliente):
    respuesta = cliente.get("/v1/salud", headers={"Origin": FRONTEND})

    expuestas = respuesta.headers["Access-Control-Expose-Headers"].lower()
    assert "x-request-id" in expuestas
    assert respuesta.headers["X-Request-ID"]


def test_registra_la_plantilla_de_la_ruta_y_no_los_datos(cliente, caplog):
    caplog.set_level(logging.INFO, logger="iusia.acceso")

    cliente.get(
        "/v1/casos/caso-ficticio-123",
        params={"q": "Perez"},
        headers={"X-Request-ID": "prueba-registro-1"},
    )

    (linea,) = lineas_de_acceso(caplog)
    assert linea == {
        "evento": "solicitud",
        "id": "prueba-registro-1",
        "metodo": "GET",
        "ruta": "/v1/casos/{caso_id}",
        "estado": linea["estado"],
        "ms": linea["ms"],
    }
    texto = caplog.text
    assert "caso-ficticio-123" not in texto
    assert "Perez" not in texto


def test_registra_un_calculo_sin_el_cuerpo(cliente, caplog):
    caplog.set_level(logging.INFO, logger="iusia.acceso")

    cliente.post("/v1/haber-inicial", json={"afiliado": {"fecha_nacimiento": "1960-03-14"}})

    (linea,) = lineas_de_acceso(caplog)
    assert linea["ruta"] == "/v1/haber-inicial"
    assert linea["estado"] == 422
    assert "1960-03-14" not in caplog.text


def test_una_ruta_inexistente_no_registra_la_ruta_pedida(cliente, caplog):
    caplog.set_level(logging.INFO, logger="iusia.acceso")

    cliente.get("/v1/dni/20123456")

    (linea,) = lineas_de_acceso(caplog)
    assert linea["ruta"] == "(sin ruta)"
    assert linea["estado"] == 404
    assert "20123456" not in caplog.text


def test_un_error_inesperado_queda_registrado_como_500(app, caplog):
    def explota():
        raise RuntimeError("detalle interno")

    app.add_api_route("/v1/prueba-error", explota)
    caplog.set_level(logging.INFO, logger="iusia.acceso")

    respuesta = TestClient(app, raise_server_exceptions=False).get("/v1/prueba-error")

    assert respuesta.status_code == 500
    (linea,) = lineas_de_acceso(caplog)
    assert linea["estado"] == 500
    assert linea["excepcion"] == "RuntimeError"
    assert "detalle interno" not in json.dumps(linea)


def test_formato_json_de_una_linea():
    registro = logging.LogRecord("iusia.acceso", logging.INFO, __file__, 1, '{"id": "x"}', (), None)
    suelto = logging.LogRecord("iusia.datos", logging.WARNING, "x.py", 1, "texto %s", ("a",), None)

    linea = json.loads(FormatoJson().format(registro))
    otra = json.loads(FormatoJson().format(suelto))

    assert linea["id"] == "x"
    assert linea["nivel"] == "info"
    assert linea["registro"] == "iusia.acceso"
    assert linea["ts"].endswith("-03:00")
    assert otra["mensaje"] == "texto a"


def test_configurar_registro_no_duplica_manejadores():
    configurar_registro()
    configurar_registro()

    manejadores = logging.getLogger("iusia.acceso").handlers
    assert sum(isinstance(m.formatter, FormatoJson) for m in manejadores) == 1
