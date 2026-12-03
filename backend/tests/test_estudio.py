"""Estudio, integrantes e invitaciones (T-34) contra contracts/openapi.yaml."""

from tests.ayudas_sesion import (
    CONTRASENA,
    Reloj,
    crear_titular,
    nuevo_cliente,
    sumar_integrante,
    token_del_ultimo_correo,
)
from tests.contrato import errores_contra

SOFIA = "sofia@ejemplo.test"


def test_estudio_y_cambio_de_nombre(app, correo):
    titular, _ = crear_titular(app, correo)

    estudio = titular.get("/v1/estudio")
    assert estudio.status_code == 200
    assert errores_contra("Estudio", estudio.json()) == []

    cambiado = titular.patch("/v1/estudio", json={"nombre": "  Estudio Ficticio Asociados "})
    assert cambiado.status_code == 200
    assert cambiado.json()["nombre"] == "Estudio Ficticio Asociados"
    assert titular.get("/v1/sesion").json()["estudio"]["nombre"] == "Estudio Ficticio Asociados"


def test_invitacion_suma_una_cuenta_nueva_como_integrante(app, correo):
    titular, sesion_titular = crear_titular(app, correo)

    invitacion = titular.post("/v1/estudio/invitaciones", json={"correo": SOFIA})
    assert invitacion.status_code == 201
    assert errores_contra("Invitacion", invitacion.json()) == []
    assert correo.enviados[-1].asunto == "Laura Ficticia te invitó a Estudio Ficticio en Iusia"
    assert "http://localhost:5173/invitacion#token=" in correo.enviados[-1].texto
    pendientes = titular.get("/v1/estudio/invitaciones").json()
    assert errores_contra("ListaInvitaciones", pendientes) == []
    assert [i["correo"] for i in pendientes["invitaciones"]] == [SOFIA]

    token = token_del_ultimo_correo(correo, SOFIA)
    nueva = nuevo_cliente(app)
    datos = {"nombre": "Sofía Ficticia", "correo": SOFIA, "contrasena": CONTRASENA}
    datos |= {"acepta_terminos": True, "invitacion": token}
    assert nueva.post("/v1/cuentas", json=datos).status_code == 202

    # El enlace ya probó el correo: ingresa sin verificar aparte.
    ingreso = nueva.post("/v1/sesion", json={"correo": SOFIA, "contrasena": CONTRASENA})
    assert ingreso.status_code == 200
    sesion = ingreso.json()
    assert sesion["rol"] == "integrante"
    assert sesion["estudio"]["id"] == sesion_titular["estudio"]["id"]
    assert sesion["estudio"]["integrantes"] == 2

    integrantes = titular.get("/v1/estudio/integrantes").json()
    assert errores_contra("ListaIntegrantes", integrantes) == []
    assert [(i["nombre"], i["rol"]) for i in integrantes["integrantes"]] == [
        ("Laura Ficticia", "titular"),
        ("Sofía Ficticia", "integrante"),
    ]
    assert titular.get("/v1/estudio/invitaciones").json() == {"invitaciones": []}
    otra = nuevo_cliente(app).post("/v1/cuentas", json={**datos, "correo": "otra@ejemplo.test"})
    assert otra.status_code == 410


def test_leer_la_invitacion_antes_de_crear_la_cuenta(app, correo):
    titular, _ = crear_titular(app, correo)
    invitacion = titular.post("/v1/estudio/invitaciones", json={"correo": SOFIA}).json()
    token = token_del_ultimo_correo(correo, SOFIA)
    anonimo = nuevo_cliente(app)

    leida = anonimo.post("/v1/cuentas/invitacion", json={"token": token})

    assert leida.status_code == 200
    assert errores_contra("InvitacionRecibida", leida.json()) == []
    assert leida.json() == {
        "correo": SOFIA,
        "estudio": "Estudio Ficticio",
        "invita": "Laura Ficticia",
        "vence": invitacion["vence"],
    }
    # Leerla no la usa: la cuenta se crea igual, y después ya no se puede leer.
    datos = {"nombre": "Sofía Ficticia", "correo": SOFIA, "contrasena": CONTRASENA}
    datos |= {"acepta_terminos": True, "invitacion": token}
    assert anonimo.post("/v1/cuentas", json=datos).status_code == 202
    usada = anonimo.post("/v1/cuentas/invitacion", json={"token": token})
    assert usada.status_code == 410
    assert usada.json()["codigo"] == "ENLACE_VENCIDO"


def test_leer_una_invitacion_vencida_cancelada_o_inexistente(app, correo):
    reloj = Reloj()
    app.state.servicios.reloj = reloj
    titular, _ = crear_titular(app, correo)
    vencida = titular.post("/v1/estudio/invitaciones", json={"correo": SOFIA}).json()
    token_vencida = token_del_ultimo_correo(correo, SOFIA)
    cancelada = titular.post("/v1/estudio/invitaciones", json={"correo": "x@ejemplo.test"}).json()
    token_cancelada = token_del_ultimo_correo(correo, "x@ejemplo.test")
    assert titular.delete(f"/v1/estudio/invitaciones/{cancelada['id']}").status_code == 204
    anonimo = nuevo_cliente(app)

    assert anonimo.post("/v1/cuentas/invitacion", json={"token": token_vencida}).status_code == 200
    reloj.adelantar(days=7)

    for token in (token_vencida, token_cancelada, "token-inventado-de-veinte"):
        respuesta = anonimo.post("/v1/cuentas/invitacion", json={"token": token})
        assert respuesta.status_code == 410, token
    assert vencida["vence"] == reloj().isoformat()


