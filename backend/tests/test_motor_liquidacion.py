"""Liquidación de sentencias con datos ficticios sobre las tablas oficiales."""

from datetime import date
from decimal import Decimal

import pytest

from motor import DatosFaltantes, ErrorDeSolicitud
from motor.liquidacion import (
    PagoReconocido,
    SolicitudLiquidacion,
    haberes_maximos,
    liquidar_sentencia,
)
from motor.movilidad import Tramo, calcular_movilidad
from tablas import cargar_montos
from tablas.indices import cargar_series
from tablas.montos_historicos import cargar_bases_anteriores, cargar_montos_anteriores
from tablas.movilidad import cargar_movilidad_historica
from tablas.tasa_pasiva import cargar_tasa_pasiva, ultimo_dia


@pytest.fixture(scope="module")
def montos():
    return cargar_montos()


@pytest.fixture(scope="module")
def historica():
    return cargar_movilidad_historica()


@pytest.fixture(scope="module")
def series():
    return cargar_series()


@pytest.fixture(scope="module")
def tasa():
    return cargar_tasa_pasiva()


@pytest.fixture()
def liquidar(montos, historica, series, tasa):
    def _liquidar(**datos):
        datos.setdefault("fecha_reclamo", date(2026, 8, 15))
        datos.setdefault("fecha_liquidacion", date(2026, 11, 30))
        return liquidar_sentencia(SolicitudLiquidacion(**datos), montos, tasa, historica, series)

    return _liquidar


def cobrado_legal(haber, alta, hasta, montos, historica):
    """Lo que habría cobrado con la movilidad legal: (período, haber) desde el alta."""
    resultado = calcular_movilidad(Decimal(haber), alta, hasta, montos, historica)
    return ((alta, Decimal(haber)),) + tuple((m.periodo, m.haber) for m in resultado.meses)


# --- Haber máximo ------------------------------------------------------------------------------


def test_el_maximo_de_septiembre_2004_reproduce_cada_maximo_oficial(montos, historica):
    maximos = haberes_maximos("2004-09", "2026-11", montos, historica)

    for ajuste in historica:
        if ajuste.haber_maximo:
            assert maximos[ajuste.periodo] == ajuste.haber_maximo, ajuste.periodo
    assert maximos["2024-06"] == Decimal("1392450.38")
    assert maximos["2026-11"] == Decimal("2988765.82")  # Res. ANSES 304/2026


def test_la_cadena_del_maximo_empalma_con_julio_2024(montos, historica):
    """El máximo encadenado hasta julio 2024 coincide con el de la resolución mensual."""
    cadena = calcular_movilidad(Decimal("5646.07"), "2009-03", "2024-07", montos, historica)

    assert cadena.haber_final == montos.de("2024-07").haber_maximo


def test_de_abril_1995_a_agosto_2004_el_maximo_es_el_de_la_ley_24463(montos, historica):
    """Sin movilidad en ese lapso, el máximo sigue en $ 3.100, igual que en montos_1995_2009.csv."""
    maximos = haberes_maximos("1995-04", "2004-09", montos, historica)
    anteriores = cargar_montos_anteriores(cargar_bases_anteriores())

    assert len(maximos) == 114
    assert set(maximos.values()) == {Decimal("3100.00")}
    assert all(anteriores.vigente(p).haber_maximo == maximo for p, maximo in maximos.items())


def test_maximo_antes_de_abril_1995_falta(montos, historica):
    with pytest.raises(DatosFaltantes, match="haber máximo está cargado desde 1995-04"):
        haberes_maximos("1995-03", "1995-06", montos, historica)


# --- Liquidación -------------------------------------------------------------------------------


def test_ejemplo_del_contrato(liquidar):
    resultado = liquidar(
        periodo_alta="2026-09",
        haber_inicial_judicial=Decimal("1100000.00"),
        cobrado=(("2026-09", Decimal("1000000.00")),),
    )

    mes = resultado.meses[0]
    assert mes.diferencia == Decimal("100000.00")
    assert mes.coeficiente_interes == Decimal("1.031071")  # 30/11/2026 sobre 30/09/2026
    assert mes.interes == Decimal("3107.10")
    assert resultado.total == Decimal("103107.10")


