"""Permisos por caso (E4-02, T-203, #529): la matriz del contrato, operación por operación."""

import sqlite3
from types import SimpleNamespace

import pytest

from persistencia import Almacen
from persistencia.base import MIGRACIONES
from tests.ayudas_sesion import (
    CONTRASENA,
    Reloj,
    crear_titular,
    sumar_integrante,
    token_del_ultimo_correo,
)
from tests.contrato import ejemplo, errores_contra

PERSONAS = ("titular", "responsable", "edicion", "lectura", "otro", "ajeno")
INTEGRANTES = {
    "responsable": ("Tomás Ficticio", "tomas@ejemplo.test"),
    "edicion": ("Sofía Ficticia", "sofia@ejemplo.test"),
    "lectura": ("Bruno Ficticio", "bruno@ejemplo.test"),
    "otro": ("Elena Ficticia", "elena@ejemplo.test"),
}
VEN = ("titular", "responsable", "edicion", "lectura")
CAMBIAN = ("titular", "responsable", "edicion")
GESTIONAN = ("titular", "responsable")
TODO = {"editar": True, "emitir": True, "archivar": True, "gestionar": True, "borrar": True}


@pytest.fixture
def reloj(app) -> Reloj:
    reloj = Reloj()
    app.state.servicios.reloj = reloj
    return reloj


@pytest.fixture
def estudio(app, correo, reloj):
    """Un estudio con cinco personas, un caso que lleva Tomás y el titular de otro estudio."""
    http, ids = {}, {}
    http["titular"], sesion = crear_titular(app, correo)
    ids["titular"] = sesion["usuario"]["id"]
    for persona, (nombre, direccion) in INTEGRANTES.items():
        http[persona], sesion = sumar_integrante(app, correo, http["titular"], nombre, direccion)
        ids[persona] = sesion["usuario"]["id"]
    http["ajeno"], sesion = crear_titular(app, correo, "Ana Ajena", "ana@ejemplo.test")
    ids["ajeno"] = sesion["usuario"]["id"]
    caso = crear_caso(http["responsable"])
    for nivel in ("edicion", "lectura"):
        respuesta = http["responsable"].put(
            f"/v1/casos/{caso['id']}/accesos/{ids[nivel]}", json={"nivel": nivel}
        )
        assert respuesta.status_code == 200, respuesta.text
    return SimpleNamespace(http=http, ids=ids, caso=caso["id"], ruta=f"/v1/casos/{caso['id']}")


def crear_caso(http, **datos) -> dict:
    cuerpo = {"nombre": "Pérez Ficticio, Juan", "tramite": "jubilacion_ordinaria", **datos}
    respuesta = http.post("/v1/casos", json=cuerpo)
    assert respuesta.status_code == 201, respuesta.text
    assert errores_contra("Caso", respuesta.json()) == []
    return respuesta.json()


def reservar(estudio) -> None:
    respuesta = estudio.http["responsable"].post(f"{estudio.ruta}/reserva")
    assert respuesta.status_code == 200, respuesta.text


def version(estudio) -> dict[str, str]:
    caso = estudio.http["titular"].get(estudio.ruta).json()
    return {"If-Match": f'"{caso["version"]}"'}


def casos_que_ve(http, **filtros) -> list[str]:
    respuesta = http.get("/v1/casos", params=filtros)
    assert errores_contra("ListaCasos", respuesta.json()) == []
    return [c["id"] for c in respuesta.json()["casos"]]


def sellar(estudio, periodo_alta: str = "2026-11") -> str:
    solicitud = {**ejemplo("haber-inicial.solicitud.json"), "periodo_alta": periodo_alta}
    respuesta = estudio.http["responsable"].post(
        f"{estudio.ruta}/constancias", json={"calculo": "haber_inicial", "solicitud": solicitud}
    )
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()["id"]


