"""Haber inicial con historia laboral, sobre el índice y las bases oficiales (datos ficticios)."""

from datetime import date, timedelta
from decimal import Decimal

import pytest

from motor import (
    Afiliado,
    DatosFaltantes,
    Remuneracion,
    Servicio,
    SolicitudHaberInicial,
    calcular_haber_inicial,
)
from motor.actualizacion import FuenteOficial, promedio_dependencia
from tablas import cargar_montos
from tablas.montos_historicos import cargar_bases_anteriores, cargar_montos_historicos
from tablas.periodos import sumar_meses
from tablas.remuneraciones import (
    cargar_indice_remuneraciones,
    cargar_isbic,
)

CESE = date(2026, 10, 31)
AL_CESE = Decimal("4861685.38")
"""Base imponible máxima de noviembre de 2026, el mes en que adquiere el derecho quien cesa el
31/10 (Res. ANSES 304/2026)."""


@pytest.fixture(scope="module")
def montos():
    return cargar_montos()


@pytest.fixture(scope="module")
def fuente(montos):
    return FuenteOficial(
        cargar_indice_remuneraciones(),
        cargar_montos_historicos(),
        montos,
        cargar_isbic(),
        cargar_bases_anteriores(),
    )


@pytest.fixture(scope="module")
def isbic():
    return cargar_isbic()


def historia(desde: str, meses: int, monto: str) -> tuple[Remuneracion, ...]:
    return tuple(Remuneracion(sumar_meses(desde, i), Decimal(monto)) for i in range(meses))


def test_coeficiente_es_indice_del_cese_sobre_indice_del_mes(fuente):
    # Cese 31/10/2026: rige el índice de noviembre (trimestre septiembre-noviembre).
    assert fuente.coeficiente("2026-10", CESE, "oficial") == 1
    esperado = Decimal("236370.027667255") / Decimal("219071.157285627")
    assert fuente.coeficiente("2026-06", CESE, "oficial") == esperado


def test_ceses_cubiertos(fuente):
    with pytest.raises(DatosFaltantes, match="28/02/2009"):
        fuente.coeficiente("2008-01", date(2009, 2, 27), "oficial")
    # El último cese cubierto es el anteúltimo día del último mes del índice: el alta es el día
    # siguiente al cese y el coeficiente usa el índice del mes del alta.
    ultimo = fuente.indice.ultimo_periodo
    primero_siguiente = date.fromisoformat(f"{sumar_meses(ultimo, 1)}-01")
    cubierto = primero_siguiente - timedelta(days=2)
    with pytest.raises(DatosFaltantes, match=f"{cubierto:%d/%m/%Y}"):
        fuente.coeficiente(
            sumar_meses(ultimo, -1), primero_siguiente - timedelta(days=1), "oficial"
        )
    assert fuente.coeficiente(sumar_meses(ultimo, -12), cubierto, "oficial") > 1
    assert fuente.coeficiente("2021-02", date(2021, 2, 28), "oficial") > 1
    assert fuente.coeficiente("2026-10", date(2026, 11, 30), "oficial") > 1


def test_cada_cese_cita_la_disposicion_que_rige_para_su_alta(fuente):
    """La Res. ANSES 327/2026 manda usar la Disposición SSSS 15/2026 para ceses desde el 30/11."""
    nov, nov_url = fuente.cita_indice(date(2026, 11, 29))  # alta en noviembre
    dic, dic_url = fuente.cita_indice(date(2026, 11, 30))  # alta en diciembre

    assert nov.startswith("Disposición SSSS 10/2026") and nov_url.endswith("disp10ss.pdf")
    assert dic.startswith("Disposición SSSS 15/2026") and dic_url.endswith("disp15-1.pdf")


def test_primer_cese_de_la_ley_27426(fuente):
    """Res. SSS 2-E/2018: cese desde el 28/02/2018, índice del mes de adquisición del derecho."""
    indice = fuente.indice
    esperado = indice.valor("2018-03") / indice.valor("2017-06")

    assert fuente.coeficiente("2017-06", date(2018, 2, 28), "oficial") == esperado
    assert fuente.norma_indice(date(2018, 2, 28)) == "Ley 27.426 art. 3 · Res. SSS 2-E/2018"
    assert fuente.norma_indice(date(2021, 2, 28)) == "Ley 27.609 art. 4 · Res. SSS 3/2021"
    assert fuente.norma_indice(date(2018, 2, 27)).startswith("Ley 26.417 art. 2")


