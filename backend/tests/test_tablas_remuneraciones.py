from datetime import date
from decimal import Decimal
from itertools import pairwise

import pytest

from tablas import ErrorDeTabla, SinDatos
from tablas.indices import cargar_serie
from tablas.movilidad import cargar_movilidad_historica
from tablas.periodos import sumar_meses
from tablas.remuneraciones import (
    DISPOSICIONES_INDICE,
    cargar_disposiciones_indice,
    cargar_indice_remuneraciones,
    cargar_isbic,
    periodo_de_cese,
)


@pytest.fixture(scope="module")
def indice():
    return cargar_indice_remuneraciones()


# --- Índice de remuneraciones ------------------------------------------------------------------


def test_indice_anual_hasta_1969_y_mensual_desde_1970(indice):
    assert list(indice.anuales) == [str(a) for a in range(1950, 1970)]
    meses = list(indice.mensuales)
    assert meses == [sumar_meses("1970-01", i) for i in range(len(meses))]
    assert indice.ultimo_periodo >= "2027-02"  # Disposición SSSS 15/2026 o una posterior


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


def test_de_2018_a_2020_cada_salto_es_el_ripte_seis_meses_antes(indice):
    """Res. SSS 2-E/2018, anexo III (Ley 27.426): RIPTE del trimestre cerrado seis meses antes."""
    ripte = cargar_serie("ripte")
    periodo = "2018-03"
    while periodo <= "2020-12":
        salto = indice.valor(periodo) / indice.valor(sumar_meses(periodo, -3))
        variacion = ripte.valor(sumar_meses(periodo, -6)) / ripte.valor(sumar_meses(periodo, -9))
        assert abs(salto - variacion) < Decimal("0.0000005"), periodo
        periodo = sumar_meses(periodo, 3)


def test_de_2009_a_2017_sube_con_la_movilidad_de_la_ley_26417(indice):
    """Ley 26.417 art. 2 (texto original): las remuneraciones se actualizan por la movilidad."""
    for ajuste in cargar_movilidad_historica():
        if ajuste.formula == "ley_26417":
            salto = indice.valor(ajuste.periodo) / indice.valor(sumar_meses(ajuste.periodo, -1))
            assert ((salto - 1) * 100).quantize(Decimal("0.01")) == ajuste.movilidad


@pytest.mark.parametrize(
    ("periodo", "valor"),
    [
        ("2018-03", "3101.17731299125"),
        ("2019-06", "4236.62224105598"),
        ("2020-03", "5611.70429884168"),
        ("2021-02", "7200.35698334816"),
    ],
)
def test_coincide_con_el_indice_de_la_res_sss_27_2020(indice, periodo, valor):
    """Anexo IF-2020-71548865-APN-DPE#MT: ceses desde el 30/11/2020, igual en sus 634 períodos."""
    assert indice.valor(periodo) == Decimal(valor)


@pytest.mark.parametrize(
    ("periodo", "valor"),
    [
        ("2009-02", "275.711069245968"),
        ("2009-03", "307.941693240822"),
        ("2012-03", "674.092414728905"),
        ("2017-08", "2555.2331727607"),
        ("2018-02", "2895.59023137243"),
    ],
)
def test_coincide_con_el_indice_de_la_res_anses_176_e_2017(indice, periodo, valor):
    """Anexo IF-2017-17834112: ceses desde el 31/08/2017, igual en sus 597 períodos."""
    assert indice.valor(periodo) == Decimal(valor)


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
    with pytest.raises(SinDatos, match=indice.ultimo_periodo):
        indice.valor(sumar_meses(indice.ultimo_periodo, 1))


def test_indice_como_serie_solo_con_los_meses(indice):
    """GET /v1/indices/remuneraciones y el actualizador: de 1970-01 al último mes, sin los años."""
    serie = indice.serie()

    assert serie.primer_periodo == "1970-01"
    assert serie.ultimo_periodo == indice.ultimo_periodo
    assert serie.valores == indice.mensuales
    assert serie.definicion.nombre == "remuneraciones"
    assert serie.definicion.fuente == DISPOSICIONES_INDICE[-1].fuente
    assert serie.definicion.fuente_url == DISPOSICIONES_INDICE[-1].fuente_url
    with pytest.raises(SinDatos):
        serie.valor("1969-12")  # el haber inicial lo toma del valor anual; la serie, no


def test_la_serie_es_escalonada_desde_julio_2008(indice):
    """Ajustes en marzo y septiembre de 2009 a 2017, y en marzo, junio, septiembre y diciembre
    desde 2018; entre ajustes, el valor se repite."""
    ajustes = {
        actual
        for anterior, actual in pairwise(indice.mensuales)
        if actual >= "2008-07" and indice.mensuales[actual] != indice.mensuales[anterior]
    }

    assert {p for p in ajustes if p < "2018-01"} == {
        f"{anio}-{mes}" for anio in range(2009, 2018) for mes in ("03", "09")
    }
    assert {p[5:] for p in ajustes if p >= "2018-01"} == {"03", "06", "09", "12"}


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


def test_isbic_como_serie_solo_con_meses_definitivos(isbic):
    """GET /v1/indices/isbic publica de 1988-01 a 2015-08: los provisorios no se muestran."""
    serie = isbic.serie()

    assert serie.primer_periodo == "1988-01"
    assert serie.ultimo_periodo == "2015-08"
    assert not set(serie.valores) & isbic.provisorios
    assert serie.valor("2009-02") == isbic.valor("2009-02")
    assert serie.definicion.nombre == "isbic"
    assert serie.definicion.unidad == "índice base 1988 = 100"


def test_disposiciones_del_indice():
    disposiciones = cargar_disposiciones_indice()
    assert disposiciones[0].desde == "" and disposiciones[1].desde == "2026-12"
    assert disposiciones == DISPOSICIONES_INDICE


@pytest.mark.parametrize(
    ("contenido", "error"),
    [
        ("desde,disposicion,anexo\n,D,A\n", "columnas"),
        ("desde,disposicion,anexo,fuente_url\n", "ninguna"),
        ("desde,disposicion,anexo,fuente_url\n2026-01,D,A,https://a\n", "sin `desde`"),
        ("desde,disposicion,anexo,fuente_url\n,D,A,https://a\n2026-1,E,B,https://b\n", "AAAA-MM"),
        (
            "desde,disposicion,anexo,fuente_url\n,D,A,https://a\n2026-12,E,B,https://b\n"
            "2026-12,F,C,https://c\n",
            "posterior",
        ),
        ("desde,disposicion,anexo,fuente_url\n,D,,https://a\n", "anexo"),
        ("desde,disposicion,anexo,fuente_url\n,D,A,http://a\n", "https"),
    ],
)
def test_disposiciones_mal_cargadas(tmp_path, contenido, error):
    ruta = tmp_path / "disposiciones_indice.csv"
    ruta.write_text(contenido, encoding="utf-8")
    with pytest.raises(ErrorDeTabla, match=error):
        cargar_disposiciones_indice(ruta)