def entregar(estudio) -> str:
    """Un resultado guardado y su entrega, para que haya qué abrir."""
    http = estudio.http["responsable"]
    assert http.put(f"{estudio.ruta}/resultados/haber_inicial", json=RESULTADO).status_code == 200
    cuerpo = {"alcance": "resumen", "formato": "pdf"}
    respuesta = http.post(f"{estudio.ruta}/entregas", json=cuerpo)
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()["id"]


# --- La matriz --------------------------------------------------------------------------------

RESULTADO = {**ejemplo("caso-resultado.solicitud.json"), "constancias": []}
SELLO = {"calculo": "haber_inicial", "solicitud": ejemplo("haber-inicial.solicitud.json")}
CASO = "/v1/casos/{caso_id}"
CONSTANCIA = f"{CASO}/constancias/{{constancia_id}}"
ACCESO = f"{CASO}/accesos/{{usuario_id}}"

LECTURAS = {
    ("GET", CASO): {},
    ("GET", f"{CASO}/accesos"): {},
    ("GET", f"{CASO}/constancias"): {},
    ("GET", f"{CASO}/tareas"): {},
    ("GET", f"{CASO}/entregas"): {},
    ("GET", f"{CASO}/entregas/{{entrega_id}}"): {},
    ("GET", CONSTANCIA): {},
    ("GET", f"{CONSTANCIA}/documento"): {},
    ("POST", f"{CONSTANCIA}/reproduccion"): {},
    ("GET", f"{CONSTANCIA}/diferencias/{{comparada_id}}"): {},
}
CAMBIOS = {
    ("PATCH", CASO): {"json": {"nombre": "Otro nombre"}},
    ("PUT", f"{CASO}/resultados/{{etapa}}"): {"json": RESULTADO},
    # Después de guardar un resultado: sin ninguno no hay qué entregar.
    ("POST", f"{CASO}/entregas"): {"json": {"alcance": "expediente", "formato": "pdf"}},
    ("DELETE", f"{CASO}/resultados/{{etapa}}"): {},
    ("POST", f"{CASO}/constancias"): {"json": SELLO},
    ("POST", f"{CASO}/tareas"): {"json": {"titulo": "Pedir el recibo"}},
    ("POST", f"{CASO}/archivo"): {},
    ("DELETE", f"{CASO}/archivo"): {},
}
GESTION = {
    ("POST", f"{CASO}/reserva"): {},
    ("PUT", ACCESO): {"json": {"nivel": "lectura"}},
    ("DELETE", ACCESO): {},
}
BORRADO = {("DELETE", CASO): {}}
OPERACIONES = [
    (operacion, cuerpo, permitidas)
    for grupo, permitidas in (
        (LECTURAS, (*VEN, "otro")),
        (CAMBIOS, CAMBIAN),
        (GESTION, GESTIONAN),
        (BORRADO, ("titular",)),
    )
    for operacion, cuerpo in grupo.items()
]


def test_toda_ruta_de_un_caso_esta_en_la_matriz(app):
    """Una operación nueva sobre un caso tiene que sumarse a la matriz, o esto falla."""
    rutas = {
        (metodo.upper(), ruta)
        for ruta, metodos in app.openapi()["paths"].items()
        if ruta.startswith(CASO)
        for metodo in metodos
    }
    # Abrir un caso reservado se prueba aparte: cambia lo que ven los demás.
    assert rutas - {("DELETE", f"{CASO}/reserva")} == {op for op, _, _ in OPERACIONES}


