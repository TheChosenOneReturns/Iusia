from decimal import Decimal

import pytest

from motor.movilidad import calcular_movilidad
from tablas import MontosMensuales, SinDatos, cargar_montos
from tablas.montos_historicos import cargar_montos_historicos, montos_del_mes
from tablas.movilidad import cargar_movilidad_historica


@pytest.fixture(scope="module")
def historicos():
    return cargar_montos_historicos()


@pytest.fixture(scope="module")
def montos():
    return cargar_montos()


@pytest.fixture(scope="module")
def movilidad():
    return cargar_movilidad_historica()


def pares(historicos):
    filas = list(historicos)
    return zip(filas, filas[1:], strict=False)


def test_una_fila_por_resolucion_de_2009_a_2024(historicos):
    filas = list(historicos)
    assert len(filas) == 46
    assert (filas[0].vigente_desde, filas[-1].vigente_desde) == ("2009-03", "2024-06")


def test_cada_haber_minimo_sale_de_encadenar_el_anterior(historicos, montos, movilidad):
    for anterior, fila in pares(historicos):
        cadena = calcular_movilidad(
            anterior.haber_minimo, anterior.vigente_desde, fila.vigente_desde, montos, movilidad
        )
        assert cadena.haber_final == fila.haber_minimo, fila.vigente_desde


def test_cada_haber_maximo_sale_de_encadenar_el_anterior(historicos, montos, movilidad):
    for anterior, fila in pares(historicos):
        cadena = calcular_movilidad(
            anterior.haber_maximo, anterior.vigente_desde, fila.vigente_desde, montos, movilidad
        )
        assert cadena.haber_final == fila.haber_maximo, fila.vigente_desde


def test_los_minimos_coinciden_con_las_anclas_de_la_movilidad(historicos, movilidad):
    for ajuste in movilidad:
        if ajuste.haber_minimo and ajuste.periodo <= "2024-06":
            assert historicos.vigente(ajuste.periodo).haber_minimo == ajuste.haber_minimo


@pytest.mark.parametrize(
    ("campo", "excepciones"),
    [
        # Res. ANSES 76/2020: la base subió 9,38 % por RIPTE (Res. MTEySS 139/2020).
        ("base_imponible_minima", {"2020-03": Decimal("9.38")}),
        ("base_imponible_maxima", {"2020-03": Decimal("9.38")}),
        # Decreto 104/2021: fijó la PBU de marzo 2021 al integrar la suma fija de 2020.
        ("pbu", {"2021-03": Decimal("15.5493")}),
    ],
)
def test_bases_y_pbu_suben_con_la_movilidad_del_mes(historicos, movilidad, campo, excepciones):
    """Control de transcripción: cada salto es la movilidad oficial de su mes."""
    for anterior, fila in pares(historicos):
        previo = getattr(anterior, campo)
        salto = (getattr(fila, campo) / previo - 1) * 100
        # El redondeo al centavo pesa más en los montos chicos de 2009 (1 centavo / $ 268).
        tolerancia = Decimal("0.0005") + 1 / previo
        esperado = excepciones.get(fila.vigente_desde, movilidad.de(fila.vigente_desde).movilidad)
        assert abs(salto - esperado) < tolerancia, (fila.vigente_desde, campo)


def test_empalma_con_la_tabla_mensual_en_julio_2024(historicos, montos):
    junio, julio = historicos.vigente("2024-06"), montos.de("2024-07")
    for campo in ("haber_minimo", "haber_maximo", "base_imponible_minima", "base_imponible_maxima"):
        actualizado = (getattr(junio, campo) * Decimal("1.0418")).quantize(Decimal("0.01"))
        assert actualizado == getattr(julio, campo), campo
    assert (junio.pbu * Decimal("1.0418")).quantize(Decimal("0.01")) == julio.pbu


def test_vigente_devuelve_el_mes_consultado(historicos):
    agosto = historicos.vigente("2022-08")

    assert (agosto.periodo, agosto.vigente_desde) == ("2022-08", "2022-06")
    assert agosto.pbu == Decimal("17165.96")  # Res. ANSES 133/2022
    assert agosto.norma == "Res. ANSES 133/2022"


def test_antes_de_marzo_2009_no_hay_montos(historicos):
    with pytest.raises(SinDatos, match="2009-03"):
        historicos.vigente("2009-02")


def test_notas_de_las_resoluciones_con_erratas(historicos):
    assert "con once centavos" in historicos.vigente("2009-03").nota
    assert "orden inverso" in historicos.vigente("2011-03").nota


def test_montos_del_mes_elige_la_tabla(historicos, montos):
    assert isinstance(montos_del_mes("2024-07", montos, historicos), MontosMensuales)
    junio = montos_del_mes("2024-06", montos, historicos)
    assert junio.vigente_desde == "2024-06"
    assert junio.haber_minimo == Decimal("206931.10")


def test_articulos_de_cada_epoca(historicos):
    assert historicos.vigente("2015-09").articulo_pbu == "art. 8"  # Res. ANSES 396/2015
    assert historicos.vigente("2015-09").articulos_haberes == "arts. 5 y 6"
    assert historicos.vigente("2019-12").articulo_pbu == "art. 4"  # Res. ANSES 279/2019
    assert historicos.vigente("2019-12").articulos_haberes == "arts. 1 y 2"
