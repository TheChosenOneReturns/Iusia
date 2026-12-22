"""Haber mínimo garantizado (Ley 24.241 art. 125) en la movilidad y la liquidación (criterio #105).

Es una comprobación de cada mes, fuera de la cadena: la movilidad sigue sobre el haber y el mes
informa el mínimo y el haber garantizado, el mayor de los dos.
"""

from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from api.main import app


@pytest.fixture(scope="module")
def cliente():
    with TestClient(app) as c:
        yield c


def movilidad(cliente, **campos):
    solicitud = {"haber": "300.00", "periodo_base": "2004-01", "periodo_hasta": "2008-12"} | campos
    respuesta = cliente.post("/v1/movilidad", json=solicitud)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def test_sin_el_campo_la_movilidad_no_cambia(cliente):
    resultado = movilidad(cliente)

    assert "meses_con_minimo" not in resultado
    assert all("haber_minimo" not in m and "haber_garantizado" not in m for m in resultado["meses"])


def test_la_cadena_sigue_sobre_el_haber_y_el_mes_informa_el_garantizado(cliente):
    sin = movilidad(cliente)
    con = movilidad(cliente, minimo_garantizado=True)

    # La cadena es la misma: el mínimo no se arrastra.
    assert [m["haber"] for m in con["meses"]] == [m["haber"] for m in sin["meses"]]
    assert con["haber_final"] == sin["haber_final"]
    for mes in con["meses"]:
        haber, minimo = Decimal(mes["haber"]), Decimal(mes["haber_minimo"])
        assert Decimal(mes["haber_garantizado"]) == max(haber, minimo)
    debajo = [m for m in con["meses"] if Decimal(m["haber"]) < Decimal(m["haber_minimo"])]
    assert con["meses_con_minimo"] == len(debajo) > 0


def test_el_mes_que_queda_debajo_paga_el_minimo(cliente):
    """Julio 2005: $ 330,00 (con el suplemento de 2004) contra un mínimo de $ 350,00."""
    resultado = movilidad(cliente, minimo_garantizado=True)
    julio = next(m for m in resultado["meses"] if m["periodo"] == "2005-07")

    assert (julio["haber"], julio["haber_minimo"], julio["haber_garantizado"]) == (
        "330.00",
        "350.00",
        "350.00",
    )


def test_el_suplemento_del_125_bis_mira_el_haber_garantizado(cliente):
    """Noviembre 2026: con $ 200.000 el suplemento sería $ 127.016,00; con el mínimo de
    $ 444.158,46 el haber garantizado ya supera el 82 % del SMVM ($ 327.016,00)."""
    comun = {"haber": "200000.00", "periodo_base": "2026-10", "periodo_hasta": "2026-11"}
    sin = movilidad(cliente, **comun, treinta_anios_efectivos=True)
    con = movilidad(cliente, **comun, treinta_anios_efectivos=True, minimo_garantizado=True)

    assert Decimal(sin["meses"][0]["suplemento_smvm"]) > 0
    assert con["meses"][0]["haber_garantizado"] == con["meses"][0]["haber_minimo"]
    assert con["meses"][0]["suplemento_smvm"] == "0.00"


def liquidacion(cliente, **campos):
    solicitud = {
        "periodo_alta": "2026-09",
        "fecha_reclamo": "2026-08-15",
        "fecha_liquidacion": "2026-11-30",
        "haber_inicial_judicial": "300000.00",
        "cobrado": [{"periodo": "2026-09", "monto": "200000.00"}],
        "incluir_aguinaldo": True,
        "tope_declarado_inconstitucional": False,
    } | campos
    respuesta = cliente.post("/v1/liquidacion", json=solicitud)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def test_la_liquidacion_no_baja_del_minimo_del_mes(cliente):
    """Septiembre 2026: la sentencia da $ 300.000 y el mínimo es mayor; con el mínimo garantizado,
    el haber de la sentencia es el mínimo y la diferencia crece."""
    sin = liquidacion(cliente)
    con = liquidacion(cliente, minimo_garantizado=True)
    mes_sin, mes_con = sin["meses"][0], con["meses"][0]

    assert "haber_minimo" not in mes_sin
    assert mes_sin["haber_reajustado"] == "300000.00"
    assert mes_con["haber_reajustado"] == mes_con["haber_minimo"]
    assert Decimal(mes_con["haber_minimo"]) > Decimal("300000.00")
    assert Decimal(mes_con["diferencia"]) > Decimal(mes_sin["diferencia"])
    paso = next(p for p in con["trazabilidad"] if p["paso"] == "Haber mínimo garantizado")
    assert paso["valor"] == "1 de 1 meses"
    assert paso["norma"] == "Ley 24.241 art. 125"
    assert not any(p["paso"] == "Haber mínimo garantizado" for p in sin["trazabilidad"])


def test_la_liquidacion_sobre_el_minimo_no_cambia(cliente):
    sin = liquidacion(cliente, haber_inicial_judicial="1100000.00")
    con = liquidacion(cliente, haber_inicial_judicial="1100000.00", minimo_garantizado=True)

    assert con["meses"][0]["haber_reajustado"] == sin["meses"][0]["haber_reajustado"]
    assert con["totales"] == sin["totales"]
    paso = next(p for p in con["trazabilidad"] if p["paso"] == "Haber mínimo garantizado")
    assert paso["valor"] == "0 de 1 meses"


def test_el_ejemplo_dorado_cumple_el_contrato_y_sale_exacto(cliente):
    from tests.contrato import ejemplo, errores_contra

    solicitud = ejemplo("movilidad-minimo-garantizado.solicitud.json")
    esperado = ejemplo("movilidad-minimo-garantizado.resultado.json")

    assert errores_contra("MovilidadSolicitud", solicitud) == []
    assert errores_contra("MovilidadResultado", esperado) == []
    respuesta = cliente.post("/v1/movilidad", json=solicitud)
    assert respuesta.status_code == 200
    assert respuesta.json() == esperado
    assert esperado["meses_con_minimo"] == 42