@pytest.mark.parametrize("reservado", [False, True], ids=["abierto", "reservado"])
def test_la_matriz_completa(estudio, reservado):
    una, otra = sellar(estudio), sellar(estudio, "2026-12")
    entrega = entregar(estudio)
    if reservado:
        reservar(estudio)
    fallas = []
    for (metodo, plantilla), cuerpo, permitidas in OPERACIONES:
        ruta = plantilla.format(
            caso_id=estudio.caso,
            constancia_id=una,
            comparada_id=otra,
            entrega_id=entrega,
            usuario_id=estudio.ids["lectura"],
            etapa="haber_inicial",
        )
        # Primero quien no puede: si algo se colara, el que sí puede encontraría otra cosa.
        for persona in reversed(PERSONAS):
            if persona == "ajeno" or (reservado and persona == "otro"):
                esperado = 404
            elif persona in permitidas:
                esperado = 200
            else:
                esperado = 403
            if metodo == "DELETE" and plantilla == CASO and persona == "titular":
                estudio.http["titular"].post(f"{estudio.ruta}/archivo")
                esperado = 204
            elif (
                metodo == "POST"
                and plantilla.endswith(("/constancias", "/tareas", "/entregas"))
                and esperado == 200
            ):
                esperado = 201
            antes = estudio.http["titular"].get(estudio.ruta).json()
            encabezados = version(estudio) if metodo == "PATCH" else {}
            respuesta = estudio.http[persona].request(metodo, ruta, headers=encabezados, **cuerpo)
            if respuesta.status_code != esperado:
                fallas.append((persona, metodo, plantilla, respuesta.status_code, esperado))
            if esperado in (403, 404):
                assert errores_contra("Error", respuesta.json()) == []
                codigo = "SIN_PERMISO" if esperado == 403 else "NO_ENCONTRADO"
                assert respuesta.json()["codigo"] == codigo
                assert estudio.http["titular"].get(estudio.ruta).json() == antes
        # `PUT` y `DELETE` de un acceso cambian el de «lectura»: vuelve a como estaba.
        if plantilla == ACCESO:
            estudio.http["titular"].put(ruta, json={"nivel": "lectura"})
        # Reservar abre la otra mitad de la matriz: el caso abierto sigue abierto.
        if plantilla.endswith("/reserva") and not reservado:
            estudio.http["titular"].delete(ruta)
    assert fallas == []


@pytest.mark.parametrize("reservado", [False, True], ids=["abierto", "reservado"])
def test_cada_caso_dice_que_puede_hacer_cada_persona(estudio, reservado):
    if reservado:
        reservar(estudio)
    esperados = {
        "titular": TODO,
        "responsable": {**TODO, "borrar": False},
        "edicion": {**TODO, "gestionar": False, "borrar": False},
        "lectura": dict.fromkeys(TODO, False),
        "otro": dict.fromkeys(TODO, False),
    }
    for persona, permisos in esperados.items():
        lista = estudio.http[persona].get("/v1/casos").json()["casos"]
        if reservado and persona == "otro":
            assert lista == []
            continue
        (resumen,) = lista
        completo = estudio.http[persona].get(estudio.ruta).json()
        assert resumen["permisos"] == completo["permisos"] == permisos
        assert resumen["reservado"] is completo["reservado"] is reservado
    assert casos_que_ve(estudio.http["ajeno"]) == []


def test_solo_cambia_el_responsable_quien_gestiona(estudio):
    for persona in ("edicion", "lectura", "otro"):
        respuesta = estudio.http[persona].patch(
            estudio.ruta,
            json={"responsable_id": estudio.ids[persona]},
            headers=version(estudio),
        )
        assert respuesta.status_code == 403
        assert "Tomás Ficticio" in respuesta.json()["mensaje"]
    # Tampoco si va junto con algo que sí puede cambiar: no se guarda una parte.
    respuesta = estudio.http["edicion"].patch(
        estudio.ruta,
        json={"nombre": "Otro", "responsable_id": estudio.ids["edicion"]},
        headers=version(estudio),
    )
    assert respuesta.status_code == 403
    assert estudio.http["titular"].get(estudio.ruta).json()["nombre"] == "Pérez Ficticio, Juan"


# --- Lo que no se ve no se nota ---------------------------------------------------------------


