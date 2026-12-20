"""Reproducir y comparar constancias (T-62, #205) contra el contrato T-61 (guía, B-14)."""

import base64
import copy
import hashlib
from dataclasses import replace
from decimal import Decimal

import pytest
from fastapi.encoders import jsonable_encoder

from api import constancias as api_constancias
from persistencia.sellos import Sellador, canonico, huella
from tablas import SinDatos
from tablas.manifiesto import Manifiesto
from tests.ayudas_sesion import Reloj, crear_titular
from tests.contrato import ejemplo, errores_contra

PEREZ = {"nombre": "Pérez Ficticio, Juan", "tramite": "jubilacion_ordinaria"}
CLAVE_DE_EJEMPLO = base64.urlsafe_b64encode(
    hashlib.sha256(b"iusia: clave de ejemplo del contrato, no es secreta").digest()
).decode()


@pytest.fixture
def reloj(app) -> Reloj:
    reloj = Reloj()
    app.state.servicios.reloj = reloj
    return reloj


@pytest.fixture
def titular(app, correo, reloj):
    cliente, _ = crear_titular(app, correo)
    return cliente


@pytest.fixture
def caso(titular) -> dict:
    respuesta = titular.post("/v1/casos", json=PEREZ)
    assert respuesta.status_code == 201
    return respuesta.json()


def _emitir(cliente, caso_id: str, calculo: str, solicitud: dict) -> dict:
    respuesta = cliente.post(
        f"/v1/casos/{caso_id}/constancias", json={"calculo": calculo, "solicitud": solicitud}
    )
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()


def _reproducir(cliente, caso_id: str, constancia_id: str):
    return cliente.post(f"/v1/casos/{caso_id}/constancias/{constancia_id}/reproduccion")


def _comparar(cliente, caso_id: str, a: str, b: str):
    return cliente.get(f"/v1/casos/{caso_id}/constancias/{a}/diferencias/{b}")


def _galleta_hasta(hasta: str) -> dict:
    solicitud = ejemplo("liquidacion-galleta.solicitud.json")
    solicitud["tramos_sentencia"][0]["hasta"] = hasta
    return solicitud


def _datos_nuevos(app) -> str:
    """Simula una actualización de `montos_mensuales.csv`: otra huella, una fila más."""
    manifiesto: Manifiesto = app.state.manifiesto
    vieja = manifiesto.tabla("montos_mensuales.csv")
    nueva = replace(vieja, sha256="f" * 64, filas=vieja.filas + 1, hasta="2027-01")
    app.state.manifiesto = Manifiesto(
        tuple(nueva if t.archivo == vieja.archivo else t for t in manifiesto.tablas)
    )
    return f"sha256:{app.state.manifiesto.huella}"


def _con_otro_resultado(monkeypatch, calculo: str, cambios: dict) -> None:
    """El motor de `calculo` devuelve la respuesta de siempre con `cambios` encima."""
    entrada, funcion, endpoint = api_constancias.CALCULOS[calculo]

    def alterada(request, datos):
        return {**jsonable_encoder(funcion(request, datos)), **cambios}

    monkeypatch.setitem(api_constancias.CALCULOS, calculo, (entrada, alterada, endpoint))


# --- Reproducir -------------------------------------------------------------------------------


def test_reproducir_con_los_mismos_datos_da_identico(titular, caso):
    constancia = _emitir(
        titular, caso["id"], "haber_inicial", ejemplo("haber-inicial.solicitud.json")
    )

    respuesta = _reproducir(titular, caso["id"], constancia["id"])

    assert respuesta.status_code == 200, respuesta.text
    cuerpo = respuesta.json()
    assert errores_contra("ReproduccionConstancia", cuerpo) == []
    assert cuerpo["identica"] is True
    assert cuerpo["resultado"] == constancia["resultado"]
    assert cuerpo["actual"]["huella_respuesta"] == constancia["huella_respuesta"]
    assert cuerpo["constancia"] == {k: constancia[k] for k in cuerpo["constancia"]}
    # Lo que no depende del id ni de la hora es el ejemplo del contrato, exacto.
    contrato = ejemplo("reproduccion.json")
    for clave in (
        "calculo",
        "identica",
        "motor",
        "datos",
        "respuesta",
        "resultado",
        "advertencias",
    ):
        assert cuerpo[clave] == contrato[clave], clave


def test_reproducir_no_emite_constancias_ni_cambia_el_caso(titular, caso):
    constancia = _emitir(titular, caso["id"], "movilidad", ejemplo("movilidad.solicitud.json"))

    assert _reproducir(titular, caso["id"], constancia["id"]).status_code == 200

    lista = titular.get(f"/v1/casos/{caso['id']}/constancias").json()["constancias"]
    assert [c["id"] for c in lista] == [constancia["id"]]
    assert titular.get(f"/v1/casos/{caso['id']}").json()["version"] == caso["version"]


