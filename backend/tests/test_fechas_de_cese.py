"""Fecha óptima de cese (T-97, T-98): el haber del mismo caso con otras fechas de cese.

El ejemplo dorado y sus cuentas, con `/v1/haber-inicial` y `/v1/movilidad`, más las reglas del
rango, la mejor fecha y los errores.
"""

import copy
from datetime import date

import pytest
from motor.actualizacion import FuenteOficial
from motor.fechas_de_cese import AVISO_RECORTE, MAX_MESES, ultimo_dia
from tablas import cargar_montos
from tablas.montos_historicos import cargar_montos_historicos
from tablas.remuneraciones import cargar_indice_remuneraciones

from tests.contrato import ejemplo, errores_contra

RUTA = "/v1/haber-inicial/fechas-de-cese"


def _solicitud(**cambios) -> dict:
    solicitud = copy.deepcopy(ejemplo("fechas-de-cese.solicitud.json"))
    for campo, valor in cambios.items():
        if valor is None:
            solicitud.pop(campo, None)
        else:
            solicitud[campo] = valor
    return solicitud


def _comparar(cliente, solicitud) -> dict:
    respuesta = cliente.post(RUTA, json=solicitud)
    assert respuesta.status_code == 200, respuesta.json()
    assert errores_contra("FechasDeCeseResultado", respuesta.json()) == []
    return respuesta.json()


def _fila(resultado: dict, fecha: str) -> dict:
    return next(f for f in resultado["fechas"] if f["fecha_cese"] == fecha)


def test_reproduce_el_ejemplo_dorado(cliente):
    assert _comparar(cliente, _solicitud()) == ejemplo("fechas-de-cese.resultado.json")


def test_la_fecha_cargada_da_el_haber_de_siempre(cliente):
    solicitud = _solicitud()
    haber = cliente.post("/v1/haber-inicial", json=solicitud["haber_inicial"]).json()

    fila = _fila(_comparar(cliente, solicitud), "2026-11-27")

    assert fila["cargada"]
    assert fila["haber_inicial"] == haber["haber_inicial"]
    assert fila["promedio_actualizado"] == haber["promedio_actualizado"]
    assert fila["periodo_alta"] == haber["periodo_alta"]
    assert fila["diferencia"] == "0.00"


def test_cada_fecha_es_el_haber_con_ese_cese_y_el_alta_que_le_sigue(cliente):
    solicitud = _solicitud()
    otra = solicitud["haber_inicial"] | {"fecha_cese": "2026-08-31", "periodo_alta": "2026-09"}
    otra["servicios"] = [otra["servicios"][0] | {"hasta": "2026-08-31"}]
    haber = cliente.post("/v1/haber-inicial", json=otra).json()

    fila = _fila(_comparar(cliente, solicitud), "2026-08-31")

    assert fila["haber_inicial"] == haber["haber_inicial"]
    assert fila["trazabilidad"][:-1] == haber["trazabilidad"]
    assert fila["indice"]["periodo"] == "2026-09"


def test_cada_haber_se_lleva_al_mes_comparado_con_la_movilidad_legal(cliente):
    resultado = _comparar(cliente, _solicitud())
    fila = _fila(resultado, "2026-08-31")
    movilidad = cliente.post(
        "/v1/movilidad",
        json={
            "haber": fila["haber_inicial"],
            "periodo_base": fila["periodo_alta"],
            "periodo_hasta": resultado["periodo_comparacion"],
        },
    ).json()

    assert resultado["periodo_comparacion"] == "2026-12"
    assert fila["haber_comparable"] == movilidad["haber_final"]
    assert fila["trazabilidad"][-1]["paso"] == "Haber llevado a 2026-12"
    # La fecha más tardía ya está en ese mes: no suma el paso.
    ultima = _fila(resultado, "2026-11-30")
    assert ultima["haber_comparable"] == ultima["haber_inicial"]
    assert not ultima["trazabilidad"][-1]["paso"].startswith("Haber llevado")


