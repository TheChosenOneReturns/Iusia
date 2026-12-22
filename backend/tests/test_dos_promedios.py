"""La simulación con un promedio en dependencia y otro como autónomo (T-218, B14).

La medida es la carga mes por mes: con los dos promedios que salen de ella, el mismo haber.
"""

import random
from copy import deepcopy
from decimal import Decimal as D

import pytest

from motor.haber_inicial import AVISO_SIMULACION, AVISO_SIMULACION_DOS, AVISO_SIMULACION_SIMULTANEA
from tests.contrato import ejemplo, errores_contra
from tests.test_servicios_simultaneos import (
    DEPENDENCIA,
    autonomo,
    caso,
    dependencia,
    haber,
    meses,
    paso,
)

DOS = "haber-inicial-dos-promedios"
RENTAS = "Promedio de rentas de referencia (autónomos)"
AUTONOMO = ("autonomo", "2016-11-01", "2026-10-31")


def _simulado(cuerpo: dict, dependencia: str, autonomo: str | None) -> dict:
    """El mismo caso con los promedios en lugar de las remuneraciones."""
    sin_meses = {k: v for k, v in cuerpo.items() if k not in ("remuneraciones", "detalle_promedio")}
    segundo = {} if autonomo is None else {"promedio_autonomo": autonomo}
    return sin_meses | {"promedio_actualizado": dependencia} | segundo


def _promedios(resultado: dict) -> tuple[str, str]:
    """Los dos promedios de un caso cargado mes por mes, como los da la respuesta."""
    return resultado["promedio_actualizado"], paso(resultado, RENTAS)["valor"]


def test_el_ejemplo_dorado_sale_exacto(cliente):
    solicitud = ejemplo(f"{DOS}.solicitud.json")
    assert errores_contra("HaberInicialSolicitud", solicitud) == []

    assert haber(cliente, solicitud) == ejemplo(f"{DOS}.resultado.json")


def test_el_ejemplo_da_el_haber_de_la_carga_mes_por_mes(cliente):
    mensual = ejemplo("haber-inicial-simultaneos.resultado.json")
    simulado = ejemplo(f"{DOS}.resultado.json")

    assert _promedios(simulado) == _promedios(mensual)
    for campo in ("haber_inicial", "componentes", "anios_computados", "tasa_sustitucion"):
        assert simulado[campo] == mensual[campo]


@pytest.mark.parametrize("semilla", range(20))
def test_casos_al_azar_dan_lo_mismo_que_mes_por_mes(cliente, semilla):
    """Con PC y PAP de las dos clases, meses simultáneos y más de 35 años antes de 1994."""
    azar = random.Random(semilla)
    inicio_dep, inicio_aut = azar.randint(1948, 1985), azar.randint(1948, 2018)
    fin_aut = azar.randint(max(inicio_aut + 2, 1996), 2026)
    fin = f"{fin_aut}-{azar.randint(1, 10):02d}"
    servicios = (
        ("dependencia", f"{inicio_dep}-01-01", f"{azar.randint(1986, 1993)}-06-30"),
        ("dependencia", f"{azar.randint(2000, 2015)}-03-01", "2026-10-31"),
        ("autonomo", f"{inicio_aut}-02-01", f"{fin}-28"),
    )
    pagos = dependencia(azar.randint(300, 4500) * 1000, "2017-03") + autonomo(
        azar.randint(200, 4000) * 1000, f"{inicio_aut}-02", fin
    )
    cuerpo = caso(pagos, *servicios, afiliado={"sexo": "varon", "fecha_nacimiento": "1930-03-10"})
    mensual = haber(cliente, cuerpo)

    simulado = haber(cliente, _simulado(cuerpo, *_promedios(mensual)))

    assert simulado["anios_computados"] == mensual["anios_computados"]
    # Los promedios de la respuesta van al centavo: la PC y la PAP pueden cambiar uno cada una.
    for parte in ("pc", "pap"):
        diferencia = D(simulado["componentes"][parte]) - D(mensual["componentes"][parte])
        assert abs(diferencia) <= D("0.01")
    assert abs(D(simulado["haber_inicial"]) - D(mensual["haber_inicial"])) <= D("0.02")


def test_cada_promedio_va_con_los_anios_de_su_clase(cliente):
    cuerpo = caso(
        [], ("autonomo", "1984-07-01", "1994-06-30"), ("dependencia", "2006-11-01", "2026-10-31")
    )

    resultado = haber(cliente, _simulado(cuerpo, "2000000.00", "1000000.00"))

    # 10 años como autónomo antes de 07/1994 y 20 en dependencia después.
    assert resultado["componentes"]["pc"] == "150000.00"
    assert resultado["componentes"]["pap"] == "600000.00"
    assert paso(resultado, "Prestación Compensatoria")["norma"] == "Ley 24.241 art. 24 inc. b)"
    assert AVISO_SIMULACION_DOS in resultado["advertencias"]
    assert AVISO_SIMULACION not in resultado["advertencias"]
    # Sin meses simultáneos no hay excedente que recordar.
    assert AVISO_SIMULACION_SIMULTANEA not in resultado["advertencias"]


