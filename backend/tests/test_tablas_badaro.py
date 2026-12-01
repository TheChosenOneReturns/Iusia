from decimal import ROUND_HALF_UP, Decimal

import pytest

from tablas.badaro import cargar_badaro
from tablas.montos import ErrorDeTabla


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


def test_coincide_con_el_indec_redondeado(badaro):
    """INDEC, base IV trimestre 2001 = 100, valores al último día de diciembre de cada año."""
    indec = {2004: Decimal("131.65"), 2005: Decimal("158.39"), 2006: Decimal("188.32")}

    for variacion in badaro:
        if variacion.anio in indec:
            redondeado = indec[variacion.anio].quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
            assert variacion.indice_final == redondeado


@pytest.mark.parametrize(
    ("fila", "mensaje"),
    [
        ("2003-02,2002,100.0,107.5,", "debe ser un enero"),
        ("2004-01,2002,100.0,107.5,", "va en enero de 2003"),
        ("2003-01,2002,100,107.5,", "forma 123.4"),
    ],
)
def test_filas_invalidas(tmp_path, fila, mensaje):
    ruta = tmp_path / "badaro.csv"
    ruta.write_text(f"periodo,anio,indice_inicial,indice_final,nota\n{fila}\n", encoding="utf-8")

    with pytest.raises(ErrorDeTabla, match=mensaje):
        cargar_badaro(ruta)


def test_cada_variacion_parte_del_indice_final_anterior(tmp_path):
    ruta = tmp_path / "badaro.csv"
    ruta.write_text(
        "periodo,anio,indice_inicial,indice_final,nota\n"
        "2003-01,2002,100.0,107.5,\n"
        "2004-01,2003,107.4,120.4,\n",
        encoding="utf-8",
    )

    with pytest.raises(ErrorDeTabla, match="debe partir del índice final de 2002"):
        cargar_badaro(ruta)
