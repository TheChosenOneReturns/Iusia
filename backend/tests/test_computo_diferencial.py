"""Bonificaciones y prorrateo entre varias actividades diferenciales (T-140, #94).

Las cuentas se comparan con las normas: Decreto 4257/68 art. 3, el ejemplo de la Circular ANSeS (GP)
62/93 (leída en una copia no oficial) y el procedimiento del Decreto 8525/68 art. 16, t.o. 1975.
"""

from fractions import Fraction

import pytest

from motor.computo_diferencial import (
    CATEGORIAS_VUELO,
    Tramo,
    anios_equivalentes_de,
    bonificacion_por_vuelo,
    prorratear,
    texto_dias,
    texto_fraccion,
)
from motor.tipos import HorasVuelo


def dias(anios=0, meses=0, sueltos=0) -> int:
    return anios * 360 + meses * 30 + sueltos


# --- Horas de vuelo -------------------------------------------------------------------------------


def test_las_horas_por_anio_son_las_del_decreto():
    assert [(c.inciso, c.horas_por_anio) for c in CATEGORIAS_VUELO] == [
        ("a", 400),
        ("b", 600),
        ("c", 620),
        ("d", 775),
        ("e", 1000),
    ]


@pytest.mark.parametrize("categoria", CATEGORIAS_VUELO, ids=lambda c: c.categoria)
def test_cada_categoria_suma_un_anio_con_sus_horas(categoria):
    horas = [HorasVuelo(categoria.categoria, categoria.horas_por_anio * 3)]

    bonificacion = bonificacion_por_vuelo(dias(20), horas)

    assert bonificacion.dias == dias(3)
    assert not bonificacion.con_tope
    assert bonificacion.norma == f"Decreto 4257/68 art. 3 inc. {categoria.inciso})"


def test_el_ejemplo_de_la_circular_62_93():
    """20 años y 12.552 horas de trabajo aéreo: 31a 4m 16d quedan en 25a 8m 8d."""
    bonificacion = bonificacion_por_vuelo(dias(20), [HorasVuelo("trabajo_aereo", 12552)])

    assert bonificacion.sin_tope == dias(31, 4, 16)
    assert bonificacion.dias == dias(25, 8, 8)
    assert dias(20) + bonificacion.dias == dias(45, 8, 8)
    assert bonificacion.limite_literal == dias(20)
    assert bonificacion.con_tope
    assert bonificacion.norma.endswith("Circular ANSeS (GP) 62/93")
    assert "queda en 25 años, 8 meses y 8 días" in bonificacion.formula


@pytest.mark.parametrize(
    ("horas", "esperado", "con_tope"),
    [(8000, dias(20), False), (8400, dias(20, 6), True)],  # igual al tiempo simple, y más
)
def test_el_tope_actua_cuando_la_bonificacion_pasa_del_tiempo_simple(horas, esperado, con_tope):
    bonificacion = bonificacion_por_vuelo(dias(20), [HorasVuelo("trabajo_aereo", horas)])

    assert (bonificacion.dias, bonificacion.con_tope) == (esperado, con_tope)


def test_una_fraccion_no_se_redondea_a_un_anio():
    """7 meses de vuelo son 7 meses, no un año (art. 3)."""
    bonificacion = bonificacion_por_vuelo(dias(20), [HorasVuelo("auxiliar", 583)])

    assert texto_dias(bonificacion.dias) == "6 meses y 29 días"


def test_se_suman_las_horas_de_cada_funcion():
    horas = [
        HorasVuelo("auxiliar", 1500),
        HorasVuelo("piloto_solo", 620),
        HorasVuelo("auxiliar", 500),
    ]

    bonificacion = bonificacion_por_vuelo(dias(20), horas)

    assert bonificacion.dias == dias(3)
    assert bonificacion.formula == "620 h / 620 + 2.000 h / 1.000 = 3 años"
    assert bonificacion.norma == "Decreto 4257/68 art. 3 incs. c), e)"


def test_sin_horas_no_hay_bonificacion():
    assert bonificacion_por_vuelo(dias(20), []) is None


