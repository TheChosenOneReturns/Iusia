"""Tareas, agenda y vencimientos (E4-04, T-206, #533)."""

import sqlite3
from datetime import date
from types import SimpleNamespace

import pytest
from api.tareas import MAXIMO_POR_CASO, situacion
from persistencia import Almacen, Cifrador
from persistencia.base import MIGRACIONES
from persistencia.cifrado import generar_clave
from scripts.rotar_clave import rotar

from tests.ayudas_sesion import CONTRASENA, Reloj, crear_titular, sumar_integrante
from tests.contrato import ejemplo, errores_contra

INTEGRANTES = {
    "responsable": ("Tomás Ficticio", "tomas@ejemplo.test"),
    "edicion": ("Sofía Ficticia", "sofia@ejemplo.test"),
    "lectura": ("Bruno Ficticio", "bruno@ejemplo.test"),
    "otro": ("Elena Ficticia", "elena@ejemplo.test"),
}
PERSONAS = ("titular", *INTEGRANTES, "ajeno")
CAMBIAN = ("titular", "responsable", "edicion")


@pytest.fixture
def reloj(app) -> Reloj:
    """El 2026-12-03 a las 10, en Argentina."""
    reloj = Reloj()
    app.state.servicios.reloj = reloj
    return reloj


@pytest.fixture
def estudio(app, correo, reloj):
    """Cinco personas, un caso que lleva Tomás y el titular de otro estudio."""
    http, ids = {}, {}
    http["titular"], sesion = crear_titular(app, correo)
    ids["titular"] = sesion["usuario"]["id"]
    for persona, (nombre, direccion) in INTEGRANTES.items():
        http[persona], sesion = sumar_integrante(app, correo, http["titular"], nombre, direccion)
        ids[persona] = sesion["usuario"]["id"]
    http["ajeno"], _ = crear_titular(app, correo, "Ana Ajena", "ana@ejemplo.test")
    caso = crear_caso(http["responsable"])
    for nivel in ("edicion", "lectura"):
        ruta = f"/v1/casos/{caso}/accesos/{ids[nivel]}"
        assert http["responsable"].put(ruta, json={"nivel": nivel}).status_code == 200
    return SimpleNamespace(http=http, ids=ids, caso=caso, ruta=f"/v1/casos/{caso}")


def crear_caso(http, nombre: str = "Pérez Ficticio, Juan") -> str:
    respuesta = http.post("/v1/casos", json={"nombre": nombre, "tramite": "pension"})
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()["id"]


def crear(http, caso: str, titulo: str = "Contestar la vista", vence: str | None = None, **datos):
    cuerpo = {"titulo": titulo, **datos}
    if vence:
        cuerpo["vencimiento"] = {"fecha": vence, "origen": "notificacion"}
    respuesta = http.post(f"/v1/casos/{caso}/tareas", json=cuerpo)
    assert respuesta.status_code == 201, respuesta.text
    tarea = respuesta.json()
    assert errores_contra("Tarea", tarea) == []
    assert respuesta.headers["ETag"] == '"1"'
    return tarea


def cambiar(http, tarea: dict, **datos):
    encabezados = {"If-Match": f'"{tarea["version"]}"'}
    return http.patch(f"/v1/tareas/{tarea['id']}", json=datos, headers=encabezados)


def agenda(http, **filtros) -> list[dict]:
    respuesta = http.get("/v1/tareas", params=filtros)
    assert respuesta.status_code == 200, respuesta.text
    assert errores_contra("ListaTareas", respuesta.json()) == []
    return respuesta.json()["tareas"]


def del_caso(http, caso: str) -> list[dict]:
    respuesta = http.get(f"/v1/casos/{caso}/tareas")
    assert respuesta.status_code == 200, respuesta.text
    assert errores_contra("TareasDelCaso", respuesta.json()) == []
    return respuesta.json()["tareas"]


def titulos(tareas: list[dict]) -> list[str]:
    return [t["titulo"] for t in tareas]


# --- Qué vence y cuándo -----------------------------------------------------------------------