def test_la_mejor_es_la_que_mas_paga_entre_las_que_cumplen(cliente):
    resultado = _comparar(cliente, _solicitud())
    con_derecho = [f for f in resultado["fechas"] if f["cumple_requisitos"]]
    mayor = max(con_derecho, key=lambda f: float(f["haber_comparable"]))

    assert resultado["mejor"] == mayor["fecha_cese"] == "2026-08-31"
    assert [f["fecha_cese"] for f in resultado["fechas"] if f["mejor"]] == ["2026-08-31"]
    # Mayo no cumple la edad (64 años al cese) y no puede ser la mejor.
    mayo = _fila(resultado, "2026-05-31")
    assert not mayo["cumple_requisitos"] and not mayo["mejor"]
    assert resultado["primera_con_derecho"] == "2026-06-30"


def test_el_escalon_del_indice_explica_la_mejor(cliente):
    resultado = _comparar(cliente, _solicitud())

    assert _fila(resultado, "2026-08-31")["indice"]["variacion"] != "0.00"
    assert _fila(resultado, "2026-10-31")["indice"]["variacion"] == "0.00"
    assert "toma el índice de 2026-09, que subió" in resultado["explicacion"]


def test_a_igual_haber_gana_la_mas_temprana(cliente):
    # El 31/10 y el 27/11 toman el índice de noviembre con la misma ventana: pagan lo mismo.
    resultado = _comparar(cliente, _solicitud(desde="2026-10", hasta="2026-10"))

    assert [f["fecha_cese"] for f in resultado["fechas"]] == ["2026-10-31", "2026-11-27"]
    assert resultado["mejor"] == "2026-10-31"
    assert "paga lo mismo" in resultado["explicacion"]


def test_sin_rango_compara_los_12_meses_que_terminan_en_el_del_cese(cliente):
    resultado = _comparar(cliente, _solicitud(desde=None, hasta=None))
    fechas = [f["fecha_cese"] for f in resultado["fechas"]]

    assert fechas[0] == "2025-12-31"
    assert fechas[-2:] == ["2026-11-27", "2026-11-30"]
    assert len(fechas) == 13
    assert AVISO_RECORTE not in resultado["advertencias"]


def test_sin_rango_se_recorta_a_los_montos_cargados(cliente):
    # El 31/12/2026 tendría el alta en 2027-01, que todavía no tiene montos.
    solicitud = _solicitud(desde=None, hasta=None)
    solicitud["haber_inicial"] |= {"fecha_cese": "2026-12-15", "periodo_alta": "2026-12"}
    solicitud["haber_inicial"]["servicios"][0]["hasta"] = "2026-12-15"

    resultado = _comparar(cliente, solicitud)
    fechas = [f["fecha_cese"] for f in resultado["fechas"]]

    assert fechas[0] == "2026-01-31" and fechas[-1] == "2026-12-15"
    assert "2026-12-31" not in fechas
    assert AVISO_RECORTE in resultado["advertencias"]


def test_cada_fecha_conserva_la_distancia_entre_el_cese_y_el_alta(cliente):
    solicitud = _solicitud(desde="2026-08", hasta="2026-10")
    solicitud["haber_inicial"] |= {"fecha_cese": "2026-10-31", "periodo_alta": "2026-12"}

    resultado = _comparar(cliente, solicitud)

    assert [f["periodo_alta"] for f in resultado["fechas"]] == ["2026-10", "2026-11", "2026-12"]
    assert any("1 mes después" in a for a in resultado["advertencias"])


def test_los_servicios_se_cortan_en_cada_fecha(cliente):
    solicitud = _solicitud(desde="2025-11", hasta="2026-02")
    solicitud["haber_inicial"]["servicios"][0]["desde"] = "1991-02-01"

    resultado = _comparar(cliente, solicitud)

    # PC: 3 años y 5 meses hasta el 30/06/1994. PAP desde el 01/07/1994: 31 años y 5 meses al
    # 30/11/2025 (la fracción no pasa de seis meses) y 31 y 7 al 31/01/2026.
    assert _fila(resultado, "2025-11-30")["anios"] == 34
    assert _fila(resultado, "2026-01-31")["anios"] == 35


def test_sin_ninguna_fecha_con_derecho_no_hay_mejor(cliente):
    solicitud = _solicitud(desde="2026-09", hasta="2026-11")
    solicitud["haber_inicial"]["afiliado"]["fecha_nacimiento"] = "1963-01-10"

    resultado = _comparar(cliente, solicitud)

    assert "mejor" not in resultado and "primera_con_derecho" not in resultado
    assert not any(f["mejor"] for f in resultado["fechas"])
    assert resultado["explicacion"].startswith("Ninguna de las fechas")


