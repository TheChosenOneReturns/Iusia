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


def test_bonos_desde_abril_2020(bonos):
    periodos = [b.periodo for b in bonos]
    desde_2022 = periodos[periodos.index("2022-09") :]

    assert periodos[:6] == ["2020-04", "2021-04", "2021-05", "2021-08", "2021-12", "2022-04"]
    assert periodos[6] == "2022-05" and periodos[-1] >= "2026-12"
    assert all(sumar_meses(a, 1) == b for a, b in zip(desde_2022, desde_2022[1:], strict=False))
    maximos = {b.periodo: b.maximo for b in bonos}  # art. 1 de cada decreto
    assert (maximos["2020-04"], maximos["2021-12"]) == (Decimal("3000.00"), Decimal("8000.00"))
    assert maximos["2023-11"] == Decimal("37000.00") and maximos["2024-02"] == Decimal("55000.00")
    de_2024_a_2026 = {m for p, m in maximos.items() if "2024-03" <= p <= "2026-12"}
    assert de_2024_a_2026 == {Decimal("70000.00")}
    dos_tramos = [b.periodo for b in bonos if b.maximo_2 is not None]
    assert (dos_tramos[0], dos_tramos[-1], len(dos_tramos)) == ("2022-09", "2023-08", 12)


# Umbral de cada decreto en haberes mínimos: 1 casi siempre; 1,5 o 2 en algunos de 2021-2022.
UMBRAL_EN_MINIMOS = {"2021-04": "1.5", "2021-05": "1.5", "2021-08": "2", "2022-05": "2"}


def test_cada_umbral_sale_del_haber_minimo_del_mes(bonos):
    """Hasta junio 2024 la tabla guarda los umbrales en pesos; salen del haber mínimo del mes."""
    montos, historicos = cargar_montos(), cargar_montos_historicos()
    con_umbral = [b for b in bonos if b.umbral is not None]

    assert {b.periodo for b in con_umbral} == {b.periodo for b in bonos if b.periodo < "2024-07"}
    for bono in con_umbral:
        minimo = montos_del_mes(bono.periodo, montos, historicos).haber_minimo
        veces = Decimal(UMBRAL_EN_MINIMOS.get(bono.periodo, "1"))
        assert bono.umbral == (minimo * veces).quantize(Decimal("0.01")), bono.periodo
        if bono.umbral_2 is not None:
            assert bono.umbral_2 == 2 * minimo, bono.periodo  # segundo tramo: dos mínimos


def test_normas_del_bono(bonos):
    assert bonos.de("2026-11").norma_maximo == "Decreto 1296/2026 art. 1"
    assert bonos.de("2026-11").norma == "Decreto 1296/2026 arts. 1, 3 y 4"
    assert bonos.de("2024-04").norma.endswith("(arts. 3 y 4 según el Decreto 282/2024)")
    assert bonos.de("2023-10").norma == "Decreto 442/2023 arts. 1 y 3"
    assert bonos.de("2020-04").norma == "Decreto 309/2020 arts. 1 y 2"
    assert bonos.de("2023-08").norma == "Decreto 282/2023 arts. 1, 9, 10 y 11"  # agosto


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
    periodos = [f.periodo for f in smvm]
    assert periodos.index("2027-04") == 73  # 74 filas de julio 2017 a abril 2027


CABECERA_BONO = (
    "periodo,maximo,umbral,maximo_2,umbral_2,decreto,articulos,modificado_por,fuente_url,nota\n"
)


@pytest.mark.parametrize(
    ("archivo", "contenido", "mensaje"),
    [
        (
            "bono_previsional.csv",
            CABECERA_BONO + '2024-07,70000.00,,,,177,"1, 3 y 4",,https://x.gob.ar,\n',
            "decreto inválido",
        ),
        (
            "bono_previsional.csv",
            CABECERA_BONO + '2024-03,70000.00,,,,177/2024,"1, 3 y 4",,https://x.gob.ar,\n',
            "hace falta el umbral",
        ),
        (
            "bono_previsional.csv",
            CABECERA_BONO + '2023-03,15000.00,58665.43,5000.00,,105/2023,"1",,https://x.gob.ar,\n',
            "segundo tramo necesita",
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