@pytest.mark.parametrize(
    ("vence", "esperada"),
    [
        ("2026-12-02", "vencida"),
        ("2026-12-03", "hoy"),
        ("2026-12-04", "proxima"),
        ("2026-12-10", "proxima"),
        ("2026-12-11", "mas_adelante"),
        (None, "sin_fecha"),
    ],
)
def test_la_situacion_sale_de_la_fecha_de_hoy(vence, esperada):
    hoy = date(2026, 12, 3)
    assert situacion(vence, False, hoy) == esperada
    assert situacion(vence, True, hoy) == "hecha"


def test_el_dia_cambia_a_la_medianoche_argentina(estudio, reloj):
    crear(estudio.http["titular"], estudio.caso, vence="2026-12-03")
    reloj.adelantar(hours=11, minutes=30)  # 21:30 en Argentina: en UTC ya es el día siguiente.
    ingresar(estudio.http["titular"], "laura@ejemplo.test")
    respuesta = estudio.http["titular"].get("/v1/tareas").json()
    assert (respuesta["hoy"], respuesta["tareas"][0]["situacion"]) == ("2026-12-03", "hoy")
    reloj.adelantar(hours=3)
    respuesta = estudio.http["titular"].get("/v1/tareas").json()
    assert (respuesta["hoy"], respuesta["tareas"][0]["situacion"]) == ("2026-12-04", "vencida")


def ingresar(http, direccion: str) -> None:
    datos = {"correo": direccion, "contrasena": CONTRASENA}
    http.headers["X-CSRF-Token"] = http.post("/v1/sesion", json=datos).json()["csrf"]


def test_la_agenda_ordena_por_vencimiento_y_separa_las_que_no_tienen_quien_las_haga(estudio, reloj):
    http, tomas = estudio.http["titular"], estudio.ids["responsable"]
    otro = crear_caso(http, "Gómez Ficticia, Ana")
    for titulo, caso, vence, responsable in (
        ("Sin fecha", estudio.caso, None, tomas),
        ("Lejana", otro, "2027-02-01", None),
        ("Vencida", estudio.caso, "2026-11-30", tomas),
        ("Hoy", otro, "2026-12-03", estudio.ids["titular"]),
        ("Próxima", otro, "2026-12-09", None),
    ):
        reloj.adelantar(minutes=1)
        crear(http, caso, titulo, vence, **({"responsable_id": responsable} if responsable else {}))
    todas = agenda(http)
    assert titulos(todas) == ["Vencida", "Hoy", "Próxima", "Lejana", "Sin fecha"]
    assert [t["situacion"] for t in todas] == [
        "vencida",
        "hoy",
        "proxima",
        "mas_adelante",
        "sin_fecha",
    ]
    assert titulos(agenda(http, sin_responsable=True)) == ["Próxima", "Lejana"]
    assert titulos(agenda(http, responsable=tomas)) == ["Vencida", "Sin fecha"]
    las_dos = http.get("/v1/tareas", params={"responsable": tomas, "sin_responsable": True})
    assert las_dos.status_code == 422
    # Página por página da lo mismo, aunque la última que se vio se complete en el medio.
    vistas, cursor = [], None
    while True:
        filtros = {"limite": 2, **({"cursor": cursor} if cursor else {})}
        pagina = http.get("/v1/tareas", params=filtros).json()
        vistas += pagina["tareas"]
        cursor = pagina["siguiente"]
        if cursor is None:
            break
        http.post(f"/v1/tareas/{pagina['tareas'][-1]['id']}/completada")
    assert titulos(vistas) == titulos(todas)


@pytest.mark.parametrize("cursor", ["x", "e30", "WzEsMiwzLDRd", "W10"])
def test_un_cursor_invalido_se_rechaza(estudio, cursor):
    respuesta = estudio.http["titular"].get("/v1/tareas", params={"cursor": cursor})
    assert (respuesta.status_code, respuesta.json()["codigo"]) == (422, "SOLICITUD_INVALIDA")


# --- La fecha tiene autor y origen ------------------------------------------------------------


