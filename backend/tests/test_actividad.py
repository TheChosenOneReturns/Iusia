"""Actividad del estudio: señales de cada caso, revisiones y entregas (E4-05, T-209, #537)."""

from collections import Counter
from datetime import timedelta
from types import SimpleNamespace

import pytest

from persistencia import Almacen
from persistencia.base import MIGRACIONES
from tests.ayudas_sesion import CONTRASENA, Reloj, crear_titular, sumar_integrante
from tests.contrato import ejemplo, errores_contra

INTEGRANTES = {
    "responsable": ("Tomás Ficticio", "tomas@ejemplo.test"),
    "edicion": ("Sofía Ficticia", "sofia@ejemplo.test"),
    "lectura": ("Bruno Ficticio", "bruno@ejemplo.test"),
    "otro": ("Elena Ficticia", "elena@ejemplo.test"),
}
CORREOS = {"titular": "laura@ejemplo.test", "ajeno": "ana@ejemplo.test"} | {
    persona: correo for persona, (_, correo) in INTEGRANTES.items()
}
EXPEDIENTE = {"alcance": "expediente", "formato": "pdf"}


@pytest.fixture
def reloj(app) -> Reloj:
    """El 2026-12-03 a las 10, en Argentina."""
    reloj = Reloj()
    app.state.servicios.reloj = reloj
    return reloj


@pytest.fixture
def estudio(app, correo, reloj):
    http, ids = {}, {}
    http["titular"], sesion = crear_titular(app, correo)
    ids["titular"] = sesion["usuario"]["id"]
    for persona, (nombre, direccion) in INTEGRANTES.items():
        http[persona], sesion = sumar_integrante(app, correo, http["titular"], nombre, direccion)
        ids[persona] = sesion["usuario"]["id"]
    http["ajeno"], _ = crear_titular(app, correo, "Ana Ajena", "ana@ejemplo.test")
    return SimpleNamespace(http=http, ids=ids)


def pasan(estudio, reloj, **delta) -> None:
    """Adelanta el reloj y todos vuelven a ingresar: las sesiones duran doce horas."""
    reloj.adelantar(**delta)
    for persona, http in estudio.http.items():
        datos = {"correo": CORREOS[persona], "contrasena": CONTRASENA}
        http.headers["X-CSRF-Token"] = http.post("/v1/sesion", json=datos).json()["csrf"]


def crear(http, nombre: str, **datos) -> str:
    cuerpo = {"nombre": nombre, "tramite": "jubilacion_ordinaria", **datos}
    respuesta = http.post("/v1/casos", json=cuerpo)
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()["id"]


def calcular(http, caso: str) -> None:
    resultado = {**ejemplo("caso-resultado.solicitud.json"), "constancias": []}
    respuesta = http.put(f"/v1/casos/{caso}/resultados/haber_inicial", json=resultado)
    assert respuesta.status_code == 200, respuesta.text


def entregar(http, caso: str, **datos):
    return http.post(f"/v1/casos/{caso}/entregas", json={**EXPEDIENTE, **datos})


def pedir_revision(http, caso: str, responsable: str | None = None) -> dict:
    cuerpo = {"tipo": "revision", "titulo": "Revisar el cálculo"}
    if responsable:
        cuerpo["responsable_id"] = responsable
    respuesta = http.post(f"/v1/casos/{caso}/tareas", json=cuerpo)
    assert respuesta.status_code == 201, respuesta.text
    assert errores_contra("Tarea", respuesta.json()) == []
    return respuesta.json()


def lista(http, **filtros) -> list[dict]:
    """Todas las páginas, de a dos: el número no puede depender de cuántas se pidan."""
    casos, cursor = [], None
    while True:
        consulta = {"limite": 2, **filtros, **({"cursor": cursor} if cursor else {})}
        respuesta = http.get("/v1/casos", params=consulta)
        assert respuesta.status_code == 200, respuesta.text
        assert errores_contra("ListaCasos", respuesta.json()) == []
        casos += respuesta.json()["casos"]
        cursor = respuesta.json()["siguiente"]
        if cursor is None:
            return casos