def test_reproducir_cada_calculo_da_identico(titular, caso):
    for calculo, archivo in (
        ("retiro_invalidez", "retiro-invalidez"),
        ("pension", "pension"),
        ("movilidad", "movilidad"),
        ("liquidacion", "liquidacion-galleta"),
        ("moratoria", "moratoria"),
    ):
        constancia = _emitir(titular, caso["id"], calculo, ejemplo(f"{archivo}.solicitud.json"))
        cuerpo = _reproducir(titular, caso["id"], constancia["id"]).json()
        assert cuerpo["identica"] is True, calculo
        assert errores_contra("ReproduccionConstancia", cuerpo) == [], calculo
        assert (cuerpo["respuesta"]["total"] is None) == (calculo == "moratoria")


def test_reproducir_exige_sesion_csrf_y_caso_propio(app, correo, titular, caso):
    constancia = _emitir(
        titular, caso["id"], "haber_inicial", ejemplo("haber-inicial.solicitud.json")
    )
    ruta = f"/v1/casos/{caso['id']}/constancias/{constancia['id']}/reproduccion"
    sin_csrf = copy.copy(titular)
    sin_csrf.headers = {k: v for k, v in titular.headers.items() if k != "x-csrf-token"}
    assert sin_csrf.post(ruta).status_code == 403

    anonimo = titular.__class__(app, base_url="https://testserver")
    assert anonimo.post(ruta).status_code == 401

    otro, _ = crear_titular(app, correo, nombre="Otra Ficticia", direccion="otra@ejemplo.test")
    assert otro.post(ruta).status_code == 404
    otro_caso = titular.post("/v1/casos", json=PEREZ).json()
    assert _reproducir(titular, otro_caso["id"], constancia["id"]).status_code == 404
    assert _reproducir(titular, caso["id"], "cst_noexiste1234").status_code == 404


def test_reproducir_con_la_suscripcion_vencida(app, titular, caso):
    constancia = _emitir(titular, caso["id"], "movilidad", ejemplo("movilidad.solicitud.json"))
    with app.state.servicios.almacen.transaccion() as con:
        con.execute("UPDATE estudios SET suscripcion_estado = 'cancelada'")

    assert _reproducir(titular, caso["id"], constancia["id"]).status_code == 200


def test_datos_nuevos_que_no_cambian_el_resultado(app, titular, caso):
    constancia = _emitir(
        titular, caso["id"], "haber_inicial", ejemplo("haber-inicial.solicitud.json")
    )
    sellada = app.state.manifiesto.tabla("montos_mensuales.csv")
    huella_nueva = _datos_nuevos(app)

    cuerpo = _reproducir(titular, caso["id"], constancia["id"]).json()

    assert cuerpo["identica"] is True
    assert cuerpo["actual"]["huella_datos"] == huella_nueva
    assert cuerpo["datos"]["igual"] is False and cuerpo["datos"]["conocidas"] is True
    [tabla] = cuerpo["datos"]["tablas"]
    assert tabla["archivo"] == "montos_mensuales.csv" and tabla["cambio"] == "modificada"
    assert tabla["antes"]["sha256"] == sellada.sha256
    assert (tabla["antes"]["filas"] + 1, tabla["despues"]["hasta"]) == (
        tabla["despues"]["filas"],
        "2027-01",
    )
    assert cuerpo["advertencias"] == []
    assert errores_contra("ReproduccionConstancia", cuerpo) == []


def test_un_motor_nuevo_que_cambia_el_haber_muestra_que_cambio(monkeypatch, titular, caso):
    constancia = _emitir(
        titular, caso["id"], "haber_inicial", ejemplo("haber-inicial.solicitud.json")
    )
    monkeypatch.setattr(api_constancias, "VERSION_MOTOR", "1.13.0")
    _con_otro_resultado(monkeypatch, "haber_inicial", {"haber_inicial": "1254182.22"})

    cuerpo = _reproducir(titular, caso["id"], constancia["id"]).json()

    assert cuerpo["identica"] is False
    assert cuerpo["motor"] == {"igual": False, "antes": "1.12.0", "despues": "1.13.0"}
    assert cuerpo["actual"]["version_motor"] == "1.13.0"
    assert cuerpo["actual"]["huella_respuesta"] == huella(canonico(cuerpo["resultado"]))
    assert cuerpo["respuesta"]["total"] == {
        "ruta": "haber_inicial",
        "antes": "1253182.22",
        "despues": "1254182.22",
        "diferencia": "1000.00",
    }
    assert cuerpo["advertencias"] == []
    assert errores_contra("ReproduccionConstancia", cuerpo) == []