def test_un_caso_reservado_responde_igual_que_uno_que_no_existe(estudio):
    reservar(estudio)
    inexistente = estudio.http["otro"].get("/v1/casos/caso_noexiste01")
    reservado = estudio.http["otro"].get(estudio.ruta)
    assert (reservado.status_code, reservado.json()) == (404, inexistente.json())
    # Con la suscripción, la versión o el cuerpo mal, la respuesta sigue siendo la misma.
    sin_version = estudio.http["otro"].patch(estudio.ruta, json={"nombre": "Otro"})
    assert (sin_version.status_code, sin_version.json()) == (404, inexistente.json())


def test_los_filtros_y_la_paginacion_no_dejan_ver_uno_reservado(estudio, reloj):
    propios = []
    for i in range(3):
        reloj.adelantar(minutes=1)
        propios.append(crear_caso(estudio.http["otro"], nombre=f"Pérez propio {i}")["id"])
    reservar(estudio)
    http = estudio.http["otro"]
    assert casos_que_ve(http, q="pérez") == propios[::-1]
    assert casos_que_ve(http, responsable=estudio.ids["responsable"]) == []
    assert casos_que_ve(http, estado="borrador") == propios[::-1]
    paginas, cursor = [], None
    while True:
        filtros = {"limite": 1, **({"cursor": cursor} if cursor else {})}
        pagina = http.get("/v1/casos", params=filtros).json()
        paginas += [c["id"] for c in pagina["casos"]]
        cursor = pagina["siguiente"]
        if cursor is None:
            break
    assert paginas == propios[::-1]
    estudio.http["responsable"].post(f"{estudio.ruta}/archivo")
    assert casos_que_ve(http, estado="archivado") == []
    assert casos_que_ve(estudio.http["lectura"], estado="archivado") == [estudio.caso]


def test_el_cliente_cuenta_solo_los_casos_que_la_persona_ve(estudio):
    cliente = estudio.http["titular"].post("/v1/clientes", json={"nombre": "Pérez"}).json()
    estudio.http["titular"].patch(
        estudio.ruta, json={"cliente_id": cliente["id"]}, headers=version(estudio)
    )
    reservar(estudio)
    for persona, cuantos in (("titular", 1), ("responsable", 1), ("lectura", 1), ("otro", 0)):
        http = estudio.http[persona]
        (en_lista,) = http.get("/v1/clientes").json()["clientes"]
        assert en_lista["casos"] == cuantos
        assert http.get(f"/v1/clientes/{cliente['id']}").json()["casos"] == cuantos
        assert len(casos_que_ve(http, cliente=cliente["id"])) == cuantos


# --- Dar, quitar y reservar -------------------------------------------------------------------


def test_dar_cambiar_y_quitar_un_acceso(estudio, reloj):
    lleva, otro = estudio.http["responsable"], estudio.ids["otro"]
    antes = lleva.get(estudio.ruta).json()
    reservar(estudio)
    reloj.adelantar(hours=1)
    accesos = lleva.put(f"{estudio.ruta}/accesos/{otro}", json={"nivel": "lectura"}).json()
    assert errores_contra("AccesosCaso", accesos) == []
    assert accesos["reservado"] is True
    assert accesos["responsable"]["id"] == estudio.ids["responsable"]
    # Por nombre: Bruno, Elena y Sofía. El titular y quien lo lleva no figuran.
    assert [(a["usuario"]["nombre"], a["nivel"]) for a in accesos["accesos"]] == [
        ("Bruno Ficticio", "lectura"),
        ("Elena Ficticia", "lectura"),
        ("Sofía Ficticia", "edicion"),
    ]
    elena = accesos["accesos"][1]
    assert elena["otorgado_por"]["nombre"] == "Tomás Ficticio"
    assert elena["desde"] == "2026-12-03T11:00:00-03:00"

    reloj.adelantar(hours=1)
    titular = estudio.http["titular"]
    # Dar el mismo nivel otra vez no cambia quién lo dio ni cuándo.
    igual = titular.put(f"{estudio.ruta}/accesos/{otro}", json={"nivel": "lectura"}).json()
    assert igual == accesos
    subido = titular.put(f"{estudio.ruta}/accesos/{otro}", json={"nivel": "edicion"}).json()
    assert subido["accesos"][1]["nivel"] == "edicion"
    assert subido["accesos"][1]["otorgado_por"]["nombre"] == "Laura Ficticia"
    assert estudio.http["otro"].get(estudio.ruta).json()["permisos"]["editar"] is True

    for _ in range(2):  # Quitarlo dos veces no es un error.
        respuesta = lleva.delete(f"{estudio.ruta}/accesos/{otro}")
        assert respuesta.status_code == 200
        assert otro not in [a["usuario"]["id"] for a in respuesta.json()["accesos"]]
    assert estudio.http["otro"].get(estudio.ruta).status_code == 404

    despues = lleva.get(estudio.ruta).json()
    assert {**despues, "reservado": False} == antes, "la versión y la fecha no cambian"