def test_cada_fecha_dice_quien_la_puso_cuando_y_de_donde_sale(estudio, reloj):
    tomas, laura = estudio.http["responsable"], estudio.http["titular"]
    vencimiento = {"fecha": "2026-12-20", "origen": "turno", "detalle": "UDAI Ficticia, 10:30"}
    tarea = crear(tomas, estudio.caso, vencimiento=vencimiento)
    puesto = {
        **vencimiento,
        "puesto_por": {"id": estudio.ids["responsable"], "nombre": "Tomás Ficticio"},
        "puesto_el": "2026-12-03T10:00:00-03:00",
    }
    assert tarea["vencimiento"] == puesto
    # Otra persona cambia lo demás, o repite la misma fecha: la fecha sigue siendo de Tomás.
    reloj.adelantar(hours=1)
    tarea = cambiar(laura, tarea, nota="Llevar el DNI", vencimiento=vencimiento).json()
    assert (tarea["vencimiento"], tarea["nota"]) == (puesto, "Llevar el DNI")
    # Si la corre, responde por ella quien la corrió.
    corrida = {"fecha": "2026-12-27", "origen": "expediente"}
    tarea = cambiar(laura, tarea, vencimiento=corrida).json()
    assert tarea["vencimiento"] == {
        **corrida,
        "puesto_por": {"id": estudio.ids["titular"], "nombre": "Laura Ficticia"},
        "puesto_el": "2026-12-03T11:00:00-03:00",
    }
    tarea = cambiar(laura, tarea, vencimiento=None).json()
    assert (tarea["vencimiento"], tarea["situacion"]) == (None, "sin_fecha")
    assert errores_contra("Tarea", tarea) == []


@pytest.mark.parametrize(
    "vencimiento",
    [
        {"fecha": "2026-12-20"},
        {"origen": "turno"},
        {"fecha": "2026-02-30", "origen": "turno"},
        {"fecha": "2026-12-20", "origen": "plazo_legal"},
        {"fecha": "2026-12-20", "origen": "turno", "dias_habiles": 10},
    ],
)
def test_una_fecha_sin_origen_o_calculada_no_entra(estudio, vencimiento):
    cuerpo = {"titulo": "Apelar", "vencimiento": vencimiento}
    respuesta = estudio.http["titular"].post(f"{estudio.ruta}/tareas", json=cuerpo)
    assert respuesta.status_code == 422
    assert agenda(estudio.http["titular"]) == []


# --- Reasignar y completar --------------------------------------------------------------------


def test_reasignar_y_completar_se_ve_en_el_caso_sin_cambiar_su_version(estudio, reloj):
    tomas, sofia = estudio.http["responsable"], estudio.http["edicion"]
    antes = tomas.get(estudio.ruta).json()
    primera = crear(tomas, estudio.caso, "Pedir la Historia Laboral", vence="2026-12-02")
    segunda = crear(tomas, estudio.caso, "Presentar el reclamo", vence="2026-12-05")
    assert primera["responsable"] is None

    primera = cambiar(tomas, primera, responsable_id=estudio.ids["edicion"]).json()
    assert primera["responsable"]["nombre"] == "Sofía Ficticia"
    assert titulos(agenda(sofia, responsable=estudio.ids["edicion"])) == [primera["titulo"]]

    reloj.adelantar(hours=2)
    ruta = f"/v1/tareas/{primera['id']}/completada"
    hecha = sofia.post(ruta).json()
    assert errores_contra("Tarea", hecha) == []
    assert hecha["situacion"] == "hecha"
    assert hecha["hecha"] == {
        "por": {"id": estudio.ids["edicion"], "nombre": "Sofía Ficticia"},
        "cuando": "2026-12-03T12:00:00-03:00",
    }
    # Completarla otra vez no cambia quién ni cuándo.
    reloj.adelantar(hours=1)
    assert tomas.post(ruta).json() == hecha
    assert titulos(agenda(tomas)) == [segunda["titulo"]]
    assert titulos(agenda(tomas, estado="hecha")) == [primera["titulo"]]
    assert titulos(del_caso(tomas, estudio.caso)) == [segunda["titulo"], primera["titulo"]]

    abierta = tomas.delete(ruta).json()
    assert (abierta["hecha"], abierta["situacion"]) == (None, "vencida")
    assert tomas.delete(ruta).json() == abierta
    assert tomas.get(estudio.ruta).json() == antes, "el caso abierto en otra pantalla no choca"