def test_diferencias_con_la_movilidad_legal_y_aguinaldo(liquidar, montos, historica):
    cobrado = cobrado_legal("1000000.00", "2025-05", "2026-10", montos, historica)
    resultado = liquidar(
        periodo_alta="2025-05",
        haber_inicial_judicial=Decimal("1100000.00"),
        cobrado=cobrado,
    )
    meses = {m.periodo: m for m in resultado.meses}

    assert len(resultado.meses) == 18
    mayo = meses["2025-05"]
    assert mayo.diferencia == Decimal("100000.00")
    junio = meses["2025-06"]
    mensual_junio = junio.haber_reajustado - junio.haber_cobrado
    assert junio.aguinaldo == (mensual_junio / 2 * 2 / 6).quantize(Decimal("0.01"))  # mayo y junio
    diciembre = meses["2025-12"]
    mensual_diciembre = diciembre.haber_reajustado - diciembre.haber_cobrado
    assert diciembre.aguinaldo == mensual_diciembre / 2  # semestre completo
    assert resultado.capital == sum(m.diferencia for m in resultado.meses)
    assert resultado.total == resultado.capital + resultado.intereses


def test_sin_aguinaldo(liquidar, montos, historica):
    cobrado = cobrado_legal("1000000.00", "2025-05", "2025-12", montos, historica)
    resultado = liquidar(
        periodo_alta="2025-05",
        haber_inicial_judicial=Decimal("1100000.00"),
        cobrado=cobrado,
        incluir_aguinaldo=False,
    )

    assert all(m.aguinaldo == 0 for m in resultado.meses)
    assert all(p.paso != "Diferencias de aguinaldo" for p in resultado.trazabilidad)


def test_intereses_desde_el_ultimo_dia_de_cada_mes(liquidar, tasa, montos, historica):
    cobrado = cobrado_legal("500000.00", "2025-01", "2025-03", montos, historica)
    resultado = liquidar(
        periodo_alta="2025-01",
        haber_inicial_judicial=Decimal("600000.00"),
        cobrado=cobrado,
    )

    febrero = resultado.meses[1]
    esperado = tasa.indice(date(2026, 11, 30)) / tasa.indice(ultimo_dia("2025-02"))
    assert febrero.coeficiente_interes == esperado.quantize(Decimal("0.000001"))
    assert febrero.interes == (febrero.diferencia * (febrero.coeficiente_interes - 1)).quantize(
        Decimal("0.01")
    )


def test_prescripcion_bienal(liquidar, montos, historica):
    cobrado = cobrado_legal("800000.00", "2024-01", "2025-06", montos, historica)
    resultado = liquidar(
        periodo_alta="2024-01",
        fecha_reclamo=date(2025, 3, 10),
        haber_inicial_judicial=Decimal("900000.00"),
        cobrado=cobrado,
    )

    assert resultado.periodo_desde == "2024-01"  # el alta es posterior a reclamo − 24 meses
    tardio = liquidar(
        periodo_alta="2024-01",
        fecha_reclamo=date(2026, 3, 10),
        haber_inicial_judicial=Decimal("900000.00"),
        cobrado=cobrado,
    )
    assert tardio.periodo_desde == "2024-03"
    prescriptos = [m for m in tardio.meses if m.prescripto]
    assert [m.periodo for m in prescriptos] == ["2024-01", "2024-02"]
    assert all(m.total == 0 and m.interes == 0 for m in prescriptos)
    assert tardio.capital == sum(m.diferencia for m in tardio.meses if not m.prescripto)
    assert "18.037" in tardio.criterio_prescripcion


