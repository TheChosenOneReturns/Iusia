"""Ensayo de restauración y recuperación ante una pérdida (E4-07, T-211)."""

import json
import os
import sqlite3
from contextlib import closing
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest

from api.main import crear_app
from persistencia import Almacen, Cifrador
from persistencia.base import MIGRACIONES
from persistencia.cifrado import generar_clave
from persistencia.sellos import Sellador, generar_clave_firma
from scripts import respaldo, restaurar
from scripts.respaldo import (
    controlar,
    copia_nueva,
    leer_ficha,
    repetir,
    respaldar,
    ruta_de_la_ficha,
    sobrantes,
)
from tests.ayudas_sesion import CONTRASENA, crear_titular, nuevo_cliente, sumar_integrante
from tests.contrato import ejemplo

CORREOS = {
    "titular": "laura@ejemplo.test",
    "lectura": "tomas@ejemplo.test",
    "otro": "elena@ejemplo.test",
    "ajeno": "ana@ejemplo.test",
}


@pytest.fixture
def estudio(app, correo, config):
    """Un estudio con un caso reservado, uno archivado y todo lo que un caso puede tener."""
    http = {"titular": crear_titular(app, correo)[0]}
    http["lectura"], tomas = sumar_integrante(app, correo, http["titular"])
    http["otro"], _ = sumar_integrante(
        app, correo, http["titular"], "Elena Ficticia", CORREOS["otro"]
    )
    http["ajeno"], _ = crear_titular(app, correo, "Ana Ajena", CORREOS["ajeno"])
    laura = http["titular"]

    def hacer(metodo: str, ruta: str, cuerpo: dict | None = None):
        respuesta = laura.request(metodo, ruta, json=cuerpo)
        assert respuesta.status_code in (200, 201), respuesta.text
        return respuesta.json()

    cliente = hacer("POST", "/v1/clientes", ejemplo("cliente.creacion.json"))
    caso = {"nombre": "Pérez Ficticio, Juan", "tramite": "pension", "cliente_id": cliente["id"]}
    reservado = hacer("POST", "/v1/casos", {**caso, "reservado": True, "borrador": {"paso": 2}})
    ruta = f"/v1/casos/{reservado['id']}"
    solicitud = ejemplo("haber-inicial.solicitud.json")
    sello = hacer(
        "POST", f"{ruta}/constancias", {"calculo": "haber_inicial", "solicitud": solicitud}
    )
    resultado = {
        "solicitud": solicitud,
        "resultado": sello["resultado"],
        "version_datos": sello["version_datos"],
        "constancias": [sello["id"]],
    }
    hacer("PUT", f"{ruta}/resultados/haber_inicial", resultado)
    hacer("PUT", f"{ruta}/accesos/{tomas['usuario']['id']}", {"nivel": "lectura"})
    hacer("POST", f"{ruta}/tareas", {"titulo": "Apelar", "tipo": "revision"})
    hacer("POST", f"{ruta}/entregas", {"alcance": "expediente", "formato": "pdf"})
    archivado = hacer("POST", "/v1/casos", {"nombre": "Archivado", "tramite": "pension"})
    hacer("POST", f"/v1/casos/{archivado['id']}/archivo")
    return SimpleNamespace(
        http=http, caso=reservado["id"], archivado=archivado["id"], sello=sello, hacer=hacer
    )


@pytest.fixture
def entorno(app, config, monkeypatch):
    """Las variables del servicio, como las tendría quien corre el script."""
    monkeypatch.setenv("IUSIA_BASE_DATOS", str(config.ruta_base_datos))
    srv = app.state.servicios
    monkeypatch.setenv("IUSIA_CLAVE_DATOS", config.clave_datos or restaurar.clave_de_datos(config))
    monkeypatch.setenv("IUSIA_CLAVE_FIRMA", config.clave_firma or restaurar.clave_de_firma(config))
    return srv


@pytest.fixture
def copia(config, estudio, entorno, tmp_path):
    return respaldar(config.ruta_base_datos, tmp_path / "respaldos" / "copia.sqlite3")


def correr(monkeypatch, capsys, *argumentos) -> tuple[int, str]:
    monkeypatch.setattr("sys.argv", ["restaurar", *map(str, argumentos)])
    codigo = restaurar.main()
    return codigo, capsys.readouterr().out