def test_primer_cese_de_la_ley_26417(fuente):
    """Res. ANSES 135/2009 art. 2: ceses desde el 28/02/2009, con la movilidad de marzo 2009."""
    indice = fuente.indice
    coeficiente = fuente.coeficiente("2008-06", date(2009, 2, 28), "oficial")

    assert coeficiente == indice.valor("2009-03") / indice.valor("2008-06")
    salto = (indice.valor("2009-03") / indice.valor("2009-02") - 1) * 100
    assert salto.quantize(Decimal("0.01")) == Decimal("11.69")  # movilidad de marzo 2009


def test_cese_de_2015_con_criterio_judicial_usa_isbic_hasta_febrero_2009(fuente, isbic):
    """CFSS: hasta 02/2009 ISBIC; desde ahí, los índices de la Ley 26.417 hasta el cese."""
    cese, indice = date(2015, 8, 31), fuente.indice
    judicial = fuente.coeficiente("2006-01", cese, "judicial_isbic")
    oficial = fuente.coeficiente("2006-01", cese, "oficial")

    tramo_isbic = isbic.valor("2009-02") / isbic.valor("2006-01")
    assert judicial == tramo_isbic * indice.valor("2015-09") / indice.valor("2009-02")
    assert oficial == indice.valor("2015-09") / indice.valor("2006-01")
    assert judicial > oficial


def test_cese_de_2018_topea_los_meses_de_2008_con_el_decreto_279(fuente):
    # Un cese en junio 2018 promedia desde julio 2008: esos meses topean en $ 7.800.
    remuneraciones = historia("2008-07", 120, "20000.00")

    promedio = promedio_dependencia(remuneraciones, date(2018, 6, 30), fuente, "oficial")

    assert promedio.meses == 120
    assert fuente.base_imponible_maxima("2008-07") == Decimal("7800.00")
    # $ 20.000 nominales superan la base hasta mediados de 2013 (Res. ANSES 30/2013: $ 24.473,92).
    assert promedio.meses_con_tope == sum(
        1 for r in remuneraciones if r.monto > fuente.base_imponible_maxima(r.periodo)
    )


def test_criterio_isbic_solo_cambia_los_meses_hasta_febrero_2009(fuente):
    assert fuente.coeficiente("2015-01", CESE, "judicial_isbic") == fuente.coeficiente(
        "2015-01", CESE, "oficial"
    )
    # En 02/2009 el tramo ISBIC vale 1 y los dos criterios coinciden; antes, no.
    assert fuente.coeficiente("2009-02", CESE, "judicial_isbic") == fuente.coeficiente(
        "2009-02", CESE, "oficial"
    )
    assert fuente.coeficiente("2005-01", CESE, "judicial_isbic") != fuente.coeficiente(
        "2005-01", CESE, "oficial"
    )


def test_isbic_con_cese_posterior_empalma_el_indice_oficial_desde_febrero_2009(fuente, isbic):
    """Informe técnico: C = ISBIC(02/2009) / ISBIC(m) × índice(cese) / índice(02/2009)."""
    indice = fuente.indice
    esperado = (
        isbic.valor("2009-02")
        / isbic.valor("2005-01")
        * indice.valor("2026-11")
        / indice.valor("2009-02")
    )

    assert fuente.coeficiente("2005-01", CESE, "judicial_isbic") == esperado


def test_isbic_con_cese_anterior_a_2009_llega_hasta_el_mes_de_cese(fuente, isbic):
    # El tramo ISBIC no necesita el índice oficial del cese, que no cubre ceses de 2006.
    cese = date(2006, 6, 30)

    coeficiente = fuente.coeficiente("2000-01", cese, "judicial_isbic")

    assert coeficiente == isbic.valor("2006-06") / isbic.valor("2000-01")
    with pytest.raises(DatosFaltantes, match="28/02/2009"):
        fuente.coeficiente("2000-01", cese, "oficial")


