from decimal import Decimal

import pytest

from motor import DatosFaltantes, ErrorDeSolicitud
from motor.movilidad import Tramo, calcular_movilidad, formula_legal
from tablas import cargar_montos
from tablas.movilidad import cargar_movilidad_historica


@pytest.fixture(scope="module")
def montos():
    return cargar_montos()


@pytest.fixture(scope="module")
def historica():
    return cargar_movilidad_historica()


def mover(haber, base, hasta, montos, historica, tramos=()):
    return calcular_movilidad(Decimal(haber), base, hasta, montos, historica, tramos)


def test_la_tabla_historica_cubre_marzo_2018_a_junio_2024(historica):
    periodos = [a.periodo for a in historica]

    assert periodos[0] == "2018-03"
    assert periodos[-1] == "2024-06"
    assert len(historica) == 28
    assert [a.periodo for a in historica if a.suma_fija] == ["2020-03"]


def test_cada_haber_minimo_oficial_sale_de_encadenar_el_anterior(montos, historica):
    """Valida los porcentajes contra los haberes mínimos que publicaron las propias normas."""
    anclas = [(a.periodo, a.haber_minimo) for a in historica if a.haber_minimo]
    anclas.append(("2024-07", montos.de("2024-07").haber_minimo))

    for (base, minimo_base), (hasta, minimo_oficial) in zip(anclas, anclas[1:], strict=False):
        resultado = mover(minimo_base, base, hasta, montos, historica)
        assert resultado.haber_final == minimo_oficial, f"{base} -> {hasta}"


def test_el_minimo_de_marzo_2018_llega_al_minimo_oficial_de_noviembre_2026(montos, historica):
    resultado = mover("7660.42", "2018-03", "2026-11", montos, historica)

    assert resultado.haber_final == Decimal("444158.46")  # Res. ANSES 304/2026
    assert len(resultado.meses) == 104


def test_decreto_163_2020_suma_un_importe_fijo(montos, historica):
    resultado = mover("10000.00", "2020-02", "2020-03", montos, historica)

    assert resultado.haber_final == Decimal("11730.00")  # 10.000 × 1,023 + 1.500
    assert "$ 1.500,00" in resultado.meses[0].norma


def test_los_meses_sin_ajuste_mantienen_el_haber(montos, historica):
    resultado = mover("10000.00", "2018-03", "2018-05", montos, historica)

    assert [m.movilidad for m in resultado.meses] == [Decimal(0), Decimal(0)]
    assert resultado.haber_final == Decimal("10000.00")
    assert "sin ajuste" in resultado.meses[0].norma


def test_regimen_legal_de_cada_periodo():
    assert formula_legal("2018-01") == "ley_27426"
    assert formula_legal("2020-03") == "decretos_2020"
    assert formula_legal("2021-01") == "ley_27609"
    assert formula_legal("2024-04") == "dnu_274_2024"
    assert formula_legal("2026-11") == "dnu_274_2024"


def test_antes_de_2018_faltan_datos(montos, historica):
    with pytest.raises(DatosFaltantes, match="26.417"):
        mover("10000.00", "2017-11", "2018-03", montos, historica)


def test_un_tramo_con_la_formula_legal_no_cambia_el_resultado(montos, historica):
    tramo = (Tramo("2021-01", "2021-12", "ley_27609"),)

    con_tramo = mover("50000.00", "2020-12", "2022-03", montos, historica, tramo)
    sin_tramo = mover("50000.00", "2020-12", "2022-03", montos, historica)

    assert con_tramo.haber_final == sin_tramo.haber_final


def test_formula_fuera_de_su_vigencia_pide_las_series_de_ipc_y_ripte(montos, historica):
    galleta = (Tramo("2021-01", "2024-06", "ley_27426"),)

    with pytest.raises(DatosFaltantes, match="IPC y RIPTE"):
        mover("50000.00", "2020-12", "2024-06", montos, historica, galleta)


def test_tramos_superpuestos(montos, historica):
    tramos = (Tramo("2021-01", "2022-06", "legal"), Tramo("2022-03", "2022-12", "legal"))

    with pytest.raises(ErrorDeSolicitud, match="superponen"):
        mover("50000.00", "2020-12", "2023-03", montos, historica, tramos)
