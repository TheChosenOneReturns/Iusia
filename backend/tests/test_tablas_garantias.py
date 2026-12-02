from decimal import Decimal

import pytest

from tablas import cargar_montos
from tablas.garantias import cargar_bonos, cargar_smvm
from tablas.montos import ErrorDeTabla
from tablas.montos_historicos import cargar_montos_historicos, montos_del_mes
from tablas.periodos import sumar_meses


@pytest.fixture(scope="module")
def bonos():
    return cargar_bonos()


@pytest.fixture(scope="module")
def smvm():
    return cargar_smvm()


def test_un_bono_por_mes_de_marzo_2024_a_noviembre_2026(bonos):
    periodos = [b.periodo for b in bonos]

    assert periodos[0] == "2024-03" and periodos[-1] == "2026-11"
    assert all(sumar_meses(a, 1) == b for a, b in zip(periodos, periodos[1:], strict=False))
    assert {b.maximo for b in bonos} == {Decimal("70000.00")}  # art. 1 de cada decreto


def test_el_umbral_de_2024_es_el_haber_minimo_del_mes(bonos):
    """De marzo a junio 2024 el decreto fija el umbral en pesos: es el haber mínimo del mes."""
    montos, historicos = cargar_montos(), cargar_montos_historicos()
    con_umbral = [b for b in bonos if b.umbral is not None]

    assert [b.periodo for b in con_umbral] == ["2024-03", "2024-04", "2024-05", "2024-06"]
    for bono in con_umbral:
        assert bono.umbral == montos_del_mes(bono.periodo, montos, historicos).haber_minimo


def test_normas_del_bono(bonos):
    assert bonos.de("2026-11").norma_maximo == "Decreto 1296/2026 art. 1"
    assert bonos.de("2026-11").norma == "Decreto 1296/2026 arts. 1, 3 y 4"
    assert bonos.de("2024-04").norma.endswith("(arts. 3 y 4 según el Decreto 282/2024)")
    assert bonos.de("2024-02") is None


def test_smvm_vigente_en_cada_mes(smvm):
    assert smvm.vigente("2026-11").monto == Decimal("398800.00")  # Res. CNEPYSMVM 4/2026
    assert smvm.vigente("2026-11").norma == "Res. CNEPYSMVM 4/2026 art. 1 inc. c"
    assert smvm.vigente("2024-06").monto == Decimal("234315.12")  # sigue el de mayo
    assert smvm.vigente("2025-10").monto == Decimal("322000.00")  # sigue el de agosto
    assert smvm.vigente("2024-01").monto == Decimal("156000.00")  # sigue el de diciembre 2023
    assert smvm.vigente("2019-03").norma == "Res. CNEPYSMVM 1/2019 art. 1"
    assert smvm.vigente("2017-12").monto == Decimal("8860.00")  # vigencia del art. 125 bis
    assert smvm.vigente("2017-06") is None


def test_el_smvm_nunca_baja(smvm):
    montos = [f.monto for f in smvm]

    assert montos == sorted(montos)
    assert len(smvm) == 74  # de julio 2017 a abril 2027


@pytest.mark.parametrize(
    ("archivo", "contenido", "mensaje"),
    [
        (
            "bono_previsional.csv",
            "periodo,maximo,umbral,decreto,modificado_por,fuente_url,nota\n"
            "2024-03,70000.00,,177,,https://x.gob.ar,\n",
            "decreto inválido",
        ),
        (
            "smvm.csv",
            "periodo,smvm,norma,fuente_url,nota\n2024-02,180000,Res. 4/2024,https://x.gob.ar,\n",
            "forma 123.45",
        ),
        (
            "smvm.csv",
            "periodo,smvm,norma,fuente_url,nota\n2024-03,1.00,Res. 4/2024,https://x.gob.ar,\n"
            "2024-02,1.00,Res. 4/2024,https://x.gob.ar,\n",
            "ordenados",
        ),
    ],
)
def test_filas_invalidas(tmp_path, archivo, contenido, mensaje):
    ruta = tmp_path / archivo
    ruta.write_text(contenido, encoding="utf-8")
    cargar = cargar_bonos if archivo.startswith("bono") else cargar_smvm

    with pytest.raises(ErrorDeTabla, match=mensaje):
        cargar(ruta)