def test_mismo_motor_y_mismos_datos_que_no_dan_identico_se_avisa(monkeypatch, titular, caso):
    constancia = _emitir(
        titular, caso["id"], "haber_inicial", ejemplo("haber-inicial.solicitud.json")
    )
    _con_otro_resultado(monkeypatch, "haber_inicial", {"haber_inicial": "1253182.23"})

    cuerpo = _reproducir(titular, caso["id"], constancia["id"]).json()

    assert cuerpo["identica"] is False
    assert cuerpo["advertencias"] == [api_constancias.NO_SE_REPRODUJO]


def test_reproducir_sin_datos_para_calcular(monkeypatch, titular, caso):
    constancia = _emitir(titular, caso["id"], "movilidad", ejemplo("movilidad.solicitud.json"))
    entrada, _, endpoint = api_constancias.CALCULOS["movilidad"]

    def sin_datos(request, datos):
        raise SinDatos("No hay movilidad cargada para 2026-11.")

    monkeypatch.setitem(api_constancias.CALCULOS, "movilidad", (entrada, sin_datos, endpoint))

    respuesta = _reproducir(titular, caso["id"], constancia["id"])

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"


# --- Comparar ---------------------------------------------------------------------------------


def test_dos_tramos_de_sentencia_muestran_el_tramo_y_su_efecto_en_el_total(titular, caso):
    """Aceptación de B-14: el tramo que cambia y lo que mueve en el total, como el contrato."""
    a = _emitir(titular, caso["id"], "liquidacion", _galleta_hasta("2024-06"))
    b = _emitir(titular, caso["id"], "liquidacion", _galleta_hasta("2023-12"))

    respuesta = _comparar(titular, caso["id"], a["id"], b["id"])

    assert respuesta.status_code == 200, respuesta.text
    cuerpo = respuesta.json()
    assert errores_contra("DiferenciasConstancias", cuerpo) == []
    assert cuerpo["solicitud"] == {
        "igual": False,
        "campos": [
            {
                "ruta": "tramos_sentencia[0].hasta",
                "tipo": "cambiado",
                "antes": "2024-06",
                "despues": "2023-12",
            }
        ],
    }
    total = cuerpo["respuesta"]["total"]
    assert total["ruta"] == "totales.total"
    assert total["antes"] == a["resultado"]["totales"]["total"]
    assert total["despues"] == b["resultado"]["totales"]["total"]
    assert Decimal(total["diferencia"]) == Decimal(total["despues"]) - Decimal(total["antes"])
    assert cuerpo["motor"]["igual"] and cuerpo["datos"]["igual"]
    assert cuerpo["a"]["id"] == a["id"] and cuerpo["b"]["id"] == b["id"]
    assert cuerpo["b"]["huella_respuesta"] == b["huella_respuesta"]
    # El ejemplo del contrato salió de esta misma comparación.
    contrato = ejemplo("diferencias-constancias.json")
    for clave in ("calculo", "motor", "datos", "solicitud", "respuesta"):
        assert cuerpo[clave] == contrato[clave], clave


def test_una_constancia_consigo_misma_no_tiene_diferencias(titular, caso):
    a = _emitir(titular, caso["id"], "liquidacion", _galleta_hasta("2024-06"))

    cuerpo = _comparar(titular, caso["id"], a["id"], a["id"]).json()

    assert cuerpo["solicitud"] == {"igual": True, "campos": []}
    assert cuerpo["respuesta"]["igual"] is True
    assert cuerpo["respuesta"]["total"]["diferencia"] == "0.00"
    assert cuerpo["respuesta"]["campos"] == cuerpo["respuesta"]["pasos"] == []
    assert cuerpo["respuesta"]["meses_iguales"] == len(a["resultado"]["meses"])


def test_la_movilidad_se_compara_mes_por_mes(titular, caso):
    solicitud = ejemplo("movilidad.solicitud.json")
    a = _emitir(titular, caso["id"], "movilidad", solicitud)
    b = _emitir(titular, caso["id"], "movilidad", {**solicitud, "haber": "1000100.00"})

    respuesta = _comparar(titular, caso["id"], a["id"], b["id"]).json()["respuesta"]

    [mes] = respuesta["meses"]
    assert mes["periodo"] == "2026-11" and mes["tipo"] == "cambiado"
    haber = next(c for c in mes["campos"] if c["ruta"] == "haber")
    assert haber == {
        "ruta": "haber",
        "tipo": "cambiado",
        "antes": "1019300.00",
        "despues": "1019401.93",
        "diferencia": "101.93",
    }
    assert respuesta["total"]["ruta"] == "haber_final"
    assert respuesta["total"]["diferencia"] == "101.93"


