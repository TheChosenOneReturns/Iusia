import csv
from decimal import Decimal

import pytest

from tablas import SinDatos
from tablas.indices import CARPETA_DATOS, NOMBRE_SERIE, cargar_series


@pytest.fixture(scope="module")
def series():
    return cargar_series()


def test_ipc_nacional_con_base_diciembre_2016(series):
    ipc = series["ipc"]

    assert ipc.primer_periodo == "2016-12"
    assert ipc.valor("2016-12") == Decimal("100.0")
    assert ipc.ultimo_periodo >= "2026-09"


def test_ripte_completa_agosto_y_septiembre_2026_con_la_sss(series):
    ripte = series["ripte"]

    # datos.gob.ar repetía en agosto 2026 el valor de junio; se usa la publicación de la SSS.
    assert ripte.valor("2026-08") == Decimal("1982518.19")
    assert ripte.valor("2026-09") == Decimal("2022244.09")
    assert ripte.valor("2026-07") == Decimal("1946028.12")


def test_variacion_entre_meses(series):
    assert round(series["ipc"].variacion("2026-08", "2026-09") * 100, 2) == Decimal("1.93")


def test_periodo_fuera_de_la_serie(series):
    with pytest.raises(SinDatos):
        series["ipc"].valor("2016-11")


# --- Índice de salarios del INDEC (T-244) ------------------------------------------------------


def test_el_indice_de_salarios_actual_empieza_en_octubre_2016(series):
    salarios = series["salarios_indec"]

    assert salarios.primer_periodo == "2016-10"
    assert salarios.ultimo_periodo >= "2026-10"
    assert salarios.valor("2016-10") == 100
    assert salarios.valor("2026-10") == Decimal("10256.69")
    # Informe de prensa del INDEC de diciembre 2026: 1,6 % en el mes y 33,1 % en el año.
    assert round(salarios.variacion("2026-09", "2026-10") * 100, 1) == Decimal("1.6")
    assert round(salarios.variacion("2025-10", "2026-10") * 100, 1) == Decimal("33.1")


def test_el_indice_de_salarios_anterior_tiene_la_base_original(series):
    salarios = series["salarios_indec_2001"]

    assert (salarios.primer_periodo, salarios.ultimo_periodo) == ("2001-10", "2015-10")
    base = [salarios.valor(p) for p in ("2001-10", "2001-11", "2001-12")]
    assert sum(base) / 3 == 100
    assert salarios.valor("2012-04") == Decimal("576.72")  # el del empalme con la base 2012


def test_el_indice_de_salarios_anterior_es_el_de_badaro(series):
    """Los diciembres del INDEC que usa el tramo Badaro, y el 88,57 % que cita el fallo."""
    salarios = series["salarios_indec_2001"]
    with open(CARPETA_DATOS / "badaro.csv", encoding="utf-8", newline="") as archivo:
        filas = list(csv.DictReader(archivo))

    for fila in filas:
        anio = int(fila["anio"])
        assert salarios.valor(f"{anio - 1}-12") == Decimal(fila["indec_inicial"])
        assert salarios.valor(f"{anio}-12") == Decimal(fila["indec_final"])
    assert round(salarios.variacion("2001-12", "2006-12") * 100, 2) == Decimal("88.57")


def test_cada_serie_tiene_su_nombre_para_los_mensajes(app):
    assert set(app.state.series) == set(NOMBRE_SERIE)
    with pytest.raises(SinDatos, match=r"La serie del IPC no tiene dato para 2016-11 \(cubre"):
        app.state.series["ipc"].valor("2016-11")
