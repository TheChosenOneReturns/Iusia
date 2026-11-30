"""Tests de contrato: la API real contra contracts/openapi.yaml y contracts/ejemplos/."""

import pytest

from tests.contrato import contrato, ejemplo, errores_contra

METODOS = {"get", "post", "put", "patch", "delete"}


def _operaciones(documento: dict) -> set[tuple[str, str, str]]:
    return {
        (path, metodo, operacion.get("operationId"))
        for path, operaciones in documento["paths"].items()
        for metodo, operacion in operaciones.items()
        if metodo in METODOS
    }


def test_cada_operacion_del_contrato_esta_implementada(app):
    # El OpenAPI que genera FastAPI lista todas las rutas, incluidas las de routers anidados.
    implementadas = _operaciones(app.openapi())

    assert _operaciones(contrato()) - implementadas == set()


# --- Montos -----------------------------------------------------------------------------------


def test_montos_de_noviembre_2026_coinciden_con_el_ejemplo(cliente):
    respuesta = cliente.get("/v1/montos/2026-11")

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("montos-2026-11.json")
    assert errores_contra("Montos", respuesta.json()) == []


def test_montos_de_julio_2024_ya_tienen_movilidad(cliente):
    cuerpo = cliente.get("/v1/montos/2024-07").json()

    assert cuerpo["movilidad"] == "4.18"
    assert cuerpo["ipc_referencia"] == "2024-05"
    assert errores_contra("Montos", cuerpo) == []


def test_montos_de_un_periodo_sin_datos(cliente):
    respuesta = cliente.get("/v1/montos/2030-01")

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"
    assert errores_contra("Error", respuesta.json()) == []


def test_montos_con_periodo_invalido(cliente):
    respuesta = cliente.get("/v1/montos/2026-13")

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"


# --- Haber inicial ----------------------------------------------------------------------------