def test_avisa_del_excedente_solo_si_hay_meses_simultaneos(cliente):
    resultado = haber(cliente, _simulado(caso([], DEPENDENCIA, AUTONOMO), "2000000.00", "9.00"))

    assert AVISO_SIMULACION_SIMULTANEA in resultado["advertencias"]


def test_con_un_solo_promedio_nada_cambia(cliente):
    """Un importe para las dos clases es lo mismo que repetirlo, y conserva su paso y su aviso."""
    cuerpo = caso([], DEPENDENCIA, AUTONOMO)
    uno = haber(cliente, _simulado(cuerpo, "2000000.00", None))
    repetido = haber(cliente, _simulado(cuerpo, "2000000.00", "2000000.00"))

    assert uno["haber_inicial"] == repetido["haber_inicial"]
    assert AVISO_SIMULACION in uno["advertencias"]
    assert not any(p["paso"] == RENTAS for p in uno["trazabilidad"])


@pytest.mark.parametrize(
    ("servicio", "sobra"),
    [
        # La Unidad de Pago cuenta para los 30 años, no para la PC ni la PAP.
        ({"tipo": "autonomo", "moratoria": True, "regimen_moratoria": "ley_27705"}, "autónomo"),
        # ANSES paga sus meses: los de la caja profesional no entran en su haber.
        ({"tipo": "autonomo", "caja": "profesional", "caja_nombre": "Caja ficticia"}, "autónomo"),
    ],
)
def test_un_promedio_que_no_entra_en_la_cuenta_se_avisa(cliente, servicio, sobra):
    cuerpo = caso([], ("dependencia", "1999-11-01", "2026-10-31"))
    cuerpo["servicios"].append({"desde": "1996-01-01", "hasta": "1999-10-31"} | servicio)

    con_dos = haber(cliente, _simulado(cuerpo, "2000000.00", "1000000.00"))
    con_uno = haber(cliente, _simulado(cuerpo, "2000000.00", None))

    assert con_dos["haber_inicial"] == con_uno["haber_inicial"]
    avisos = [a for a in con_dos["advertencias"] if "no se usó" in a]
    assert len(avisos) == 1 and f"como {sobra}" in avisos[0]
    assert not any(p["paso"] == RENTAS for p in con_dos["trazabilidad"])


def test_el_encuadre_lleva_los_dos_promedios_a_cada_via(cliente):
    datos = _simulado(caso([], DEPENDENCIA, AUTONOMO), "2000000.00", "500000.00")
    solicitud = {k: v for k, v in datos.items() if k != "prestacion"}
    assert errores_contra("EncuadreSolicitud", solicitud) == []

    respuesta = cliente.post("/v1/encuadre", json=solicitud)

    assert respuesta.status_code == 200, respuesta.text
    general = next(v for v in respuesta.json()["vias"] if "solicitud" in v)
    assert general["solicitud"]["promedio_autonomo"] == "500000.00"
    assert general["haber"] == haber(cliente, datos)["haber_inicial"]


def test_la_conciliacion_compara_cada_promedio(cliente):
    solicitud = ejemplo(f"{DOS}.solicitud.json")
    resultado = ejemplo(f"{DOS}.resultado.json")
    dep, aut = _promedios(resultado)
    detalle = {
        "haber_inicial": resultado["haber_inicial"],
        **resultado["componentes"],
        "anios_pc": 4,
        "anios_pap": 32,
        "promedio_dependencia": dep,
        "promedio_autonomo": aut,
    }

    def conciliar(caso):
        cuerpo = {"haber_inicial": caso, "detalle_beneficio": detalle}
        return cliente.post("/v1/conciliacion", json=cuerpo).json()

    assert conciliar(solicitud)["estado"] == "coincide"

    # Con un solo promedio para las dos clases, la diferencia aparece y no se puede explicar bien.
    uno = conciliar({k: v for k, v in solicitud.items() if k != "promedio_autonomo"})
    concepto = next(c for c in uno["conceptos"] if c["concepto"] == "promedio_autonomo")
    assert (concepto["informado"], concepto["calculado"]) == (aut, dep)
    assert uno["estado"] != "coincide"


def test_los_escenarios_parten_del_haber_con_los_dos_promedios(cliente):
    solicitud = ejemplo(f"{DOS}.solicitud.json")

    respuesta = cliente.post("/v1/comparativo", json={"haber_inicial": solicitud})

    assert respuesta.status_code == 200, respuesta.text
    primero = respuesta.json()["escenarios"][0]
    assert primero["haber_inicial"] == ejemplo(f"{DOS}.resultado.json")["haber_inicial"]


def test_no_cambia_la_solicitud_que_recibe(cliente):
    solicitud = ejemplo(f"{DOS}.solicitud.json")
    copia = deepcopy(solicitud)

    haber(cliente, solicitud)

    assert solicitud == copia
    assert len(meses("2024-11", "2026-10")) == 24
