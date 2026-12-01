from datetime import date
from decimal import Decimal

import pytest

from tablas import SinDatos, cargar_montos
from tablas.indices import cargar_serie
from tablas.movilidad import cargar_movilidad_historica
from tablas.periodos import sumar_meses
from tablas.remuneraciones import (
    cargar_bases_imponibles,
    cargar_indice_remuneraciones,
    cargar_isbic,
    periodo_de_cese,
)


@pytest.fixture(scope="module")
def indice():
    return cargar_indice_remuneraciones()


@pytest.fixture(scope="module")
def bases():
    return cargar_bases_imponibles()


# --- Índice de remuneraciones ------------------------------------------------------------------


def test_indice_anual_hasta_1969_y_mensual_desde_1970(indice):
    assert list(indice.anuales) == [str(a) for a in range(1950, 1970)]
    meses = list(indice.mensuales)
    assert meses == [sumar_meses("1970-01", i) for i in range(len(meses))]
    assert indice.ultimo_periodo == "2026-11"


@pytest.mark.parametrize(
    ("periodo", "valor"),
    [
        ("1950", "0.0000000000147033513292447"),
        ("1969", "0.000000000821416275376797"),
        ("1985-06", "0.00274020685529485"),
        ("1991-04", "62.9816299591857"),
        ("2001-01", "101.979276754124"),
        ("2010-06", "357.682326295076"),
        ("2020-12", "7200.35698334816"),
        ("2021-03", "8250.0185897494"),
    ],
)
def test_coincide_con_el_indice_de_la_res_sss_3_2021(indice, periodo, valor):
    """La Disposición 10/2026 repite sin cambios la serie publicada en 2021 (anexo II)."""
    assert indice.valor(periodo) == Decimal(valor)


def test_cada_salto_trimestral_es_la_variacion_del_ripte(indice):
    """Res. SSS 3/2021: en junio se aplica el RIPTE de diciembre a marzo, y así cada trimestre."""
    ripte = cargar_serie("ripte")
    periodo = "2021-06"
    while periodo <= indice.ultimo_periodo:
        salto = indice.valor(periodo) / indice.valor(sumar_meses(periodo, -3))
        variacion = ripte.valor(sumar_meses(periodo, -3)) / ripte.valor(sumar_meses(periodo, -6))
        assert abs(salto - variacion) < Decimal("0.0000005"), periodo
        periodo = sumar_meses(periodo, 3)


def test_el_valor_se_repite_los_dos_meses_siguientes(indice):
    periodo = "2021-03"
    while sumar_meses(periodo, 2) <= indice.ultimo_periodo:
        valor = indice.valor(periodo)
        assert indice.valor(sumar_meses(periodo, 1)) == valor, periodo
        assert indice.valor(sumar_meses(periodo, 2)) == valor, periodo
        periodo = sumar_meses(periodo, 3)


def test_enero_2019_se_recupero_del_anexo(indice):
    # pdftotext separa la etiqueta de su valor; el trimestre diciembre-febrero repite el índice.
    assert indice.valor("2019-01") == indice.valor("2018-12") == indice.valor("2019-02")


def test_los_anios_anteriores_a_1970_valen_para_cada_mes(indice):
    assert indice.valor("1955-07") == indice.anuales["1955"]


def test_indice_posterior_al_ultimo_cargado(indice):
    with pytest.raises(SinDatos, match="2026-11"):
        indice.valor("2026-12")


@pytest.mark.parametrize(
    ("cese", "periodo"),
    [
        (date(2021, 2, 28), "2021-03"),
        (date(2026, 8, 31), "2026-09"),
        (date(2026, 10, 15), "2026-10"),
        (date(2026, 11, 29), "2026-11"),
        (date(2026, 11, 30), "2026-12"),
    ],
)
def test_el_cese_toma_el_indice_del_dia_siguiente(cese, periodo):
    assert periodo_de_cese(cese) == periodo


# --- Bases imponibles --------------------------------------------------------------------------


def test_cada_cambio_de_base_imponible_es_la_movilidad_del_mes(bases):
    """Control de transcripción: las 46 bases suben con la movilidad oficial de su mes."""
    historica = cargar_movilidad_historica()
    for anterior, fila in zip(bases.filas, bases.filas[1:], strict=False):
        for campo in ("minima", "maxima"):
            previo = getattr(anterior, campo)
            salto = (getattr(fila, campo) / previo - 1) * 100
            # El redondeo al centavo pesa más en las bases chicas de 2009 (1 centavo / $ 268).
            tolerancia = Decimal("0.0005") + 1 / previo
            if fila.periodo == "2020-03":
                # Res. ANSES 76/2020: 9,38 % por RIPTE (Res. MTEySS 139/2020), no la movilidad.
                esperado = Decimal("9.38")
            else:
                esperado = historica.de(fila.periodo).movilidad
            assert abs(salto - esperado) < tolerancia, (fila.periodo, campo)


def test_empalma_con_la_tabla_mensual_en_julio_2024(bases):
    julio = cargar_montos().de("2024-07")
    junio = bases.vigente("2024-06")

    assert (junio.maxima * Decimal("1.0418")).quantize(
        Decimal("0.01")
    ) == julio.base_imponible_maxima
    assert (junio.minima * Decimal("1.0418")).quantize(
        Decimal("0.01")
    ) == julio.base_imponible_minima


def test_base_vigente_entre_dos_resoluciones(bases):
    assert bases.vigente("2011-05").maxima == Decimal("13879.25")  # Res. ANSES 58/2011
    assert bases.vigente("2024-02").maxima == Decimal("1157112.83")  # Res. ANSES 220/2023
    assert bases.vigente("2024-06").norma == "Res. ANSES 188/2024"


def test_base_anterior_a_2009(bases):
    with pytest.raises(SinDatos, match="2009-03"):
        bases.vigente("2009-02")


# --- ISBIC -------------------------------------------------------------------------------------


@pytest.fixture(scope="module")
def isbic():
    return cargar_isbic()


def test_isbic_mensual_de_1988_a_septiembre_2016(isbic):
    meses = list(isbic.valores)
    assert meses == [sumar_meses("1988-01", i) for i in range(len(meses))]
    assert meses[-1] == "2016-09"
    assert min(isbic.provisorios) == "2015-09"  # definitivos hasta agosto 2015
    assert all(p > "2009-02" for p in isbic.provisorios)


@pytest.mark.parametrize(
    ("periodo", "valor"),
    [
        ("1988-01", "40.336"),
        ("1991-04", "168879.5"),
        ("1993-09", "209400.3"),  # el documento escribe "Setiembre"
        ("2002-12", "226742.3"),
        ("2009-02", "1213938.4"),
    ],
)
def test_isbic_personal_no_calificado(isbic, periodo, valor):
    assert isbic.valor(periodo) == Decimal(valor)


def test_isbic_quieto_de_1997_a_2002(isbic):
    """Los básicos de convenio no se movieron entre la convertibilidad y la salida de 2002."""
    assert isbic.valor("1997-01") == isbic.valor("2002-12")
