"""Sesión, alta de cuenta, verificación y recuperación (T-34) contra contracts/openapi.yaml."""

import sqlite3

import pytest

from tests.ayudas_sesion import (
    CONTRASENA,
    Reloj,
    crear_titular,
    nuevo_cliente,
    token_del_ultimo_correo,
)
from tests.contrato import ejemplo, errores_contra

LAURA = "laura@ejemplo.test"
INGRESO = {"correo": LAURA, "contrasena": CONTRASENA}


@pytest.fixture
def reloj(app) -> Reloj:
    reloj = Reloj()
    app.state.servicios.reloj = reloj
    return reloj


def _alta(cliente, correo_=LAURA, **extra):
    datos = {"nombre": "Laura Ficticia", "correo": correo_, "contrasena": CONTRASENA}
    return cliente.post("/v1/cuentas", json={"acepta_terminos": True, **datos, **extra})


def test_alta_verificacion_e_ingreso(app, cliente, correo, reloj):
    respuesta = _alta(cliente, nombre_estudio="Estudio Ficticio")

    assert respuesta.status_code == 202
    assert errores_contra("Aviso", respuesta.json()) == []
    assert correo.enviados[-1].asunto == "Confirmá tu correo en Iusia"
    assert "http://localhost:5173/verificar#token=" in correo.enviados[-1].texto

    sin_verificar = cliente.post("/v1/sesion", json=INGRESO)
    assert sin_verificar.status_code == 403
    assert sin_verificar.json()["codigo"] == "CUENTA_SIN_VERIFICAR"

    token = token_del_ultimo_correo(correo, LAURA)
    verificada = cliente.post("/v1/cuentas/verificacion/confirmacion", json={"token": token})
    assert verificada.status_code == 200
    sesion = verificada.json()
    assert errores_contra("Sesion", sesion) == []
    assert sesion["rol"] == "titular"
    assert sesion["estudio"] | {"id": "x"} == {
        "id": "x",
        "nombre": "Estudio Ficticio",
        "integrantes": 1,
    }
    assert sesion["suscripcion"] == {"estado": "prueba", "vence": "2027-01-02"}
    assert sesion["vence"] == "2026-12-03T22:00:00-03:00"

    galleta = verificada.headers["set-cookie"]
    for atributo in (
        "iusia_sesion=",
        "HttpOnly",
        "Secure",
        "SameSite=lax",
        "Path=/v1",
        "Max-Age=43200",
    ):
        assert atributo in galleta

    assert cliente.get("/v1/sesion").json() == sesion
    repetido = cliente.post("/v1/cuentas/verificacion/confirmacion", json={"token": token})
    assert repetido.status_code == 410
    assert repetido.json()["codigo"] == "ENLACE_VENCIDO"

    otro = nuevo_cliente(app)
    ingreso = otro.post("/v1/sesion", json=INGRESO)
    assert ingreso.status_code == 200
    assert ingreso.json()["csrf"] != sesion["csrf"]


def test_sin_nombre_de_estudio_usa_el_de_la_persona(app, correo):
    _, sesion = crear_titular(app, correo, estudio=None)

    assert sesion["estudio"]["nombre"] == "Estudio de Laura Ficticia"


def test_alta_con_un_correo_existente_no_lo_revela(app, cliente, correo):
    crear_titular(app, correo)
    enviados = len(correo.enviados)

    respuesta = _alta(cliente, correo_="  LAURA@ejemplo.test ")

    assert respuesta.status_code == 202
    assert respuesta.json() == ejemplo("aviso-cuenta.json")
    assert correo.enviados[enviados].asunto == "Ya tenés una cuenta en Iusia"
    assert len(correo.enviados) == enviados + 1


@pytest.mark.parametrize(
    "cambio",
    [
        {"acepta_terminos": False},
        {"contrasena": "corta"},
        {"correo": "sin-arroba"},
        {"nombre": ""},
        {"rol": "titular"},
    ],
)
def test_alta_invalida(cliente, cambio):
    respuesta = _alta(cliente, **cambio)

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"


