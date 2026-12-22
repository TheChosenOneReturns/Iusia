from decimal import Decimal

import pytest

from tablas import SinDatos
from tablas.indices import cargar_series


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
