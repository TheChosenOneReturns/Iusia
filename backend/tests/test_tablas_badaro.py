from decimal import ROUND_HALF_UP, Decimal

import pytest

from tablas.badaro import cargar_badaro
from tablas.montos import ErrorDeTabla

ENCABEZADO = "periodo,anio,indice_inicial,indice_final,indec_inicial,indec_final,nota"


@pytest.fixture(scope="module")
def badaro():
    return cargar_badaro()


def test_una_variacion_por_anio_en_el_enero_siguiente(badaro):
    assert [(v.periodo, v.anio) for v in badaro] == [
        ("2003-01", 2002),
        ("2004-01", 2003),
        ("2005-01", 2004),
        ("2006-01", 2005),
        ("2007-01", 2006),
    ]
    assert badaro.de("2006-01").desde == "diciembre 2004"
    assert badaro.de("2003-01").desde == "base (IV trimestre 2001)"
    assert badaro.de("2006-06") is None


def test_la_cadena_da_el_indice_de_diciembre_2006(badaro):
    """Pauta de ANSES: 188,3 / 100 = 88,30 % (el fallo cita 88,57 % con el índice exacto)."""
    acumulado = Decimal(1)
    for variacion in badaro:
        acumulado *= variacion.factor

    assert acumulado.quantize(Decimal("0.0001")) == Decimal("1.8830")


def test_el_indice_del_indec_es_el_publicado(badaro):
    """Informe de prensa del INDEC del 07/02/2005 (2001 a 2004) y serie_is_2012.xls (2005 y 2006).

    Nivel general, base IV trimestre 2001 = 100, valores al último día de diciembre.
    """
    diciembres = {v.anio - 1: v.indec_inicial for v in badaro} | {
        v.anio: v.indec_final for v in badaro
    }

    assert diciembres == {
        2001: Decimal("99.87"),
        2002: Decimal("107.45"),
        2003: Decimal("120.42"),
        2004: Decimal("131.65"),
        2005: Decimal("158.39"),
        2006: Decimal("188.32"),
    }


def test_la_pauta_es_el_indec_redondeado_a_un_decimal(badaro):
    for variacion in badaro:
        redondeado = variacion.indec_final.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
        assert variacion.indice_final == redondeado, variacion.anio


def test_el_indec_exacto_da_el_88_57_por_ciento_del_fallo(badaro):
    """Considerando 17 de Badaro: 188,32 / 99,87 = 1,8857."""
    acumulado = Decimal(1)
    for variacion in badaro:
        acumulado *= variacion.factor_de("indec")

    assert acumulado.quantize(Decimal("0.0001")) == Decimal("1.8857")
    assert badaro.de("2003-01").desde_de("indec") == "diciembre 2001"


@pytest.mark.parametrize(
    ("fila", "mensaje"),
    [
        ("2003-02,2002,100.0,107.5,99.87,107.45,", "debe ser un enero"),
        ("2004-01,2002,100.0,107.5,99.87,107.45,", "va en enero de 2003"),
        ("2003-01,2002,100,107.5,99.87,107.45,", "forma 123.4"),
        ("2003-01,2002,100.0,107.5,99.87,107.5,", "forma 123.45"),
    ],
)
def test_filas_invalidas(tmp_path, fila, mensaje):
    ruta = tmp_path / "badaro.csv"
    ruta.write_text(f"{ENCABEZADO}\n{fila}\n", encoding="utf-8")

    with pytest.raises(ErrorDeTabla, match=mensaje):
        cargar_badaro(ruta)


@pytest.mark.parametrize(
    "segunda",
    ["2004-01,2003,107.4,120.4,107.45,120.42,", "2004-01,2003,107.5,120.4,107.44,120.42,"],
)
def test_cada_variacion_parte_del_indice_final_anterior(tmp_path, segunda):
    ruta = tmp_path / "badaro.csv"
    ruta.write_text(
        f"{ENCABEZADO}\n2003-01,2002,100.0,107.5,99.87,107.45,\n{segunda}\n", encoding="utf-8"
    )

    with pytest.raises(ErrorDeTabla, match="debe partir del índice final de 2002"):
        cargar_badaro(ruta)
