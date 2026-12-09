"""Cuenta de la sesión y unirse con una cuenta existente (T-36) contra contracts/openapi.yaml."""

import sqlite3

import pytest

from tests.ayudas_sesion import (
    CONTRASENA,
    Reloj,
    crear_titular,
    nuevo_cliente,
    sumar_integrante,
    token_del_ultimo_correo,
)
from tests.contrato import ejemplo, errores_contra

LAURA = "laura@ejemplo.test"
SOFIA = "sofia@ejemplo.test"
NUEVA = "otra-contrasena-ficticia-2027"
RESULTADO = {
    "solicitud": {"ficticia": True},
    "resultado": {"monto": "1.00"},
    "version_datos": "2026-11",
}


@pytest.fixture(autouse=True)
def reloj(app) -> Reloj:
    reloj = Reloj()
    app.state.servicios.reloj = reloj
    return reloj


def _caso(cliente, nombre="Pérez Ficticio, Juan", con_resultado=False) -> str:
    caso = cliente.post("/v1/casos", json={"nombre": nombre, "tramite": "jubilacion_ordinaria"})
    assert caso.status_code == 201, caso.text
    caso_id = caso.json()["id"]
    if con_resultado:
        guardado = cliente.put(f"/v1/casos/{caso_id}/resultados/haber_inicial", json=RESULTADO)
        assert guardado.status_code == 200, guardado.text
    return caso_id


def _filas(config, sql, *parametros):
    with sqlite3.connect(config.ruta_base_datos) as con:
        return con.execute(sql, parametros).fetchall()


# --- Nombre y contraseña ----------------------------------------------------------------------


def test_cambiar_el_nombre(app, correo):
    titular, sesion = crear_titular(app, correo)

    respuesta = titular.patch("/v1/cuenta", json={"nombre": "  Laura Ficticia de Prueba "})

    assert respuesta.status_code == 200
    assert errores_contra("Usuario", respuesta.json()) == []
    assert respuesta.json() == {
        "id": sesion["usuario"]["id"],
        "nombre": "Laura Ficticia de Prueba",
        "correo": LAURA,
    }
    assert titular.get("/v1/sesion").json()["usuario"]["nombre"] == "Laura Ficticia de Prueba"
    assert titular.patch("/v1/cuenta", json={"nombre": ""}).status_code == 422
    assert titular.patch("/v1/cuenta", json={"correo": "x@ejemplo.test"}).status_code == 422


def test_cambiar_la_contrasena_cierra_las_otras_sesiones(app, correo):
    titular, _ = crear_titular(app, correo)
    otra = nuevo_cliente(app)
    assert (
        otra.post("/v1/sesion", json={"correo": LAURA, "contrasena": CONTRASENA}).status_code == 200
    )
    nuevo_cliente(app).post("/v1/cuentas/recuperacion", json={"correo": LAURA})
    recuperacion = token_del_ultimo_correo(correo, LAURA)

    mala = titular.post("/v1/cuenta/contrasena", json={"actual": "no-es-esta", "nueva": NUEVA})
    assert mala.status_code == 403
    assert mala.json() == ejemplo("error-contrasena-incorrecta.json")

    cambio = titular.post("/v1/cuenta/contrasena", json={"actual": CONTRASENA, "nueva": NUEVA})

    assert cambio.status_code == 204
    assert titular.get("/v1/sesion").status_code == 200
    assert otra.get("/v1/sesion").json()["codigo"] == "SESION_VENCIDA"
    ingreso = nuevo_cliente(app).post
    assert (
        ingreso("/v1/sesion", json={"correo": LAURA, "contrasena": CONTRASENA}).status_code == 401
    )
    assert ingreso("/v1/sesion", json={"correo": LAURA, "contrasena": NUEVA}).status_code == 200
    viejo = {"token": recuperacion, "contrasena": "una-mas-ficticia-2028"}
    assert ingreso("/v1/cuentas/recuperacion/confirmacion", json=viejo).status_code == 410


