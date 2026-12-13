"""Insumos de cada paso (B-12): cada valor de tabla se encuentra en su CSV, fila y columna."""

import csv
import json
from datetime import date
from decimal import Decimal
from functools import cache
from pathlib import Path

import pytest

from tablas import cargar_montos
from tablas.montos_historicos import (
    cargar_bases_anteriores,
    cargar_montos_anteriores,
    cargar_montos_historicos,
    insumo_de_montos,
    montos_del_mes,
)
from tablas.tasa_pasiva import cargar_tasa_pasiva
from tests.contrato import RAIZ_CONTRATOS, ejemplo, errores_contra

DATOS = Path(__file__).resolve().parents[1] / "data"
EJEMPLOS = RAIZ_CONTRATOS / "ejemplos"


@cache
def _filas(tabla: str) -> dict[str, dict[str, str]]:
    """Filas del CSV por el valor de su primera columna."""
    with open(DATOS / tabla, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        primera = lector.fieldnames[0]
        return {fila[primera]: fila for fila in lector}


def _insumos(valor: object):
    if isinstance(valor, dict):
        yield from valor.get("insumos", [])
        for clave, hijo in valor.items():
            if clave != "insumos":
                yield from _insumos(hijo)
    elif isinstance(valor, list):
        for hijo in valor:
            yield from _insumos(hijo)


def _valor(ruta: Path) -> dict:
    return json.loads(ruta.read_text(encoding="utf-8"))["value"]


DORADOS = sorted(EJEMPLOS.glob("*.resultado.json"))


@pytest.mark.parametrize("ruta", DORADOS, ids=lambda r: r.name)
def test_cada_insumo_de_los_dorados_esta_en_su_tabla(ruta):
    for insumo in _insumos(_valor(ruta)):
        assert errores_contra("Insumo", insumo) == []
        fila = _filas(insumo["tabla"])[insumo["clave"]]
        assert Decimal(fila[insumo["campo"]]) == Decimal(insumo["valor"]), insumo


def test_los_dorados_tienen_insumos_en_cada_familia_de_calculo():
    con_insumos = {r.name for r in DORADOS if any(True for _ in _insumos(_valor(r)))}

    for nombre in (
        "haber-inicial.resultado.json",
        "haber-inicial-detalle.resultado.json",
        "retiro-invalidez.resultado.json",
        "pension.resultado.json",
        "liquidacion-pagos.resultado.json",
        "intereses.resultado.json",
        "actualizacion.resultado.json",
        "moratoria.resultado.json",
        "fechas-de-cese.resultado.json",
        "comparativo.resultado.json",
    ):
        assert nombre in con_insumos


def test_el_caso_dorado_cita_la_pbu_y_los_topes_de_noviembre():
    resultado = ejemplo("haber-inicial.resultado.json")
    pasos = {p["paso"]: p for p in resultado["trazabilidad"]}

    assert pasos["Prestación Básica Universal (PBU)"]["insumos"] == [
        {
            "concepto": "PBU",
            "valor": "203182.22",
            "unidad": "pesos",
            "tabla": "montos_mensuales.csv",
            "clave": "2026-11",
            "campo": "pbu",
            "norma": "Res. ANSES 304/2026",
            "fuente_url": "https://www.argentina.gob.ar/normativa/nacional/norma-431696/texto",
            "publicado": "2026-10-28",
        }
    ]
    assert [i["concepto"] for i in pasos["Haber inicial"]["insumos"]] == [
        "Haber mínimo",
        "Haber máximo",
    ]
    # En modo simulación no hay índice: el promedio lo informó el usuario.
    assert "insumos" not in pasos["Promedio de remuneraciones actualizado"]


def test_el_promedio_cita_el_indice_que_toma_el_cese():
    resultado = ejemplo("haber-inicial-detalle.resultado.json")
    paso = next(p for p in resultado["trazabilidad"] if p["paso"].startswith("Promedio"))

    (indice,) = paso["insumos"]
    assert (indice["tabla"], indice["campo"]) == ("indice_remuneraciones.csv", "indice")
    assert indice["concepto"] == "Índice del mes siguiente al cese"


def test_los_montos_anteriores_a_2009_citan_la_fila_que_los_fijo():
    montos = montos_del_mes(
        "2005-01",
        cargar_montos(),
        cargar_montos_historicos(),
        cargar_montos_anteriores(cargar_bases_anteriores()),
    )

    pbu = insumo_de_montos(montos, "pbu")
    base = insumo_de_montos(montos, "base_imponible_maxima")

    assert (pbu.tabla, pbu.clave, pbu.valor) == (
        "montos_1995_2009.csv",
        "1997-04",
        Decimal("200.00"),
    )
    assert base.tabla == "bases_imponibles_1994_2009.csv"
    assert _filas(base.tabla)[base.clave]["base_imponible_maxima"] == format(base.valor, "f")


def test_la_tasa_pasiva_cita_el_acumulado_del_dia():
    tasa = cargar_tasa_pasiva()

    insumo = tasa.insumo(date(2026, 11, 30), "Tasa pasiva acumulada a la liquidación")

    assert insumo.a_contrato()["clave"] == "2026-11-30"
    assert _filas("tasa_pasiva_bcra.csv")["2026-11-30"]["valor"] == format(insumo.valor, "f")
    assert tasa.serie_mensual().insumo("2026-11", "x") is None  # serie derivada: sin insumo


def test_un_cese_anterior_a_2009_con_isbic_no_cita_indice_oficial(cliente):
    solicitud = ejemplo("haber-inicial-detalle.solicitud.json")
    solicitud |= {"criterio_actualizacion": "judicial_isbic", "fecha_cese": "2008-10-31"}
    solicitud |= {"periodo_alta": "2008-11"}
    solicitud["remuneraciones"] = [
        {"periodo": f"2008-{m:02d}", "monto": "1000.00", "tipo": "dependencia"}
        for m in range(1, 11)
    ]
    solicitud["servicios"] = [
        {"desde": "1975-01-01", "hasta": "2008-10-31", "tipo": "dependencia", "con_aportes": True}
    ]
    solicitud.pop("detalle_promedio", None)

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 200, respuesta.text
    paso = next(p for p in respuesta.json()["trazabilidad"] if p["paso"].startswith("Promedio"))
    assert "insumos" not in paso