def test_tope_con_quita_mayor_al_15_por_ciento(liquidar, montos):
    maximo = montos.de("2025-01").haber_maximo
    sentencia = (maximo * Decimal("1.2")).quantize(Decimal("0.01"))
    datos = {
        "periodo_alta": "2025-01",
        "haber_inicial_judicial": sentencia,
        "cobrado": (("2025-01", maximo - 100000),),
    }

    con_tope = liquidar(**datos)
    assert con_tope.meses[0].tope_aplicado
    assert con_tope.meses[0].haber_reajustado == maximo
    assert con_tope.tope.quita_maxima == Decimal("16.67")
    assert con_tope.tope.supera_umbral and con_tope.tope.aplicado
    assert any("Rapisarda" in a for a in con_tope.advertencias)

    sin_tope = liquidar(**datos, tope_declarado_inconstitucional=True)
    assert not sin_tope.meses[0].tope_aplicado
    assert sin_tope.meses[0].haber_reajustado == sentencia
    assert sin_tope.tope.supera_umbral and not sin_tope.tope.aplicado
    assert not any("Rapisarda" in a for a in sin_tope.advertencias)


def test_lo_cobrado_de_mas_no_resta(liquidar):
    resultado = liquidar(
        periodo_alta="2026-09",
        haber_inicial_judicial=Decimal("900000.00"),
        cobrado=(("2026-09", Decimal("1000000.00")),),
    )

    assert resultado.meses[0].diferencia == 0
    assert resultado.total == 0
    assert any("se toman como cero" in a for a in resultado.advertencias)


def test_tramo_de_sentencia_cambia_el_haber_reajustado(liquidar, montos, historica):
    cobrado = cobrado_legal("50000.00", "2020-12", "2024-07", montos, historica)
    galleta = liquidar(
        periodo_alta="2020-12",
        fecha_reclamo=date(2024, 8, 1),
        haber_inicial_judicial=Decimal("50000.00"),
        cobrado=cobrado,
        tramos_sentencia=(Tramo("2021-01", "2024-06", "ley_27426"),),
    )

    assert galleta.periodo_desde == "2022-08"
    paso = next(p for p in galleta.trazabilidad if p.paso.startswith("Haber reajustado"))
    assert "Ley 27.426 (por sentencia)" in paso.norma


@pytest.mark.parametrize(
    ("cambios", "mensaje"),
    [
        ({"cobrado": (("2026-08", Decimal("1.00")),)}, "anterior al alta"),
        (
            {"cobrado": (("2026-09", Decimal("1.00")), ("2026-11", Decimal("1.00")))},
            "consecutivos",
        ),
        ({"cobrado": (("2026-12", Decimal("1.00")),)}, "posterior a la fecha de liquidación"),
        ({"fecha_reclamo": date(2026, 12, 1)}, "posterior a la de la liquidación"),
        ({"haber_inicial_judicial": Decimal("0.00")}, "mayor que cero"),
    ],
)
def test_solicitudes_incoherentes(liquidar, cambios, mensaje):
    datos = {
        "periodo_alta": "2026-09",
        "haber_inicial_judicial": Decimal("1100000.00"),
        "cobrado": (("2026-09", Decimal("1000000.00")),),
    } | cambios

    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        liquidar(**datos)


def test_fecha_de_liquidacion_sin_tasa_cargada(liquidar):
    with pytest.raises(DatosFaltantes, match="tasa pasiva"):
        liquidar(
            periodo_alta="2026-09",
            fecha_liquidacion=date(2027, 6, 30),
            haber_inicial_judicial=Decimal("1100000.00"),
            cobrado=(("2026-09", Decimal("1000000.00")),),
        )