def test_dos_personas_que_cambian_la_misma_tarea_no_se_pisan(estudio):
    tarea = crear(estudio.http["responsable"], estudio.caso)
    assert cambiar(estudio.http["edicion"], tarea, titulo="Uno").status_code == 200
    choque = cambiar(estudio.http["responsable"], tarea, titulo="Dos")
    assert (choque.status_code, choque.json()["codigo"]) == (409, "CONFLICTO")
    ruta = f"/v1/tareas/{tarea['id']}"
    sin_version = estudio.http["responsable"].patch(ruta, json={"titulo": "Dos"})
    assert sin_version.status_code == 428
    assert titulos(del_caso(estudio.http["titular"], estudio.caso)) == ["Uno"]


@pytest.mark.parametrize(
    "cuerpo", [{}, {"titulo": None}, {"titulo": "  "}, {"titulo": "x" * 201}, {"hecha": True}]
)
def test_un_cambio_invalido_no_toca_la_tarea(estudio, cuerpo):
    tarea = crear(estudio.http["titular"], estudio.caso)
    assert cambiar(estudio.http["titular"], tarea, **cuerpo).status_code == 422
    assert del_caso(estudio.http["titular"], estudio.caso) == [tarea]


# --- Permisos ---------------------------------------------------------------------------------


@pytest.mark.parametrize("reservado", [False, True], ids=["abierto", "reservado"])
def test_la_matriz_de_una_tarea(estudio, reservado):
    """La tarea es de Bruno, que del caso solo tiene lectura: la puede completar, no cambiar."""
    lleva = estudio.http["responsable"]
    if reservado:
        assert lleva.post(f"{estudio.ruta}/reserva").status_code == 200
    completan = (*CAMBIAN, "lectura")
    for operacion, permitidas in (
        ("cambiar", CAMBIAN),
        ("completar", completan),
        ("reabrir", completan),
        ("borrar", CAMBIAN),
    ):
        for persona in PERSONAS:
            http = estudio.http[persona]
            tarea = crear(lleva, estudio.caso, responsable_id=estudio.ids["lectura"])
            ruta = f"/v1/tareas/{tarea['id']}"
            if operacion == "reabrir":
                tarea = lleva.post(f"{ruta}/completada").json()
            invisible = persona == "ajeno" or (reservado and persona == "otro")
            bien = 204 if operacion == "borrar" else 200
            esperado = 404 if invisible else bien if persona in permitidas else 403
            assert (tarea["id"] in [t["id"] for t in agenda(http)]) is (
                not invisible and operacion != "reabrir"
            )
            respuesta = {
                "cambiar": lambda h=http, t=tarea: cambiar(h, t, titulo="Otro"),
                "completar": lambda h=http, r=ruta: h.post(f"{r}/completada"),
                "reabrir": lambda h=http, r=ruta: h.delete(f"{r}/completada"),
                "borrar": lambda h=http, r=ruta: h.delete(r),
            }[operacion]()
            assert respuesta.status_code == esperado, (operacion, persona, respuesta.text)
            if esperado in (403, 404):
                assert errores_contra("Error", respuesta.json()) == []
                assert tarea in del_caso(lleva, estudio.caso), "no cambió nada"
            lleva.delete(ruta)


def test_cada_tarea_dice_que_puede_hacer_cada_persona(estudio):
    crear(estudio.http["titular"], estudio.caso, responsable_id=estudio.ids["lectura"])
    for persona, editar, completar in (
        ("titular", True, True),
        ("responsable", True, True),
        ("edicion", True, True),
        ("lectura", False, True),
        ("otro", False, False),
    ):
        (tarea,) = agenda(estudio.http[persona])
        assert tarea["permisos"] == {"editar": editar, "completar": completar}, persona