def lo_que_ve(http, ids: dict) -> dict:
    """Todo lo que una persona puede leer: la lista, cada caso y lo que cuelga de él."""
    rutas = ["/v1/casos", "/v1/casos?estado=archivado", "/v1/clientes", "/v1/tareas"]
    for caso in ids.values():
        rutas += [f"/v1/casos/{caso}{s}" for s in ("", "/constancias", "/accesos", "/entregas")]
        rutas.append(f"/v1/casos/{caso}/tareas")
    return {ruta: (r.status_code, r.json()) for ruta in rutas for r in [http.get(ruta)]}


# --- El ensayo --------------------------------------------------------------------------------


def test_un_ensayo_revisa_todo_y_no_cambia_nada(copia, config, monkeypatch, capsys):
    antes = {ruta: ruta.read_bytes() for ruta in (config.ruta_base_datos, copia)}
    codigo, salida = correr(monkeypatch, capsys, copia, "--json")
    informe = json.loads(salida)
    assert (codigo, informe["cierra"]) == (0, True)
    revisados = {c["nombre"]: c["revisados"] for c in informe["controles"]}
    assert revisados == {
        "Archivo": 1,
        "Base y esquema": 1,
        "Casos y resultados": 3,  # un borrador, un resultado y la copia de una entrega
        "Permisos": 3,  # dos casos y un acceso
        "Clientes y tareas": 2,
        "Constancias": 1,
    }
    assert all(c["problemas"] == [] for c in informe["controles"])
    assert {ruta: ruta.read_bytes() for ruta in antes} == antes
    # El informe y la ficha se pueden guardar en cualquier lado: no nombran a nadie.
    for texto in (salida, ruta_de_la_ficha(copia).read_text(encoding="utf-8")):
        assert not any(dato in texto for dato in ("Ficticio", "ejemplo.test", "Apelar"))


def test_el_informe_dice_de_cuando_es_la_copia(copia, monkeypatch, capsys):
    codigo, salida = correr(monkeypatch, capsys, copia)
    assert codigo == 0
    assert "Lo guardado después no está en ella." in salida
    assert "Fue un ensayo: no se cambió nada." in salida


def alterar(sentencia: str):
    def cambiar(copia, _):
        with closing(sqlite3.connect(copia)) as con:
            con.execute(sentencia)
            con.commit()

    return cambiar


def con_otra_clave(variable: str, generar):
    return lambda _, monkeypatch: monkeypatch.setenv(variable, generar())