def test_sentencia_badaro_contra_lo_cobrado_con_la_ley_24463(liquidar, montos, historica):
    """Alta 2001-12 de $ 1.000: ANSES pagó el 11 % de 2006 y el 13 % de 2007; Badaro, el índice."""
    cobrado = cobrado_legal("1000.00", "2001-12", "2007-03", montos, historica)
    resultado = liquidar(
        periodo_alta="2001-12",
        haber_inicial_judicial=Decimal("1000.00"),
        cobrado=tuple((p, h) for p, h in cobrado if p >= "2005-01"),
        tramos_sentencia=(Tramo("2002-01", "2006-12", "badaro"),),
        fecha_reclamo=date(2007, 2, 15),
        fecha_liquidacion=date(2008, 6, 30),
        incluir_aguinaldo=False,
    )
    meses = {m.periodo: m for m in resultado.meses}

    assert (meses["2005-03"].haber_reajustado, meses["2005-03"].haber_cobrado) == (
        Decimal("1317.00"),
        Decimal("1000.00"),  # $ 1.000: sin suplemento del Decreto 1199/2004
    )
    assert meses["2006-06"].diferencia == Decimal("1584.00") - Decimal("1110.00")
    assert meses["2007-01"].diferencia == Decimal("2127.79") - Decimal("1254.30")
    assert meses["2005-01"].prescripto and not meses["2005-03"].prescripto  # reclamo 02/2007


# --- Liquidación judicial (#105) ---------------------------------------------------------------

DESDE_2020 = (Tramo("2020-01", "2024-06", "ley_27426"),)
"""Sintético: la Ley 27.426 desde enero 2020 hace que la curva supere el piso en varios meses."""
GALLETA = (Tramo("2021-01", "2024-06", "ley_27426"),)
"""El alcance del título en Galleta: enero 2021 a junio 2024."""


def _galleta(liquidar, montos, historica, **cambios):
    """Haber judicial de $ 24.000 en diciembre 2019 contra lo cobrado sobre $ 18.000 (con el tramo
    sintético desde 2020; `tramos_sentencia=GALLETA` usa el del título)."""
    cobrado = cobrado_legal("18000.00", "2019-12", "2024-07", montos, historica)
    datos = {
        "periodo_alta": "2019-12",
        "fecha_reclamo": date(2024, 3, 1),
        "haber_inicial_judicial": Decimal("24000.00"),
        "cobrado": tuple((p, h) for p, h in cobrado if p >= "2024-02"),
        "tramos_sentencia": DESDE_2020,
    }
    return liquidar(**(datos | cambios))


def test_pauta_judicial_debajo_y_encima_de_la_legal_y_pago_reconocido(liquidar, montos, historica):
    """Pedido #159: un mes con la pauta judicial por debajo de la legal, uno por encima y uno con un
    pago ya reconocido."""
    pago = PagoReconocido("2024-07", Decimal("10000.00"), "Pago a cuenta (ficticio)")
    resultado = _galleta(liquidar, montos, historica, pagos_reconocidos=(pago,))
    meses = {m.periodo: m for m in resultado.meses}
    debajo, encima, con_pago = meses["2024-04"], meses["2024-03"], meses["2024-07"]

    # Abril 2024: la Ley 27.426 no ajusta y la legal suma el 27,40 %; rige el piso legal.
    assert debajo.haber_judicial == Decimal("236969.71") < debajo.piso_legal
    assert debajo.haber_reajustado == debajo.piso_legal == Decimal("280796.25")
    assert debajo.diferencia == Decimal("280796.25") - Decimal("214639.16")
    # Marzo 2024: la curva de la sentencia supera el piso legal.
    assert encima.haber_reajustado == encima.haber_judicial == Decimal("236969.71")
    assert encima.piso_legal == Decimal("220405.22")
    assert encima.diferencia == Decimal("236969.71") - Decimal("168476.58")
    # Julio 2024: el pago se descuenta una sola vez, de su mes.
    assert con_pago.pago_reconocido == Decimal("10000.00")
    assert con_pago.diferencia == Decimal("360141.31") - Decimal("270149.42") - Decimal("10000")
    assert [m.periodo for m in resultado.meses if m.pago_reconocido] == ["2024-07"]

    pasos = {p.paso: p for p in resultado.trazabilidad}
    assert pasos["Meses en que rige el piso legal"].valor == "2024-04, 2024-05"
    assert pasos["Pagos ya reconocidos"].valor == "10000.00"
    assert "pagos reconocidos ya descontados" in pasos["Capital"].formula