@pytest.mark.parametrize(
    ("valor", "texto"),
    [
        (0, "0 días"),
        (1, "1 día"),
        (dias(1), "1 año"),
        (dias(0, 1, 2), "1 mes y 2 días"),
        (dias(31, 4, 16), "31 años, 4 meses y 16 días"),
    ],
)
def test_texto_de_un_tiempo_en_dias(valor, texto):
    assert texto_dias(valor) == texto


# --- Prorrateo entre actividades ------------------------------------------------------------------

ART_1 = (55, 30)
ART_2 = (50, 25)


def tramo(limites, anios, meses=0):
    return Tramo(*limites, anios * 12 + meses)


def test_con_los_anios_justos_se_prorratea_la_edad_de_cada_una():
    cuenta = prorratear([tramo((55, 25), 10), tramo(ART_2, 10)], 6 * 12, 65)

    assert cuenta.equivalentes == 30  # 6 + 12 + 12
    assert cuenta.edad_meses == 55 * 12  # 65 − 10 × 10 / 25 − 15 × 10 / 25
    assert cuenta.excedente == 0


def test_lo_que_sobra_sale_de_la_que_exige_mas_anios():
    """Decreto 8525/68 art. 16 inc. c): 15 + 15 × 30 / 25 = 33; los 3 salen de las de 30 años."""
    cuenta = prorratear([tramo(ART_1, 15), tramo(ART_2, 15)], 0, 65)

    assert cuenta.equivalentes == 33
    assert cuenta.considerados == (12, 15)
    assert cuenta.edad_meses == 52 * 12  # 65 − 10 × 12 / 30 − 15 × 15 / 25


def test_a_igual_antiguedad_sobran_primero_los_comunes():
    """Los comunes exigen 30 años, como las tareas del art. 1, y más edad."""
    cuenta = prorratear([tramo(ART_1, 20), tramo(ART_2, 10)], 5 * 12, 65)

    assert cuenta.equivalentes == 37
    assert cuenta.comunes_considerados == 0
    assert cuenta.considerados == (18, 10)


def test_un_regimen_de_30_anios_y_mas_edad_que_la_general_sale_primero():
    """En las mujeres, el camionero autónomo exige 60 años, igual que el régimen general."""
    cuenta = prorratear([tramo((60, 30), 10), tramo(ART_1, 25)], 0, 60)

    assert cuenta.considerados == (5, 25)
    assert cuenta.edad_meses == round((60 - Fraction(5 * 25, 30)) * 12)


def test_la_edad_pierde_la_fraccion_menor_de_un_mes():
    """Decreto 8525/68 art. 16 inc. e): 65 − 15 × 7 / 25 − 10 × 8 / 30 = 58,1333… años."""
    cuenta = prorratear([tramo(ART_2, 7), tramo(ART_1, 8)], 14 * 12, 65)

    assert cuenta.equivalentes == Fraction(152, 5)  # 30,40
    exacta = Fraction(cuenta.edad_meses, 12)
    assert exacta <= 65 - 15 * Fraction(7, 25) - 10 * Fraction(8, 30) < exacta + Fraction(1, 12)


def test_si_faltan_anios_lo_que_falta_va_con_la_edad_general():
    """Como en una sola actividad: los años que faltan no bajan la edad."""
    cuenta = prorratear([tramo(ART_1, 6), tramo(ART_2, 5)], 0, 65)

    assert cuenta.equivalentes == 12
    assert cuenta.edad_meses == 60 * 12  # 65 − 10 × 6 / 30 − 15 × 5 / 25


def test_con_una_sola_actividad_da_la_formula_de_siempre():
    cuenta = prorratear([tramo(ART_2, 15)], 12 * 12, 65)

    assert cuenta.equivalentes == 30
    assert cuenta.edad_meses == 56 * 12  # 65 − 15 × 15 / 25


def test_los_anios_equivalentes_van_hacia_abajo():
    assert str(anios_equivalentes_de(100, 27)) == "9.25"  # 8,3333 × 30 / 27 = 9,2592
    assert texto_fraccion(Fraction(25, 3)) == "8,33"
