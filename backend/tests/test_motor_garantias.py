from datetime import date
from decimal import Decimal

import pytest

from motor.garantias import (
    MOTIVO_VIA,
    bono_previsional,
    garantias_del_alta,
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
    resultado = suplemento_smvm(Decimal("171283.31"), smvm.vigente("2024-04"), aplica=True)

    assert (resultado.aplica, resultado.piso) == (True, Decimal("181262.64"))
    assert resultado.monto == Decimal("9979.33")
    assert resultado.norma == (
        "Ley 24.241 art. 125 bis · Res. SSS 25-E/2017 · Res. CNEPYSMVM 9/2024 art. 1 inc. a"
    )


def test_sin_derecho_no_hay_suplemento_y_la_formula_dice_por_que(smvm):
    motivo = MOTIVO_VIA["moratoria"]
    resultado = suplemento_smvm(Decimal("171283.31"), smvm.vigente("2024-04"), False, motivo)

    assert (resultado.aplica, resultado.monto) == (False, Decimal(0))
    assert resultado.formula == motivo
    assert "via_acceso" not in resultado.a_contrato()
    assert "meses_aportes_efectivos" not in resultado.a_contrato()


def test_el_bono_suma_el_suplemento_y_las_otras_prestaciones(bonos):
    """Decreto 1296/2026 arts. 3 y 4: H es la suma de todas las prestaciones del titular."""
    resultado = bono_previsional(
        Decimal("400000.00"), MINIMO_NOV_2026, bonos.de("2026-11"), Decimal("0"), Decimal("80000")
    )

    assert resultado.haber_considerado == Decimal("480000.00")
    assert resultado.monto == Decimal("34158.46")
    assert resultado.formula.startswith(
        "H = $ 400.000,00 (haber) + $ 80.000,00 (otras prestaciones) = $ 480.000,00; máx(0; "
    )


def test_el_suplemento_rige_desde_enero_2018(smvm, bonos):
    """Res. SSS 25-E/2017 art. 1: aunque el SMVM de julio 2017 esté cargado, no hay suplemento."""
    antes = garantias_del_alta(
        Decimal("7246.64"), "2017-12", Decimal("7246.64"), smvm.vigente("2017-12"), None, True
    )
    desde = garantias_del_alta(
        Decimal("7246.64"), "2018-01", Decimal("7246.64"), smvm.vigente("2018-01"), None, True
    )

    assert antes.suplemento is None
    assert desde.suplemento.monto == Decimal("543.36")  # 82 % de $ 9.500 − $ 7.246,64
    assert desde.total(Decimal("7246.64")) == Decimal("7790.00")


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


def test_sin_treinta_anios_no_informa_suplemento_y_sin_decreto_no_hay_bono():
    resultado = calcular_movilidad(Decimal("100000.00"), "2022-05", "2022-09", cargar_montos())

    assert all(m.suplemento_smvm is None for m in resultado.meses)
    # Junio a agosto 2022 no tuvieron bono previsional.
    assert [m.bono_previsional is not None for m in resultado.meses] == [False, False, False, True]


@pytest.mark.parametrize(
    ("haber", "bono"),
    [
        ("43352.59", "7000.00"),  # hasta el mínimo: tramo 1 completo (art. 3 a)
        ("45000.00", "5352.59"),  # franja de compensación hasta $ 50.352,59 (art. 4)
        ("60000.00", "4000.00"),  # hasta dos mínimos: tramo 2 (art. 3 b)
        ("88000.00", "2705.18"),  # franja de compensación hasta $ 90.705,18 (art. 5)
        ("95000.00", "0.00"),
    ],
)
def test_refuerzo_en_dos_tramos_del_decreto_532_2022(bonos, haber, bono):
    resultado = bono_previsional(Decimal(haber), Decimal("43352.59"), bonos.de("2022-09"))

    assert resultado.monto == Decimal(bono)
    assert resultado.formula.count("mín(") == 2


def test_subsidio_de_agosto_2021_con_umbral_de_dos_minimos(bonos):
    """Decreto 481/2021: $ 5.000 hasta $ 46.129,40 (dos mínimos) y hasta $ 51.129,40 después."""
    minimo = Decimal("23064.70")

    assert bono_previsional(Decimal("40000.00"), minimo, bonos.de("2021-08")).monto == 5000
    assert bono_previsional(Decimal("48000.00"), minimo, bonos.de("2021-08")).monto == Decimal(
        "3129.40"
    )


@pytest.mark.parametrize(
    ("haber", "bono"),
    [("105712.61", "55000.00"), ("140000.00", "20712.61"), ("170000.00", "0.00")],
)
def test_ayuda_de_enero_2024(haber, bono):
    """Decreto 116/2023: $ 55.000 hasta $ 105.712,61 y, por encima, hasta $ 160.712,61."""
    resultado = calcular_movilidad(Decimal(haber), "2023-12", "2024-01", cargar_montos())

    assert resultado.meses[0].bono_previsional == Decimal(bono)


def test_la_movilidad_informa_el_suplemento_desde_enero_2018():
    """El SMVM de julio 2017 ($ 8.860) ya superaba el mínimo, pero el suplemento no regía."""
    resultado = calcular_movilidad(
        Decimal("7246.64"), "2017-09", "2018-02", cargar_montos(), treinta_anios_efectivos=True
    )
    suplementos = {m.periodo: m.suplemento_smvm for m in resultado.meses}

    assert suplementos == {
        "2017-10": None,
        "2017-11": None,
        "2017-12": None,
        "2018-01": Decimal("543.36"),
        "2018-02": Decimal("543.36"),
    }


def test_suplemento_del_minimo_en_2018():
    """82 % de $ 9.500 (Res. 3-E/2017) = $ 7.790,00; el mínimo de marzo 2018 es $ 7.660,42."""
    resultado = calcular_movilidad(
        Decimal("7660.42"), "2018-03", "2018-04", cargar_montos(), treinta_anios_efectivos=True
    )
    abril = resultado.meses[-1]

    assert abril.haber == Decimal("7660.42")  # la Ley 27.426 no ajusta en abril
    assert abril.suplemento_smvm == Decimal("129.58")
    assert abril.bono_previsional is None  # no hay bono cargado antes de marzo 2024
