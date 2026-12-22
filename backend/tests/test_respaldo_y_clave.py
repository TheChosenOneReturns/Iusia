"""Respaldo de la base y rotación de la clave de datos (T-36)."""

import sqlite3

import pytest

from persistencia import Cifrador
from persistencia.cifrado import generar_clave
from scripts.respaldo import respaldar
from scripts.rotar_clave import rotar
from tests.ayudas_sesion import crear_titular

RESULTADO = {
    "solicitud": {"ficticia": True},
    "resultado": {"monto": "1.00"},
    "version_datos": "2026-11",
}


@pytest.fixture
def caso(app, correo):
    titular, _ = crear_titular(app, correo)
    creado = titular.post(
        "/v1/casos",
        json={"nombre": "Pérez Ficticio, Juan", "tramite": "pension", "borrador": {"paso": 2}},
    ).json()
    guardado = titular.put(f"/v1/casos/{creado['id']}/resultados/pension", json=RESULTADO)
    assert guardado.status_code == 200
    return titular, creado["id"]


def test_respaldo_consistente(config, caso, tmp_path):
    destino = respaldar(config.ruta_base_datos, tmp_path / "respaldos" / "copia.sqlite3")

    with sqlite3.connect(destino) as con:
        assert con.execute("SELECT nombre FROM casos").fetchall() == [("Pérez Ficticio, Juan",)]
        assert con.execute("SELECT COUNT(*) FROM resultados").fetchone() == (1,)
    with pytest.raises(SystemExit):
        respaldar(config.ruta_base_datos, destino)
    with pytest.raises(SystemExit):
        respaldar(tmp_path / "no-existe.sqlite3", tmp_path / "otra.sqlite3")


def test_rotar_la_clave_vuelve_a_cifrar_todo(app, caso):
    titular, caso_id = caso
    servicios = app.state.servicios
    antes = titular.get(f"/v1/casos/{caso_id}").json()
    nuevo = Cifrador(generar_clave())

    assert rotar(servicios.almacen, servicios.cifrador, nuevo) == (1, 1, 0, 0)

    with pytest.raises(ValueError):
        titular.get(f"/v1/casos/{caso_id}")  # con la clave vieja ya no se descifra
    servicios._cifrador = nuevo
    assert titular.get(f"/v1/casos/{caso_id}").json() == antes


def test_rotar_con_una_clave_equivocada_no_cambia_nada(app, caso, config):
    titular, caso_id = caso
    servicios = app.state.servicios
    with sqlite3.connect(config.ruta_base_datos) as con:
        antes = con.execute("SELECT borrador FROM casos").fetchall()

    with pytest.raises(ValueError):
        rotar(servicios.almacen, Cifrador(generar_clave()), Cifrador(generar_clave()))

    with sqlite3.connect(config.ruta_base_datos) as con:
        assert con.execute("SELECT borrador FROM casos").fetchall() == antes
    assert titular.get(f"/v1/casos/{caso_id}").status_code == 200
