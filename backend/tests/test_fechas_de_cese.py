"""Fecha óptima de cese (T-97): el contrato y su ejemplo dorado.

Hasta T-98 (#284) la operación responde 404; estos tests validan el ejemplo contra el esquema y
rehacen sus cuentas con los endpoints que ya existen (`/v1/haber-inicial` y `/v1/movilidad`).
"""

import copy
from datetime import date, timedelta

from tests.contrato import ejemplo, errores_contra

RUTA = "/v1/haber-inicial/fechas-de-cese"


def _solicitud() -> dict:
    return copy.deepcopy(ejemplo("fechas-de-cese.solicitud.json"))


def _resultado() -> dict:
    return ejemplo("fechas-de-cese.resultado.json")


def _fila(fecha: str) -> dict:
    return next(f for f in _resultado()["fechas"] if f["fecha_cese"] == fecha)


def test_los_ejemplos_cumplen_el_contrato():
    assert errores_contra("FechasDeCeseSolicitud", _solicitud()) == []
    assert errores_contra("FechasDeCeseResultado", _resultado()) == []


def test_el_ejemplo_compara_el_ultimo_dia_de_cada_mes_y_la_fecha_cargada():
    fechas = [f["fecha_cese"] for f in _resultado()["fechas"]]

    assert fechas == [
        "2026-05-31",
        "2026-06-30",
        "2026-07-31",
        "2026-08-31",
        "2026-09-30",
        "2026-10-31",
        "2026-11-27",
        "2026-11-30",
    ]
    assert [f["fecha_cese"] for f in _resultado()["fechas"] if f["cargada"]] == ["2026-11-27"]


def test_cada_fecha_toma_el_indice_del_dia_siguiente_y_el_alta_de_ese_mes():
    for fila in _resultado()["fechas"]:
        siguiente = date.fromisoformat(fila["fecha_cese"]) + timedelta(days=1)
        assert fila["indice"]["periodo"] == f"{siguiente:%Y-%m}"
        assert fila["periodo_alta"] == fila["indice"]["periodo"]


def test_la_mejor_es_la_que_mas_paga_entre_las_que_cumplen():
    resultado = _resultado()
    con_derecho = [f for f in resultado["fechas"] if f["cumple_requisitos"]]
    mayor = max(con_derecho, key=lambda f: float(f["haber_comparable"]))
    cargada = next(f for f in resultado["fechas"] if f["cargada"])

    assert resultado["mejor"] == mayor["fecha_cese"] == "2026-08-31"
    assert [f["fecha_cese"] for f in resultado["fechas"] if f["mejor"]] == ["2026-08-31"]
    assert resultado["primera_con_derecho"] == con_derecho[0]["fecha_cese"] == "2026-06-30"
    for fila in resultado["fechas"]:
        diferencia = float(fila["haber_comparable"]) - float(cargada["haber_comparable"])
        assert fila["diferencia"] == f"{diferencia:.2f}"


def test_la_fecha_cargada_es_el_haber_de_siempre(cliente):
    haber = cliente.post("/v1/haber-inicial", json=_solicitud()["haber_inicial"]).json()
    fila = _fila("2026-11-27")

    assert fila["haber_inicial"] == haber["haber_inicial"]
    assert fila["promedio_actualizado"] == haber["promedio_actualizado"]
    assert fila["requisitos"] == haber["requisitos"]


def test_cada_fecha_es_el_haber_con_ese_cese(cliente):
    otra = _solicitud()["haber_inicial"] | {"fecha_cese": "2026-08-31", "periodo_alta": "2026-09"}
    otra["servicios"] = [otra["servicios"][0] | {"hasta": "2026-08-31"}]
    haber = cliente.post("/v1/haber-inicial", json=otra).json()
    fila = _fila("2026-08-31")

    assert fila["haber_inicial"] == haber["haber_inicial"]
    assert fila["trazabilidad"][:-1] == haber["trazabilidad"]


def test_el_haber_comparable_es_la_movilidad_legal_al_mes_comparado(cliente):
    resultado = _resultado()
    assert resultado["periodo_comparacion"] == "2026-12"
    for fila in resultado["fechas"]:
        if fila["periodo_alta"] == "2026-12":
            assert fila["haber_comparable"] == fila["haber_inicial"]
            continue
        movilidad = cliente.post(
            "/v1/movilidad",
            json={
                "haber": fila["haber_inicial"],
                "periodo_base": fila["periodo_alta"],
                "periodo_hasta": "2026-12",
            },
        ).json()
        assert fila["haber_comparable"] == movilidad["haber_final"]
        assert fila["trazabilidad"][-1]["paso"] == "Haber llevado a 2026-12"


def test_hasta_t98_responde_404(cliente):
    respuesta = cliente.post(RUTA, json=_solicitud())

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"