def senales(http, caso: str) -> list[str]:
    """Las del caso abierto, que tienen que ser las mismas de la lista."""
    completo = http.get(f"/v1/casos/{caso}").json()
    assert errores_contra("Caso", completo) == []
    if not completo["archivado"]:
        (resumen,) = (c for c in lista(http) if c["id"] == caso)
        assert resumen["senales"] == completo["senales"]
    return completo["senales"]


# --- Cada cifra es su lista -------------------------------------------------------------------


def test_los_contadores_son_los_casos_que_ve_cada_persona(estudio, reloj):
    """La aceptación de E4-05: seis personas, los mismos casos y a cada una su cuenta."""
    lleva, ids = estudio.http["responsable"], estudio.ids
    casos = {
        "detenido": crear(lleva, "detenido"),
        "detenido reservado": crear(lleva, "detenido reservado", reservado=True),
    }
    pasan(estudio, reloj, days=8)
    for nombre in ("recién cargado", "sin entregar", "entregado", "a la papelera"):
        casos[nombre] = crear(lleva, nombre)
    for nombre in ("vuelto a calcular", "en revisión"):
        casos[nombre] = crear(lleva, nombre, reservado=True)
    for nombre in ("sin entregar", "entregado", "a la papelera", "vuelto a calcular"):
        calcular(lleva, casos[nombre])
    for nombre in ("entregado", "vuelto a calcular"):
        assert entregar(lleva, casos[nombre]).status_code == 201
    reloj.adelantar(minutes=5)
    calcular(lleva, casos["vuelto a calcular"])
    pedir_revision(lleva, casos["en revisión"])
    lleva.post(f"/v1/casos/{casos['a la papelera']}/archivo")
    for nombre, persona, nivel in (
        ("detenido reservado", "lectura", "lectura"),
        ("vuelto a calcular", "edicion", "edicion"),
        ("en revisión", "lectura", "lectura"),
    ):
        ruta = f"/v1/casos/{casos[nombre]}/accesos/{ids[persona]}"
        assert lleva.put(ruta, json={"nivel": nivel}).status_code == 200
    calcular(estudio.http["ajeno"], crear(estudio.http["ajeno"], "de otro estudio"))

    abiertos = {
        "detenido": ["borrador_detenido"],
        "recién cargado": [],
        "sin entregar": ["sin_entregar"],
        "entregado": ["entregado"],
    }
    reservados = {
        "detenido reservado": ["borrador_detenido"],
        "vuelto a calcular": ["sin_entregar", "entregado"],
        "en revisión": ["en_revision"],
    }
    ven = {
        "titular": reservados,
        "responsable": reservados,
        "edicion": {"vuelto a calcular": reservados["vuelto a calcular"]},
        "lectura": {n: reservados[n] for n in ("detenido reservado", "en revisión")},
        "otro": {},
    }
    for persona, suyos in ven.items():
        http = estudio.http[persona]
        esperados = abiertos | suyos
        visibles = lista(http)
        assert {c["nombre"]: c["senales"] for c in visibles} == esperados, persona
        contadores = Counter(s for c in visibles for s in c["senales"])
        assert contadores == Counter(s for lista_ in esperados.values() for s in lista_), persona
        # Lo que se cuenta es lo que se abre: caso por caso, y lo que no se cuenta no existe.
        for nombre, caso in casos.items():
            respuesta = http.get(f"/v1/casos/{caso}")
            if nombre in esperados:
                assert respuesta.json()["senales"] == esperados[nombre], (persona, nombre)
            elif nombre != "a la papelera":
                assert respuesta.status_code == 404, (persona, nombre)
    assert [c["senales"] for c in lista(estudio.http["ajeno"])] == [["sin_entregar"]]