def test_contrasena_nueva_corta_y_demasiados_intentos(app, correo):
    titular, _ = crear_titular(app, correo)
    corta = titular.post("/v1/cuenta/contrasena", json={"actual": CONTRASENA, "nueva": "corta"})
    assert corta.status_code == 422

    for _ in range(5):
        mala = {"actual": "no-es-esta", "nueva": NUEVA}
        assert titular.post("/v1/cuenta/contrasena", json=mala).status_code == 403
    bloqueada = titular.post("/v1/cuenta/contrasena", json={"actual": CONTRASENA, "nueva": NUEVA})

    assert bloqueada.status_code == 429
    assert int(bloqueada.headers["retry-after"]) > 0


def test_una_cuenta_con_contrasena_la_tiene_que_escribir(app, correo):
    """T-88: `actual` y `contrasena` son opcionales para las cuentas sin contraseña, no acá."""
    titular, sesion = crear_titular(app, correo)
    assert sesion["metodos"] == ["contrasena"]

    sin_actual = titular.post("/v1/cuenta/contrasena", json={"nueva": NUEVA})
    con_correo = titular.post("/v1/cuenta/baja", json={"correo": LAURA})

    for respuesta in (sin_actual, con_correo):
        assert respuesta.status_code == 403
        assert respuesta.json()["codigo"] == "CONTRASENA_INCORRECTA"
    assert titular.get("/v1/sesion").status_code == 200


def test_la_cuenta_pide_sesion_y_csrf(app, correo):
    titular, _ = crear_titular(app, correo)

    assert nuevo_cliente(app).patch("/v1/cuenta", json={"nombre": "X"}).status_code == 401
    sin_token = titular.post(
        "/v1/cuenta/baja", json={"contrasena": CONTRASENA}, headers={"X-CSRF-Token": ""}
    )
    assert sin_token.status_code == 403
    assert sin_token.json()["codigo"] == "CSRF_INVALIDO"


# --- Baja -------------------------------------------------------------------------------------


def test_baja_de_un_integrante_deja_sus_casos_al_titular(app, config, correo):
    titular, sesion_titular = crear_titular(app, correo)
    integrante, sesion = sumar_integrante(app, correo, titular)
    caso_id = _caso(integrante, con_resultado=True)

    mala = integrante.post("/v1/cuenta/baja", json={"contrasena": "no-es-esta"})
    assert mala.status_code == 403
    baja = integrante.post("/v1/cuenta/baja", json={"contrasena": CONTRASENA})

    assert baja.status_code == 204
    assert "Max-Age=0" in baja.headers["set-cookie"]
    caso = titular.get(f"/v1/casos/{caso_id}").json()
    laura = {"id": sesion_titular["usuario"]["id"], "nombre": "Laura Ficticia"}
    assert caso["responsable"] == laura
    assert caso["resultados"]["haber_inicial"]["guardado_por"] == laura
    assert titular.get("/v1/sesion").json()["estudio"]["integrantes"] == 1
    assert _filas(config, "SELECT 1 FROM usuarios WHERE id = ?", sesion["usuario"]["id"]) == []
    datos = {"correo": "tomas@ejemplo.test", "contrasena": CONTRASENA}
    assert nuevo_cliente(app).post("/v1/sesion", json=datos).status_code == 401


def test_el_titular_no_se_da_de_baja_con_integrantes(app, correo):
    titular, _ = crear_titular(app, correo)
    sumar_integrante(app, correo, titular)

    respuesta = titular.post("/v1/cuenta/baja", json={"contrasena": CONTRASENA})

    assert respuesta.status_code == 409
    assert respuesta.json() == ejemplo("error-conflicto-baja.json")


