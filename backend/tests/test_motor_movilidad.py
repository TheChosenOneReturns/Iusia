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


def test_la_tabla_historica_cubre_septiembre_2004_a_junio_2024(historica):
    periodos = [a.periodo for a in historica]

    assert periodos[0] == "2004-09"
    assert periodos[-1] == "2024-06"
    assert len(historica) == 52
    assert [a.periodo for a in historica if a.suma_fija] == ["2020-03"]
    assert [(a.periodo, a.tope_aumento) for a in historica if a.tope_aumento] == [
        ("2004-09", Decimal("1000.00"))
    ]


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
    assert formula_legal("1995-04") == "ley_24463"
    assert formula_legal("2008-12") == "ley_24463"
    assert formula_legal("2009-01") == "ley_26417"
    assert formula_legal("2017-12") == "ley_26417"
    assert formula_legal("2018-01") == "ley_27426"
    assert formula_legal("2020-03") == "decretos_2020"
    assert formula_legal("2021-01") == "ley_27609"
    assert formula_legal("2024-04") == "dnu_274_2024"
    assert formula_legal("2026-11") == "dnu_274_2024"


def test_antes_de_abril_1995_faltan_datos(montos, historica):
    with pytest.raises(DatosFaltantes, match="anterior a abril 1995.*regla del título"):
        mover("1000.00", "1995-01", "1995-06", montos, historica)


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
    with pytest.raises(DatosFaltantes, match="del IPC no tiene dato"):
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


# --- Ley 24.463 (1995-2008) --------------------------------------------------------------------


def test_cada_haber_maximo_oficial_sale_de_encadenar_el_anterior(montos, historica):
    """$ 3.100 (Ley 24.463 art. 9 inc. 3) llega al centavo a cada máximo publicado."""
    anclas = [(a.periodo, a.haber_maximo) for a in historica if a.haber_maximo]

    assert anclas[0] == ("2004-09", Decimal("3100.00"))
    for (base, maximo_base), (hasta, maximo_oficial) in zip(anclas, anclas[1:], strict=False):
        resultado = mover(maximo_base, base, hasta, montos, historica)
        assert resultado.haber_final == maximo_oficial, f"{base} -> {hasta}"
    assert dict(anclas)["2009-03"] == Decimal("5646.07")  # Res. ANSES 135/2009


def test_ley_24463_sin_ajustes_hasta_agosto_2004(montos, historica):
    resultado = mover("1500.00", "1995-04", "2004-08", montos, historica)

    assert resultado.haber_final == Decimal("1500.00")
    assert {m.formula for m in resultado.meses} == {"ley_24463"}
    assert resultado.meses[0].norma == "Ley 24.463: sin ajuste en este mes"


@pytest.mark.parametrize(
    ("haber", "movilidad", "final", "detalle"),
    [
        ("500.00", "10.00", "550.00", ")"),
        ("950.00", "5.26", "1000.00", ": llega al tope de $ 1.000,00"),
        ("1200.00", "0.00", "1200.00", ": ya supera $ 1.000,00"),
    ],
)
def test_suplemento_del_decreto_1199_2004(montos, historica, haber, movilidad, final, detalle):
    """Art. 2: el 10 % del haber, sin superar la diferencia entre $ 1.000 y el haber."""
    mes = mover(haber, "2004-08", "2004-09", montos, historica).meses[0]

    assert (mes.movilidad, mes.haber) == (Decimal(movilidad), Decimal(final))
    assert mes.norma.startswith("Ley 24.463 · Decreto 1199/2004 art. 2")
    assert mes.norma.endswith(detalle)


def test_aumentos_generales_de_2006_a_2008(montos, historica):
    resultado = mover("2000.00", "2006-05", "2008-07", montos, historica)
    ajustes = [(m.periodo, m.movilidad, m.haber) for m in resultado.meses if m.movilidad]

    assert ajustes == [
        ("2006-06", Decimal("11.00"), Decimal("2220.00")),  # Decreto 764/2006
        ("2007-01", Decimal("13.00"), Decimal("2508.60")),  # Ley 26.198 art. 45
        ("2007-09", Decimal("12.50"), Decimal("2822.18")),  # Decreto 1346/2007
        ("2008-03", Decimal("7.50"), Decimal("3033.84")),  # Decreto 279/2008
        ("2008-07", Decimal("7.50"), Decimal("3261.38")),
    ]


def test_ley_24463_no_se_recalcula_fuera_de_su_vigencia(montos, historica):
    tramo = (Tramo("2010-01", "2010-12", "ley_24463"),)

    with pytest.raises(DatosFaltantes, match="no se puede recalcular"):
        mover("1000.00", "2009-12", "2010-12", montos, historica, tramo)


