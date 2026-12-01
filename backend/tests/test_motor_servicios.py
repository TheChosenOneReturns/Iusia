from datetime import date
from decimal import Decimal

import pytest

from motor import formato
from motor.servicios import (
    Duracion,
    computar,
    duracion,
    edad_cumplida,
    servicios_en_los_ultimos_anios,
)
from motor.tipos import ErrorDeSolicitud, Servicio


def test_duracion_cuenta_ambos_extremos():
    assert duracion(date(1984, 7, 15), date(1994, 7, 14)) == Duracion(10, 0, 0)
    assert duracion(date(2001, 11, 1), date(2026, 10, 31)) == Duracion(25, 0, 0)


def test_fraccion_mayor_de_seis_meses_cuenta_un_anio():
    assert duracion(date(2000, 1, 1), date(2000, 7, 1)).anios_computables == 1  # 6 meses y 1 día
    assert duracion(date(2000, 1, 1), date(2000, 6, 30)).anios_computables == 0  # 6 meses justos


def test_suma_de_duraciones_normaliza_dias_y_meses():
    assert Duracion(1, 11, 20) + Duracion(0, 0, 15) == Duracion(2, 0, 5)


def test_servicio_que_termina_antes_de_empezar():
    with pytest.raises(ErrorDeSolicitud):
        duracion(date(2000, 1, 2), date(2000, 1, 1))


def test_edad_cumplida():
    assert edad_cumplida(date(1961, 5, 20), date(2026, 5, 19)) == 64
    assert edad_cumplida(date(1961, 5, 20), date(2026, 5, 20)) == 65


def test_corte_pc_pap_en_15_07_1994_pendiente_de_h02():
    """Documenta el criterio vigente en el motor. Si H-02 (#15) fija el corte al 01/07/1994,
    los 14 días de julio de 1994 pasan a la PAP y este test cambia."""
    computo = computar(
        (
            Servicio(date(1984, 7, 1), date(1994, 6, 30), "dependencia"),
            Servicio(date(1994, 7, 1), date(2004, 6, 30), "dependencia"),
        )
    )

    assert computo.pc == {"dependencia": 10}  # 10 años + 14 días de julio 1994
    assert computo.pap == {"dependencia": 10}  # 9 años, 11 meses y 16 días
    assert computo.anios_con_aportes == 20


def test_servicios_sin_aportes_no_computan():
    computo = computar((Servicio(date(2000, 1, 1), date(2009, 12, 31), "dependencia", False),))

    assert computo.total == 0
    assert computo.anios_con_aportes == 0


# --- Servicios simultáneos (#96, Decreto 679/95 arts. 19, 24 y 30) ----------------------------


@pytest.mark.parametrize(
    "servicios",
    [
        # Un segundo empleo durante 2020, dentro del primero.
        ((date(2001, 11, 1), date(2026, 10, 31)), (date(2020, 1, 1), date(2020, 12, 31))),
        # El mismo período cargado dos veces.
        ((date(2001, 11, 1), date(2026, 10, 31)), (date(2001, 11, 1), date(2026, 10, 31))),
        # Superposición parcial: 2001-2020 y 2015-2026.
        ((date(2001, 11, 1), date(2020, 12, 31)), (date(2015, 1, 1), date(2026, 10, 31))),
    ],
)
def test_servicios_simultaneos_del_mismo_tipo_cuentan_una_vez(servicios):
    computo = computar(tuple(Servicio(d, h, "dependencia") for d, h in servicios))

    assert computo.pap == {"dependencia": 25}
    assert computo.anios_con_aportes == 25


def test_servicios_contiguos_siguen_sumando_igual():
    computo = computar(
        (
            Servicio(date(1999, 11, 1), date(2011, 10, 31), "dependencia"),
            Servicio(date(2011, 11, 1), date(2026, 10, 31), "dependencia"),
        )
    )

    assert computo.pap == {"dependencia": 27}
    assert computo.anios_con_aportes == 27


def test_simultaneo_en_dependencia_y_autonomo_cuenta_una_vez_para_el_requisito():
    """El reparto entre clases para PC y PAP (art. 24 ap. 5, anexo I) queda pendiente: cada clase
    conserva sus años, pero el requisito de servicios cuenta el período una sola vez."""
    computo = computar(
        (
            Servicio(date(2001, 11, 1), date(2026, 10, 31), "dependencia"),
            Servicio(date(2016, 11, 1), date(2026, 10, 31), "autonomo"),
        )
    )

    assert computo.pap == {"autonomo": 10, "dependencia": 25}
    assert computo.anios_con_aportes == 25


def test_aportes_recientes_no_suman_servicios_simultaneos():
    servicios = (
        Servicio(date(2016, 11, 1), date(2026, 10, 31), "dependencia"),
        Servicio(date(2018, 1, 1), date(2022, 12, 31), "dependencia"),
    )

    assert servicios_en_los_ultimos_anios(servicios, date(2026, 10, 31), 8) == 8


@pytest.mark.parametrize(
    ("valor", "texto"),
    [
        (Decimal("2000000"), "$ 2.000.000,00"),
        (Decimal("444158.46"), "$ 444.158,46"),
        (Decimal("1234.5"), "$ 1.234,50"),
        (Decimal("999.995"), "$ 1.000,00"),
        (Decimal("0.004"), "$ 0,00"),
    ],
)
def test_formato_pesos(valor, texto):
    assert formato.pesos(valor) == texto
