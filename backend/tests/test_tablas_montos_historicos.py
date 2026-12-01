from decimal import Decimal

import pytest

from motor.movilidad import calcular_movilidad
from tablas import MontosMensuales, SinDatos, cargar_montos
from tablas.montos_historicos import (
    ADVERTENCIA_ANTES_DE_2009,
    cargar_bases_anteriores,
    cargar_montos_anteriores,
    cargar_montos_historicos,
    montos_del_mes,
)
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


# --- Bases imponibles de 1994 a 2009 -----------------------------------------------------------


@pytest.fixture(scope="module")
def anteriores():
    return cargar_bases_anteriores()


def test_bases_de_febrero_1994_a_febrero_2009(anteriores):
    filas = list(anteriores)
    assert len(filas) == 16
    assert (filas[0].vigente_desde, filas[-1].vigente_desde) == ("1994-02", "2008-07")
    assert filas[0].base_imponible_minima is None  # todavía no había base mínima


def test_la_maxima_es_20_veces_la_minima(anteriores):
    """Ley 24.241 art. 9: máximo de 60 AMPO (o MOPRE) y mínimo de 3, hasta marzo 2007."""
    for fila in anteriores:
        if fila.base_imponible_minima and fila.vigente_desde < "2007-04":
            assert fila.base_imponible_maxima == 20 * fila.base_imponible_minima, fila.vigente_desde


@pytest.mark.parametrize(
    ("periodo", "mopre"),
    [
        ("2007-04", "75"),  # Ley 26.222 art. 9
        ("2007-09", "84.375"),  # Decreto 1346/2007 art. 5
        ("2008-03", "90.70"),  # Decreto 279/2008 art. 5
        ("2008-07", "97.50"),  # Decreto 279/2008 art. 5
    ],
)
def test_topes_en_mopre_de_80_pesos(anteriores, periodo, mopre):
    assert anteriores.vigente(periodo).base_imponible_maxima == Decimal(mopre) * 80


def test_empalma_con_la_res_135_2009(anteriores, historicos):
    """Marzo 2009: las bases de julio 2008 suben la movilidad de 11,69 %."""
    julio, marzo = anteriores.vigente("2009-02"), historicos.vigente("2009-03")
    factor = Decimal("1.1169")
    assert (julio.base_imponible_maxima * factor).quantize(Decimal("0.01")) == (
        marzo.base_imponible_maxima
    )
    assert (julio.base_imponible_minima * factor).quantize(Decimal("0.01")) == (
        marzo.base_imponible_minima
    )


def test_sin_tope_antes_de_febrero_1994(anteriores):
    with pytest.raises(SinDatos, match="1994-02"):
        anteriores.vigente("1994-01")


# --- Montos del alta de 1995 a 2009 (criterio ANSES) -------------------------------------------


@pytest.fixture(scope="module")
def montos_anteriores(anteriores):
    return cargar_montos_anteriores(anteriores)


def test_montos_de_abril_1995_a_febrero_2009(montos_anteriores):
    filas = list(montos_anteriores)
    assert len(filas) == 14
    assert (filas[0].vigente_desde, filas[-1].vigente_desde) == ("1995-04", "2008-07")
    assert all(f.advertencia == ADVERTENCIA_ANTES_DE_2009 for f in filas)


def test_la_pbu_es_2_5_ampo_hasta_1997_y_200_pesos_despues(montos_anteriores, anteriores):
    """Ley 24.241 art. 20: PBU de 2,5 AMPO; el AMPO es la base máxima (60 AMPO) / 60."""
    for fila in montos_anteriores:
        ampo = anteriores.vigente(fila.vigente_desde).base_imponible_maxima / 60
        if fila.vigente_desde < "1997-10":
            assert fila.pbu == (ampo * Decimal("2.5")).quantize(Decimal("0.01")), fila.vigente_desde
        else:
            assert fila.pbu == Decimal("200.00")  # 2,5 MOPRE de $ 80


def test_el_maximo_encadena_los_aumentos_por_decreto(montos_anteriores):
    """$ 3.100 (Ley 24.463) con 11 %, 13 %, 12,5 %, 7,5 % y 7,5 % (2006 a 2008)."""
    maximos = [f.haber_maximo for f in montos_anteriores]
    cadena = [Decimal("3100.00")]
    for aumento in ("1.11", "1.13", "1.125", "1.075", "1.075"):
        cadena.append((cadena[-1] * Decimal(aumento)).quantize(Decimal("0.01")))
    assert sorted(set(maximos)) == cadena


def test_los_montos_empalman_con_la_res_135_2009(montos_anteriores, historicos):
    """Marzo 2009: mínimo y máximo suben 11,69 %; la PBU pasa a $ 326 con esa movilidad."""
    febrero, marzo = montos_anteriores.vigente("2009-02"), historicos.vigente("2009-03")
    factor = Decimal("1.1169")
    assert (febrero.haber_minimo * factor).quantize(Decimal("0.01")) == marzo.haber_minimo
    assert (febrero.haber_maximo * factor).quantize(Decimal("0.01")) == marzo.haber_maximo
    # Res. SSS 6/2009 art. 5: PBU de $ 326 (Ley 26.417 art. 4) con la movilidad de marzo 2009;
    # la Res. ANSES 135/2009 la publica truncada al centavo.
    assert (Decimal("326") * factor).quantize(Decimal("0.01"), rounding="ROUND_DOWN") == marzo.pbu


def test_vigente_combina_montos_y_bases_de_la_epoca(montos_anteriores):
    junio = montos_anteriores.vigente("2005-06")

    assert junio.periodo == "2005-06"
    assert (junio.haber_minimo, junio.haber_maximo, junio.pbu) == (
        Decimal("308.00"),
        Decimal("3100.00"),
        Decimal("200.00"),
    )
    assert junio.base_imponible_maxima == Decimal("4800.00")
    assert "Decreto 1199/2004" in junio.cita_haberes


def test_antes_de_la_ley_24463_no_hay_montos(montos_anteriores):
    with pytest.raises(SinDatos, match="1995-04"):
        montos_anteriores.vigente("1995-03")


def test_montos_del_mes_elige_la_tabla_de_cada_epoca(montos, historicos, montos_anteriores):
    assert (
        montos_del_mes("2008-12", montos, historicos, montos_anteriores).vigente_desde == "2008-07"
    )
    assert montos_del_mes("2009-03", montos, historicos, montos_anteriores).advertencia == ""