def test_filtrar_por_responsable_cuenta_solo_lo_suyo(estudio):
    crear(estudio.http["titular"], "de Laura")
    calcular(estudio.http["otro"], crear(estudio.http["otro"], "de Elena"))
    suyos = lista(estudio.http["titular"], responsable=estudio.ids["otro"])
    assert [(c["nombre"], c["senales"]) for c in suyos] == [("de Elena", ["sin_entregar"])]


# --- Cuándo aparece cada señal ----------------------------------------------------------------


def test_un_borrador_se_detiene_a_los_siete_dias_sin_cambios(estudio, reloj):
    http = estudio.http["titular"]
    caso = crear(http, "Uno")
    pasan(estudio, reloj, days=7, seconds=-1)
    assert senales(http, caso) == []
    reloj.adelantar(seconds=1)
    assert senales(http, caso) == ["borrador_detenido"]
    # Una tarea no es un cambio en la carga; guardar el borrador, sí.
    http.post(f"/v1/casos/{caso}/tareas", json={"titulo": "Pedir el recibo"})
    assert senales(http, caso) == ["borrador_detenido"]
    version = {"If-Match": '"1"'}
    http.patch(f"/v1/casos/{caso}", json={"borrador": {"a": 1}}, headers=version)
    assert senales(http, caso) == []
    calcular(http, caso)
    pasan(estudio, reloj, days=60)
    assert senales(http, caso) == ["sin_entregar"], "con resultados no es un borrador"


def test_volver_a_calcular_pide_otra_entrega(estudio, reloj):
    http = estudio.http["titular"]
    caso = crear(http, "Uno")
    assert entregar(http, caso).status_code == 422
    calcular(http, caso)
    assert senales(http, caso) == ["sin_entregar"]
    reloj.adelantar(minutes=1)
    assert entregar(http, caso).json()["vigente"] is True
    assert senales(http, caso) == ["entregado"]
    reloj.adelantar(minutes=1)
    calcular(http, caso)
    assert senales(http, caso) == ["sin_entregar", "entregado"]
    (entrega,) = http.get(f"/v1/casos/{caso}/entregas").json()["entregas"]
    assert entrega["vigente"] is False
    reloj.adelantar(minutes=1)
    assert entregar(http, caso).status_code == 201, "no es la misma: el resultado cambió"
    assert senales(http, caso) == ["entregado"]


def test_lo_entregado_se_cuenta_treinta_dias(estudio, reloj):
    http = estudio.http["titular"]
    caso = crear(http, "Uno")
    calcular(http, caso)
    entregar(http, caso)
    pasan(estudio, reloj, days=30)
    assert senales(http, caso) == ["entregado"]
    reloj.adelantar(seconds=1)
    assert senales(http, caso) == [], "sigue entregado: no vuelve a faltar"


def test_un_caso_archivado_no_tiene_senales(estudio):
    http = estudio.http["titular"]
    caso = crear(http, "Uno")
    calcular(http, caso)
    pedir_revision(http, caso)
    http.post(f"/v1/casos/{caso}/archivo")
    assert senales(http, caso) == []
    assert [c["senales"] for c in lista(http, estado="archivado")] == [[]]
    http.delete(f"/v1/casos/{caso}/archivo")
    assert senales(http, caso) == ["en_revision", "sin_entregar"]


# --- Pedir una revisión -----------------------------------------------------------------------