def test_haber_inicial_del_ejemplo_dorado(cliente):
    respuesta = cliente.post("/v1/haber-inicial", json=ejemplo("haber-inicial.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("haber-inicial.resultado.json")
    assert errores_contra("HaberInicialResultado", respuesta.json()) == []


def test_haber_inicial_con_historia_laboral_avisa_que_faltan_coeficientes(cliente):
    solicitud = ejemplo("haber-inicial.solicitud.json")
    del solicitud["promedio_actualizado"]
    solicitud["remuneraciones"] = [{"periodo": "2026-10", "monto": "1500000.00"}]

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"
    assert "coeficientes" in respuesta.json()["mensaje"]


def test_haber_inicial_rechaza_campos_que_no_estan_en_el_contrato(cliente):
    solicitud = ejemplo("haber-inicial.solicitud.json") | {"campo_extra": 1}

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    assert errores_contra("Error", respuesta.json()) == []


def test_haber_inicial_sin_montos_del_periodo_de_alta(cliente):
    solicitud = ejemplo("haber-inicial.solicitud.json") | {"periodo_alta": "2030-01"}

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"


def test_haber_inicial_con_servicio_incoherente(cliente):
    solicitud = ejemplo("haber-inicial.solicitud.json")
    solicitud["servicios"] = [{"desde": "2000-01-02", "hasta": "2000-01-01", "tipo": "dependencia"}]

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"


# --- Movilidad --------------------------------------------------------------------------------


def test_movilidad_del_ejemplo_dorado(cliente):
    respuesta = cliente.post("/v1/movilidad", json=ejemplo("movilidad.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("movilidad.resultado.json")
    assert errores_contra("MovilidadResultado", respuesta.json()) == []


def test_movilidad_reproduce_el_haber_minimo_oficial_de_2026(cliente):
    """El mínimo de diciembre 2025, reajustado 11 meses, da el mínimo oficial de noviembre 2026."""
    solicitud = {"haber": "340879.59", "periodo_base": "2025-12", "periodo_hasta": "2026-11"}

    cuerpo = cliente.post("/v1/movilidad", json=solicitud).json()

    assert cuerpo["haber_final"] == "444158.46"
    assert [m["periodo"] for m in cuerpo["meses"]][0] == "2026-01"
    assert len(cuerpo["meses"]) == 11


@pytest.mark.parametrize(("haber", "base"), [("770.66", "2009-03"), ("7660.42", "2018-03")])
def test_movilidad_historica_cumple_el_contrato(cliente, haber, base):
    solicitud = {"haber": haber, "periodo_base": base, "periodo_hasta": "2026-11"}

    respuesta = cliente.post("/v1/movilidad", json=solicitud)

    assert respuesta.status_code == 200
    assert respuesta.json()["haber_final"] == "444158.46"
    assert errores_contra("MovilidadResultado", respuesta.json()) == []


def test_tramo_de_sentencia_ley_27426_como_en_galleta(cliente):
    solicitud = {
        "haber": "50000.00",
        "periodo_base": "2020-12",
        "periodo_hasta": "2024-07",
        "tramos_sentencia": [{"desde": "2021-01", "hasta": "2024-06", "formula": "ley_27426"}],
    }

    respuesta = cliente.post("/v1/movilidad", json=solicitud)

    assert respuesta.status_code == 200
    assert errores_contra("MovilidadResultado", respuesta.json()) == []
    assert respuesta.json()["meses"][2]["formula"] == "ley_27426"


@pytest.mark.parametrize(
    ("base", "hasta", "estado"),
    [("2026-11", "2026-10", 422), ("2008-06", "2009-03", 404), ("2026-10", "2027-03", 404)],
)
def test_movilidad_fuera_de_rango(cliente, base, hasta, estado):
    solicitud = {"haber": "1000000.00", "periodo_base": base, "periodo_hasta": hasta}

    respuesta = cliente.post("/v1/movilidad", json=solicitud)

    assert respuesta.status_code == estado
    assert errores_contra("Error", respuesta.json()) == []


# --- Endpoints pendientes de datos ------------------------------------------------------------


def test_liquidacion_valida_la_solicitud_y_avisa_que_falta_implementar(cliente):
    respuesta = cliente.post("/v1/liquidacion", json=ejemplo("liquidacion.solicitud.json"))

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"
    assert errores_contra("Error", respuesta.json()) == []


def test_liquidacion_invalida(cliente):
    respuesta = cliente.post("/v1/liquidacion", json={"periodo_alta": "2026-09"})

    assert respuesta.status_code == 422


def test_indice_ipc_con_rango(cliente):
    respuesta = cliente.get("/v1/indices/ipc", params={"desde": "2026-08", "hasta": "2026-09"})

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("SerieDeIndice", cuerpo) == []
    assert [p["periodo"] for p in cuerpo["puntos"]] == ["2026-08", "2026-09"]
    assert cuerpo["puntos"][1]["variacion_mensual"] == "1.93"  # movilidad de noviembre 2026


def test_indice_ripte_toma_septiembre_2026_de_la_sss(cliente):
    cuerpo = cliente.get("/v1/indices/ripte", params={"desde": "2026-09"}).json()

    assert cuerpo["puntos"] == [
        {"periodo": "2026-09", "valor": "2022244.09", "variacion_mensual": "2.00"}
    ]


def test_indice_sin_datos_en_el_rango_o_no_cargado(cliente):
    assert cliente.get("/v1/indices/ipc", params={"desde": "2030-01"}).status_code == 404
    assert cliente.get("/v1/indices/tasa_pasiva_bcra").status_code == 404


def test_indice_con_rango_invertido(cliente):
    respuesta = cliente.get("/v1/indices/ipc", params={"desde": "2026-09", "hasta": "2026-01"})

    assert respuesta.status_code == 422


def test_indice_inexistente(cliente):
    assert cliente.get("/v1/indices/dolar").status_code == 422
