"""Descargar todo lo del estudio (B-09, T-232, #571).

Cada parte del archivo se compara con lo que devuelve su propia ruta: así la copia no puede decir
otra cosa que la pantalla.
"""

import base64
import io
import json
import logging
import sqlite3
import tempfile
import threading
import zipfile
from datetime import datetime, timedelta
from types import SimpleNamespace
from xml.etree import ElementTree

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

from api import exportacion
from api.main import crear_app
from persistencia.sellos import CAMPOS_DEL_REGISTRO, canonico, digesto_del_registro, huella
from tests.ayudas_sesion import (
    CONTRASENA,
    Reloj,
    crear_titular,
    nuevo_cliente,
    sumar_integrante,
)
from tests.contrato import ejemplo, errores_contra
from tests.test_google import (  # noqa: F401 (son fixtures)
    app_google,
    config_google,
    falso,
    ingresar,
)

RUTA = "/v1/estudio/exportacion"
CLAVE = {"contrasena": CONTRASENA}
CUIL = "20000000001"


@pytest.fixture
def reloj(app) -> Reloj:
    reloj = Reloj()
    app.state.servicios.reloj = reloj
    return reloj


def crear(http, ruta: str, datos: dict) -> dict:
    respuesta = http.post(ruta, json=datos)
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()


@pytest.fixture
def estudio(app, correo, reloj):
    """Un estudio de dos personas con tres casos, y otro estudio que no tiene que aparecer."""
    titular, _ = crear_titular(app, correo)
    tomas, sesion = sumar_integrante(app, correo, titular)
    titular.post("/v1/estudio/invitaciones", json={"correo": "nadia@ejemplo.test"})
    cliente = crear(
        titular,
        "/v1/clientes",
        {
            "nombre": "Pérez Ficticio, Juan",
            "cuil": CUIL,
            "telefono": "11 5555 0000",
            "correo": "juan@ejemplo.test",
            "nota": "=2+2 es una nota",
        },
    )
    completo = crear(
        titular,
        "/v1/casos",
        {
            "nombre": "Jubilación 2026 · Pérez",
            "tramite": "jubilacion_ordinaria",
            "cliente_id": cliente["id"],
            "borrador": {"fields": {"carga.paso": 3}},
        },
    )
    ruta = f"/v1/casos/{completo['id']}"
    solicitud = {
        "calculo": "haber_inicial",
        "solicitud": ejemplo("haber-inicial.solicitud.json"),
    }
    sellada = crear(titular, f"{ruta}/constancias", solicitud)
    guardado = {**ejemplo("caso-resultado.solicitud.json"), "constancias": [sellada["id"]]}
    respuesta = titular.put(f"{ruta}/resultados/haber_inicial", json=guardado)
    assert respuesta.status_code == 200, respuesta.text
    titular.put(f"{ruta}/accesos/{sesion['usuario']['id']}", json={"nivel": "lectura"})
    crear(titular, f"{ruta}/entregas", {"alcance": "resumen", "formato": "pdf"})
    crear(titular, f"{ruta}/tareas", {"titulo": "Pedir la partida", "nota": "Al registro"})
    reservado = crear(
        tomas,
        "/v1/casos",
        {"nombre": "../../=Gómez: Ficticia*", "tramite": "pension", "reservado": True},
    )
    archivado = crear(
        titular, "/v1/casos", {"nombre": "Ñandú Ficticio", "tramite": "retiro_invalidez"}
    )
    titular.post(f"/v1/casos/{archivado['id']}/archivo")
    ajeno, _ = crear_titular(app, correo, "Ana Ajena", "ana@ejemplo.test", "Estudio Ajeno")
    crear(ajeno, "/v1/clientes", {"nombre": "Ajeno Ficticio, Pedro"})
    crear(ajeno, "/v1/casos", {"nombre": "Caso Ajeno", "tramite": "movilidad"})
    return SimpleNamespace(
        titular=titular,
        tomas=tomas,
        ajeno=ajeno,
        completo=completo["id"],
        reservado=reservado["id"],
        archivado=archivado["id"],
        cliente=cliente["id"],
    )


def abrir(respuesta) -> dict[str, bytes]:
    assert respuesta.status_code == 200, respuesta.text
    with zipfile.ZipFile(io.BytesIO(respuesta.content)) as libro:
        assert libro.testzip() is None
        nombres = libro.namelist()
        assert len(nombres) == len(set(nombres))
        return {nombre: libro.read(nombre) for nombre in nombres}


def exportar(http, datos: dict = CLAVE) -> dict[str, bytes]:
    return abrir(http.post(RUTA, json=datos))