def test_una_revision_se_pide_se_ve_en_la_agenda_y_se_completa_con_solo_lectura(estudio, reloj):
    lleva, revisa = estudio.http["responsable"], estudio.http["otro"]
    caso = crear(lleva, "Uno")
    calcular(lleva, caso)
    comun = lleva.post(f"/v1/casos/{caso}/tareas", json={"titulo": "Otra"}).json()
    assert comun["tipo"] == "tarea"
    assert senales(lleva, caso) == ["sin_entregar"]
    antes = lleva.get(f"/v1/casos/{caso}").json()

    revision = pedir_revision(lleva, caso, estudio.ids["otro"])
    assert senales(revisa, caso) == ["en_revision", "sin_entregar"]
    (suya,) = revisa.get("/v1/tareas", params={"responsable": estudio.ids["otro"]}).json()["tareas"]
    assert (suya["id"], suya["tipo"]) == (revision["id"], "revision")
    assert suya["permisos"] == {"editar": False, "completar": True}

    reloj.adelantar(hours=1)
    ruta = f"/v1/tareas/{revision['id']}/completada"
    hecha = revisa.post(ruta).json()
    assert (hecha["tipo"], hecha["hecha"]["por"]["nombre"]) == ("revision", "Elena Ficticia")
    assert senales(lleva, caso) == ["sin_entregar"]
    # Pedirla y completarla no cambian el caso: ni su versión ni su resultado.
    despues = lleva.get(f"/v1/casos/{caso}").json()
    assert {**despues, "senales": antes["senales"]} == antes
    lleva.delete(ruta)
    assert senales(lleva, caso) == ["en_revision", "sin_entregar"]


def test_el_tipo_no_se_cambia_despues(estudio):
    http = estudio.http["titular"]
    revision = pedir_revision(http, crear(http, "Uno"))
    ruta = f"/v1/tareas/{revision['id']}"
    cambio = http.patch(ruta, json={"tipo": "tarea"}, headers={"If-Match": '"1"'})
    assert cambio.status_code == 422
    otro = {"tipo": "aprobacion", "titulo": "Uno"}
    assert http.post(f"/v1/casos/{revision['caso']['id']}/tareas", json=otro).status_code == 422


# --- Entregas ---------------------------------------------------------------------------------


def test_una_entrega_dice_quien_que_cuando_y_con_que_version(estudio, reloj):
    http = estudio.http["responsable"]
    caso = crear(http, "Uno")
    calcular(http, caso)
    antes = http.get(f"/v1/casos/{caso}").json()
    pedida = ejemplo("entrega.creacion.json")
    respuesta = http.post(f"/v1/casos/{caso}/entregas", json=pedida)
    assert respuesta.status_code == 201
    entrega = respuesta.json()
    assert errores_contra("Entrega", entrega) == []
    assert entrega == {
        "id": entrega["id"],
        **pedida,
        "por": {"id": estudio.ids["responsable"], "nombre": "Tomás Ficticio"},
        "cuando": "2026-12-03T10:00:00-03:00",
        "vigente": True,
        "recuperable": False,
    }
    despues = http.get(f"/v1/casos/{caso}").json()
    assert despues == {**antes, "senales": ["entregado"]}, "la versión no cambia"

    # Apretar dos veces es una; otra persona, otro alcance o diez minutos después, no.
    reloj.adelantar(minutes=9)
    repetida = http.post(f"/v1/casos/{caso}/entregas", json=pedida)
    assert (repetida.status_code, repetida.json()) == (200, entrega)
    assert entregar(estudio.http["titular"], caso, **pedida).status_code == 201
    assert entregar(http, caso, alcance="resumen").status_code == 201
    reloj.adelantar(minutes=1)
    assert http.post(f"/v1/casos/{caso}/entregas", json=pedida).status_code == 201
    todas = estudio.http["otro"].get(f"/v1/casos/{caso}/entregas").json()
    assert errores_contra("EntregasDelCaso", todas) == []
    assert [(e["alcance"], e["por"]["nombre"]) for e in todas["entregas"]] == [
        ("expediente", "Tomás Ficticio"),
        ("resumen", "Tomás Ficticio"),
        ("expediente", "Laura Ficticia"),
        ("expediente", "Tomás Ficticio"),
    ]
    assert "version_calculo" not in todas["entregas"][1]


@pytest.mark.parametrize(
    "cuerpo",
    [
        {},
        {"alcance": "expediente"},
        {"alcance": "todo", "formato": "pdf"},
        {"alcance": "resumen", "formato": "docx"},
        {**EXPEDIENTE, "version_calculo": "abcd-1234"},
        {**EXPEDIENTE, "version_calculo": None},
        {**EXPEDIENTE, "cuando": "2026-01-01"},
    ],
)
def test_una_entrega_mal_descripta_no_se_registra(estudio, cuerpo):
    http = estudio.http["titular"]
    caso = crear(http, "Uno")
    calcular(http, caso)
    assert http.post(f"/v1/casos/{caso}/entregas", json=cuerpo).status_code == 422
    assert http.get(f"/v1/casos/{caso}/entregas").json() == {"entregas": []}