def test_las_tareas_de_un_caso_reservado_no_se_notan(estudio):
    lleva, elena = estudio.http["responsable"], estudio.http["otro"]
    tarea = crear(lleva, estudio.caso, vence="2026-12-01")
    lleva.post(f"{estudio.ruta}/reserva")
    assert agenda(elena) == agenda(elena, sin_responsable=True) == []
    assert elena.get(f"{estudio.ruta}/tareas").status_code == 404
    invisible = elena.post(f"/v1/tareas/{tarea['id']}/completada")
    inexistente = elena.post("/v1/tareas/tar_noexiste01/completada")
    assert (invisible.status_code, invisible.json()) == (404, inexistente.json())


def test_no_se_asigna_a_quien_no_puede_ver_el_caso(estudio):
    lleva = estudio.http["responsable"]
    lleva.post(f"{estudio.ruta}/reserva")
    tarea = crear(lleva, estudio.caso, responsable_id=estudio.ids["lectura"])
    cuerpo = {"titulo": "Otra", "responsable_id": estudio.ids["otro"]}
    for respuesta in (
        lleva.post(f"{estudio.ruta}/tareas", json=cuerpo),
        cambiar(lleva, tarea, responsable_id=estudio.ids["otro"]),
    ):
        assert respuesta.status_code == 422
        assert "Elena Ficticia no puede ver este caso" in respuesta.json()["mensaje"]
    ajena = estudio.http["ajeno"].get("/v1/sesion").json()["usuario"]["id"]
    respuesta = cambiar(lleva, tarea, responsable_id=ajena)
    assert respuesta.status_code == 422
    assert "tiene que ser del estudio" in respuesta.json()["mensaje"]
    assert "Ana" not in respuesta.text


# --- Nadie se queda con una tarea que no ve ---------------------------------------------------


def _quitar_acceso(e):
    e.http["responsable"].post(f"{e.ruta}/reserva")
    return e.http["responsable"].delete(f"{e.ruta}/accesos/{e.ids['lectura']}")


def _quitar_del_estudio(e):
    return e.http["titular"].delete(f"/v1/estudio/integrantes/{e.ids['lectura']}")


def _darse_de_baja(e):
    return e.http["lectura"].post("/v1/cuenta/baja", json={"contrasena": CONTRASENA})


@pytest.mark.parametrize("deja_de_verlo", [_quitar_acceso, _quitar_del_estudio, _darse_de_baja])
def test_quien_deja_de_ver_el_caso_suelta_lo_pendiente(estudio, deja_de_verlo):
    titular, bruno = estudio.http["titular"], estudio.ids["lectura"]
    pendiente = crear(titular, estudio.caso, "Pendiente", responsable_id=bruno)
    hecha = crear(titular, estudio.caso, "Hecha", responsable_id=bruno)
    ajena = crear(titular, estudio.caso, "De Sofía", responsable_id=estudio.ids["edicion"])
    estudio.http["lectura"].post(f"/v1/tareas/{hecha['id']}/completada")
    assert deja_de_verlo(estudio).status_code in (200, 204)

    sueltas = agenda(titular, sin_responsable=True)
    assert [t["id"] for t in sueltas] == [pendiente["id"]]
    por_id = {t["id"]: t for t in del_caso(titular, estudio.caso)}
    assert por_id[ajena["id"]]["responsable"]["nombre"] == "Sofía Ficticia"
    # Lo hecho no pierde su historia, salvo que la persona haya borrado su cuenta.
    por = por_id[hecha["id"]]["hecha"]["por"]
    assert por == (
        None if deja_de_verlo is _darse_de_baja else {"id": bruno, "nombre": "Bruno Ficticio"}
    )
    # Si se reabre, tampoco vuelve a quien no la ve.
    abierta = titular.delete(f"/v1/tareas/{hecha['id']}/completada").json()
    assert abierta["responsable"] is None