def casos_de(archivos: dict[str, bytes]) -> dict[str, dict]:
    casos = [json.loads(v) for k, v in archivos.items() if k.startswith("casos/")]
    return {c["caso"]["id"]: c for c in casos}


XML = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


def planillas(xlsx: bytes) -> list[list[list[object]]]:
    """Las filas de cada hoja. Una fórmula hace fallar la prueba: el índice solo lleva valores."""
    with zipfile.ZipFile(io.BytesIO(xlsx)) as libro:
        textos = [
            "".join(t.text or "" for t in si.iter(f"{XML}t"))
            for si in ElementTree.fromstring(libro.read("xl/sharedStrings.xml"))
        ]
        hojas = []
        for numero in (1, 2):
            hoja = ElementTree.fromstring(libro.read(f"xl/worksheets/sheet{numero}.xml"))
            assert list(hoja.iter(f"{XML}f")) == []
            hojas.append(
                [
                    [
                        textos[int(celda.find(f"{XML}v").text)]
                        if celda.get("t") == "s"
                        else float(celda.find(f"{XML}v").text)
                        for celda in fila
                    ]
                    for fila in hoja.iter(f"{XML}row")
                ]
            )
    return hojas


# --- Qué trae ---------------------------------------------------------------------------------


def test_trae_todo_y_dice_lo_mismo_que_cada_ruta(estudio):
    http = estudio.titular
    respuesta = http.post(RUTA, json=CLAVE)
    archivos = abrir(respuesta)

    assert respuesta.headers["content-type"] == "application/zip"
    assert respuesta.headers["cache-control"] == "no-store"
    nombre = 'attachment; filename="iusia-estudio-2026-12-03.zip"'
    assert respuesta.headers["content-disposition"] == nombre
    casos = casos_de(archivos)
    assert set(casos) == {estudio.completo, estudio.reservado, estudio.archivado}
    for caso_id, todo in casos.items():
        ruta = f"/v1/casos/{caso_id}"
        assert todo["caso"] == http.get(ruta).json()
        assert todo["accesos"] == http.get(f"{ruta}/accesos").json()["accesos"]
        assert todo["tareas"] == http.get(f"{ruta}/tareas").json()["tareas"]
        entregas = http.get(f"{ruta}/entregas").json()["entregas"]
        assert todo["entregas"] == [http.get(f"{ruta}/entregas/{e['id']}").json() for e in entregas]
        constancias = http.get(f"{ruta}/constancias").json()["constancias"]
        assert todo["constancias"] == [
            http.get(f"{ruta}/constancias/{c['id']}").json() for c in constancias
        ]
    # Que la comparación no pase por estar todo vacío.
    lleno = casos[estudio.completo]
    assert [len(lleno[k]) for k in ("accesos", "tareas", "entregas", "constancias")] == [1] * 4
    assert lleno["caso"]["borrador"] == {"fields": {"carga.paso": 3}}
    assert lleno["entregas"][0]["caso"]["resultados"]["haber_inicial"]

    clientes = json.loads(archivos["clientes.json"])["clientes"]
    assert clientes == [http.get(f"/v1/clientes/{estudio.cliente}").json()]
    assert clientes[0]["cuil"] == CUIL
    clave = http.get("/v1/constancias/clave-publica").json()
    assert json.loads(archivos["clave-publica.json"]) == clave
    del_estudio = json.loads(archivos["estudio.json"])
    assert del_estudio == {
        "formato": 1,
        "generado": "2026-12-03T10:00:00-03:00",
        "casos": 3,
        "clientes": 1,
        "constancias": 1,
        "estudio": http.get("/v1/estudio").json(),
        **http.get("/v1/estudio/integrantes").json(),
        **http.get("/v1/estudio/invitaciones").json(),
    }
    assert len(del_estudio["invitaciones"]) == 1


def test_cada_parte_cumple_el_contrato(estudio):
    archivos = exportar(estudio.titular)
    revisar = [("Estudio", json.loads(archivos["estudio.json"])["estudio"])]
    for clave, esquema in (("integrantes", "Integrante"), ("invitaciones", "Invitacion")):
        revisar += [(esquema, v) for v in json.loads(archivos["estudio.json"])[clave]]
    revisar += [("Cliente", c) for c in json.loads(archivos["clientes.json"])["clientes"]]
    for todo in casos_de(archivos).values():
        revisar.append(("Caso", todo["caso"]))
        revisar += [("AccesoCaso", a) for a in todo["accesos"]]
        revisar += [("Tarea", t) for t in todo["tareas"]]
        revisar += [("EntregaDetalle", e) for e in todo["entregas"]]
        revisar += [("ConstanciaDetalle", c) for c in todo["constancias"]]

    assert len({esquema for esquema, _ in revisar}) == 9
    for esquema, valor in revisar:
        assert errores_contra(esquema, valor) == [], esquema
    for archivo in ("exportacion", "exportacion-sin-contrasena"):
        solicitud = ejemplo(f"{archivo}.solicitud.json")
        assert errores_contra("ConfirmacionIdentidad", solicitud) == []


