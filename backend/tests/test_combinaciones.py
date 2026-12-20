"""T-166: el ejemplo del docente con servicios diferenciales."""

from fractions import Fraction

from tests.contrato import ejemplo, errores_contra

DORADO = "haber-inicial-docente-diferencial"


def test_el_ejemplo_cumple_el_contrato_y_su_cuenta_cierra():
    assert errores_contra("HaberInicialSolicitud", ejemplo(f"{DORADO}.solicitud.json")) == []
    resultado = ejemplo(f"{DORADO}.resultado.json")
    assert errores_contra("HaberInicialResultado", resultado) == []

    pasos = {p["paso"]: p["valor"] for p in resultado["trazabilidad"]}
    # 8 comunes, 12 docentes (57 años y 25 de servicios) y 10 en una mina (50 y 25), en meses.
    equivalentes = (8 + Fraction(12 * 30, 25) + Fraction(10 * 30, 25)) * 12
    edad = (60 - Fraction(3 * 12, 25) - Fraction(10 * 10, 25)) * 12
    assert pasos["Años equivalentes (prorrateo docente)"] == f"{int(equivalentes) / 12:.2f}"
    assert pasos["Edad exigida (prorrateo docente)"] == f"{int(edad) / 12:.2f}"
    assert all(r["cumple"] for r in resultado["requisitos"])
