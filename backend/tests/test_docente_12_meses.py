"""T-185: el aviso de los 12 meses en el cargo docente al cese (circular PREV-11-51 de ANSES)."""

from datetime import date
from decimal import Decimal

import pytest

from motor import calcular_haber_inicial
from motor.criterios import DOCENTE_12_MESES_EN_EL_CARGO, registrar
from motor.regimenes_especiales import aviso_12_meses
from motor.tipos import (
    Afiliado,
    CargoEspecial,
    DatosRegimenEspecial,
    Servicio,
    SolicitudHaberInicial,
)
from tablas import cargar_montos

CESE = date(2026, 10, 31)


def cargo(nombre: str, desde: str, hasta: str, remuneracion: int) -> CargoEspecial:
    return CargoEspecial(
        nombre, date.fromisoformat(desde), date.fromisoformat(hasta), Decimal(remuneracion)
    )


MAESTRO = cargo("Maestro de grado", "2000-03-01", "2026-02-28", 1_500_000)
VICE = cargo("Vicedirector", "2026-03-01", "2026-10-31", 1_900_000)
HORAS = cargo("Horas cátedra", "2010-03-01", "2026-10-31", 400_000)


@pytest.mark.parametrize("desde", ["2025-11-01", "2020-03-01"])
def test_con_12_meses_al_cese_no_hay_aviso(desde):
    """Noviembre 2025 a octubre 2026 son 12 meses justos."""
    assert aviso_12_meses((MAESTRO, cargo("Vicedirector", desde, "2026-10-31", 1)), CESE) is None


def test_con_11_meses_avisa():
    once = cargo("Vicedirector", "2025-12-01", "2026-10-31", 1_900_000)
    assert "Vicedirector (11 meses)" in aviso_12_meses((MAESTRO, once), CESE)


def test_la_base_de_la_circular_reemplaza_solo_el_cargo_corto():
    """Las horas cátedra tienen más de 12 meses y se quedan: $ 1.500.000 + $ 400.000."""
    aviso = aviso_12_meses((MAESTRO, VICE, HORAS), CESE)

    assert "la base sería $ 1.900.000,00 y el 82 %, $ 1.558.000,00" in aviso
    assert "en lugar de $ 2.300.000,00 y $ 1.886.000,00" in aviso


def test_toma_el_anterior_mas_reciente_con_12_meses():
    """El interinato de 5 meses no los tiene: vale el de maestro, no el más viejo de preceptor."""
    preceptor = cargo("Preceptor", "1996-03-01", "2000-02-28", 900_000)
    maestro = cargo("Maestro de grado", "2000-03-01", "2025-09-30", 1_500_000)
    interino = cargo("Secretario interino", "2025-10-01", "2026-02-28", 1_700_000)

    aviso = aviso_12_meses((preceptor, maestro, interino, VICE), CESE)

    assert "los tenga (Maestro de grado)" in aviso


def test_sin_un_cargo_anterior_pide_cargarlo():
    aviso = aviso_12_meses((VICE,), CESE)

    assert "no hay uno cargado" in aviso
    assert "la base sería" not in aviso


def test_dos_filas_seguidas_del_mismo_cargo_suman_meses():
    filas = (
        cargo("Vicedirector", "2025-03-01", "2026-02-28", 1_800_000),
        cargo("Vicedirector", "2026-03-01", "2026-10-31", 1_900_000),
    )
    assert aviso_12_meses(filas, CESE) is None


def test_el_haber_sigue_la_ley_y_no_cambia():
    datos = DatosRegimenEspecial(
        cargos=(MAESTRO, VICE), anios_servicios_regimen=26, anios_frente_a_alumnos=20
    )
    with registrar() as usados:
        resultado = calcular_haber_inicial(
            SolicitudHaberInicial(
                periodo_alta="2026-11",
                fecha_cese=CESE,
                prestacion="jubilacion_ordinaria",
                afiliado=Afiliado("varon", date(1964, 5, 20)),
                servicios=(Servicio(date(2000, 3, 1), CESE, "dependencia"),),
                promedio_actualizado=Decimal("1200000.00"),
                regimen="docente",
                regimen_especial=datos,
            ),
            cargar_montos().de("2026-11"),
        )

    assert resultado.regimen_especial.base == VICE.remuneracion
    assert resultado.haber_inicial == VICE.remuneracion * Decimal("0.82")
    assert any("PREV-11-51" in a for a in resultado.advertencias)
    assert DOCENTE_12_MESES_EN_EL_CARGO in usados