def test_un_cese_sin_remuneraciones_en_la_ventana_nombra_la_fecha(cliente):
    solicitud = _solicitud(desde="2026-06", hasta="2026-11")
    remuneraciones = solicitud["haber_inicial"]["remuneraciones"]
    solicitud["haber_inicial"]["remuneraciones"] = [
        r for r in remuneraciones if r["periodo"] >= "2026-09"
    ]

    respuesta = cliente.post(RUTA, json=solicitud)

    assert respuesta.status_code == 422
    mensaje = respuesta.json()["mensaje"]
    assert mensaje.startswith("Con el cese el 30/06/2026: No hay remuneraciones")


@pytest.mark.parametrize(
    ("cambio", "campo"),
    [
        ({"hasta": "2026-12"}, "hasta"),
        ({"desde": "2026-11", "hasta": "2026-10"}, "desde"),
        ({"desde": "2023-11", "hasta": "2026-11"}, "desde"),
    ],
)
def test_rangos_invalidos_dan_422(cliente, cambio, campo):
    respuesta = cliente.post(RUTA, json=_solicitud(**cambio))

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"
    assert [d["campo"] for d in respuesta.json()["detalles"]] == [campo]


def test_el_rango_tiene_hasta_36_meses(cliente):
    assert MAX_MESES == 36
    solicitud = _solicitud(desde="2023-12", hasta="2026-11")

    assert cliente.post(RUTA, json=solicitud).status_code == 200


def test_un_rango_fuera_del_indice_da_404(cliente):
    solicitud = _solicitud(desde="2009-01", hasta="2009-04")
    solicitud["haber_inicial"] |= {"fecha_cese": "2009-04-30", "periodo_alta": "2009-05"}
    solicitud["haber_inicial"]["servicios"][0]["hasta"] = "2009-04-30"

    respuesta = cliente.post(RUTA, json=solicitud)

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"
    assert "31/01/2009" in respuesta.json()["mensaje"]


def test_el_modo_simulacion_da_422(cliente):
    solicitud = _solicitud()
    solicitud["haber_inicial"] |= {"promedio_actualizado": "1500000.00", "remuneraciones": []}

    respuesta = cliente.post(RUTA, json=solicitud)

    assert respuesta.status_code == 422
    assert respuesta.json()["detalles"][0]["campo"] == "haber_inicial.promedio_actualizado"


def test_con_rentas_de_autonomos_da_422(cliente):
    solicitud = _solicitud()
    solicitud["haber_inicial"]["remuneraciones"].append(
        {"periodo": "2010-01", "monto": "300000.00", "tipo": "autonomo"}
    )

    respuesta = cliente.post(RUTA, json=solicitud)

    assert respuesta.status_code == 422
    assert respuesta.json()["detalles"][0]["campo"] == "haber_inicial.remuneraciones"


def test_un_regimen_especial_da_422(cliente):
    haber = ejemplo("haber-inicial-docente.solicitud.json")

    respuesta = cliente.post(RUTA, json={"haber_inicial": haber})

    assert respuesta.status_code == 422
    assert respuesta.json()["detalles"][0]["campo"] == "haber_inicial.regimen"


def test_rechaza_campos_que_no_estan_en_el_contrato(cliente):
    respuesta = cliente.post(RUTA, json=_solicitud() | {"meses": 3})

    assert respuesta.status_code == 422


def test_ultimo_dia_de_cada_mes():
    assert ultimo_dia("2028-02") == date(2028, 2, 29)
    assert ultimo_dia("2026-02") == date(2026, 2, 28)
    assert ultimo_dia("2026-12") == date(2026, 12, 31)


def test_el_indice_cubre_ceses_hasta_el_anteultimo_dia_del_ultimo_mes():
    fuente = FuenteOficial(
        cargar_indice_remuneraciones(), cargar_montos_historicos(), cargar_montos()
    )

    assert fuente.ultimo_cese() == date(2027, 2, 27)
    periodo, _, variacion = fuente.indice_del_cese(date(2026, 8, 31))
    assert periodo == "2026-09" and f"{variacion:.2f}" == "7.90"
    assert fuente.indice_del_cese(date(2026, 8, 30))[0] == "2026-08"