def test_baja_del_titular_solo_borra_el_estudio_y_sus_casos(app, config, correo):
    titular, sesion = crear_titular(app, correo)
    _caso(titular, con_resultado=True)
    archivado = _caso(titular, nombre="Gómez Ficticia, Ana")
    assert titular.post(f"/v1/casos/{archivado}/archivo").status_code in (200, 204)
    titular.post("/v1/estudio/invitaciones", json={"correo": SOFIA})

    respuesta = titular.post("/v1/cuenta/baja", json={"contrasena": CONTRASENA})

    assert respuesta.status_code == 204
    for tabla in ("usuarios", "estudios", "casos", "resultados", "invitaciones", "sesiones"):
        assert _filas(config, f"SELECT COUNT(*) FROM {tabla}") == [(0,)], tabla
    assert titular.get("/v1/sesion").status_code == 401
    # El correo queda libre para una cuenta nueva.
    otra, _ = crear_titular(app, correo)
    assert otra.get("/v1/sesion").json()["estudio"]["id"] != sesion["estudio"]["id"]


def test_baja_de_alguien_que_guardo_resultados_en_un_estudio_anterior(app, config, correo):
    titular, sesion_titular = crear_titular(app, correo)
    integrante, sesion = sumar_integrante(app, correo, titular)
    caso_id = _caso(integrante, con_resultado=True)
    quitado = titular.delete(f"/v1/estudio/integrantes/{sesion['usuario']['id']}")
    assert quitado.status_code == 204
    otra = nuevo_cliente(app)
    ingreso = {"correo": "tomas@ejemplo.test", "contrasena": CONTRASENA}
    otra.headers["X-CSRF-Token"] = otra.post("/v1/sesion", json=ingreso).json()["csrf"]

    assert otra.post("/v1/cuenta/baja", json={"contrasena": CONTRASENA}).status_code == 204

    guardado = titular.get(f"/v1/casos/{caso_id}").json()["resultados"]["haber_inicial"]
    assert guardado["guardado_por"]["id"] == sesion_titular["usuario"]["id"]


# --- Unirse con una cuenta existente ----------------------------------------------------------


def _invitar_a_sofia(app, correo):
    titular, sesion = crear_titular(app, correo)
    sofia, _ = crear_titular(app, correo, nombre="Sofía Ficticia", direccion=SOFIA, estudio=None)
    assert titular.post("/v1/estudio/invitaciones", json={"correo": SOFIA}).status_code == 201
    return titular, sesion, sofia, token_del_ultimo_correo(correo, SOFIA)


def test_una_cuenta_existente_acepta_la_invitacion(app, config, correo):
    titular, sesion_titular, sofia, token = _invitar_a_sofia(app, correo)
    anterior = sofia.get("/v1/sesion").json()["estudio"]["id"]

    respuesta = sofia.post("/v1/cuentas/invitacion/aceptacion", json={"token": token})

    assert respuesta.status_code == 200
    sesion = respuesta.json()
    assert errores_contra("Sesion", sesion) == []
    assert sesion["rol"] == "integrante"
    assert sesion["estudio"] == {**sesion_titular["estudio"], "integrantes": 2}
    assert sofia.get("/v1/sesion").json() == sesion
    assert _filas(config, "SELECT 1 FROM estudios WHERE id = ?", anterior) == []
    nombres = [i["nombre"] for i in titular.get("/v1/estudio/integrantes").json()["integrantes"]]
    assert nombres == ["Laura Ficticia", "Sofía Ficticia"]
    otra_vez = sofia.post("/v1/cuentas/invitacion/aceptacion", json={"token": token})
    assert otra_vez.status_code == 410


def test_no_acepta_si_el_estudio_actual_tiene_casos(app, correo):
    _, _, sofia, token = _invitar_a_sofia(app, correo)
    archivado = _caso(sofia)
    sofia.post(f"/v1/casos/{archivado}/archivo")

    respuesta = sofia.post("/v1/cuentas/invitacion/aceptacion", json={"token": token})

    assert respuesta.status_code == 409
    assert respuesta.json() == ejemplo("error-conflicto-union.json")
    leida = nuevo_cliente(app).post("/v1/cuentas/invitacion", json={"token": token})
    assert leida.status_code == 200