def test_reservar_suelta_solo_lo_de_quien_pierde_la_vista(estudio):
    titular, ids = estudio.http["titular"], estudio.ids
    for persona in ("titular", "responsable", "edicion", "lectura", "otro"):
        crear(titular, estudio.caso, persona, responsable_id=ids[persona])
    otro_caso = crear_caso(titular, "Gómez Ficticia, Ana")
    crear(titular, otro_caso, "En otro caso", responsable_id=ids["otro"])
    titular.post(f"{estudio.ruta}/reserva")
    assert titulos(agenda(titular, sin_responsable=True)) == ["otro"]
    assert titulos(agenda(estudio.http["otro"])) == ["En otro caso"]


def test_pasar_un_caso_reservado_suelta_las_tareas_de_quien_lo_llevaba(estudio):
    lleva = estudio.http["responsable"]
    crear(lleva, estudio.caso, responsable_id=estudio.ids["responsable"])
    lleva.post(f"{estudio.ruta}/reserva")
    version = lleva.get(estudio.ruta).json()["version"]
    respuesta = lleva.patch(
        estudio.ruta,
        json={"responsable_id": estudio.ids["edicion"]},
        headers={"If-Match": f'"{version}"'},
    )
    assert respuesta.status_code == 200
    assert agenda(lleva) == []
    assert len(agenda(estudio.http["edicion"], sin_responsable=True)) == 1


# --- Archivo, límites, sesión y suscripción ---------------------------------------------------


def test_archivar_saca_las_tareas_de_la_agenda_y_borrar_el_caso_las_borra(app, estudio):
    titular = estudio.http["titular"]
    tarea = crear(titular, estudio.caso)
    titular.post(f"{estudio.ruta}/archivo")
    assert agenda(titular) == []
    assert del_caso(titular, estudio.caso) == [tarea]
    titular.delete(f"{estudio.ruta}/archivo")
    assert agenda(titular) == [tarea]
    titular.post(f"{estudio.ruta}/archivo")
    assert titular.delete(estudio.ruta).status_code == 204
    with app.state.servicios.almacen.transaccion() as con:
        assert con.execute("SELECT count(*) FROM tareas").fetchone()[0] == 0


def test_un_caso_no_acumula_tareas_sin_limite(app, estudio):
    crear(estudio.http["titular"], estudio.caso)
    with app.state.servicios.almacen.transaccion() as con:
        columnas = [
            f["name"] for f in con.execute("PRAGMA table_info(tareas)") if f["name"] != "id"
        ]
        lista = ", ".join(columnas)
        for i in range(MAXIMO_POR_CASO - 1):
            con.execute(
                f"INSERT INTO tareas (id, {lista}) SELECT 'tar_{i}', {lista} FROM tareas LIMIT 1"
            )
    respuesta = estudio.http["titular"].post(f"{estudio.ruta}/tareas", json={"titulo": "Una más"})
    assert respuesta.status_code == 422
    assert "200 tareas" in respuesta.json()["mensaje"]


OPERACIONES = [
    ("GET", "/v1/tareas", None),
    ("GET", "{caso}/tareas", None),
    ("POST", "{caso}/tareas", {"titulo": "Una"}),
    ("PATCH", "{tarea}", {"titulo": "Otra"}),
    ("DELETE", "{tarea}", None),
    ("POST", "{tarea}/completada", None),
    ("DELETE", "{tarea}/completada", None),
]


@pytest.mark.parametrize(("metodo", "ruta", "cuerpo"), OPERACIONES)
def test_las_tareas_piden_sesion_vigente_y_csrf(estudio, reloj, metodo, ruta, cuerpo):
    http = estudio.http["titular"]
    tarea = crear(http, estudio.caso)
    ruta = ruta.format(caso=estudio.ruta, tarea=f"/v1/tareas/{tarea['id']}")
    if metodo != "GET":
        falso = {"X-CSRF-Token": "otro", "If-Match": '"1"'}
        assert http.request(metodo, ruta, json=cuerpo, headers=falso).status_code == 403
        assert del_caso(http, estudio.caso) == [tarea]
    reloj.adelantar(hours=13)
    vencida = http.request(metodo, ruta, json=cuerpo)
    assert (vencida.status_code, vencida.json()["codigo"]) == (401, "SESION_VENCIDA")
    http.cookies.clear()
    assert http.request(metodo, ruta, json=cuerpo).json()["codigo"] == "SIN_SESION"


