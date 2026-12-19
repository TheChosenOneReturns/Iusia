from dataclasses import replace
from datetime import date
from decimal import Decimal

import pytest

from motor import Afiliado, ErrorDeSolicitud, Remuneracion
from motor.retiro_invalidez import (
    AVISO_REQUISITOS,
    AVISO_SIMULACION,
    SIN_SUPLEMENTO_IRREGULAR,
    SolicitudRetiroInvalidez,
    calcular_retiro_invalidez,
    ingreso_base,
)
from tablas import cargar_montos
from tablas.garantias import cargar_bonos, cargar_smvm
from tablas.periodos import sumar_meses
from tests.contrato import errores_contra


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


class FuenteFija:
    """Coeficiente y tope de prueba."""

    def __init__(self, coeficiente: str = "1", tope: str = "1000000"):
        self._coeficiente = Decimal(coeficiente)
        self._tope = Decimal(tope)

    def coeficiente(self, periodo, fecha_cese, criterio):
        return self._coeficiente

    def base_imponible_maxima(self, periodo):
        return self._tope


def mensuales(desde: str, meses: int, monto: str, tipo="dependencia"):
    return tuple(Remuneracion(sumar_meses(desde, i), Decimal(monto), tipo) for i in range(meses))


def caso(**cambios) -> SolicitudRetiroInvalidez:
    """Varón de 51 años, aportante regular, 70 % de incapacidad, en modo simulación."""
    base = SolicitudRetiroInvalidez(
        periodo_alta="2026-11",
        fecha_invalidez=date(2026, 9, 30),
        condicion_aportante="regular",
        porcentaje_incapacidad=Decimal("70"),
        afiliado=Afiliado("varon", date(1975, 3, 10)),
        ingreso_base=Decimal("1000000.00"),
    )
    return replace(base, **cambios)


# --- Ingreso base -----------------------------------------------------------------------------


def test_ingreso_base_toma_el_mes_de_la_invalidez_y_los_59_anteriores():
    # 70 meses desde 2020-12: los 10 primeros quedan fuera de la ventana 2021-10 a 2026-09.
    remuneraciones = mensuales("2020-12", 10, "999999") + mensuales("2021-10", 60, "1000")

    ib = ingreso_base(remuneraciones, date(2026, 9, 30), FuenteFija("2"), "oficial")

    assert (ib.desde, ib.hasta, ib.meses) == ("2021-10", "2026-09", 60)
    assert ib.valor == Decimal("2000")


def test_ingreso_base_topea_cada_mes_y_suma_empleos_simultaneos():
    remuneraciones = (
        *mensuales("2026-01", 9, "1000"),
        Remuneracion("2026-05", Decimal("600")),  # segundo empleo: 1600 > tope 1500
    )

    ib = ingreso_base(remuneraciones, date(2026, 9, 30), FuenteFija("1", "1500"), "oficial")

    assert ib.meses == 9
    assert ib.meses_con_tope == 1
    assert ib.valor == (Decimal(8 * 1000 + 1500) / 9)


def test_ingreso_base_no_cuenta_los_meses_sin_remuneracion():
    remuneraciones = mensuales("2026-01", 3, "1000") + mensuales("2026-07", 3, "4000")

    ib = ingreso_base(remuneraciones, date(2026, 9, 30), FuenteFija(), "oficial")

    assert ib.meses == 6
    assert ib.valor == Decimal(2500)


def test_ingreso_base_suma_las_rentas_de_autonomos_sin_actualizarlas():
    remuneraciones = mensuales("2026-07", 3, "1000") + mensuales("2026-07", 3, "500", "autonomo")

    ib = ingreso_base(remuneraciones, date(2026, 9, 30), FuenteFija("2"), "oficial")

    assert ib.meses == 3
    assert ib.meses_autonomos == 3
    assert ib.valor == Decimal(2 * 1000 + 500)


def test_ingreso_base_sin_remuneraciones_en_la_ventana():
    with pytest.raises(ErrorDeSolicitud, match="2021-10 y 2026-09"):
        ingreso_base(mensuales("2010-01", 12, "1000"), date(2026, 9, 30), FuenteFija(), "oficial")