def test_no_acepta_con_otro_correo_ni_con_otros_integrantes(app, correo):
    titular, _, sofia, token = _invitar_a_sofia(app, correo)
    otro_titular, _ = crear_titular(
        app, correo, nombre="Mario Ficticio", direccion="mario@ejemplo.test", estudio=None
    )
    sumar_integrante(app, correo, sofia, direccion="ana@ejemplo.test", nombre="Ana Ficticia")
    titular.post("/v1/estudio/invitaciones", json={"correo": "ana@ejemplo.test"})
    token_ana = token_del_ultimo_correo(correo, "ana@ejemplo.test")
    ana = nuevo_cliente(app)
    ingreso = {"correo": "ana@ejemplo.test", "contrasena": CONTRASENA}
    ana.headers["X-CSRF-Token"] = ana.post("/v1/sesion", json=ingreso).json()["csrf"]

    casos = {
        "otro correo": otro_titular.post(
            "/v1/cuentas/invitacion/aceptacion", json={"token": token}
        ),
        "titular con integrantes": sofia.post(
            "/v1/cuentas/invitacion/aceptacion", json={"token": token}
        ),
        "integrante de otro estudio": ana.post(
            "/v1/cuentas/invitacion/aceptacion", json={"token": token_ana}
        ),
    }

    for motivo, respuesta in casos.items():
        assert respuesta.status_code == 409, motivo
    assert "otro correo" in casos["otro correo"].json()["mensaje"]
    assert "otros integrantes" in casos["titular con integrantes"].json()["mensaje"]
    assert "otro estudio" in casos["integrante de otro estudio"].json()["mensaje"]


def test_aceptar_pide_sesion_y_una_invitacion_vigente(app, correo, reloj):
    _, _, sofia, token = _invitar_a_sofia(app, correo)

    sin_sesion = nuevo_cliente(app).post("/v1/cuentas/invitacion/aceptacion", json={"token": token})
    assert sin_sesion.status_code == 401
    reloj.adelantar(days=7)
    vencida = sofia.post("/v1/cuentas/invitacion/aceptacion", json={"token": token})
    assert vencida.status_code == 401  # la sesión de 12 horas venció antes que la invitación
    sofia.headers["X-CSRF-Token"] = sofia.post(
        "/v1/sesion", json={"correo": SOFIA, "contrasena": CONTRASENA}
    ).json()["csrf"]
    vencida = sofia.post("/v1/cuentas/invitacion/aceptacion", json={"token": token})
    assert vencida.status_code == 410


def test_el_alta_con_una_invitacion_y_un_correo_existente_manda_el_enlace(app, correo):
    _, _, _, token = _invitar_a_sofia(app, correo)
    datos = {"nombre": "Sofía Ficticia", "correo": SOFIA, "contrasena": CONTRASENA}

    respuesta = nuevo_cliente(app).post(
        "/v1/cuentas", json={**datos, "acepta_terminos": True, "invitacion": token}
    )

    assert respuesta.status_code == 202
    assert correo.enviados[-1].asunto == "Ya tenés una cuenta en Iusia"
    assert f"/invitacion#token={token}" in correo.enviados[-1].texto


# --- Cuerpo mal formado -----------------------------------------------------------------------


@pytest.mark.parametrize("cuerpo", [b"{no es json", b'{"correo": "\xe9"}'])
def test_cuerpo_mal_formado(cliente, cuerpo):
    respuesta = cliente.post(
        "/v1/sesion", content=cuerpo, headers={"Content-Type": "application/json"}
    )

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"
    assert errores_contra("Error", respuesta.json()) == []
