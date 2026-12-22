"""Un número que no entra en la precisión del motor es un 422, nunca un 500 (T-194, #517)."""

import re
from collections.abc import Iterator
from decimal import Decimal, InvalidOperation

import pytest
from api.errores import RESULTADO_ENORME, registrar_manejadores
from api.problemas import DEMASIADO_GRANDE, MAXIMO_CIFRAS
from fastapi import FastAPI
from fastapi.testclient import TestClient

from tests.contrato import RAIZ_CONTRATOS, ejemplo, errores_contra
from tests.test_rechazos import RUTAS, con, ruta_de

IMPORTE = re.compile(r"-?\d+\.\d{2}")
NUMERO = re.compile(r"-?\d+(\.\d+)?")
DEMASIADAS = "9" * (MAXIMO_CIFRAS + 1) + ".00"
LAS_JUSTAS = "9" * MAXIMO_CIFRAS + ".00"


def _numeros(valor: object, camino: tuple = ()) -> Iterator[tuple[str, object]]:
    """Los números de una solicitud. De cada lista alcanza con el primero."""
    if isinstance(valor, dict):
        for clave, v in valor.items():
            yield from _numeros(v, (*camino, clave))
    elif isinstance(valor, list):
        for v in valor[:1]:
            yield from _numeros(v, (*camino, 0))
    elif not isinstance(valor, bool) and NUMERO.fullmatch(str(valor)):
        yield ".".join(map(str, camino)), valor


def _campos() -> Iterator[tuple[str, str, object]]:
    """Cada número distinto de los ejemplos, con la operación que lo recibe."""
    vistos = set()
    for archivo in sorted((RAIZ_CONTRATOS / "ejemplos").glob("*.solicitud.json")):
        nombre = archivo.name.removesuffix(".solicitud.json")
        if not any(nombre.startswith(prefijo) for prefijo in RUTAS):
            continue
        for campo, valor in _numeros(ejemplo(archivo.name)):
            if (ruta_de(nombre), campo) not in vistos:
                vistos.add((ruta_de(nombre), campo))
                yield nombre, campo, valor


CAMPOS = list(_campos())


def test_mira_los_importes_de_todos_los_calculos():
    con_importes = {ruta_de(nombre) for nombre, _, valor in CAMPOS if _es_importe(valor)}
    # El ejemplo de la evaluación del derecho no trae importes: `otras_prestaciones` va aparte.
    assert set(RUTAS.values()) - con_importes == {"/v1/derecho"}
    assert len(CAMPOS) > 50


def _es_importe(valor: object) -> bool:
    return isinstance(valor, str) and IMPORTE.fullmatch(valor) is not None


@pytest.mark.parametrize(
    ("nombre", "campo", "valor"), CAMPOS, ids=[f"{nombre}:{campo}" for nombre, campo, _ in CAMPOS]
)
def test_un_numero_enorme_no_corta_la_cuenta(app, nombre, campo, valor):
    cliente = TestClient(app, base_url="https://testserver", raise_server_exceptions=False)
    solicitud = ejemplo(f"{nombre}.solicitud.json")
    for enorme in (int("9" * 30),) if isinstance(valor, int) else (DEMASIADAS, LAS_JUSTAS):
        respuesta = cliente.post(ruta_de(nombre), json=con(solicitud, {campo: enorme}))
        assert respuesta.status_code in (200, 422), respuesta.text
        if respuesta.status_code == 422:
            assert not errores_contra("Error", respuesta.json())


@pytest.mark.parametrize(
    ("nombre", "campo"),
    [
        ("movilidad", "haber"),
        ("liquidacion", "cobrado.0.monto"),
        ("haber-inicial", "promedio_actualizado"),
        ("recibo", "conceptos.0.monto"),
        ("derecho", "otras_prestaciones"),
        ("comparativo-docente", "haber_inicial.regimen_especial.cargos.0.remuneracion"),
    ],
)
def test_un_importe_que_no_entra_se_rechaza_con_su_nombre(cliente, nombre, campo):
    solicitud = con(ejemplo(f"{nombre}.solicitud.json"), {campo: DEMASIADAS})
    respuesta = cliente.post(ruta_de(nombre), json=solicitud)
    assert respuesta.status_code == 422
    assert respuesta.json()["detalles"] == [{"campo": campo, "problema": DEMASIADO_GRANDE}]


def test_los_ceros_a_la_izquierda_no_cuentan(cliente):
    solicitud = ejemplo("movilidad.solicitud.json")
    con_ceros = solicitud | {"haber": "0" * 30 + solicitud["haber"]}
    esperado = cliente.post("/v1/movilidad", json=solicitud).json()
    assert cliente.post("/v1/movilidad", json=con_ceros).json() == esperado


def test_si_el_resultado_no_entra_lo_dice(cliente):
    """El importe entra, pero multiplicado por el índice ya no."""
    solicitud = con(ejemplo("actualizacion.solicitud.json"), {"importes.0.monto": LAS_JUSTAS})
    respuesta = cliente.post("/v1/actualizacion", json=solicitud)
    assert respuesta.status_code == 422
    assert respuesta.json() == {"codigo": "SOLICITUD_INVALIDA", "mensaje": RESULTADO_ENORME}


@pytest.mark.parametrize("falla", [lambda: Decimal(0) / Decimal(0), lambda: Decimal("no")])
def test_una_falla_del_motor_sigue_siendo_un_500(falla):
    """Si no, un error de programación se leería como un dato mal cargado."""
    app = FastAPI()
    registrar_manejadores(app)
    app.get("/")(lambda: falla())
    with pytest.raises(InvalidOperation):
        TestClient(app).get("/")
    assert TestClient(app, raise_server_exceptions=False).get("/").status_code == 500