def test_credenciales_invalidas_con_el_mismo_mensaje(app, cliente, correo):
    crear_titular(app, correo)

    mala = cliente.post("/v1/sesion", json={**INGRESO, "contrasena": "otra-contrasena-mala"})
    inexistente = cliente.post("/v1/sesion", json={**INGRESO, "correo": "nadie@ejemplo.test"})

    assert mala.status_code == inexistente.status_code == 401
    assert mala.json() == inexistente.json() == ejemplo("error-credenciales-invalidas.json")
    assert "set-cookie" not in mala.headers


def test_la_contrasena_se_guarda_hasheada(app, config, correo):
    crear_titular(app, correo)

    with sqlite3.connect(config.ruta_base_datos) as con:
        guardado = con.execute("SELECT hash_contrasena FROM usuarios").fetchone()[0]

    assert guardado.startswith("scrypt$1024$8$1$")
    assert CONTRASENA not in guardado


def test_sin_sesion_y_sesion_vencida(app, cliente, correo, reloj):
    sin_cookie = cliente.get("/v1/sesion")
    assert sin_cookie.status_code == 401
    assert sin_cookie.json()["codigo"] == "SIN_SESION"
    assert errores_contra("Error", sin_cookie.json()) == []

    inventada = cliente.get("/v1/sesion", headers={"Cookie": "iusia_sesion=inventada"})
    assert inventada.json()["codigo"] == "SESION_VENCIDA"

    titular, _ = crear_titular(app, correo)
    reloj.adelantar(hours=11, minutes=59)
    assert titular.get("/v1/sesion").status_code == 200
    reloj.adelantar(minutes=1)
    vencida = titular.get("/v1/casos")
    assert vencida.status_code == 401
    assert vencida.json() == ejemplo("error-sesion-vencida.json")


def test_salir_cierra_la_sesion_en_el_servidor(app, correo):
    titular, _ = crear_titular(app, correo)
    galleta = titular.cookies.get("iusia_sesion")

    respuesta = titular.delete("/v1/sesion")

    assert respuesta.status_code == 204
    assert "Max-Age=0" in respuesta.headers["set-cookie"]
    otro = nuevo_cliente(app).get("/v1/sesion", headers={"Cookie": f"iusia_sesion={galleta}"})
    assert otro.json()["codigo"] == "SESION_VENCIDA"
    assert nuevo_cliente(app).delete("/v1/sesion").status_code == 204


def test_recuperacion_cambia_la_contrasena_y_cierra_las_sesiones(app, cliente, correo, reloj):
    titular, _ = crear_titular(app, correo)

    pedido = cliente.post("/v1/cuentas/recuperacion", json={"correo": LAURA})
    assert pedido.status_code == 202
    assert pedido.json() == ejemplo("aviso-correo.json")
    token = token_del_ultimo_correo(correo, LAURA)
    assert "http://localhost:5173/recuperar#token=" in correo.enviados[-1].texto

    nueva = {"token": token, "contrasena": "otra-contrasena-ficticia"}
    assert cliente.post("/v1/cuentas/recuperacion/confirmacion", json=nueva).status_code == 204
    assert titular.get("/v1/sesion").json()["codigo"] == "SESION_VENCIDA"
    assert cliente.post("/v1/sesion", json=INGRESO).status_code == 401
    con_nueva = {"correo": LAURA, "contrasena": "otra-contrasena-ficticia"}
    assert cliente.post("/v1/sesion", json=con_nueva).status_code == 200
    assert cliente.post("/v1/cuentas/recuperacion/confirmacion", json=nueva).status_code == 410


def test_el_enlace_de_recuperacion_vence_a_la_hora(app, cliente, correo, reloj):
    crear_titular(app, correo)
    cliente.post("/v1/cuentas/recuperacion", json={"correo": LAURA})
    token = token_del_ultimo_correo(correo, LAURA)

    reloj.adelantar(hours=1)
    nueva = {"token": token, "contrasena": "otra-contrasena-ficticia"}
    respuesta = cliente.post("/v1/cuentas/recuperacion/confirmacion", json=nueva)

    assert respuesta.status_code == 410
    assert respuesta.json() == ejemplo("error-enlace-vencido.json")


