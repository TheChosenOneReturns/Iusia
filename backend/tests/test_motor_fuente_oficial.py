"""Haber inicial con historia laboral, sobre el índice y las bases oficiales (datos ficticios)."""

from datetime import date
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
from tablas.montos_historicos import cargar_montos_historicos
from tablas.periodos import sumar_meses
from tablas.remuneraciones import (
    cargar_indice_remuneraciones,
    cargar_isbic,
)

CESE = date(2026, 10, 31)


@pytest.fixture(scope="module")
def montos():
    return cargar_montos()


@pytest.fixture(scope="module")
def fuente(montos):
    return FuenteOficial(
        cargar_indice_remuneraciones(), cargar_montos_historicos(), montos, cargar_isbic()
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
    with pytest.raises(DatosFaltantes, match="28/02/2021"):
        fuente.coeficiente("2020-01", date(2021, 2, 27), "oficial")
    with pytest.raises(DatosFaltantes, match="29/11/2026"):
        fuente.coeficiente("2026-10", date(2026, 11, 30), "oficial")
    assert fuente.coeficiente("2021-02", date(2021, 2, 28), "oficial") > 1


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
    with pytest.raises(DatosFaltantes, match="28/02/2021"):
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
    with pytest.raises(DatosFaltantes):
        fuente.base_imponible_maxima("2009-01")


def test_promedio_de_120_meses_con_tope_y_actualizacion(fuente):
    remuneraciones = historia("2016-11", 120, "1000000.00")

    promedio = promedio_dependencia(remuneraciones, CESE, fuente, "oficial")

    esperado = (
        sum(
            min(r.monto, fuente.base_imponible_maxima(r.periodo))
            * fuente.coeficiente(r.periodo, CESE, "oficial")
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