def test_las_firmas_se_comprueban_solo_con_el_archivo(estudio):
    archivos = exportar(estudio.titular)
    [constancia] = casos_de(archivos)[estudio.completo]["constancias"]
    clave = json.loads(archivos["clave-publica.json"])["clave"]

    assert constancia["huella_solicitud"] == huella(canonico(constancia["solicitud"]))
    assert constancia["huella_respuesta"] == huella(canonico(constancia["resultado"]))
    publica = Ed25519PublicKey.from_public_bytes(base64.urlsafe_b64decode(clave + "="))
    firma = base64.urlsafe_b64decode(constancia["firma"].removeprefix("ed25519:") + "==")
    publica.verify(firma, digesto_del_registro({k: constancia[k] for k in CAMPOS_DEL_REGISTRO}))


EXPORTADAS = {
    "estudios",
    "usuarios",
    "invitaciones",
    "clientes",
    "casos",
    "resultados",
    "accesos_caso",
    "tareas",
    "entregas",
    "constancias",
    "constancias_contenido",
}
AFUERA = {
    "sesiones": "llaves de ingreso",
    "enlaces": "llaves de un solo uso",
    "identidades": "el vínculo con Google: solo una huella",
    "manifiestos_datos": "de Iusia, igual para todos",
    "documentos_emitidos": "huellas de PDF y Excel, que se vuelven a descargar",
}