def test_sin_tramo_recalculado_no_hay_piso_legal(liquidar, montos, historica):
    resultado = _galleta(liquidar, montos, historica, tramos_sentencia=())

    assert all(m.piso_legal is None and m.haber_judicial is None for m in resultado.meses)
    assert not any(p.paso == "Meses en que rige el piso legal" for p in resultado.trazabilidad)


def test_los_subsidios_se_descuentan_solo_si_el_fallo_los_abarca(liquidar, montos, historica):
    subsidios = (("2024-03", Decimal("35968.72")),)
    informados = _galleta(liquidar, montos, historica, subsidios=subsidios)
    abarcados = _galleta(
        liquidar, montos, historica, subsidios=subsidios, fallo_abarca_subsidios=True
    )
    marzo_informado = next(m for m in informados.meses if m.periodo == "2024-03")
    marzo_abarcado = next(m for m in abarcados.meses if m.periodo == "2024-03")
    diferencia = Decimal("236969.71") - Decimal("168476.58")

    assert marzo_informado.subsidios == Decimal("35968.72")
    assert marzo_informado.descuento_subsidios is None
    assert marzo_informado.diferencia == diferencia
    assert marzo_abarcado.descuento_subsidios == Decimal("35968.72")
    assert marzo_abarcado.diferencia == diferencia - Decimal("35968.72")
    paso = next(p for p in informados.trazabilidad if p.paso == "Subsidios y bonos cobrados")
    assert paso.formula == "Se informan y no se descuentan de la diferencia"


def test_un_pago_mayor_que_la_diferencia_no_pasa_a_otro_mes(liquidar):
    resultado = liquidar(
        periodo_alta="2026-09",
        haber_inicial_judicial=Decimal("1100000.00"),
        cobrado=(("2026-09", Decimal("1000000.00")),),
        pagos_reconocidos=(PagoReconocido("2026-09", Decimal("150000.00"), "Acuerdo (ficticio)"),),
    )

    mes = resultado.meses[0]
    assert (mes.pago_reconocido, mes.diferencia, resultado.total) == (
        Decimal("100000.00"),
        Decimal(0),
        Decimal(0),
    )
    assert any("el excedente no se traslada" in a for a in resultado.advertencias)


def _pago(periodo, monto="1.00", concepto="Pago (ficticio)"):
    return PagoReconocido(periodo, Decimal(monto), concepto)


@pytest.mark.parametrize(
    ("cambios", "mensaje"),
    [
        ({"pagos_reconocidos": (_pago("2026-09"), _pago("2026-09"))}, "repiten 2026-09"),
        ({"pagos_reconocidos": (_pago("2026-08"),)}, "fuera de los meses cobrados"),
        ({"pagos_reconocidos": (_pago("2026-09", "0.00"),)}, "mayor que cero"),
        ({"pagos_reconocidos": (_pago("2026-09", concepto=" "),)}, "necesita su concepto"),
        ({"subsidios": (("2026-08", Decimal(1)),)}, "fuera de los meses cobrados"),
        ({"subsidios": (("2026-09", Decimal(-1)),)}, "no pueden ser negativos"),
    ],
)
def test_pagos_y_subsidios_incoherentes(liquidar, cambios, mensaje):
    datos = {
        "periodo_alta": "2026-08",
        "haber_inicial_judicial": Decimal("1100000.00"),
        "cobrado": (("2026-09", Decimal("1000000.00")),),
    } | cambios

    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        liquidar(**datos)


