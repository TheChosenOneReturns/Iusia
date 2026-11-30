from decimal import Decimal

import pytest

from motor import DatosFaltantes, ErrorDeSolicitud
from motor.movilidad import (
    Tramo,
    calcular_movilidad,
    formula_legal,
    ipc_mensual_recalculado,
    ley_27426_recalculada,
)
from tablas import cargar_montos
from tablas.indices import cargar_series
from tablas.movilidad import cargar_movilidad_historica


@pytest.fixture(scope="module")
def series():
    return cargar_series()


@pytest.fixture(scope="module")
def montos():
    return cargar_montos()


@pytest.fixture(scope="module")
def historica():
    return cargar_movilidad_historica()


def mover(haber, base, hasta, montos, historica, tramos=()):
    return calcular_movilidad(Decimal(haber), base, hasta, montos, historica, tramos)


def test_la_tabla_historica_cubre_marzo_2009_a_junio_2024(historica):
    periodos = [a.periodo for a in historica]

    assert periodos[0] == "2009-03"
    assert periodos[-1] == "2024-06"
    assert len(historica) == 46
    assert [a.periodo for a in historica if a.suma_fija] == ["2020-03"]


def test_la_ley_26417_ajusta_en_marzo_y_septiembre(historica):
    ajustes = [a for a in historica if a.formula == "ley_26417"]

    assert len(ajustes) == 18
    assert {a.periodo[5:] for a in ajustes} == {"03", "09"}
    assert all(a.haber_minimo for a in ajustes)  # cada resolución publica el mínimo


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


def test_el_minimo_de_marzo_2009_llega_al_minimo_oficial_de_noviembre_2026(montos, historica):
    resultado = mover("770.66", "2009-03", "2026-11", montos, historica)  # Res. ANSES 135/2009

    assert resultado.haber_final == Decimal("444158.46")
    assert len(resultado.meses) == 212


def test_ley_26417_un_semestre(montos, historica):
    resultado = mover("100000.00", "2015-03", "2015-09", montos, historica)

    assert [m.movilidad for m in resultado.meses] == [Decimal(0)] * 5 + [Decimal("12.49")]
    assert resultado.haber_final == Decimal("112490.00")
    assert resultado.meses[-1].norma == "Ley 26.417 · Res. ANSES 396/2015"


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
    assert formula_legal("2009-01") == "ley_26417"
    assert formula_legal("2017-12") == "ley_26417"
    assert formula_legal("2018-01") == "ley_27426"
    assert formula_legal("2020-03") == "decretos_2020"
    assert formula_legal("2021-01") == "ley_27609"
    assert formula_legal("2024-04") == "dnu_274_2024"
    assert formula_legal("2026-11") == "dnu_274_2024"


def test_antes_de_2009_faltan_datos(montos, historica):
    with pytest.raises(DatosFaltantes, match="anterior a 2009"):
        mover("10000.00", "2008-11", "2009-03", montos, historica)


def test_un_tramo_con_la_formula_legal_no_cambia_el_resultado(montos, historica):
    tramo = (Tramo("2021-01", "2021-12", "ley_27609"),)

    con_tramo = mover("50000.00", "2020-12", "2022-03", montos, historica, tramo)
    sin_tramo = mover("50000.00", "2020-12", "2022-03", montos, historica)

    assert con_tramo.haber_final == sin_tramo.haber_final


def test_ley_27426_recalculada_reproduce_la_movilidad_oficial_2018_2019(historica, series):
    for ajuste in historica:
        if ajuste.formula == "ley_27426":
            assert ley_27426_recalculada(ajuste.periodo, series) == ajuste.movilidad, ajuste.periodo


def test_ipc_mensual_recalculado_reproduce_la_movilidad_oficial_desde_2024_07(montos, series):
    for fila in montos:
        if fila.movilidad is not None:
            assert ipc_mensual_recalculado(fila.periodo, series) == fila.movilidad, fila.periodo


def test_galleta_aplica_la_ley_27426_entre_2021_y_2024(montos, historica, series):
    galleta = (Tramo("2021-01", "2024-06", "ley_27426"),)

    con_sentencia = calcular_movilidad(
        Decimal("50000.00"), "2020-12", "2024-07", montos, historica, galleta, series
    )
    legal = calcular_movilidad(Decimal("50000.00"), "2020-12", "2024-07", montos, historica)

    ajustes = [m for m in con_sentencia.meses if m.movilidad]
    assert [m.periodo for m in ajustes][:2] == ["2021-03", "2021-06"]
    assert all(m.formula == "ley_27426" for m in ajustes if m.periodo <= "2024-06")
    assert con_sentencia.meses[-1].formula == "dnu_274_2024"  # empalme en julio 2024
    assert "0,7 × IPC + 0,3 × RIPTE de 2020-06 a 2020-09" in ajustes[0].norma
    assert con_sentencia.haber_final != legal.haber_final


@pytest.mark.parametrize("formula", ["ley_26417", "ley_27609"])
def test_formulas_que_dependen_de_la_recaudacion_no_se_recalculan(
    montos, historica, series, formula
):
    with pytest.raises(DatosFaltantes, match="recaudación"):
        calcular_movilidad(
            Decimal("10000.00"),
            "2018-12",
            "2019-03",
            montos,
            historica,
            (Tramo("2019-01", "2019-03", formula),),
            series,
        )


def test_sin_ipc_para_el_periodo_faltan_datos(montos, historica, series):
    # Junio 2027 necesita el IPC de diciembre 2026, que todavía no se publicó.
    with pytest.raises(DatosFaltantes, match="ipc"):
        calcular_movilidad(
            Decimal("10000.00"),
            "2026-11",
            "2027-06",
            montos,
            historica,
            (Tramo("2026-12", "2027-06", "ley_27426"),),
            series,
        )


def test_tramos_superpuestos(montos, historica):
    tramos = (Tramo("2021-01", "2022-06", "legal"), Tramo("2022-03", "2022-12", "legal"))

    with pytest.raises(ErrorDeSolicitud, match="superponen"):
        mover("50000.00", "2020-12", "2023-03", montos, historica, tramos)