def test_calculos_distintos_no_se_comparan(titular, caso):
    a = _emitir(titular, caso["id"], "haber_inicial", ejemplo("haber-inicial.solicitud.json"))
    b = _emitir(titular, caso["id"], "liquidacion", _galleta_hasta("2024-06"))

    respuesta = _comparar(titular, caso["id"], a["id"], b["id"])

    assert respuesta.status_code == 422
    assert respuesta.json() == ejemplo("error-calculos-distintos.json")


def test_comparar_exige_sesion_y_constancias_del_caso(app, titular, caso):
    a = _emitir(titular, caso["id"], "movilidad", ejemplo("movilidad.solicitud.json"))
    otro = titular.post("/v1/casos", json=PEREZ).json()
    b = _emitir(titular, otro["id"], "movilidad", ejemplo("movilidad.solicitud.json"))

    assert _comparar(titular, caso["id"], a["id"], b["id"]).status_code == 404
    assert _comparar(titular, caso["id"], a["id"], "cst_noexiste1234").status_code == 404
    anonimo = titular.__class__(app, base_url="https://testserver")
    assert _comparar(anonimo, caso["id"], a["id"], a["id"]).status_code == 401


def test_comparar_con_la_suscripcion_vencida(app, titular, caso):
    a = _emitir(titular, caso["id"], "movilidad", ejemplo("movilidad.solicitud.json"))
    with app.state.servicios.almacen.transaccion() as con:
        con.execute("UPDATE estudios SET suscripcion_estado = 'cancelada'")

    assert _comparar(titular, caso["id"], a["id"], a["id"]).status_code == 200


def test_con_otros_datos_lista_las_tablas_que_cambiaron(app, titular, caso):
    a = _emitir(titular, caso["id"], "movilidad", ejemplo("movilidad.solicitud.json"))
    _datos_nuevos(app)
    b = _emitir(titular, caso["id"], "movilidad", ejemplo("movilidad.solicitud.json"))

    cuerpo = _comparar(titular, caso["id"], a["id"], b["id"]).json()

    assert cuerpo["datos"]["igual"] is False and cuerpo["datos"]["conocidas"] is True
    assert [t["archivo"] for t in cuerpo["datos"]["tablas"]] == ["montos_mensuales.csv"]
    assert cuerpo["respuesta"]["igual"] is True
    assert errores_contra("DiferenciasConstancias", cuerpo) == []


def test_sin_el_manifiesto_registrado_no_se_sabe_que_tablas_cambiaron(app, titular, caso):
    a = _emitir(titular, caso["id"], "movilidad", ejemplo("movilidad.solicitud.json"))
    with app.state.servicios.almacen.transaccion() as con:
        con.execute("DELETE FROM manifiestos_datos")  # como una constancia anterior a T-62
    _datos_nuevos(app)
    b = _emitir(titular, caso["id"], "movilidad", ejemplo("movilidad.solicitud.json"))

    datos = _comparar(titular, caso["id"], a["id"], b["id"]).json()["datos"]

    assert datos == {"igual": False, "conocidas": False, "tablas": []}


def test_el_manifiesto_se_registra_una_vez_por_huella(app, titular, caso):
    _emitir(titular, caso["id"], "movilidad", ejemplo("movilidad.solicitud.json"))
    _emitir(titular, caso["id"], "movilidad", ejemplo("movilidad.solicitud.json"))

    with app.state.servicios.almacen.transaccion() as con:
        filas = con.execute("SELECT huella FROM manifiestos_datos").fetchall()
    assert [f["huella"] for f in filas] == [f"sha256:{app.state.manifiesto.huella}"]


# --- Ejemplos del contrato ----------------------------------------------------------------------


def test_los_ejemplos_de_reproduccion_y_diferencias_son_coherentes():
    sellador = Sellador(CLAVE_DE_EJEMPLO)
    constancia = ejemplo("constancia.json")
    reproduccion = ejemplo("reproduccion.json")
    diferencias = ejemplo("diferencias-constancias.json")

    assert errores_contra("ReproduccionConstancia", reproduccion) == []
    assert errores_contra("DiferenciasConstancias", diferencias) == []
    assert reproduccion["constancia"] == {k: constancia[k] for k in reproduccion["constancia"]}
    assert reproduccion["resultado"] == constancia["resultado"]
    assert reproduccion["actual"]["huella_respuesta"] == constancia["huella_respuesta"]
    for lado, hasta in (("a", "2024-06"), ("b", "2023-12")):
        datos = diferencias[lado]
        assert sellador.codigo(datos["id"]) == datos["codigo_verificacion"]
        assert datos["huella_solicitud"] == huella(canonico(_galleta_hasta(hasta)))
    assert diferencias["a"]["huella_respuesta"] == huella(
        canonico(ejemplo("liquidacion-galleta.resultado.json"))
    )