def test_con_la_suscripcion_vencida_se_completa_pero_no_se_suma(app, estudio):
    http = estudio.http["titular"]
    tarea = crear(http, estudio.caso)
    with app.state.servicios.almacen.transaccion() as con:
        con.execute("UPDATE estudios SET suscripcion_estado = 'vencida'")
    assert http.post(f"{estudio.ruta}/tareas", json={"titulo": "Otra"}).status_code == 402
    assert cambiar(http, tarea, titulo="Otra").status_code == 402
    assert len(agenda(http)) == 1
    assert http.post(f"/v1/tareas/{tarea['id']}/completada").status_code == 200
    assert http.delete(f"/v1/tareas/{tarea['id']}").status_code == 204


# --- En reposo --------------------------------------------------------------------------------


def test_los_textos_van_cifrados_y_siguen_a_la_clave_nueva(app, estudio):
    http = estudio.http["titular"]
    entrada = ejemplo("tarea.creacion.json")
    del entrada["responsable_id"]
    entrada["vencimiento"]["detalle"] = "Cédula del lunes"
    tarea = http.post(f"{estudio.ruta}/tareas", json=entrada).json()
    srv = app.state.servicios
    with srv.almacen.transaccion() as con:
        crudo = b"".join(
            str(v).encode() if not isinstance(v, bytes) else v
            for v in tuple(con.execute("SELECT * FROM tareas").fetchone())
        )
    for texto in (entrada["titulo"], entrada["nota"], "Cédula del lunes"):
        assert texto.encode() not in crudo
        assert str(texto.encode()).encode() not in crudo
    nuevo = Cifrador(generar_clave())
    assert rotar(srv.almacen, srv.cifrador, nuevo) == (0, 0, 0, 1)
    srv._cifrador = nuevo
    assert del_caso(http, estudio.caso) == [tarea]


def test_la_migracion_no_toca_los_casos_de_antes(tmp_path, monkeypatch):
    ruta, cuando = tmp_path / "vieja.sqlite3", "2026-12-01T10:00:00-03:00"
    monkeypatch.setattr("persistencia.base.MIGRACIONES", MIGRACIONES[:7])
    with Almacen(ruta).transaccion() as con:
        con.execute(
            "INSERT INTO estudios VALUES ('est', 'Estudio', 'activa', '2027-01-01', ?)", (cuando,)
        )
        con.execute(
            "INSERT INTO usuarios (id, estudio_id, nombre, correo, hash_contrasena, rol, "
            "verificado, creado, desde) "
            "VALUES ('usr', 'est', 'Laura', 'l@ejemplo.test', '', 'titular', 1, ?, ?)",
            (cuando, cuando),
        )
        con.execute(
            "INSERT INTO casos (id, estudio_id, nombre, nombre_busqueda, tramite, responsable_id, "
            "reservado, version, creado, modificado) "
            "VALUES ('caso', 'est', 'Uno', 'uno', 'pension', 'usr', 1, 3, ?, ?)",
            (cuando, cuando),
        )
        antes = dict(con.execute("SELECT * FROM casos").fetchone())
    monkeypatch.setattr("persistencia.base.MIGRACIONES", MIGRACIONES)
    with Almacen(ruta).transaccion() as con:
        assert con.execute("PRAGMA user_version").fetchone()[0] == len(MIGRACIONES)
        assert dict(con.execute("SELECT * FROM casos").fetchone()) == antes
        assert con.execute("SELECT count(*) FROM tareas").fetchone()[0] == 0
        with pytest.raises(sqlite3.IntegrityError):
            con.execute(
                "INSERT INTO tareas (id, caso_id, contenido, vence, version, creada, modificada) "
                "VALUES ('tar', 'caso', x'01', '2026-12-20', 1, ?, ?)",
                (cuando, cuando),
            )