# --- Haber ------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("condicion", "porcentaje", "haber"),
    [("regular", "70", "700000.00"), ("irregular_con_derecho", "50", "500000.00")],
)
def test_haber_es_el_porcentaje_del_ingreso_base(noviembre, condicion, porcentaje, haber):
    resultado = calcular_retiro_invalidez(caso(condicion_aportante=condicion), noviembre)

    contrato = resultado.a_contrato()
    assert contrato["porcentaje_aplicado"] == porcentaje
    assert contrato["haber_inicial"] == contrato["haber_sin_topes"] == haber
    assert errores_contra("RetiroInvalidezResultado", contrato) == []


def test_haber_se_calcula_sobre_el_ingreso_base_redondeado(noviembre):
    remuneraciones = mensuales("2026-07", 2, "1000") + (
        Remuneracion("2026-09", Decimal("1000.02")),
    )
    solicitud = caso(ingreso_base=None, remuneraciones=remuneraciones)

    resultado = calcular_retiro_invalidez(solicitud, noviembre, FuenteFija()).a_contrato()

    # IB = 3000,02 / 3 = 1000,0066… → 1000,01; 0,70 × 1000,01 = 700,007 → 700,01
    # (sobre el IB sin redondear daría 700,00).
    assert resultado["meses_computados"] == 3
    assert resultado["ingreso_base"] == "1000.01"
    assert resultado["haber_sin_topes"] == "700.01"
    assert (resultado["haber_inicial"], resultado["tope_aplicado"]) == ("444158.46", "minimo")


def test_modo_simulacion_no_informa_meses_y_lo_avisa(noviembre):
    contrato = calcular_retiro_invalidez(caso(), noviembre).a_contrato()

    assert "meses_computados" not in contrato
    assert contrato["trazabilidad"][0]["formula"] == "Informado por el usuario (modo simulación)"
    assert AVISO_SIMULACION in contrato["advertencias"]


def test_debajo_del_piso_cobra_el_haber_minimo(noviembre):
    """Ley 24.241 art. 125 (#83): 0,70 × $ 100.000 = $ 70.000, debajo del mínimo de noviembre."""
    resultado = calcular_retiro_invalidez(caso(ingreso_base=Decimal("100000")), noviembre)

    assert resultado.haber_sin_topes == Decimal("70000.00")
    assert resultado.haber_inicial == Decimal("444158.46") == noviembre.haber_minimo
    assert resultado.tope_aplicado == "minimo"
    paso = resultado.trazabilidad[-1]
    assert (paso.paso, paso.valor) == ("Haber inicial", "444158.46")
    assert paso.formula == "mín($ 2.988.765,82; máx($ 444.158,46; $ 70.000,00))"
    assert paso.norma.startswith("Ley 24.241 art. 125 · Ley 24.463 art. 9 inc. 3 · Res. ANSES")


def test_sobre_el_techo_cobra_el_haber_maximo(noviembre):
    """Ley 24.463 art. 9 inc. 3 (#83): 0,70 × $ 9.000.000 = $ 6.300.000, sobre el máximo."""
    resultado = calcular_retiro_invalidez(caso(ingreso_base=Decimal("9000000")), noviembre)

    assert resultado.haber_sin_topes == Decimal("6300000.00")
    assert resultado.haber_inicial == Decimal("2988765.82") == noviembre.haber_maximo
    assert resultado.tope_aplicado == "maximo"


def test_entre_los_topes_no_cambia_y_ya_no_avisa_criterio_pendiente(noviembre):
    resultado = calcular_retiro_invalidez(caso(ingreso_base=Decimal("1000000")), noviembre)

    assert resultado.haber_inicial == resultado.haber_sin_topes == Decimal("700000.00")
    assert resultado.tope_aplicado == "ninguno"
    assert not any("pendiente de revisión" in a for a in resultado.advertencias)


# --- Requisitos -------------------------------------------------------------------------------