def cortar(copia, _):
    copia.write_bytes(copia.read_bytes()[: copia.stat().st_size // 2])


DE_OTRO_ESTUDIO = "(SELECT id FROM usuarios WHERE nombre = 'Ana Ajena')"


@pytest.mark.parametrize(
    ("romper", "control", "problema"),
    [
        (cortar, "Archivo", "el archivo cambió o se cortó"),
        (cortar, "Base y esquema", "base"),
        (lambda c, _: ruta_de_la_ficha(c).unlink(), "Archivo", "Falta su ficha"),
        (lambda c, _: c.write_bytes(b"esto no es una base" * 99), "Base y esquema", "No se puede"),
        (alterar("PRAGMA user_version = 99"), "Base y esquema", "hace falta la versión de Iusia"),
        (alterar("PRAGMA user_version = 0"), "Base y esquema", "No es una base de Iusia"),
        (alterar("DELETE FROM usuarios WHERE rol = 'titular'"), "Base y esquema", "apunta a algo"),
        (
            con_otra_clave("IUSIA_CLAVE_DATOS", generar_clave),
            "Casos y resultados",
            "IUSIA_CLAVE_DATOS",
        ),
        (con_otra_clave("IUSIA_CLAVE_DATOS", generar_clave), "Constancias", "descifrar"),
        (con_otra_clave("IUSIA_CLAVE_FIRMA", generar_clave_firma), "Constancias", "la firma"),
        (
            alterar("UPDATE resultados SET contenido = zeroblob(60)"),
            "Casos y resultados",
            ":resultado:",
        ),
        (
            alterar("UPDATE entregas SET copia = zeroblob(60)"),
            "Casos y resultados",
            ":entrega:",
        ),
        (
            alterar("UPDATE resultados SET constancias = '[\"cst_falta\"]'"),
            "Casos y resultados",
            "cst_falta",
        ),
        (
            alterar(f"UPDATE casos SET responsable_id = {DE_OTRO_ESTUDIO}"),
            "Permisos",
            "el caso lo lleva alguien de otro estudio",
        ),
        (
            alterar(f"UPDATE accesos_caso SET usuario_id = {DE_OTRO_ESTUDIO}"),
            "Permisos",
            "tiene acceso alguien de otro estudio",
        ),
        (
            alterar(f"UPDATE tareas SET responsable_id = {DE_OTRO_ESTUDIO}"),
            "Permisos",
            "una tarea es de alguien de otro estudio",
        ),
        (
            alterar("UPDATE usuarios SET rol = 'integrante'"),
            "Permisos",
            "ningún titular",
        ),
        (
            alterar("UPDATE clientes SET datos = zeroblob(60)"),
            "Clientes y tareas",
            ":datos",
        ),
        (alterar("UPDATE tareas SET contenido = zeroblob(60)"), "Clientes y tareas", ":tarea"),
    ],
)
def test_una_copia_que_no_sirve_se_nota_y_no_se_usa(
    copia, config, monkeypatch, capsys, romper, control, problema
):
    romper(copia, monkeypatch)
    codigo, salida = correr(monkeypatch, capsys, copia, "--json")
    informe = json.loads(salida)
    assert (codigo, informe["cierra"]) == (1, False)
    problemas = {c["nombre"]: " ".join(c["problemas"]) for c in informe["controles"]}
    assert problema in problemas[control], problemas

    # Tampoco se puede poner en su lugar, aunque se pida.
    destino = config.ruta_base_datos.with_name("nueva.sqlite3")
    monkeypatch.setenv("IUSIA_BASE_DATOS", str(destino))
    codigo, salida = correr(monkeypatch, capsys, copia, "--definitiva")
    assert codigo == 1
    assert "NO sirve" in salida
    assert restaurar.restos(destino) == []


def test_una_copia_de_un_esquema_anterior_se_restaura_con_el_de_ahora(
    tmp_path, entorno, monkeypatch, capsys
):
    vieja, cuando = tmp_path / "vieja.sqlite3", "2026-12-01T10:00:00-03:00"
    with monkeypatch.context() as antes:
        antes.setattr("persistencia.base.MIGRACIONES", MIGRACIONES[:7])
        with Almacen(vieja).transaccion() as con:
            con.execute(
                "INSERT INTO estudios VALUES ('est', 'Uno', 'activa', '2027-01-01', ?)", (cuando,)
            )
    copia = respaldar(vieja, tmp_path / "copia.sqlite3")
    codigo, salida = correr(monkeypatch, capsys, copia, "--json")
    assert (codigo, json.loads(salida)["esquema"]) == (0, 7)
    with closing(sqlite3.connect(copia)) as con:
        assert con.execute("PRAGMA user_version").fetchone()[0] == 7, "la copia no se toca"


# --- La recuperación --------------------------------------------------------------------------


def test_tras_una_perdida_cada_persona_ve_lo_mismo_que_antes(
    app, estudio, copia, config, entorno, monkeypatch, capsys
):
    ids = {"reservado": estudio.caso, "archivado": estudio.archivado}
    antes = {persona: lo_que_ve(http, ids) for persona, http in estudio.http.items()}
    assert antes["otro"][f"/v1/casos/{estudio.caso}"][0] == 404
    assert antes["lectura"][f"/v1/casos/{estudio.caso}"][0] == 200
    # Lo que se guarda después de la copia se pierde.
    estudio.hacer("POST", "/v1/casos", {"nombre": "Posterior", "tramite": "pension"})

    nueva = config.ruta_base_datos.with_name("recuperada.sqlite3")
    monkeypatch.setenv("IUSIA_BASE_DATOS", str(nueva))
    codigo, salida = correr(monkeypatch, capsys, copia, "--definitiva")
    assert codigo == 0, salida
    assert "Se cerraron todas las sesiones." in salida

    otra_app = crear_app(
        replace(
            config,
            ruta_base_datos=nueva,
            clave_datos=os.environ["IUSIA_CLAVE_DATOS"],
            clave_firma=os.environ["IUSIA_CLAVE_FIRMA"],
        )
    )
    for persona, viejo in estudio.http.items():
        http = nuevo_cliente(otra_app)
        http.cookies = viejo.cookies
        assert http.get("/v1/casos").json()["codigo"] == "SESION_VENCIDA"
        ingreso = http.post(
            "/v1/sesion", json={"correo": CORREOS[persona], "contrasena": CONTRASENA}
        )
        assert ingreso.status_code == 200, ingreso.text
        http.headers["X-CSRF-Token"] = ingreso.json()["csrf"]
        assert lo_que_ve(http, ids) == antes[persona], persona
        viejo.cookies = http.cookies
    # La constancia impresa se sigue verificando, y el archivado vuelve de la papelera.
    laura = nuevo_cliente(otra_app)
    laura.cookies = estudio.http["titular"].cookies
    laura.headers["X-CSRF-Token"] = laura.get("/v1/sesion").json()["csrf"]
    codigo_impreso = estudio.sello["codigo_verificacion"]
    verificada = laura.get(f"/v1/verificacion/{codigo_impreso}").json()
    assert verificada["registro_integro"] and verificada["firma_valida"]
    assert laura.delete(f"/v1/casos/{estudio.archivado}/archivo").status_code == 200


def test_lo_pendiente_de_correo_queda_anulado(
    estudio, copia, config, entorno, monkeypatch, capsys, tmp_path
):
    estudio.hacer("POST", "/v1/estudio/invitaciones", {"correo": "nueva@ejemplo.test"})
    nueva = respaldar(config.ruta_base_datos, tmp_path / "con-invitacion.sqlite3")
    destino = tmp_path / "vacia" / "iusia.sqlite3"
    monkeypatch.setenv("IUSIA_BASE_DATOS", str(destino))
    assert correr(monkeypatch, capsys, nueva, "--definitiva")[0] == 0
    with closing(sqlite3.connect(destino)) as con:
        for consulta in (
            "SELECT count(*) FROM sesiones",
            "SELECT count(*) FROM enlaces",
            "SELECT count(*) FROM invitaciones WHERE estado = 'pendiente'",
        ):
            assert con.execute(consulta).fetchone()[0] == 0, consulta
    assert sorted(p.name for p in destino.parent.iterdir()) == ["iusia.sqlite3"]


@pytest.mark.parametrize("sufijo", ["", "-wal", "-shm"])
def test_no_pisa_lo_que_haya_en_el_lugar_de_la_base(copia, tmp_path, monkeypatch, capsys, sufijo):
    destino = tmp_path / "datos" / "iusia.sqlite3"
    destino.parent.mkdir()
    queda = destino.with_name(destino.name + sufijo)
    queda.write_bytes(b"la base danada")
    monkeypatch.setenv("IUSIA_BASE_DATOS", str(destino))
    with pytest.raises(SystemExit, match="otra carpeta, sin borrarlos"):
        correr(monkeypatch, capsys, copia, "--definitiva")
    assert queda.read_bytes() == b"la base danada"
    # El ensayo sí se puede hacer con la base en su lugar.
    assert correr(monkeypatch, capsys, copia)[0] == 0


def test_no_confunde_la_base_del_servicio_con_una_copia(config, copia, monkeypatch, capsys):
    with pytest.raises(SystemExit, match="no una copia"):
        correr(monkeypatch, capsys, config.ruta_base_datos)
    with pytest.raises(SystemExit, match="No existe"):
        correr(monkeypatch, capsys, "no-esta.sqlite3")


# --- Las copias al día ------------------------------------------------------------------------


def test_avisa_si_la_ultima_copia_es_vieja(copia, tmp_path):
    carpeta = copia.parent
    assert controlar(carpeta, 1)[0] is True
    ficha = leer_ficha(copia)
    ruta_de_la_ficha(copia).write_text(
        json.dumps({**ficha, "creada": "2026-01-01T00:00:00-03:00"}), encoding="utf-8"
    )
    al_dia, texto = controlar(carpeta, 24)
    assert (al_dia, "copia.sqlite3" in texto) == (False, True)
    vacia = tmp_path / "vacia"
    vacia.mkdir()
    assert controlar(vacia, 24) == (False, f"No hay ninguna copia en {vacia}.")


CUANDO = datetime(2026, 12, 20, 12, 30, tzinfo=UTC)


def _copias(carpeta, *creadas, nombre="iusia-%Y%m%d-%H%M%S.sqlite3"):
    """Copias ficticias con su ficha: para la retención solo importa cuándo se hicieron."""
    carpeta.mkdir(exist_ok=True)
    hechas = []
    for creada in creadas:
        copia = carpeta / creada.strftime(nombre)
        copia.write_bytes(b"ficticia")
        ruta_de_la_ficha(copia).write_text(json.dumps({"creada": creada.isoformat()}))
        hechas.append(copia)
    return hechas


def test_conserva_todas_las_recientes_y_una_por_dia(tmp_path):
    cada_hora = [CUANDO - timedelta(hours=h) for h in range(24 * 40)]
    _copias(tmp_path / "copias", *cada_hora)

    viejas = sobrantes(tmp_path / "copias", 30, CUANDO)

    quedan = sorted(c for c in (tmp_path / "copias").glob("*.sqlite3") if c not in viejas)
    fechas = [datetime.strptime(c.stem, "iusia-%Y%m%d-%H%M%S").replace(tzinfo=UTC) for c in quedan]
    recientes = [f for f in fechas if CUANDO - f <= timedelta(days=2)]
    diarias = [f for f in fechas if CUANDO - f > timedelta(days=2)]
    assert len(recientes) == 49
    assert min(fechas) >= CUANDO - timedelta(days=30)
    # De cada día anterior, la última (23:30). El 18/12 se parte en dos: quedan las recientes.
    assert [f.date().isoformat() for f in diarias] == [
        (CUANDO.date() - timedelta(days=d)).isoformat() for d in range(30, 2, -1)
    ]
    assert {(f.hour, f.minute) for f in diarias} == {(23, 30)}


def test_no_borra_la_ultima_ni_las_que_no_hizo(tmp_path):
    carpeta = tmp_path / "copias"
    vieja, ultima = _copias(carpeta, CUANDO - timedelta(days=90), CUANDO - timedelta(days=60))
    (a_mano,) = _copias(carpeta, CUANDO - timedelta(days=80), nombre="antes-de-mudar.sqlite3")
    sin_ficha = carpeta / "iusia-20260101-000000.sqlite3"
    sin_ficha.write_bytes(b"sin ficha")

    assert sobrantes(carpeta, 30, CUANDO) == [vieja]
    assert ultima.exists() and a_mano.exists() and sin_ficha.exists()


def test_repite_borra_las_viejas_y_sigue_si_una_falla(config, copia, tmp_path, capsys):
    carpeta = tmp_path / "periodicas"
    (vieja,) = _copias(carpeta, CUANDO - timedelta(days=400))
    esperas = []

    repetir(lambda: copia_nueva(config.ruta_base_datos, carpeta, 30), 60, esperas.append, veces=1)
    assert not vieja.exists() and not ruta_de_la_ficha(vieja).exists()
    assert controlar(carpeta, 1)[0] is True
    repetir(lambda: copia_nueva(tmp_path / "no-esta.db", carpeta), 60, esperas.append, veces=2)

    salida = capsys.readouterr().out
    assert "Se borraron 1 de las viejas." in salida
    assert salida.count("La copia falló: No existe la base") == 2
    assert esperas == [3600, 3600, 3600]


def test_una_copia_que_falla_no_deja_nada(config, copia, tmp_path, monkeypatch):
    def a_medias(origen, destino):
        destino.write_bytes(b"a medias")
        raise OSError("No queda espacio en el disco.")

    monkeypatch.setattr("scripts.respaldo.copiar", a_medias)
    carpeta = tmp_path / "llena"
    with pytest.raises(OSError):
        respaldar(config.ruta_base_datos, carpeta / "copia.sqlite3")
    assert list(carpeta.iterdir()) == []


@pytest.mark.parametrize(
    "opciones",
    [["--cada", "0"], ["--conservar", "0"], ["otra.sqlite3", "--cada", "60"]],
)
def test_las_opciones_de_repetir_no_se_mezclan(opciones, monkeypatch, capsys):
    monkeypatch.setattr("sys.argv", ["respaldo", *opciones])
    with pytest.raises(SystemExit) as salida:
        respaldo.main()
    assert salida.value.code == 2 and "--cada y --conservar" in capsys.readouterr().err


def test_la_ficha_dice_que_trae_la_copia(copia):
    ficha = leer_ficha(copia)
    assert ficha["esquema"] == len(MIGRACIONES)
    assert (ficha["cantidades"]["casos"], ficha["cantidades"]["constancias"]) == (2, 1)


def test_las_claves_de_la_copia_son_las_que_abren(copia, tmp_path):
    informe = restaurar.revisar(
        copia, tmp_path / "x.sqlite3", Cifrador(generar_clave()), Sellador(generar_clave_firma())
    )
    assert not informe.cierra