# --- Badaro (CSJN, 2007) -----------------------------------------------------------------------

BADARO = (Tramo("2002-01", "2006-12", "badaro"),)


def test_badaro_completo_aplica_cada_variacion_en_enero(montos, historica):
    """Pauta de ANSES: 107,5/100, 120,4/107,5, 131,7/120,4, 158,4/131,7 y 188,3/158,4."""
    resultado = mover("1000.00", "2001-12", "2007-01", montos, historica, BADARO)
    ajustes = [(m.periodo, m.haber) for m in resultado.meses if m.movilidad]

    assert ajustes == [
        ("2003-01", Decimal("1075.00")),
        ("2004-01", Decimal("1204.00")),
        ("2005-01", Decimal("1317.00")),
        ("2006-01", Decimal("1584.00")),
        ("2007-01", Decimal("2127.79")),  # 1.000 × 188,3 / 100 = 1.883,00, más el 13 %
    ]
    assert resultado.meses[12].norma == (
        "Badaro por sentencia (CSJN, 2007): índice de salarios diciembre 2002 / base "
        "(IV trimestre 2001) = 107,5 / 100,0"
    )


def test_badaro_reemplaza_los_aumentos_oficiales_del_tramo(montos, historica):
    resultado = mover("800.00", "2004-08", "2006-12", montos, historica, BADARO)
    meses = {m.periodo: m for m in resultado.meses}

    assert meses["2004-09"].movilidad == 0  # sin el suplemento del Decreto 1199/2004
    assert meses["2004-09"].norma.endswith(
        "; reemplaza " + ("Decreto 1199/2004 art. 2 (suplemento del 10 %, sin superar $ 1.000)")
    )
    assert meses["2006-06"].movilidad == 0  # sin el 11 % del Decreto 764/2006
    assert {m.formula for m in resultado.meses} == {"badaro"}


def test_la_variacion_del_ultimo_anio_va_en_el_enero_siguiente(montos, historica):
    """Un tramo que termina en 2004-12 aplica la variación de 2004 en enero 2005, ya legal."""
    tramo = (Tramo("2002-01", "2004-12", "badaro"),)

    enero = mover("1000.00", "2004-12", "2005-01", montos, historica, tramo).meses[0]

    assert enero.formula == "ley_24463"
    assert enero.haber == Decimal("1093.85")  # × 131,7 / 120,4
    assert enero.movilidad == Decimal("9.39")
    assert enero.norma == (
        "Ley 24.463: sin ajuste en este mes; se aplica la variación 2004 de Badaro: índice de "
        "salarios diciembre 2004 / diciembre 2003 = 131,7 / 120,4"
    )


def test_un_tramo_que_empieza_en_enero_no_toma_la_variacion_anterior(montos, historica):
    tramo = (Tramo("2004-01", "2006-12", "badaro"),)

    resultado = mover("1000.00", "2003-12", "2005-01", montos, historica, tramo)

    assert resultado.meses[0].movilidad == 0  # diciembre 2003 está fuera del tramo
    assert resultado.haber_final == Decimal("1093.85")


@pytest.mark.parametrize(("desde", "hasta"), [("2001-06", "2006-12"), ("2002-01", "2007-06")])
def test_badaro_fuera_de_2002_2006_es_invalido(montos, historica, desde, hasta):
    with pytest.raises(ErrorDeSolicitud, match="Badaro rige de 2002-01 a 2006-12"):
        mover("1000.00", "2001-12", "2007-12", montos, historica, (Tramo(desde, hasta, "badaro"),))


# --- Badaro con el índice exacto del INDEC (#105) ------------------------------------------------

BADARO_INDEC = (Tramo("2002-01", "2006-12", "badaro", indice_badaro="indec"),)


def test_badaro_con_el_indice_del_indec_da_el_88_57_por_ciento(montos, historica):
    """Informe del INDEC del 07/02/2005 y serie_is_2012: 99,87 en diciembre 2001, 188,32 en 2006."""
    resultado = mover("1000.00", "2001-12", "2007-01", montos, historica, BADARO_INDEC)
    ajustes = [(m.periodo, m.haber) for m in resultado.meses if m.movilidad]

    assert ajustes == [
        ("2003-01", Decimal("1075.90")),  # 1.000 × 107,45 / 99,87
        ("2004-01", Decimal("1205.77")),
        ("2005-01", Decimal("1318.22")),
        ("2006-01", Decimal("1585.97")),
        ("2007-01", Decimal("2130.80")),  # × 188,32 / 158,39 = 1.885,66, más el 13 %
    ]
    # 88,57 % del fallo, salvo el redondeo de cada enero (188,32 / 99,87 = 1,885651...).
    assert Decimal("1885.66") * Decimal("1.13") == Decimal("2130.7958")
    assert resultado.meses[12].norma == (
        "Badaro por sentencia (CSJN, 2007), índice exacto del INDEC: índice de salarios "
        "diciembre 2002 / diciembre 2001 = 107,45 / 99,87"
    )
    assert resultado.meses[12].fuente.startswith("INDEC, índice de salarios, nivel general")