@pytest.mark.parametrize(("indice", "variacion"), [("indec", "88.57"), ("pauta_anses", "88.30")])
def test_badaro_descuenta_una_sola_vez_los_aumentos_que_reemplaza(
    liquidar, montos, historica, indice, variacion
):
    """El suplemento del Decreto 1199/2004 está en lo cobrado y no en la curva de la sentencia."""
    cobrado = cobrado_legal("800.00", "2001-12", "2007-03", montos, historica)
    resultado = liquidar(
        periodo_alta="2001-12",
        haber_inicial_judicial=Decimal("800.00"),
        cobrado=tuple((p, h) for p, h in cobrado if p >= "2003-01"),
        tramos_sentencia=(Tramo("2002-01", "2006-12", "badaro", indice_badaro=indice),),
        fecha_reclamo=date(2005, 1, 15),
        fecha_liquidacion=date(2008, 6, 30),
        incluir_aguinaldo=False,
    )
    meses = {m.periodo: m for m in resultado.meses}
    pasos = {p.paso: p for p in resultado.trazabilidad}

    assert pasos["Variación de Badaro"].valor == variacion
    aumentos = pasos["Aumentos generales que reemplaza la sentencia"]
    assert aumentos.valor == "2"
    assert "Decreto 1199/2004" in aumentos.formula and "Decreto 764/2006" in aumentos.formula
    assert meses["2004-08"].haber_cobrado == Decimal("800.00")
    assert meses["2004-09"].haber_cobrado == Decimal("880.00")  # + 10 % del Decreto 1199/2004
    assert meses["2004-09"].haber_judicial == meses["2004-08"].haber_judicial  # no lo suma
    assert meses["2004-09"].diferencia == meses["2004-09"].haber_judicial - Decimal("880.00")
    assert meses["2003-01"].prescripto is False  # reclamo 01/2005: desde 2003-01


def test_liquidacion_con_alta_anterior_a_abril_1995_y_regla_del_titulo(liquidar):
    tramo = Tramo(
        "1994-01",
        "1995-03",
        "titulo",
        ajustes=(("1994-04", Decimal("3.28")),),
        norma="3,28 % en abril de cada año (criterio Chocobar)",
        fuente="Sentencia ficticia, considerando 6",
    )
    resultado = liquidar(
        periodo_alta="1993-12",
        haber_inicial_judicial=Decimal("450.00"),
        cobrado=tuple((p, Decimal("450.00")) for p in ("1995-04", "1995-05", "1995-06")),
        tramos_sentencia=(tramo,),
        fecha_reclamo=date(1996, 1, 10),
        fecha_liquidacion=date(1997, 12, 31),
        incluir_aguinaldo=False,
    )

    assert [m.diferencia for m in resultado.meses] == [Decimal("14.76")] * 3  # 464,76 − 450,00
    paso = next(p for p in resultado.trazabilidad if p.paso.startswith("Haber reajustado"))
    assert "Regla del título" in paso.norma


def test_galleta_con_el_alcance_del_titulo_queda_en_el_piso_legal(liquidar, montos, historica):
    """Regresión de #167: con enero 2021, marzo 2024 deja de usar la curva judicial."""
    resultado = _galleta(liquidar, montos, historica, tramos_sentencia=GALLETA)
    marzo = next(m for m in resultado.meses if m.periodo == "2024-03")

    assert marzo.haber_judicial == Decimal("216787.81")
    assert marzo.piso_legal == marzo.haber_reajustado == Decimal("220405.22")
    assert all(m.haber_reajustado == m.piso_legal for m in resultado.meses)


def test_los_subsidios_fuera_de_los_tramos_no_se_descuentan(liquidar, montos, historica):
    """El fallo concilia los pagos del lapso que manda recalcular: julio 2024 queda afuera."""
    subsidios = (("2024-06", Decimal("17620.85")), ("2024-07", Decimal("15431.40")))
    resultado = _galleta(
        liquidar,
        montos,
        historica,
        tramos_sentencia=GALLETA,
        subsidios=subsidios,
        fallo_abarca_subsidios=True,
    )
    meses = {m.periodo: m for m in resultado.meses}

    assert meses["2024-06"].descuento_subsidios == Decimal("17620.85")
    assert meses["2024-07"].subsidios == Decimal("15431.40")
    assert meses["2024-07"].descuento_subsidios == Decimal(0)
    assert meses["2024-07"].diferencia == (
        meses["2024-07"].haber_reajustado - meses["2024-07"].haber_cobrado
    )
    assert any(
        a.startswith("En 2024-07, fuera de los tramos de la sentencia")
        for a in resultado.advertencias
    )