def test_recuperacion_de_un_correo_inexistente_no_envia_nada(cliente, correo):
    respuesta = cliente.post("/v1/cuentas/recuperacion", json={"correo": "nadie@ejemplo.test"})

    assert respuesta.status_code == 202
    assert correo.enviados == []


def test_reenviar_verificacion_invalida_el_enlace_anterior(cliente, correo):
    _alta(cliente)
    viejo = token_del_ultimo_correo(correo, LAURA)

    assert cliente.post("/v1/cuentas/verificacion", json={"correo": LAURA}).status_code == 202
    nuevo = token_del_ultimo_correo(correo, LAURA)

    assert nuevo != viejo
    viejo_usado = cliente.post("/v1/cuentas/verificacion/confirmacion", json={"token": viejo})
    assert viejo_usado.status_code == 410
    nuevo_usado = cliente.post("/v1/cuentas/verificacion/confirmacion", json={"token": nuevo})
    assert nuevo_usado.status_code == 200


def test_demasiados_intentos_de_ingreso(app, cliente, correo):
    crear_titular(app, correo)
    mala = {**INGRESO, "contrasena": "otra-contrasena-mala"}
    for _ in range(5):
        assert cliente.post("/v1/sesion", json=mala).status_code == 401

    respuesta = cliente.post("/v1/sesion", json=INGRESO)

    assert respuesta.status_code == 429
    assert respuesta.json() == ejemplo("error-demasiados-intentos.json")
    assert int(respuesta.headers["retry-after"]) > 0


def test_csrf_en_los_metodos_que_escriben(app, correo):
    titular, _ = crear_titular(app, correo)
    caso = {"nombre": "Pérez Ficticio, Juan", "tramite": "jubilacion_ordinaria"}

    sin_token = titular.post("/v1/casos", json=caso, headers={"X-CSRF-Token": ""})
    otro_origen = titular.post("/v1/casos", json=caso, headers={"Origin": "https://ajeno.test"})
    frontend = titular.post("/v1/casos", json=caso, headers={"Origin": "http://localhost:5173"})

    assert sin_token.status_code == otro_origen.status_code == 403
    assert sin_token.json()["codigo"] == "CSRF_INVALIDO"
    assert otro_origen.json()["codigo"] == "CSRF_INVALIDO"
    assert frontend.status_code == 201


def test_reingreso_en_otra_pestana_y_reintento_con_el_csrf_nuevo(app, correo):
    """Las pestañas comparten la cookie; la que quedó con el csrf viejo lo renueva y reintenta."""
    pestana, sesion = crear_titular(app, correo)
    caso = {"nombre": "Pérez Ficticio, Juan", "tramite": "jubilacion_ordinaria"}
    otra = pestana.post("/v1/sesion", json=INGRESO)  # mismo navegador, otra pestaña
    assert otra.status_code == 200

    viejo = pestana.post("/v1/casos", json=caso, headers={"X-CSRF-Token": sesion["csrf"]})
    assert viejo.status_code == 403
    assert viejo.json() == {
        "codigo": "CSRF_INVALIDO",
        "mensaje": "La sesión cambió en otra pestaña. Volvé a intentar.",
    }

    renovada = pestana.get("/v1/sesion").json()
    assert renovada["csrf"] == otra.json()["csrf"]
    reintento = pestana.post("/v1/casos", json=caso, headers={"X-CSRF-Token": renovada["csrf"]})
    assert reintento.status_code == 201


def test_cors_permite_la_cookie_desde_el_frontend(cliente):
    respuesta = cliente.options(
        "/v1/casos",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "PATCH",
            "Access-Control-Request-Headers": "if-match, x-csrf-token, content-type",
        },
    )

    assert respuesta.status_code == 200
    assert respuesta.headers["access-control-allow-credentials"] == "true"
    assert "PATCH" in respuesta.headers["access-control-allow-methods"]
