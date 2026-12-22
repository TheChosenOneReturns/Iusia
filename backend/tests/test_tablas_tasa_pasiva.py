from datetime import date, timedelta
from decimal import Decimal

import pytest

from tablas import SinDatos
from tablas.tasa_pasiva import cargar_tasa_pasiva, ultimo_dia


@pytest.fixture(scope="module")
def tasa():
    return cargar_tasa_pasiva()


def test_cubre_desde_abril_1995_dia_por_dia(tasa):
    assert tasa.primera_fecha == date(1995, 4, 1)  # primer mes con movilidad (Ley 24.463)
    assert tasa.ultima_fecha >= date(2026, 11, 30)
    dias = (tasa.ultima_fecha - tasa.primera_fecha).days + 1
    assert len(tasa.acumulado) == dias


def test_indice_es_100_mas_el_porcentaje_acumulado(tasa):
    # Comunicado P 14.290: porcentaje acumulado desde el 01/04/1991.
    assert tasa.acumulado[date(2026, 11, 30)] == Decimal("28094.8218")
    assert tasa.indice(date(2026, 11, 30)) == Decimal("28194.8218")


def test_coeficiente_de_un_anio_ronda_el_21_por_ciento(tasa):
    coeficiente = tasa.coeficiente(date(2025, 11, 30), date(2026, 11, 30))

    assert coeficiente.quantize(Decimal("0.0001")) == Decimal("1.2117")


def test_el_coeficiente_nunca_baja(tasa):
    fechas = [tasa.primera_fecha + timedelta(days=30 * i) for i in range(200)]
    valores = [tasa.indice(f) for f in fechas if f <= tasa.ultima_fecha]

    assert valores == sorted(valores)


def test_fecha_sin_datos(tasa):
    with pytest.raises(SinDatos, match="tasa pasiva"):
        tasa.indice(date(1995, 3, 31))


def test_serie_mensual_toma_el_ultimo_dia_de_cada_mes(tasa):
    serie = tasa.serie_mensual()

    assert serie.primer_periodo == "1995-04"
    assert serie.valores["2026-11"] == tasa.indice(date(2026, 11, 30))
    assert serie.valores["2024-02"] == tasa.indice(date(2024, 2, 29))


def test_ultimo_dia():
    assert ultimo_dia("2024-02") == date(2024, 2, 29)
    assert ultimo_dia("2026-12") == date(2026, 12, 31)