def test_un_acceso_quitado_corta_el_guardado_de_quien_tiene_el_caso_abierto(estudio):
    sofia, encabezados = estudio.http["edicion"], version(estudio)
    quitar = f"{estudio.ruta}/accesos/{estudio.ids['edicion']}"
    estudio.http["responsable"].delete(quitar)
    cuerpo = {"borrador": {"fields": {"carga.paso": 2}, "stages": {}}}
    respuesta = sofia.patch(estudio.ruta, json=cuerpo, headers=encabezados)
    assert (respuesta.status_code, respuesta.json()["codigo"]) == (403, "SIN_PERMISO")
    reservar(estudio)
    respuesta = sofia.patch(estudio.ruta, json=cuerpo, headers=encabezados)
    assert (respuesta.status_code, respuesta.json()["codigo"]) == (404, "NO_ENCONTRADO")
    assert estudio.http["titular"].get(estudio.ruta).json()["borrador"] is None


def test_a_quien_no_se_le_puede_dar_un_acceso(estudio):
    lleva = estudio.http["responsable"]
    for persona, parte in (
        ("ajeno", "alguien del estudio"),
        ("titular", "Laura Ficticia es titular"),
        ("responsable", "Tomás Ficticio lleva el caso"),
    ):
        ruta = f"{estudio.ruta}/accesos/{estudio.ids[persona]}"
        respuesta = lleva.put(ruta, json={"nivel": "edicion"})
        assert respuesta.status_code == 422
        assert parte in respuesta.json()["mensaje"]
    ruta = f"{estudio.ruta}/accesos/{estudio.ids['otro']}"
    for cuerpo in ({}, {"nivel": "titular"}, {"nivel": "lectura", "hasta": "2027-01-01"}):
        assert lleva.put(ruta, json=cuerpo).status_code == 422
    # Nada de esto le abrió la puerta a la persona de otro estudio.
    assert estudio.http["ajeno"].get(estudio.ruta).status_code == 404


def test_abrir_un_caso_reservado_conserva_los_accesos(estudio):
    reservar(estudio)
    for persona in ("edicion", "lectura"):
        assert estudio.http[persona].delete(f"{estudio.ruta}/reserva").status_code == 403
    assert estudio.http["otro"].delete(f"{estudio.ruta}/reserva").status_code == 404
    accesos = estudio.http["titular"].delete(f"{estudio.ruta}/reserva").json()
    assert accesos["reservado"] is False
    assert len(accesos["accesos"]) == 2
    assert estudio.http["otro"].get(estudio.ruta).status_code == 200


def test_un_caso_puede_nacer_reservado(estudio):
    copia = crear_caso(estudio.http["lectura"], reservado=True)
    assert copia["reservado"] is True
    ruta = f"/v1/casos/{copia['id']}"
    assert estudio.http["responsable"].get(ruta).status_code == 404
    assert estudio.http["titular"].get(ruta).status_code == 200


# --- Cambios de responsable y de estudio ------------------------------------------------------