def test_invitacion_con_otro_correo_o_cancelada(app, correo):
    titular, _ = crear_titular(app, correo)
    invitacion = titular.post("/v1/estudio/invitaciones", json={"correo": SOFIA}).json()
    token = token_del_ultimo_correo(correo, SOFIA)
    datos = {"nombre": "Sofía Ficticia", "contrasena": CONTRASENA, "acepta_terminos": True}
    datos["invitacion"] = token

    otro_correo = nuevo_cliente(app).post("/v1/cuentas", json={**datos, "correo": "x@ejemplo.test"})
    assert otro_correo.status_code == 410

    ruta = f"/v1/estudio/invitaciones/{invitacion['id']}"
    assert titular.delete(ruta).status_code == 204
    assert titular.delete(ruta).status_code == 404
    cancelada = nuevo_cliente(app).post("/v1/cuentas", json={**datos, "correo": SOFIA})
    assert cancelada.status_code == 410


def test_invitar_de_nuevo_reemplaza_la_invitacion(app, correo):
    titular, _ = crear_titular(app, correo)
    titular.post("/v1/estudio/invitaciones", json={"correo": SOFIA})
    viejo = token_del_ultimo_correo(correo, SOFIA)
    titular.post("/v1/estudio/invitaciones", json={"correo": SOFIA})

    assert len(titular.get("/v1/estudio/invitaciones").json()["invitaciones"]) == 1
    datos = {"nombre": "Sofía Ficticia", "correo": SOFIA, "contrasena": CONTRASENA}
    datos |= {"acepta_terminos": True, "invitacion": viejo}
    assert nuevo_cliente(app).post("/v1/cuentas", json=datos).status_code == 410


def test_lo_reservado_al_titular(app, correo):
    titular, sesion_titular = crear_titular(app, correo)
    integrante, sesion = sumar_integrante(app, correo, titular)

    for respuesta in (
        integrante.patch("/v1/estudio", json={"nombre": "Otro"}),
        integrante.get("/v1/estudio/invitaciones"),
        integrante.post("/v1/estudio/invitaciones", json={"correo": SOFIA}),
        integrante.delete(f"/v1/estudio/integrantes/{sesion_titular['usuario']['id']}"),
    ):
        assert respuesta.status_code == 403
        assert respuesta.json()["codigo"] == "SIN_PERMISO"
    assert integrante.get("/v1/estudio/integrantes").status_code == 200

    propio = titular.delete(f"/v1/estudio/integrantes/{sesion_titular['usuario']['id']}")
    assert propio.status_code == 409
    ajeno = titular.delete("/v1/estudio/integrantes/usr_inexistente1")
    assert ajeno.status_code == 404
    assert ajeno.json()["codigo"] == "NO_ENCONTRADO"


def test_quitar_integrante(app, correo):
    titular, sesion_titular = crear_titular(app, correo)
    integrante, sesion = sumar_integrante(app, correo, titular)
    caso = integrante.post(
        "/v1/casos", json={"nombre": "Pérez Ficticio, Juan", "tramite": "jubilacion_ordinaria"}
    ).json()
    assert caso["responsable"]["id"] == sesion["usuario"]["id"]

    respuesta = titular.delete(f"/v1/estudio/integrantes/{sesion['usuario']['id']}")

    assert respuesta.status_code == 204
    assert integrante.get("/v1/sesion").json()["codigo"] == "SESION_VENCIDA"
    reasignado = titular.get(f"/v1/casos/{caso['id']}").json()
    assert reasignado["responsable"]["id"] == sesion_titular["usuario"]["id"]
    assert titular.get("/v1/estudio").json()["integrantes"] == 1

    # Conserva su cuenta, en un estudio propio y sin casos, con la suscripción vencida.
    ingreso = integrante.post(
        "/v1/sesion", json={"correo": "tomas@ejemplo.test", "contrasena": CONTRASENA}
    ).json()
    assert ingreso["rol"] == "titular"
    assert ingreso["estudio"]["id"] != sesion_titular["estudio"]["id"]
    assert ingreso["suscripcion"]["estado"] == "vencida"
    integrante.headers["X-CSRF-Token"] = ingreso["csrf"]
    assert integrante.get("/v1/casos").json()["casos"] == []
    assert integrante.get(f"/v1/casos/{caso['id']}").status_code == 404


def test_invitar_con_la_suscripcion_vencida(app, correo):
    reloj = Reloj()
    app.state.servicios.reloj = reloj
    titular, _ = crear_titular(app, correo)

    reloj.adelantar(days=31)
    titular.headers["X-CSRF-Token"] = titular.post(
        "/v1/sesion", json={"correo": "laura@ejemplo.test", "contrasena": CONTRASENA}
    ).json()["csrf"]
    respuesta = titular.post("/v1/estudio/invitaciones", json={"correo": SOFIA})

    assert respuesta.status_code == 402
    assert respuesta.json()["codigo"] == "SUSCRIPCION_VENCIDA"
    assert titular.get("/v1/estudio").json()["suscripcion"] == {
        "estado": "vencida",
        "vence": "2027-01-02",
    }