def test_incapacidad_menor_al_66_por_ciento_no_cumple(noviembre):
    resultado = calcular_retiro_invalidez(caso(porcentaje_incapacidad=Decimal("65.5")), noviembre)

    incapacidad = resultado.requisitos[0]
    assert not incapacidad.cumple
    assert incapacidad.detalle == "65,5 % de incapacidad; se exige 66 % o más."
    assert AVISO_REQUISITOS in resultado.advertencias


def test_quien_ya_alcanzo_la_edad_jubilatoria_no_cumple(noviembre):
    mujer_de_60 = Afiliado("mujer", date(1966, 9, 30))

    resultado = calcular_retiro_invalidez(caso(afiliado=mujer_de_60), noviembre)

    edad = resultado.requisitos[1]
    assert not edad.cumple
    assert edad.detalle == (
        "60 años a la invalidez; ya alcanzó los 60 de la jubilación ordinaria (mujer)."
    )


@pytest.mark.parametrize("porcentaje", ["-1", "100.5"])
def test_incapacidad_fuera_de_rango(noviembre, porcentaje):
    with pytest.raises(ErrorDeSolicitud, match="entre 0 y 100"):
        calcular_retiro_invalidez(caso(porcentaje_incapacidad=Decimal(porcentaje)), noviembre)


def test_sin_ingreso_base_ni_remuneraciones(noviembre):
    with pytest.raises(ErrorDeSolicitud, match="remuneraciones o el ingreso base"):
        calcular_retiro_invalidez(caso(ingreso_base=None), noviembre)


def test_montos_de_otro_periodo(noviembre):
    with pytest.raises(ErrorDeSolicitud, match="alta"):
        calcular_retiro_invalidez(caso(periodo_alta="2026-10"), noviembre)


# --- Suplemento del art. 125 bis y bono (T-45, #110) ------------------------------------------


def con_garantias(s, montos):
    smvm, bono = cargar_smvm().vigente("2026-11"), cargar_bonos().de("2026-11")
    return calcular_retiro_invalidez(s, montos, smvm=smvm, bono=bono)


def test_el_retiro_con_aportes_regulares_tiene_el_suplemento(noviembre):
    """Res. SSS 25-E/2017 art. 2 inc. b); el 82 % del SMVM queda debajo del mínimo."""
    r = con_garantias(caso(ingreso_base=Decimal("500000.00")), noviembre)

    assert r.haber_inicial == noviembre.haber_minimo
    assert r.garantias.suplemento.aplica
    assert r.garantias.suplemento.monto == 0
    assert r.garantias.bono.monto == Decimal("70000.00")  # mínimo: bono completo
    assert r.total_mensual == Decimal("514158.46")
    assert errores_contra("RetiroInvalidezResultado", r.a_contrato()) == []


def test_el_irregular_con_derecho_no_tiene_el_suplemento(noviembre):
    r = con_garantias(caso(condicion_aportante="irregular_con_derecho"), noviembre)

    assert not r.garantias.suplemento.aplica
    assert r.garantias.suplemento.formula == SIN_SUPLEMENTO_IRREGULAR


def test_la_otra_prestacion_entra_en_el_bono_del_retiro(noviembre):
    s = caso(ingreso_base=Decimal("500000.00"), otras_prestaciones=Decimal("317256.04"))
    r = con_garantias(s, noviembre)

    assert r.garantias.bono.haber_considerado == Decimal("761414.50")
    assert r.garantias.bono.monto == 0
    assert r.total_mensual == noviembre.haber_minimo


def test_otras_prestaciones_negativas_son_un_error_en_el_retiro(noviembre):
    with pytest.raises(ErrorDeSolicitud, match="otras prestaciones no puede ser negativo"):
        calcular_retiro_invalidez(caso(otras_prestaciones=Decimal("-0.01")), noviembre)


def test_sin_smvm_ni_bono_solo_informa_el_total(noviembre):
    datos = calcular_retiro_invalidez(caso(), noviembre).a_contrato()

    assert "suplemento_smvm" not in datos and "bono_previsional" not in datos
    assert datos["total_mensual"] == datos["haber_inicial"]