def test_pasar_un_caso_reservado_lo_confirma_aunque_despues_no_se_vea(estudio):
    reservar(estudio)
    tomas = estudio.http["responsable"]
    respuesta = tomas.patch(
        estudio.ruta, json={"responsable_id": estudio.ids["edicion"]}, headers=version(estudio)
    )
    assert respuesta.status_code == 200
    assert respuesta.json()["responsable"]["nombre"] == "Sofía Ficticia"
    assert not any(respuesta.json()["permisos"].values())
    assert tomas.get(estudio.ruta).status_code == 404
    # Sofía tenía un acceso de edición: ahora lo lleva, y el acceso ya no hace falta.
    accesos = estudio.http["edicion"].get(f"{estudio.ruta}/accesos").json()["accesos"]
    assert [a["usuario"]["nombre"] for a in accesos] == ["Bruno Ficticio"]
    assert estudio.http["edicion"].get(estudio.ruta).json()["permisos"]["gestionar"] is True


def test_quien_deja_el_estudio_pierde_todo_y_no_lo_recupera_al_volver(app, correo, estudio):
    reservar(estudio)
    titular, sofia = estudio.http["titular"], estudio.http["edicion"]
    assert titular.delete(f"/v1/estudio/integrantes/{estudio.ids['edicion']}").status_code == 204
    assert sofia.get(estudio.ruta).status_code == 401, "sus sesiones se cierran"
    direccion = INTEGRANTES["edicion"][1]

    def ingresar():
        datos = {"correo": direccion, "contrasena": CONTRASENA}
        sofia.headers["X-CSRF-Token"] = sofia.post("/v1/sesion", json=datos).json()["csrf"]

    ingresar()
    assert sofia.get(estudio.ruta).status_code == 404, "titular de otro estudio, no de este"
    assert titular.post("/v1/estudio/invitaciones", json={"correo": direccion}).status_code == 201
    token = token_del_ultimo_correo(correo, direccion)
    vuelve = sofia.post("/v1/cuentas/invitacion/aceptacion", json={"token": token})
    assert vuelve.status_code == 200, vuelve.text
    ingresar()
    assert sofia.get(estudio.ruta).status_code == 404, "vuelve sin los accesos que tenía"
    accesos = titular.get(f"{estudio.ruta}/accesos").json()["accesos"]
    assert [a["usuario"]["nombre"] for a in accesos] == ["Bruno Ficticio"]


def test_si_se_va_quien_lo_lleva_el_caso_reservado_queda_en_el_titular(estudio):
    reservar(estudio)
    titular = estudio.http["titular"]
    titular.delete(f"/v1/estudio/integrantes/{estudio.ids['responsable']}")
    caso = titular.get(estudio.ruta).json()
    assert (caso["responsable"]["nombre"], caso["reservado"]) == ("Laura Ficticia", True)
    assert estudio.http["otro"].get(estudio.ruta).status_code == 404
    assert estudio.http["edicion"].get(estudio.ruta).status_code == 200


def test_la_baja_de_quien_dio_un_acceso_no_lo_borra(estudio):
    baja = estudio.http["responsable"].post("/v1/cuenta/baja", json={"contrasena": CONTRASENA})
    assert baja.status_code == 204, baja.text
    accesos = estudio.http["titular"].get(f"{estudio.ruta}/accesos").json()
    assert errores_contra("AccesosCaso", accesos) == []
    assert [a["otorgado_por"] for a in accesos["accesos"]] == [None, None]


def test_borrar_el_caso_borra_sus_accesos(app, estudio):
    titular = estudio.http["titular"]
    titular.post(f"{estudio.ruta}/archivo")
    assert titular.delete(estudio.ruta).status_code == 204
    with app.state.servicios.almacen.transaccion() as con:
        assert con.execute("SELECT count(*) FROM accesos_caso").fetchone()[0] == 0


# --- Sesión, CSRF y suscripción ---------------------------------------------------------------


