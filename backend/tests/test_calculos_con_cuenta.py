"""Los cálculos son para quien tiene cuenta (T-226). Acá la app va como en un servidor publicado."""

import sqlite3
from dataclasses import replace

import pytest

from api.config import Configuracion
from api.main import crear_app
from persistencia.sellos import generar_clave_firma
from tests.ayudas_sesion import Reloj, crear_titular, nuevo_cliente
from tests.contrato import contrato, ejemplo, errores_contra

CALCULOS = [
    ruta
    for ruta, metodos in contrato()["paths"].items()
    if "calculos" in metodos.get("post", {}).get("tags", ())
]
PUBLICAS = [
    "/v1/salud",
    "/v1/montos/2026-11",
    "/v1/indices/ripte",
    "/v1/regimenes-diferenciales",
    "/v1/criterios",
    "/v1/datos/manifiesto",
    "/v1/constancias/clave-publica",
    "/v1/cuentas/metodos",
]
HABER = "/v1/haber-inicial"


@pytest.fixture
def cerrada(config, correo):
    return crear_app(config, correo=correo)


@pytest.fixture
def solicitud() -> dict:
    return ejemplo("haber-inicial.solicitud.json")


@pytest.mark.parametrize("ruta", CALCULOS)
def test_sin_cuenta_ningun_calculo_responde(ruta, cerrada):
    """También con una solicitud inválida: a quien no ingresó no se le revisa lo que manda."""
    respuesta = nuevo_cliente(cerrada).post(ruta, json={"cualquier": "cosa"})

    assert respuesta.status_code == 401
    assert respuesta.json() == {
        "codigo": "SIN_SESION",
        "mensaje": "Ingresá a tu cuenta para calcular.",
    }
    assert errores_contra("Error", respuesta.json()) == []


def test_son_todos_los_calculos_del_contrato():
    assert len(CALCULOS) >= 14 and {HABER, "/v1/derecho", "/v1/comparativo"} <= set(CALCULOS)


@pytest.mark.parametrize("ruta", PUBLICAS)
def test_lo_publico_sigue_sin_pedir_cuenta(ruta, cerrada):
    assert nuevo_cliente(cerrada).get(ruta).status_code == 200


def test_verificar_una_constancia_sigue_sin_pedir_cuenta(cerrada):
    """404 porque no existe, y no 401: un juzgado la comprueba sin cuenta."""
    respuesta = nuevo_cliente(cerrada).get("/v1/verificacion/K3V9Q2M8ZT4A-P8ZBS996")
    assert respuesta.status_code == 404


def test_con_cuenta_calcula_igual_que_siempre(cerrada, correo, solicitud):
    laura, _ = crear_titular(cerrada, correo)
    del laura.headers["X-CSRF-Token"]  # un cálculo no guarda nada: no lo pide

    respuesta = laura.post(HABER, json=solicitud)

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("haber-inicial.resultado.json")
    assert laura.post(HABER, json={}).status_code == 422


def test_con_la_sesion_vencida_o_cerrada_avisa(cerrada, correo, solicitud):
    reloj = cerrada.state.servicios.reloj = Reloj()
    laura, _ = crear_titular(cerrada, correo)
    reloj.adelantar(hours=11, minutes=59)
    assert laura.post(HABER, json=solicitud).status_code == 200

    reloj.adelantar(minutes=1)
    vencida = laura.post(HABER, json=solicitud)
    assert (vencida.status_code, vencida.json()["codigo"]) == (401, "SESION_VENCIDA")
    assert "lo que cargaste queda como está" in vencida.json()["mensaje"]

    ana, _ = crear_titular(cerrada, correo, "Ana Ficticia", "ana@ejemplo.test")
    galleta = ana.cookies.get("iusia_sesion")
    assert ana.delete("/v1/sesion").status_code == 204
    cerro = nuevo_cliente(cerrada).post(
        HABER, json=solicitud, headers={"Cookie": f"iusia_sesion={galleta}"}
    )
    assert (cerro.status_code, cerro.json()["codigo"]) == (401, "SESION_VENCIDA")


def test_con_la_suscripcion_vencida_se_sigue_calculando(cerrada, correo, solicitud):
    laura, sesion = crear_titular(cerrada, correo)
    with cerrada.state.servicios.almacen.transaccion() as con:
        con.execute("UPDATE estudios SET suscripcion_vence = '2020-01-01'")
    assert laura.get("/v1/sesion").json()["suscripcion"]["estado"] == "vencida"

    assert laura.post(HABER, json=solicitud).status_code == 200


def test_calcular_no_espera_a_quien_esta_guardando(cerrada, correo, solicitud):
    laura, _ = crear_titular(cerrada, correo)
    almacen = cerrada.state.servicios.almacen
    with almacen.transaccion() as con:
        con.execute("UPDATE estudios SET nombre = 'A medio guardar'")
        assert laura.post(HABER, json=solicitud).status_code == 200
    with almacen.lectura() as con, pytest.raises(sqlite3.OperationalError):
        con.execute("UPDATE estudios SET nombre = 'Desde una lectura'")


def test_solo_la_demostracion_los_abre_y_nunca_en_produccion(config, correo, monkeypatch):
    monkeypatch.delenv("IUSIA_CALCULOS_SIN_CUENTA", raising=False)
    assert Configuracion().calculos_sin_cuenta is False
    monkeypatch.setenv("IUSIA_CALCULOS_SIN_CUENTA", "1")
    assert Configuracion().calculos_sin_cuenta is True
    monkeypatch.setenv("IUSIA_CALCULOS_SIN_CUENTA", "sí")
    with pytest.raises(ValueError, match="IUSIA_CALCULOS_SIN_CUENTA"):
        Configuracion()

    produccion = replace(
        config,
        entorno="produccion",
        url_frontend="https://app.iusia.test",
        clave_firma=generar_clave_firma(),
        calculos_sin_cuenta=True,
    )
    with pytest.raises(RuntimeError, match="IUSIA_CALCULOS_SIN_CUENTA"):
        crear_app(produccion, correo=correo)