def test_la_pauta_de_anses_sigue_siendo_el_perfil_por_defecto(montos, historica):
    con_pauta = mover("1000.00", "2001-12", "2007-01", montos, historica, BADARO)
    explicita = (Tramo("2002-01", "2006-12", "badaro", indice_badaro="pauta_anses"),)

    assert mover("1000.00", "2001-12", "2007-01", montos, historica, explicita) == con_pauta
    assert con_pauta.haber_final == Decimal("2127.79")


def test_la_variacion_diferida_usa_el_indice_del_tramo(montos, historica):
    tramo = (Tramo("2002-01", "2004-12", "badaro", indice_badaro="indec"),)

    enero = mover("1000.00", "2004-12", "2005-01", montos, historica, tramo).meses[0]

    assert enero.formula == "ley_24463"
    assert enero.haber == Decimal("1093.26")  # × 131,65 / 120,42
    assert enero.norma.endswith("diciembre 2004 / diciembre 2003 = 131,65 / 120,42")


def test_indice_badaro_solo_va_con_badaro(montos, historica):
    tramo = (Tramo("2021-01", "2024-06", "ley_27426", indice_badaro="indec"),)

    with pytest.raises(ErrorDeSolicitud, match="índice de Badaro va solo en un tramo con Badaro"):
        mover("50000.00", "2020-12", "2021-03", montos, historica, tramo)


# --- Regla del título antes de abril 1995 (#105) -------------------------------------------------

CHOCOBAR = dict(
    norma="3,28 % en abril de cada año (criterio Chocobar)",
    fuente="Sentencia ficticia, considerando 6",
)


def test_regla_del_titulo_antes_de_abril_1995(montos, historica):
    tramo = (Tramo("1992-01", "1995-03", "titulo", ajustes=_abriles(), **CHOCOBAR),)

    resultado = mover("300.00", "1991-12", "1995-06", montos, historica, tramo)
    meses = {m.periodo: m for m in resultado.meses}

    assert [meses[p].haber for p in ("1992-04", "1993-04", "1994-04")] == [
        Decimal("309.84"),  # 300 × 1,0328
        Decimal("320.00"),
        Decimal("330.50"),
    ]
    assert meses["1994-04"].norma == f"Regla del título: {CHOCOBAR['norma']}"
    assert meses["1994-05"].norma.endswith("; sin ajuste en este mes")
    assert meses["1994-05"].fuente == CHOCOBAR["fuente"]
    assert meses["1995-04"].formula == "ley_24463"
    assert resultado.haber_final == Decimal("330.50")


def _abriles():
    return tuple((f"{anio}-04", Decimal("3.28")) for anio in (1992, 1993, 1994))


@pytest.mark.parametrize(
    ("tramo", "mensaje"),
    [
        (Tramo("1994-01", "1995-03", "titulo", fuente="Sentencia"), "necesita la norma"),
        (Tramo("1994-01", "1995-03", "titulo", norma="Regla"), "necesita la norma"),
        (
            Tramo("1994-01", "1995-03", "titulo", ajustes=(("1995-04", Decimal(1)),), **CHOCOBAR),
            "fuera del tramo",
        ),
        (
            Tramo(
                "1994-01",
                "1995-03",
                "titulo",
                ajustes=(("1994-04", Decimal(1)), ("1994-04", Decimal(2))),
                **CHOCOBAR,
            ),
            "repite el ajuste de 1994-04",
        ),
        (
            Tramo("1994-01", "1995-03", "titulo", ajustes=(("1994-04", Decimal(-1)),), **CHOCOBAR),
            "tiene un ajuste negativo en 1994-04",
        ),
        (
            Tramo("2021-01", "2024-06", "ley_27426", norma="Regla"),
            "van solo en un tramo con la regla del título",
        ),
    ],
)
def test_tramos_titulo_invalidos(montos, historica, tramo, mensaje):
    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        mover("300.00", "1993-12", "1995-06", montos, historica, (tramo,))


def test_tramos_recalculados_como_galleta():
    assert Tramo("2020-01", "2024-06", "ley_27426").recalculado
    assert Tramo("2024-01", "2024-06", "dnu_274_2024").recalculado  # IPC mensual antes de julio
    assert not Tramo("2018-01", "2019-12", "ley_27426").recalculado  # su propia vigencia
    assert not Tramo("2002-01", "2006-12", "badaro").recalculado