@pytest.mark.parametrize(
    ("metodo", "ruta", "cuerpo"),
    [
        ("GET", "accesos", None),
        ("PUT", "accesos/{otro}", {"nivel": "edicion"}),
        ("DELETE", "accesos/{edicion}", None),
        ("POST", "reserva", None),
        ("DELETE", "reserva", None),
    ],
)
def test_los_permisos_piden_sesion_vigente_y_csrf(estudio, reloj, metodo, ruta, cuerpo):
    lleva, ruta = estudio.http["responsable"], f"{estudio.ruta}/{ruta.format(**estudio.ids)}"
    if metodo != "GET":
        sin_csrf = lleva.request(metodo, ruta, json=cuerpo, headers={"X-CSRF-Token": "otro"})
        assert (sin_csrf.status_code, sin_csrf.json()["codigo"]) == (403, "CSRF_INVALIDO")
    reloj.adelantar(hours=13)
    vencida = lleva.request(metodo, ruta, json=cuerpo)
    assert (vencida.status_code, vencida.json()["codigo"]) == (401, "SESION_VENCIDA")
    lleva.cookies.clear()
    sin_sesion = lleva.request(metodo, ruta, json=cuerpo)
    assert (sin_sesion.status_code, sin_sesion.json()["codigo"]) == (401, "SIN_SESION")


def test_con_la_suscripcion_vencida_se_puede_quitar_un_acceso(app, estudio):
    with app.state.servicios.almacen.transaccion() as con:
        con.execute("UPDATE estudios SET suscripcion_estado = 'vencida'")
    lleva = estudio.http["responsable"]
    quitar = f"{estudio.ruta}/accesos/{estudio.ids['edicion']}"
    assert lleva.delete(quitar).status_code == 200
    assert lleva.post(f"{estudio.ruta}/reserva").status_code == 200
    cambio = lleva.patch(estudio.ruta, json={"nombre": "Otro"}, headers={"If-Match": '"1"'})
    assert cambio.status_code == 402
    assert estudio.http["edicion"].get(estudio.ruta).status_code == 404


# --- Casos de antes ---------------------------------------------------------------------------


def test_la_migracion_deja_abiertos_los_casos_de_antes(tmp_path, monkeypatch):
    ruta = tmp_path / "vieja.sqlite3"
    monkeypatch.setattr("persistencia.base.MIGRACIONES", MIGRACIONES[:6])
    cuando = "2026-12-01T10:00:00-03:00"
    with Almacen(ruta).transaccion() as con:
        con.execute(
            "INSERT INTO estudios VALUES ('est', 'Estudio', 'activa', '2027-01-01', ?)", (cuando,)
        )
        columnas = "id, estudio_id, nombre, correo, hash_contrasena, rol, verificado, creado, desde"
        con.execute(
            f"INSERT INTO usuarios ({columnas}) "
            "VALUES ('usr', 'est', 'Laura', 'l@ejemplo.test', '', 'titular', 1, ?, ?)",
            (cuando, cuando),
        )
        con.execute(
            "INSERT INTO casos (id, estudio_id, nombre, nombre_busqueda, tramite, responsable_id, "
            "version, creado, modificado, borrador) "
            "VALUES ('caso', 'est', 'Uno', 'uno', 'pension', 'usr', 3, ?, ?, ?)",
            (cuando, cuando, b"cifrado"),
        )
        antes = dict(con.execute("SELECT * FROM casos").fetchone())
    monkeypatch.setattr("persistencia.base.MIGRACIONES", MIGRACIONES)
    with Almacen(ruta).transaccion() as con:
        assert con.execute("PRAGMA user_version").fetchone()[0] == len(MIGRACIONES)
        assert dict(con.execute("SELECT * FROM casos").fetchone()) == {**antes, "reservado": 0}
        assert con.execute("SELECT count(*) FROM accesos_caso").fetchone()[0] == 0
        with pytest.raises(sqlite3.IntegrityError):
            con.execute("UPDATE casos SET reservado = 2")
