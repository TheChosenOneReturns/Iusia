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


def test_bonos_de_un_solo_tramo_desde_2020(bonos):
    periodos = [b.periodo for b in bonos]
    desde_2023 = periodos[2:]

    assert periodos[:3] == ["2020-04", "2021-12", "2023-09"] and periodos[-1] == "2026-11"
    assert all(sumar_meses(a, 1) == b for a, b in zip(desde_2023, desde_2023[1:], strict=False))
    maximos = {b.periodo: b.maximo for b in bonos}  # art. 1 de cada decreto
    assert (maximos["2020-04"], maximos["2021-12"]) == (Decimal("3000.00"), Decimal("8000.00"))
    assert maximos["2023-11"] == Decimal("37000.00") and maximos["2024-02"] == Decimal("55000.00")
    assert {m for p, m in maximos.items() if p >= "2024-03"} == {Decimal("70000.00")}


def test_el_umbral_es_el_haber_minimo_del_mes(bonos):
    """Hasta junio 2024 la tabla guarda el umbral en pesos: es el haber mínimo de cada mes."""
    montos, historicos = cargar_montos(), cargar_montos_historicos()
    con_umbral = [b for b in bonos if b.umbral is not None]

    assert {b.periodo for b in con_umbral} == {b.periodo for b in bonos if b.periodo < "2024-07"}
    for bono in con_umbral:
        assert bono.umbral == montos_del_mes(bono.periodo, montos, historicos).haber_minimo


def test_normas_del_bono(bonos):
    assert bonos.de("2026-11").norma_maximo == "Decreto 1296/2026 art. 1"
    assert bonos.de("2026-11").norma == "Decreto 1296/2026 arts. 1, 3 y 4"
    assert bonos.de("2024-04").norma.endswith("(arts. 3 y 4 según el Decreto 282/2024)")
    assert bonos.de("2023-10").norma == "Decreto 442/2023 arts. 1 y 3"
    assert bonos.de("2020-04").norma == "Decreto 309/2020 arts. 1 y 2"
    assert bonos.de("2023-08") is None  # bono escalonado: fuera de la fórmula del contrato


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
            "periodo,maximo,umbral,decreto,articulos,modificado_por,fuente_url,nota\n"
            '2024-07,70000.00,,177,"1, 3 y 4",,https://x.gob.ar,\n',
            "decreto inválido",
        ),
        (
            "bono_previsional.csv",
            "periodo,maximo,umbral,decreto,articulos,modificado_por,fuente_url,nota\n"
            '2024-03,70000.00,,177/2024,"1, 3 y 4",,https://x.gob.ar,\n',
            "hace falta el umbral",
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