def test_isbic_anterior_a_1988(fuente):
    with pytest.raises(DatosFaltantes, match="1988-01"):
        fuente.coeficiente("1987-12", CESE, "judicial_isbic")


def test_sin_isbic_cargado_el_criterio_judicial_falta(montos):
    sin_isbic = FuenteOficial(cargar_indice_remuneraciones(), cargar_montos_historicos(), montos)

    with pytest.raises(DatosFaltantes, match="ISBIC"):
        sin_isbic.coeficiente("2009-02", CESE, "judicial_isbic")


def test_base_imponible_maxima_de_cada_tramo(fuente, montos):
    assert fuente.base_imponible_maxima("2016-11") == Decimal("63995.73")  # Res. 298/2016
    assert fuente.base_imponible_maxima("2026-10") == montos.de("2026-10").base_imponible_maxima
    assert fuente.base_imponible_maxima("2009-01") == Decimal("7800.00")  # Decreto 279/2008
    assert fuente.base_imponible_maxima("2003-05") == Decimal("4800.00")  # 60 MOPRE
    assert fuente.base_imponible_maxima("1994-02") == Decimal("3660.00")  # primer tope
    with pytest.raises(DatosFaltantes, match="1994-02"):
        fuente.base_imponible_maxima("1994-01")


def test_promedio_de_120_meses_con_tope_y_actualizacion(fuente):
    remuneraciones = historia("2016-11", 120, "1000000.00")

    promedio = promedio_dependencia(remuneraciones, CESE, fuente, "oficial")

    esperado = (
        sum(
            min(
                min(r.monto, fuente.base_imponible_maxima(r.periodo))
                * fuente.coeficiente(r.periodo, CESE, "oficial"),
                AL_CESE,
            )
            for r in remuneraciones
        )
        / 120
    )
    assert promedio.valor == esperado
    assert (promedio.desde, promedio.hasta, promedio.meses) == ("2016-11", "2026-10", 120)
    # $ 1.000.000 nominales superan la base máxima de 2016-11 a 2023-11 (Res. ANSES 189/2023).
    assert promedio.meses_con_tope == 85


def test_haber_inicial_con_historia_laboral(fuente, montos):
    solicitud = SolicitudHaberInicial(
        periodo_alta="2026-11",
        fecha_cese=CESE,
        prestacion="jubilacion_ordinaria",
        afiliado=Afiliado("varon", date(1961, 5, 20)),
        servicios=(
            Servicio(date(1984, 7, 15), date(1994, 7, 14), "dependencia"),
            Servicio(date(2001, 11, 1), CESE, "dependencia"),
        ),
        remuneraciones=historia("2016-11", 120, "2500000.00"),
    )

    resultado = calcular_haber_inicial(solicitud, montos.de("2026-11"), fuente=fuente)

    paso = next(p for p in resultado.trazabilidad if p.paso.startswith("Promedio"))
    assert "Disposición SSSS 10/2026" in paso.fuente
    assert paso.fuente_url.startswith("https://servicios.infoleg.gob.ar/")
    assert "índice de 2026-11" in paso.formula
    assert "meses topeados" in paso.formula
    assert resultado.haber_inicial > montos.de("2026-11").haber_minimo


def test_promedio_de_120_meses_salteando_inactividad_previa_al_cese(fuente):
    remuneraciones = historia("2012-01", 144, "1000000.00")  # 2012-01 a 2023-12

    promedio = promedio_dependencia(remuneraciones, CESE, fuente, "oficial")

    ultimas_120 = remuneraciones[-120:]
    esperado = (
        sum(
            min(
                min(r.monto, fuente.base_imponible_maxima(r.periodo))
                * fuente.coeficiente(r.periodo, CESE, "oficial"),
                AL_CESE,
            )
            for r in ultimas_120
        )
        / 120
    )
    assert promedio.valor == esperado
    assert (promedio.desde, promedio.hasta, promedio.meses) == ("2014-01", "2023-12", 120)
