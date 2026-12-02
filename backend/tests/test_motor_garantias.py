from datetime import date
from decimal import Decimal

import pytest

from motor.garantias import (
    bono_previsional,
    meses_aportes_efectivos,
    monto_bono,
    suplemento_smvm,
)
from motor.movilidad import calcular_movilidad
from motor.tipos import Servicio
from tablas import cargar_montos
from tablas.garantias import cargar_bonos, cargar_smvm

MINIMO_NOV_2026 = Decimal("444158.46")
BONO = Decimal("70000.00")


@pytest.fixture(scope="module")
def bonos():
    return cargar_bonos()


@pytest.fixture(scope="module")
def smvm():
    return cargar_smvm()


@pytest.mark.parametrize(
    ("haber", "bono"),
    [
        ("444158.46", "70000.00"),  # haber mínimo: bono completo (art. 3)
        ("300000.00", "70000.00"),  # debajo del mínimo, también completo
        ("480000.00", "34158.46"),  # hasta mínimo + 70.000 (art. 4)
        ("514158.46", "0.00"),  # justo en el tope
        ("600000.00", "0.00"),  # por encima
    ],
)
def test_bono_en_los_tres_tramos(haber, bono):
    assert monto_bono(Decimal(haber), MINIMO_NOV_2026, BONO) == Decimal(bono)


def test_bono_trae_su_cuenta_y_su_decreto(bonos):
    resultado = bono_previsional(Decimal("480000.00"), MINIMO_NOV_2026, bonos.de("2026-11"))

    assert resultado.monto == Decimal("34158.46")
    assert resultado.formula == (
        "máx(0; mín($ 70.000,00; $ 444.158,46 + $ 70.000,00 − $ 480.000,00)) = $ 34.158,46"
    )
    assert resultado.norma == "Decreto 1296/2026 arts. 1, 3 y 4"


def test_suplemento_hasta_el_82_por_ciento_del_smvm_de_abril_2024(smvm):
    """82 % de $ 221.052 (Res. CNEPYSMVM 9/2024) = $ 181.262,64, más que el mínimo de abril."""
    resultado = suplemento_smvm(Decimal("171283.31"), 360, smvm.vigente("2024-04"))

    assert (resultado.aplica, resultado.piso) == (True, Decimal("181262.64"))
    assert resultado.monto == Decimal("9979.33")
    assert resultado.norma == "Ley 24.241 art. 125 bis · Res. CNEPYSMVM 9/2024 art. 1 inc. a"


def test_sin_30_anios_efectivos_no_hay_suplemento(smvm):
    resultado = suplemento_smvm(Decimal("171283.31"), 359, smvm.vigente("2024-04"))

    assert (resultado.aplica, resultado.monto) == (False, Decimal(0))
    assert resultado.formula == "359 meses con aportes efectivos; el art. 125 bis exige 360"


def test_los_servicios_por_moratoria_no_son_aportes_efectivos():
    servicios = (
        Servicio(date(1990, 1, 1), date(1999, 12, 31), "dependencia", moratoria=True),
        Servicio(date(2000, 1, 1), date(2019, 12, 31), "dependencia"),
        Servicio(date(2010, 1, 1), date(2014, 12, 31), "autonomo"),  # simultáneo: cuenta una vez
        Servicio(date(2020, 1, 1), date(2020, 12, 31), "dependencia", con_aportes=False),
    )

    assert meses_aportes_efectivos(servicios) == 240


def test_movilidad_del_minimo_en_2024_con_suplemento_y_bono():
    """Con el suplemento el haber sube y el bono baja: el decreto mira el haber total."""
    resultado = calcular_movilidad(
        Decimal("134445.30"), "2024-03", "2024-07", cargar_montos(), treinta_anios_efectivos=True
    )
    meses = {m.periodo: (m.haber, m.suplemento_smvm, m.bono_previsional) for m in resultado.meses}

    assert meses["2024-04"] == (Decimal("171283.31"), Decimal("9979.33"), Decimal("60020.67"))
    assert meses["2024-05"] == (Decimal("190141.60"), Decimal("1996.80"), Decimal("68003.20"))
    assert meses["2024-06"] == (Decimal("206931.10"), Decimal(0), Decimal("70000.00"))
    assert resultado.haber_final == Decimal("215580.82")  # la cadena no cambia


def test_sin_treinta_anios_no_informa_suplemento_y_los_bonos_escalonados_no_estan():
    resultado = calcular_movilidad(Decimal("100000.00"), "2023-06", "2023-10", cargar_montos())

    assert all(m.suplemento_smvm is None for m in resultado.meses)
    # Julio y agosto 2023 tuvieron un refuerzo escalonado, fuera de la fórmula del contrato.
    assert [m.bono_previsional is not None for m in resultado.meses] == [False, False, True, True]


@pytest.mark.parametrize(
    ("haber", "bono"),
    [("105712.61", "55000.00"), ("140000.00", "20712.61"), ("170000.00", "0.00")],
)
def test_ayuda_de_enero_2024(haber, bono):
    """Decreto 116/2023: $ 55.000 hasta $ 105.712,61 y, por encima, hasta $ 160.712,61."""
    resultado = calcular_movilidad(Decimal(haber), "2023-12", "2024-01", cargar_montos())

    assert resultado.meses[0].bono_previsional == Decimal(bono)


def test_suplemento_del_minimo_en_2018():
    """82 % de $ 9.500 (Res. 3-E/2017) = $ 7.790,00; el mínimo de marzo 2018 es $ 7.660,42."""
    resultado = calcular_movilidad(
        Decimal("7660.42"), "2018-03", "2018-04", cargar_montos(), treinta_anios_efectivos=True
    )
    abril = resultado.meses[-1]

    assert abril.haber == Decimal("7660.42")  # la Ley 27.426 no ajusta en abril
    assert abril.suplemento_smvm == Decimal("129.58")
    assert abril.bono_previsional is None  # no hay bono cargado antes de marzo 2024