def test_solo_se_muestran_las_cincuenta_ultimas(estudio, reloj):
    http = estudio.http["titular"]
    caso = crear(http, "Uno")
    calcular(http, caso)
    for _ in range(52):
        reloj.adelantar(minutes=10)
        assert entregar(http, caso).status_code == 201
    entregas = http.get(f"/v1/casos/{caso}/entregas").json()["entregas"]
    assert len(entregas) == 50
    assert entregas == sorted(entregas, key=lambda e: e["cuando"], reverse=True)


def test_la_entrega_de_quien_se_fue_queda_sin_nombre(estudio):
    lleva = estudio.http["responsable"]
    caso = crear(lleva, "Uno")
    calcular(lleva, caso)
    entregar(lleva, caso)
    assert lleva.post("/v1/cuenta/baja", json={"contrasena": CONTRASENA}).status_code == 204
    titular = estudio.http["titular"]
    (entrega,) = titular.get(f"/v1/casos/{caso}/entregas").json()["entregas"]
    assert (entrega["por"], entrega["vigente"]) == (None, True)
    assert senales(titular, caso) == ["entregado"]


def test_entregar_pide_sesion_y_csrf_pero_no_la_suscripcion(app, estudio, reloj):
    http = estudio.http["titular"]
    caso = crear(http, "Uno")
    calcular(http, caso)
    ruta = f"/v1/casos/{caso}/entregas"
    falso = http.post(ruta, json=EXPEDIENTE, headers={"X-CSRF-Token": "otro"})
    assert falso.json()["codigo"] == "CSRF_INVALIDO"
    with app.state.servicios.almacen.transaccion() as con:
        con.execute("UPDATE estudios SET suscripcion_estado = 'vencida'")
    assert http.post(ruta, json=EXPEDIENTE).status_code == 201
    reloj.adelantar(hours=13)
    for metodo in ("GET", "POST"):
        vencida = http.request(metodo, ruta, json=EXPEDIENTE)
        assert (vencida.status_code, vencida.json()["codigo"]) == (401, "SESION_VENCIDA")


# --- Bases de antes ---------------------------------------------------------------------------


def test_la_migracion_deja_las_tareas_de_antes_como_tareas(tmp_path, monkeypatch):
    ruta, cuando = tmp_path / "vieja.sqlite3", "2026-12-01T10:00:00-03:00"
    monkeypatch.setattr("persistencia.base.MIGRACIONES", MIGRACIONES[:8])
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
            "version, creado, modificado) "
            "VALUES ('caso', 'est', 'Uno', 'uno', 'pension', 'usr', 1, ?, ?)",
            (cuando, cuando),
        )
        con.execute(
            "INSERT INTO tareas (id, caso_id, contenido, version, creada, modificada) "
            "VALUES ('tar', 'caso', x'01', 1, ?, ?)",
            (cuando, cuando),
        )
        antes = dict(con.execute("SELECT * FROM tareas").fetchone())
    monkeypatch.setattr("persistencia.base.MIGRACIONES", MIGRACIONES)
    with Almacen(ruta).transaccion() as con:
        assert con.execute("PRAGMA user_version").fetchone()[0] == len(MIGRACIONES)
        assert dict(con.execute("SELECT * FROM tareas").fetchone()) == {**antes, "tipo": "tarea"}
        assert con.execute("SELECT count(*) FROM entregas").fetchone()[0] == 0


def test_los_plazos_son_los_del_contrato():
    from api.casos import DETENIDO, ENTREGADO_HACE

    assert (timedelta(days=7), timedelta(days=30)) == (DETENIDO, ENTREGADO_HACE)
