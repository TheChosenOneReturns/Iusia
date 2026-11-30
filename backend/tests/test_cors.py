"""CORS para el frontend local de antigravity (pedido #18)."""

FRONTEND = "http://localhost:5173"


def _preflight(cliente, origen: str):
    return cliente.options(
        "/v1/salud",
        headers={"Origin": origen, "Access-Control-Request-Method": "GET"},
    )


def test_preflight_permite_el_frontend_local(cliente):
    respuesta = _preflight(cliente, FRONTEND)

    assert respuesta.status_code == 200
    assert respuesta.headers["access-control-allow-origin"] == FRONTEND


def test_get_desde_el_frontend_local_lleva_cabecera_cors(cliente):
    respuesta = cliente.get("/v1/salud", headers={"Origin": FRONTEND})

    assert respuesta.headers["access-control-allow-origin"] == FRONTEND


def test_origen_desconocido_no_recibe_permiso(cliente):
    respuesta = _preflight(cliente, "http://sitio-ajeno.test")

    assert "access-control-allow-origin" not in respuesta.headers