def test_sin_tramos_los_subsidios_se_descuentan_en_todos_los_meses(liquidar, montos, historica):
    subsidios = (("2024-07", Decimal("15431.40")),)
    resultado = _galleta(
        liquidar,
        montos,
        historica,
        tramos_sentencia=(),
        subsidios=subsidios,
        fallo_abarca_subsidios=True,
    )

    julio = next(m for m in resultado.meses if m.periodo == "2024-07")
    assert julio.descuento_subsidios == Decimal("15431.40")


def _junio_2026(liquidar, cobrado, suplemento=None):
    datos = {
        "periodo_alta": "2025-12",
        "haber_inicial_judicial": Decimal("1200000.00"),
        "cobrado": (("2026-06", cobrado),),
    }
    if suplemento is not None:
        datos["suplementos"] = (("2026-06", suplemento),)
    return liquidar(**datos)


def test_el_suplemento_cobrado_no_reduce_la_diferencia_de_aguinaldo(liquidar):
    """#110: debido 120, cobrado 90 y suplemento 10 dan 20 en el mes y 15 de aguinaldo."""
    debido = _junio_2026(liquidar, Decimal("0.00")).meses[0].haber_reajustado
    cobrado = debido - Decimal("300000.00")  # 120 − 90 = 30, a escala de $ 100.000
    resultado = _junio_2026(liquidar, cobrado, Decimal("100000.00"))
    junio = resultado.meses[0]

    assert junio.descuento_suplemento == Decimal("100000.00")
    assert junio.aguinaldo == Decimal("150000.00")  # 50 % de la diferencia ordinaria
    assert junio.diferencia == Decimal("200000.00") + Decimal("150000.00")
    pasos = {p.paso: p for p in resultado.trazabilidad}
    assert pasos["Suplemento del art. 125 bis cobrado"].valor == "100000.00"
    assert "el suplemento cobrado no la reduce" in pasos["Diferencias de aguinaldo"].formula
    assert "el suplemento cobrado" in pasos["Capital"].formula
    # Sumado al haber cobrado, el suplemento habría bajado también el aguinaldo a $ 100.000.
    sumado = _junio_2026(liquidar, cobrado + Decimal("100000.00")).meses[0]
    assert sumado.diferencia == Decimal("200000.00") + Decimal("100000.00")


def test_el_suplemento_mayor_que_la_diferencia_no_pasa_al_aguinaldo(liquidar):
    debido = _junio_2026(liquidar, Decimal("0.00")).meses[0].haber_reajustado
    resultado = _junio_2026(liquidar, debido - Decimal("30000.00"), Decimal("50000.00"))
    junio = resultado.meses[0]

    assert junio.descuento_suplemento == Decimal("30000.00")
    assert junio.diferencia == junio.aguinaldo == Decimal("15000.00")
    assert any(a.startswith("En 2026-06 el suplemento cobrado") for a in resultado.advertencias)


@pytest.mark.parametrize(
    ("suplementos", "mensaje"),
    [
        ((("2026-05", Decimal(1)),), "fuera de los meses cobrados"),
        ((("2026-06", Decimal(-1)),), "no puede ser negativo"),
    ],
)
def test_suplemento_cobrado_incoherente(liquidar, suplementos, mensaje):
    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        liquidar(
            periodo_alta="2025-12",
            haber_inicial_judicial=Decimal("1200000.00"),
            cobrado=(("2026-06", Decimal("900000.00")),),
            suplementos=suplementos,
        )