def test_una_tabla_nueva_obliga_a_decidir_si_se_descarga(estudio, config):
    with sqlite3.connect(config.ruta_base_datos) as con:
        tablas = {f[0] for f in con.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
    assert {t for t in tablas if not t.startswith("sqlite_")} == EXPORTADAS | set(AFUERA)


def test_no_trae_nada_de_otro_estudio_ni_llaves(estudio, config):
    todo = b"\n".join(exportar(estudio.titular).values()).decode("utf-8", "replace")
    assert "Pérez Ficticio, Juan" in todo
    for ajeno in ("Ajen", "ana@ejemplo.test"):
        assert ajeno not in todo
    with sqlite3.connect(config.ruta_base_datos) as con:
        secretos = {
            valor
            for tabla, columnas in (
                ("usuarios", "hash_contrasena"),
                ("sesiones", "hash_token, csrf"),
                ("invitaciones", "hash_token"),
                ("clientes", "indice_cuil"),
            )
            for fila in con.execute(f"SELECT {columnas} FROM {tabla}")
            for valor in fila
            if valor
        }
    assert len(secretos) > 8
    assert [s for s in secretos if str(s) in todo] == []


def test_el_indice_se_lee_en_excel(estudio):
    archivos = exportar(estudio.titular)
    casos, clientes = planillas(archivos["indice.xlsx"])

    assert [f[0] for f in casos] == [
        "Caso",
        "../../=Gómez: Ficticia*",
        "Jubilación 2026 · Pérez",
        "Ñandú Ficticio",
    ]
    assert casos[2][1:8] == [
        "Pérez Ficticio, Juan",
        "Jubilación ordinaria",
        "Laura Ficticia",
        "Haber inicial",
        1,
        "",
        "",
    ]
    assert (casos[1][3], casos[1][6]) == ("Tomás Ficticio", "Sí")
    assert (casos[3][2], casos[3][7]) == ("Retiro por invalidez", "Sí")
    creado = datetime(1899, 12, 30) + timedelta(days=casos[2][8])
    assert abs(creado - datetime(2026, 12, 3, 10)) < timedelta(seconds=1)
    assert {f[10] for f in casos[1:]} == {a for a in archivos if a.startswith("casos/")}
    assert clientes[1][:6] == [
        "Pérez Ficticio, Juan",
        CUIL,
        "11 5555 0000",
        "juan@ejemplo.test",
        "=2+2 es una nota",
        1,
    ]


def test_el_nombre_del_caso_no_puede_elegir_una_carpeta(estudio):
    nombres = {a for a in exportar(estudio.titular) if a.startswith("casos/")}
    assert nombres == {
        f"casos/gomez-ficticia-{estudio.reservado}.json",
        f"casos/jubilacion-2026-perez-{estudio.completo}.json",
        f"casos/nandu-ficticio-{estudio.archivado}.json",
    }
    sin_letras = {"nombre": "🙂 …", "id": "caso_abc123"}
    assert exportacion.nombre_del_archivo(sin_letras) == "casos/caso-caso_abc123.json"


def test_un_estudio_sin_nada_tambien_se_descarga(app, correo, reloj):
    http, _ = crear_titular(app, correo)
    archivos = exportar(http)
    assert set(archivos) == {
        "LEEME.txt",
        "clientes.json",
        "clave-publica.json",
        "indice.xlsx",
        "estudio.json",
    }
    assert json.loads(archivos["estudio.json"])["casos"] == 0
    assert "QUÉ NO HAY" in archivos["LEEME.txt"].decode("utf-8-sig")


# --- Quién puede ------------------------------------------------------------------------------


def codigo(respuesta) -> tuple[int, str]:
    assert not respuesta.content.startswith(b"PK")
    return respuesta.status_code, respuesta.json()["codigo"]


def test_solo_el_titular_con_su_contrasena(app, estudio):
    assert codigo(nuevo_cliente(app).post(RUTA, json=CLAVE)) == (401, "SIN_SESION")
    assert codigo(estudio.tomas.post(RUTA, json=CLAVE)) == (403, "SIN_PERMISO")
    sin_token = estudio.titular.post(RUTA, json=CLAVE, headers={"X-CSRF-Token": ""})
    assert codigo(sin_token) == (403, "CSRF_INVALIDO")
    incorrecta = (403, "CONTRASENA_INCORRECTA")
    assert codigo(estudio.titular.post(RUTA, json={})) == incorrecta
    assert codigo(estudio.titular.post(RUTA, json={"correo": "laura@ejemplo.test"})) == incorrecta
    assert codigo(estudio.titular.post(RUTA, json={"contrasena": "no-es-esta"})) == incorrecta
    assert codigo(estudio.titular.post(RUTA, json={"otra": 1})) == (422, "SOLICITUD_INVALIDA")
    assert estudio.titular.get(RUTA).status_code == 405


def test_las_contrasenas_malas_y_las_descargas_tienen_un_limite(estudio):
    for _ in range(5):
        assert estudio.titular.post(RUTA, json={"contrasena": "mala"}).status_code == 403
    assert codigo(estudio.titular.post(RUTA, json=CLAVE)) == (429, "DEMASIADOS_INTENTOS")


def test_hasta_cinco_por_hora(app, correo, reloj):
    http, _ = crear_titular(app, correo)
    for _ in range(5):
        assert http.post(RUTA, json=CLAVE).status_code == 200
    sexta = http.post(RUTA, json=CLAVE)
    assert codigo(sexta) == (429, "DEMASIADOS_INTENTOS")
    assert int(sexta.headers["retry-after"]) > 0


def test_con_la_suscripcion_vencida_se_puede(estudio, reloj):
    reloj.adelantar(days=60)
    datos = {"correo": "laura@ejemplo.test", "contrasena": CONTRASENA}
    sesion = estudio.titular.post("/v1/sesion", json=datos).json()
    assert sesion["suscripcion"]["estado"] == "vencida"
    estudio.titular.headers["X-CSRF-Token"] = sesion["csrf"]
    assert len(casos_de(exportar(estudio.titular))) == 3


def test_sin_contrasena_se_confirma_con_el_correo_y_un_ingreso_reciente(app_google, falso):  # noqa: F811
    http = nuevo_cliente(app_google)
    ingresar(http, falso)
    http.headers["X-CSRF-Token"] = http.get("/v1/sesion").json()["csrf"]
    otro = http.post(RUTA, json={"correo": "otra@ejemplo.test"})
    assert codigo(otro) == (403, "CONFIRMACION_INCORRECTA")
    assert otro.json()["mensaje"] == "Escribí el correo de tu cuenta para confirmar la descarga."
    assert "estudio.json" in exportar(http, {"correo": "sofia@ejemplo.test"})

    app_google.state.servicios.reloj.adelantar(minutes=11)
    tarde = http.post(RUTA, json={"correo": "sofia@ejemplo.test"})
    assert codigo(tarde) == (403, "REINGRESO_REQUERIDO")


# --- Mientras se descarga ---------------------------------------------------------------------


@pytest.fixture
def partes(app, estudio, monkeypatch):
    """La descarga por partes, para meter algo en el medio."""
    capturadas = []
    original = exportacion.armar

    def armar(request, ctx):
        capturadas.append(original(request, ctx))
        return iter([b""])

    monkeypatch.setattr(exportacion, "armar", armar)
    assert estudio.titular.post(RUTA, json=CLAVE).status_code == 200
    return capturadas[0]


def test_un_caso_que_se_borra_en_el_medio_no_figura_en_ningun_lado(estudio, partes):
    recibido = [next(partes), next(partes)]  # el LEEME y el primer caso
    assert estudio.titular.post(f"/v1/casos/{estudio.completo}/archivo").status_code == 200
    assert estudio.titular.delete(f"/v1/casos/{estudio.completo}").status_code == 204
    recibido += list(partes)
    with zipfile.ZipFile(io.BytesIO(b"".join(recibido))) as libro:
        archivos = {n: libro.read(n) for n in libro.namelist()}

    assert set(casos_de(archivos)) == {estudio.reservado, estudio.archivado}
    del_estudio = json.loads(archivos["estudio.json"])
    assert (del_estudio["casos"], del_estudio["constancias"]) == (2, 0)
    assert len(planillas(archivos["indice.xlsx"])[0]) == 3


def test_una_descarga_lenta_no_frena_a_quien_guarda(estudio, partes, config):
    """Cada parte se pide desde otro hilo, como hace el servidor, y en el medio la base queda libre:
    otra persona guarda y el archivo de escritura pendiente se puede vaciar entero."""
    recibido = []

    def pedir():
        recibido.append(next(partes, None))

    vueltas = 0
    while not recibido or recibido[-1] is not None:
        hilo = threading.Thread(target=pedir)
        hilo.start()
        hilo.join()
        vueltas += 1
        crear(estudio.tomas, "/v1/casos", {"nombre": f"Nuevo {vueltas}", "tramite": "pension"})
        with sqlite3.connect(config.ruta_base_datos) as con:
            ocupada, *_ = con.execute("PRAGMA wal_checkpoint(TRUNCATE)").fetchone()
        assert ocupada == 0
        assert vueltas < 20
    with zipfile.ZipFile(io.BytesIO(b"".join(recibido[:-1]))) as libro:
        assert libro.testzip() is None
        assert json.loads(libro.read("estudio.json"))["casos"] == 3


def test_nada_se_escribe_en_el_disco_del_servidor(estudio, monkeypatch):
    def prohibido(*_, **__):
        raise AssertionError("La descarga escribió un archivo temporal.")

    for nombre in ("mkstemp", "mkdtemp", "NamedTemporaryFile", "TemporaryFile"):
        monkeypatch.setattr(tempfile, nombre, prohibido)
    assert len(casos_de(exportar(estudio.titular))) == 3


def test_si_falla_a_mitad_no_queda_un_archivo_que_parezca_completo(
    estudio, monkeypatch, app, caplog
):
    original = exportacion._caso

    def _caso(srv, ctx, caso_id):
        if caso_id == estudio.archivado:
            raise RuntimeError("falla de prueba")
        return original(srv, ctx, caso_id)

    monkeypatch.setattr(exportacion, "_caso", _caso)
    recibido = b""
    with (
        caplog.at_level(logging.INFO, "iusia.acceso"),
        pytest.raises(RuntimeError),
        estudio.titular.stream("POST", RUTA, json=CLAVE) as respuesta,
    ):
        for parte in respuesta.iter_bytes():
            recibido += parte
    with pytest.raises(zipfile.BadZipFile):
        zipfile.ZipFile(io.BytesIO(recibido))
    # El estado ya se había mandado (200): el registro igual lo marca como error.
    linea = next(r for r in caplog.records if "exportacion" in r.getMessage())
    assert linea.levelno == logging.ERROR
    assert "RuntimeError" in linea.getMessage()


def test_la_copia_cubre_lo_que_borra_la_baja(app, config, correo, reloj):
    """La aceptación: con el archivo en la mano, el titular se va y en la base no queda nada."""
    http, _ = crear_titular(app, correo)
    crear(http, "/v1/clientes", {"nombre": "Pérez Ficticio, Juan"})
    caso = crear(http, "/v1/casos", {"nombre": "Pérez", "tramite": "pension"})
    assert set(casos_de(exportar(http))) == {caso["id"]}
    assert http.post("/v1/cuenta/baja", json=CLAVE).status_code == 204
    with sqlite3.connect(config.ruta_base_datos) as con:
        quedan = {
            t: con.execute(f"SELECT count(*) FROM {t}").fetchone()[0]
            for t in EXPORTADAS - {"constancias"}
        }
    assert set(quedan.values()) == {0}, quedan


def test_en_produccion_responde_igual(config):
    """La ruta existe en la app completa, no solo en la de los tests."""
    rutas = crear_app(config).openapi()["paths"]
    assert rutas[RUTA]["post"]["operationId"] == "exportarEstudio"
