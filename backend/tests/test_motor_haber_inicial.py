from dataclasses import replace
from datetime import date
from decimal import Decimal

import pytest

from motor import (
    Afiliado,
    DatosFaltantes,
    ErrorDeSolicitud,
    Hijos,
    Remuneracion,
    Servicio,
    SolicitudHaberInicial,
    calcular_haber_inicial,
)
from motor.garantias import MOTIVO_VIA
from motor.haber_inicial import AVISO_REQUISITOS, AVISO_TOPE_ANIOS
from tablas import cargar_montos
from tablas.garantias import cargar_bonos, cargar_smvm
from tablas.periodos import sumar_meses
from tests.contrato import VERSION_DATOS_DORADA, ejemplo, errores_contra, sin_criterios

PC_10 = Servicio(date(1984, 7, 15), date(1994, 7, 14), "dependencia")
PAP_25 = Servicio(date(2001, 11, 1), date(2026, 10, 31), "dependencia")
PAP_20 = Servicio(date(2006, 11, 1), date(2026, 10, 31), "dependencia")
PAP_30 = Servicio(date(1996, 11, 1), date(2026, 10, 31), "dependencia")


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


def caso(**cambios) -> SolicitudHaberInicial:
    """Caso dorado del informe técnico (sección 3), modificable por campo."""
    base = SolicitudHaberInicial(
        periodo_alta="2026-11",
        fecha_cese=date(2026, 10, 31),
        prestacion="jubilacion_ordinaria",
        afiliado=Afiliado("varon", date(1961, 5, 20)),
        servicios=(PC_10, PAP_25),
        promedio_actualizado=Decimal("2000000.00"),
    )
    return replace(base, **cambios)


class FuenteFija:
    """Coeficientes y topes de prueba."""

    def __init__(self, coeficiente: str, tope: str):
        self._coeficiente = Decimal(coeficiente)
        self._tope = Decimal(tope)

    def coeficiente(self, periodo, fecha_cese, criterio):
        return self._coeficiente

    def base_imponible_maxima(self, periodo):
        return self._tope


def mensuales(desde: str, meses: int, monto: str, tipo="dependencia"):
    return tuple(Remuneracion(sumar_meses(desde, i), Decimal(monto), tipo) for i in range(meses))


# --- Caso dorado ------------------------------------------------------------------------------


def test_caso_dorado_coincide_con_el_ejemplo_del_contrato(noviembre):
    smvm, bono = cargar_smvm().vigente("2026-11"), cargar_bonos().de("2026-11")
    version = VERSION_DATOS_DORADA
    resultado = calcular_haber_inicial(
        caso(), noviembre, version_datos=version, smvm=smvm, bono=bono
    ).a_contrato()

    assert resultado == sin_criterios(ejemplo("haber-inicial.resultado.json"))


def test_caso_dorado_cumple_el_esquema_del_contrato(noviembre):
    resultado = calcular_haber_inicial(caso(), noviembre).a_contrato()

    assert errores_contra("HaberInicialResultado", resultado) == []


def test_la_solicitud_de_prueba_es_la_del_ejemplo_del_contrato():
    solicitud = ejemplo("haber-inicial.solicitud.json")
    s = caso()

    assert solicitud["periodo_alta"] == s.periodo_alta
    assert solicitud["fecha_cese"] == s.fecha_cese.isoformat()
    assert solicitud["promedio_actualizado"] == str(s.promedio_actualizado)
    assert [(x["desde"], x["hasta"]) for x in solicitud["servicios"]] == [
        (sv.desde.isoformat(), sv.hasta.isoformat()) for sv in s.servicios
    ]


# --- Topes ------------------------------------------------------------------------------------


def test_haber_bajo_sube_al_minimo(noviembre):
    r = calcular_haber_inicial(caso(promedio_actualizado=Decimal("100000.00")), noviembre)

    assert r.haber_sin_topes == Decimal("203182.22") + Decimal("15000.00") + Decimal("37500.00")
    assert r.haber_inicial == noviembre.haber_minimo
    assert r.tope_aplicado == "minimo"


def test_haber_alto_baja_al_maximo(noviembre):
    r = calcular_haber_inicial(caso(promedio_actualizado=Decimal("5500000.00")), noviembre)

    assert r.haber_sin_topes == Decimal("3090682.22")
    assert r.haber_inicial == noviembre.haber_maximo
    assert r.tope_aplicado == "maximo"


def test_la_pc_no_supera_0_208_haberes_minimos_por_anio(noviembre):
    r = calcular_haber_inicial(caso(promedio_actualizado=Decimal("7000000.00")), noviembre)

    assert r.pc == Decimal("923849.60")  # 0,208 × 444.158,46 × 10, en vez de 1.050.000
    paso_pc = next(p for p in r.trazabilidad if p.paso.startswith("Prestación Compensatoria"))
    assert paso_pc.formula.startswith("mín(")
    assert "Res. SSS 3/2021 ap. 8" in paso_pc.norma


def test_la_pap_no_tiene_tope_de_anios(noviembre):
    """#179: el tope de 35 años es de la PC; la PAP computa todos sus años (Decreto 679/95)."""
    servicios = (
        Servicio(date(1979, 7, 15), date(1994, 7, 14), "dependencia"),  # 15 años PC
        Servicio(date(1994, 7, 15), date(2026, 7, 14), "dependencia"),  # 32 años PAP
    )
    r = calcular_haber_inicial(caso(servicios=servicios), noviembre)

    assert (r.anios_pc, r.anios_pap) == (15, 32)
    assert AVISO_TOPE_ANIOS not in r.advertencias


def test_10_anios_de_pc_y_30_de_pap_suman_40_antes_del_tope_del_haber(noviembre):
    """#179: antes se recortaban 5 años; ahora la PC usa sus 10 y la PAP sus 30."""
    r = calcular_haber_inicial(caso(servicios=(PC_10, PAP_30)), noviembre)

    assert (r.anios_pc, r.anios_pap) == (10, 30)
    assert r.pc == Decimal("300000.00")  # 0,015 × 10 × 2.000.000
    assert r.pap == Decimal("900000.00")  # 0,015 × 30 × 2.000.000
    assert r.haber_sin_topes == noviembre.pbu + Decimal("1200000.00")
    assert r.haber_sin_topes < noviembre.haber_maximo
    assert r.tope_aplicado == "ninguno"
    assert AVISO_TOPE_ANIOS not in r.advertencias
    assert r.a_contrato()["anios_computados"] == {"pc": 10, "pap": 30, "total": 40}
    assert errores_contra("HaberInicialResultado", r.a_contrato()) == []
    paso = next(p for p in r.trazabilidad if p.paso == "Años computados")
    assert paso.valor == "40"
    assert paso.formula == (
        "10 años antes del 01/07/1994 (PC, hasta 35) + 30 años desde esa fecha (PAP, sin tope)"
    )


def test_mas_de_35_anios_de_pc_se_recortan_a_los_35_y_la_pap_queda_entera(noviembre):
    servicios = (
        Servicio(date(1956, 7, 1), date(1994, 6, 30), "dependencia"),  # 38 años PC
        Servicio(date(1994, 7, 1), date(2001, 6, 30), "dependencia"),  # 7 años PAP
    )
    s = caso(afiliado=Afiliado("varon", date(1938, 5, 20)), servicios=servicios)
    r = calcular_haber_inicial(s, noviembre)

    assert (r.anios_pc, r.anios_pap) == (35, 7)
    assert r.pc == Decimal("1050000.00")  # 0,015 × 35 × 2.000.000
    assert r.pap == Decimal("210000.00")  # 0,015 × 7 × 2.000.000
    assert AVISO_TOPE_ANIOS in r.advertencias
    assert r.requisitos[1].detalle == "45 años; se exigen 30."  # el art. 19 cuenta los 45
    paso = next(p for p in r.trazabilidad if p.paso == "Años computados")
    assert paso.valor == "42"
    assert paso.formula == (
        "35 de los 38 años antes del 01/07/1994 (PC, los más favorables) "
        "+ 7 años desde esa fecha (PAP, sin tope)"
    )
    assert paso.norma.endswith("Decreto 679/95 art. 24 ap. 5 d)")
    paso_pc = next(p for p in r.trazabilidad if p.paso.startswith("Prestación Compensatoria"))
    assert paso_pc.formula == "0,015 × 35 años × $ 2.000.000,00"


def test_con_servicios_mixtos_la_pc_descarta_primero_los_de_menor_promedio(noviembre):
    s = caso(
        afiliado=Afiliado("varon", date(1938, 5, 20)),
        fecha_cese=date(2004, 6, 30),
        servicios=(
            Servicio(date(1956, 7, 1), date(1974, 6, 30), "autonomo"),  # 18 años PC
            Servicio(date(1974, 7, 1), date(1994, 6, 30), "dependencia"),  # 20 años PC
            Servicio(date(1994, 7, 1), date(2004, 6, 30), "dependencia"),  # 10 años PAP
        ),
        remuneraciones=(
            *mensuales("1956-07", 216, "400000.00", "autonomo"),
            *mensuales("1994-07", 120, "1000000.00"),
        ),
        promedio_actualizado=None,
    )
    r = calcular_haber_inicial(s, noviembre, FuenteFija(coeficiente="1", tope="5000000.00"))

    assert (r.anios_pc, r.anios_pap) == (35, 10)
    paso_pc = next(p for p in r.trazabilidad if p.paso.startswith("Prestación Compensatoria"))
    assert paso_pc.formula == (
        "0,015 × 35 años × (240 meses en dependencia × $ 1.000.000,00 + "
        "180 meses como autónomo × $ 400.000,00) / 420 meses"
    )
    assert paso_pc.norma.startswith("Ley 24.241 art. 24 inc. c)")
    assert r.pc == Decimal("390000.00")
    assert r.pap == Decimal("150000.00")  # 0,015 × 10 × 1.000.000


# --- Requisitos -------------------------------------------------------------------------------


def test_mujer_se_jubila_a_los_60(noviembre):
    s = caso(afiliado=Afiliado("mujer", date(1966, 5, 20)), servicios=(PC_10, PAP_20))
    r = calcular_haber_inicial(s, noviembre)

    assert r.cumple_requisitos
    assert r.requisitos[0].detalle == "60 años al cese; se exigen 60 (mujer)."


def test_varon_de_63_no_cumple_la_edad(noviembre):
    r = calcular_haber_inicial(caso(afiliado=Afiliado("varon", date(1963, 5, 20))), noviembre)

    assert not r.requisitos[0].cumple
    assert AVISO_REQUISITOS in r.advertencias


def test_exceso_de_edad_compensa_servicios_faltantes(noviembre):
    servicios = (Servicio(date(1998, 11, 1), date(2026, 10, 31), "dependencia"),)  # 28 años
    s = caso(afiliado=Afiliado("varon", date(1957, 5, 20)), servicios=servicios)  # 69 años
    r = calcular_haber_inicial(s, noviembre)

    assert r.requisitos[1].cumple
    assert r.requisitos[1].detalle == "28 años + 2 por exceso de edad; se exigen 30."


def test_hijos_suman_anios_para_el_requisito_de_las_mujeres(noviembre):
    servicios = (Servicio(date(1998, 11, 1), date(2026, 10, 31), "dependencia"),)  # 28 años
    afiliada = Afiliado("mujer", date(1966, 5, 20), Hijos(nacidos=2))
    r = calcular_haber_inicial(caso(afiliado=afiliada, servicios=servicios), noviembre)

    assert r.requisitos[1].cumple
    assert r.requisitos[1].detalle == "28 años + 2 por hijos; se exigen 30."


def test_edad_avanzada_paga_el_70_por_ciento_de_la_pbu(noviembre):
    servicios = (Servicio(date(2014, 11, 1), date(2026, 10, 31), "dependencia"),)  # 12 años
    s = caso(
        prestacion="edad_avanzada",
        afiliado=Afiliado("varon", date(1956, 5, 20)),  # 70 años
        servicios=servicios,
        promedio_actualizado=Decimal("3000000.00"),
    )
    r = calcular_haber_inicial(s, noviembre)

    assert r.cumple_requisitos
    assert r.pbu == Decimal("142227.55")  # 0,70 × 203.182,22
    assert r.pap == Decimal("540000.00")
    assert r.haber_inicial == Decimal("682227.55")


def test_edad_avanzada_debajo_del_minimo_cobra_el_haber_minimo(noviembre):
    """Regresión (#15): el haber mínimo (art. 125) alcanza también a la edad avanzada."""
    servicios = (Servicio(date(2016, 11, 1), date(2026, 10, 31), "dependencia"),)  # 10 años
    s = caso(
        prestacion="edad_avanzada",
        afiliado=Afiliado("mujer", date(1955, 3, 10)),  # 71 años
        servicios=servicios,
        promedio_actualizado=Decimal("100000.00"),
    )
    r = calcular_haber_inicial(s, noviembre)

    assert r.cumple_requisitos
    assert r.haber_sin_topes == Decimal("157227.55")  # 142.227,55 de PBU + 15.000 de PAP
    assert (r.haber_inicial, r.tope_aplicado) == (Decimal("444158.46"), "minimo")
    assert r.trazabilidad[-1].formula == "mín($ 2.988.765,82; máx($ 444.158,46; $ 157.227,55))"


def test_anios_computados_citan_el_corte_del_01_07_1994(noviembre):
    paso = next(
        p
        for p in calcular_haber_inicial(caso(), noviembre).trazabilidad
        if p.paso == "Años computados"
    )

    assert paso.formula == (
        "10 años antes del 01/07/1994 (PC, hasta 35) + 25 años desde esa fecha (PAP, sin tope)"
    )
    assert "Decreto 679/95 art. 30" in paso.norma and "Res. SSS 3/2021 anexo III" in paso.norma
    assert paso.fuente_url.startswith("https://www.boletinoficial.gob.ar/")


# --- Promedios desde la historia laboral ------------------------------------------------------


def test_promedio_de_dependencia_actualiza_topea_y_usa_solo_120_meses(noviembre):
    remuneraciones = (
        *mensuales("2016-11", 120, "400000.00"),
        Remuneracion("2016-10", Decimal("9999999.00")),  # fuera de los 120 meses
        Remuneracion("2026-10", Decimal("800000.00")),  # empleo simultáneo: 1.200.000 > tope
    )
    s = caso(
        servicios=(Servicio(date(1996, 11, 1), date(2026, 10, 31), "dependencia"),),
        remuneraciones=remuneraciones,
        promedio_actualizado=None,
    )
    r = calcular_haber_inicial(s, noviembre, FuenteFija(coeficiente="2", tope="1000000.00"))

    # 119 × 400.000 × 2; octubre, 1.000.000 × 2, queda en el tope del cese: 1.000.000
    assert r.promedio_actualizado == Decimal("801666.67")
    assert r.pap == Decimal("360750.00")  # 0,015 × 30 × 801.666,67
    assert r.advertencias == ()


def test_sin_coeficientes_cargados_pide_el_modo_simulacion(noviembre):
    s = caso(remuneraciones=mensuales("2016-11", 120, "500000.00"), promedio_actualizado=None)

    with pytest.raises(DatosFaltantes, match="modo simulación"):
        calcular_haber_inicial(s, noviembre)


def test_autonomos_promedian_toda_la_vida_a_valores_del_cese(noviembre):
    s = caso(
        servicios=(Servicio(date(1996, 11, 1), date(2026, 10, 31), "autonomo"),),
        remuneraciones=mensuales("1996-11", 360, "400000.00", "autonomo"),
        promedio_actualizado=None,
    )
    r = calcular_haber_inicial(s, noviembre)

    assert r.pap == Decimal("180000.00")  # 0,015 × 30 × 400.000, sin coeficientes


def test_servicios_mixtos_suman_cada_promedio_por_sus_anios(noviembre):
    s = caso(
        servicios=(
            Servicio(date(1996, 11, 1), date(2016, 10, 31), "autonomo"),  # 20 años
            Servicio(date(2016, 11, 1), date(2026, 10, 31), "dependencia"),  # 10 años
        ),
        remuneraciones=(
            *mensuales("1996-11", 240, "400000.00", "autonomo"),
            *mensuales("2016-11", 120, "1000000.00"),
        ),
        promedio_actualizado=None,
    )
    r = calcular_haber_inicial(s, noviembre, FuenteFija(coeficiente="1", tope="5000000.00"))

    assert r.pap == Decimal("270000.00")  # 0,015 × (20 × 400.000 + 10 × 1.000.000)
    paso_pap = next(p for p in r.trazabilidad if p.paso.startswith("Prestación Adicional"))
    assert "+" in paso_pap.formula


# --- Validaciones -----------------------------------------------------------------------------


def test_los_montos_deben_ser_del_periodo_de_alta(noviembre):
    with pytest.raises(ErrorDeSolicitud, match="alta"):
        calcular_haber_inicial(caso(periodo_alta="2026-10"), noviembre)


def test_promedio_toma_ultimas_120_remuneraciones_aunque_haya_inactividad_al_cese(noviembre):
    remuneraciones = (
        *mensuales("2012-01", 24, "9999999.00"),  # anteriores a las últimas 120: se ignoran
        *mensuales("2014-01", 120, "500000.00"),  # últimas 120 hasta 2023-12 (vacío 2024..2026)
        Remuneracion("2026-11", Decimal("8888888.00")),  # posterior al cese 2026-10: se ignora
    )
    s = caso(
        servicios=(Servicio(date(1994, 1, 1), date(2023, 12, 31), "dependencia"),),
        remuneraciones=remuneraciones,
        promedio_actualizado=None,
        detalle_promedio=True,
    )
    r = calcular_haber_inicial(s, noviembre, FuenteFija(coeficiente="2", tope="1000000.00"))

    assert r.promedio_actualizado == Decimal("1000000.00")
    assert r.detalle_promedio is not None
    assert (r.detalle_promedio.desde, r.detalle_promedio.hasta) == ("2014-01", "2023-12")
    assert len(r.detalle_promedio.meses) == 120


def test_dependencia_toma_remuneraciones_previas_y_falla_si_no_hay_hasta_el_cese(noviembre):
    fuente = FuenteFija(coeficiente="1", tope="5000000.00")
    s_previas = caso(
        remuneraciones=mensuales("2000-01", 12, "500000.00"), promedio_actualizado=None
    )
    assert calcular_haber_inicial(s_previas, noviembre, fuente).promedio_actualizado == Decimal(
        "500000.00"
    )

    s_vacia = caso(remuneraciones=(), promedio_actualizado=None)
    with pytest.raises(ErrorDeSolicitud, match="remuneraciones"):
        calcular_haber_inicial(s_vacia, noviembre, fuente)

    s_posterior = caso(
        remuneraciones=mensuales("2026-11", 3, "500000.00"), promedio_actualizado=None
    )
    with pytest.raises(ErrorDeSolicitud, match="posterior al cese"):
        calcular_haber_inicial(s_posterior, noviembre, fuente)


def test_modo_ultimos_10_anios_calendario_ignora_anteriores_a_la_ventana_y_marca_vacios(noviembre):
    remuneraciones = (
        *mensuales("2012-01", 58, "9999999.00"),  # anteriores a 2016-11: se ignoran en este modo
        *mensuales("2016-11", 86, "500000.00"),  # 2016-11 a 2023-12 dentro de los 10 años
    )
    s = caso(
        servicios=(Servicio(date(1994, 1, 1), date(2023, 12, 31), "dependencia"),),
        remuneraciones=remuneraciones,
        promedio_actualizado=None,
        detalle_promedio=True,
        modo_promedio="ultimos_10_anios_calendario",
    )
    r = calcular_haber_inicial(s, noviembre, FuenteFija(coeficiente="2", tope="1000000.00"))

    assert r.promedio_actualizado == Decimal("1000000.00")
    assert r.detalle_promedio is not None
    assert (r.detalle_promedio.desde, r.detalle_promedio.hasta) == ("2016-11", "2026-10")
    assert len(r.detalle_promedio.meses) == 120
    assert len(r.detalle_promedio.computados) == 86
    assert r.detalle_promedio.meses[-1].computa is False


# --- Suplemento del art. 125 bis y bono (T-45, #110) ------------------------------------------


@pytest.fixture(scope="module")
def garantias_noviembre():
    return cargar_smvm().vigente("2026-11"), cargar_bonos().de("2026-11")


def con_garantias(s, montos, garantias):
    smvm, bono = garantias
    return calcular_haber_inicial(s, montos, smvm=smvm, bono=bono)


def test_accede_por_moratoria_si_sin_ella_no_cumple_los_servicios(noviembre, garantias_noviembre):
    """Res. SSS 25-E/2017: sin los 10 años de moratoria quedan 25; no tiene el suplemento."""
    s = caso(servicios=(replace(PC_10, moratoria=True), PAP_25))
    r = con_garantias(s, noviembre, garantias_noviembre)

    assert r.cumple_requisitos
    suplemento = r.suplemento_smvm
    assert (suplemento.via_acceso, suplemento.aplica) == ("moratoria", False)
    assert suplemento.meses_aportes_efectivos == 300
    assert suplemento.formula == MOTIVO_VIA["moratoria"]


def test_la_moratoria_que_no_hace_falta_no_quita_el_suplemento(noviembre, garantias_noviembre):
    moratoria = Servicio(date(1979, 7, 15), date(1984, 7, 14), "dependencia", moratoria=True)
    r = con_garantias(caso(servicios=(moratoria, PC_10, PAP_25)), noviembre, garantias_noviembre)

    assert (r.suplemento_smvm.via_acceso, r.suplemento_smvm.aplica) == ("aportes", True)
    assert r.suplemento_smvm.meses_aportes_efectivos == 420


def test_las_unidades_de_la_ley_27705_no_son_aportes_efectivos(noviembre, garantias_noviembre):
    """Criterio: los meses de la Ley 27.705 cuentan para el requisito, no como aportes."""
    unidades = replace(PC_10, moratoria=True, regimen_moratoria="ley_27705")
    r = con_garantias(caso(servicios=(unidades, PAP_25)), noviembre, garantias_noviembre)

    assert r.cumple_requisitos
    assert r.suplemento_smvm.meses_aportes_efectivos == 300
    assert r.suplemento_smvm.via_acceso == "moratoria"


def test_el_exceso_de_edad_da_el_suplemento_con_menos_de_360_meses(noviembre, garantias_noviembre):
    """Anexo, punto 1: los 30 años admiten la compensación del art. 19."""
    servicios = (Servicio(date(1998, 11, 1), date(2026, 10, 31), "dependencia"),)  # 28 años
    s = caso(afiliado=Afiliado("varon", date(1957, 5, 20)), servicios=servicios)  # 69 años
    r = con_garantias(s, noviembre, garantias_noviembre)

    assert r.suplemento_smvm.meses_aportes_efectivos == 336
    assert (r.suplemento_smvm.via_acceso, r.suplemento_smvm.aplica) == ("aportes", True)


VEINTINUEVE = (Servicio(date(1997, 11, 1), date(2026, 10, 31), "dependencia"),)  # 29 años


def test_los_anios_por_hijos_no_son_aportes_efectivos(noviembre, garantias_noviembre):
    """29 años con aportes más uno por hijos cumplen el requisito, pero no son 30 efectivos."""
    afiliada = Afiliado("mujer", date(1966, 5, 20), Hijos(nacidos=1))  # 60 años al cese
    r = con_garantias(
        caso(afiliado=afiliada, servicios=VEINTINUEVE), noviembre, garantias_noviembre
    )

    assert all(req.cumple for req in r.requisitos)
    assert r.suplemento_smvm.meses_aportes_efectivos == 348
    assert (r.suplemento_smvm.via_acceso, r.suplemento_smvm.aplica) == ("computo_por_hijos", False)
    assert r.suplemento_smvm.formula == MOTIVO_VIA["computo_por_hijos"]
    assert r.suplemento_smvm.monto == 0


def test_la_compensacion_por_edad_da_el_suplemento_aunque_haya_hijos(
    noviembre, garantias_noviembre
):
    """Anexo, punto 1: con 62 años, el exceso de edad cubre el año que faltaba sin los hijos."""
    afiliada = Afiliado("mujer", date(1964, 5, 20), Hijos(nacidos=1))
    r = con_garantias(
        caso(afiliado=afiliada, servicios=VEINTINUEVE), noviembre, garantias_noviembre
    )

    assert (r.suplemento_smvm.via_acceso, r.suplemento_smvm.aplica) == ("aportes", True)


def test_con_moratoria_y_sin_hijos_suficientes_accede_por_moratoria(noviembre, garantias_noviembre):
    """25 años con aportes, 4 de moratoria y uno por hijos: sin moratoria no llega ni con hijos."""
    afiliada = Afiliado("mujer", date(1966, 5, 20), Hijos(nacidos=1))
    servicios = (
        Servicio(date(1997, 11, 1), date(2001, 10, 31), "dependencia", moratoria=True),
        PAP_25,
    )
    r = con_garantias(caso(afiliado=afiliada, servicios=servicios), noviembre, garantias_noviembre)

    assert (r.suplemento_smvm.via_acceso, r.suplemento_smvm.aplica) == ("moratoria", False)


def test_sin_requisitos_no_hay_suplemento(noviembre, garantias_noviembre):
    s = caso(afiliado=Afiliado("varon", date(1963, 5, 20)))  # 63 años
    r = con_garantias(s, noviembre, garantias_noviembre)

    assert (r.suplemento_smvm.via_acceso, r.suplemento_smvm.aplica) == ("sin_requisitos", False)
    assert r.suplemento_smvm.formula == MOTIVO_VIA["sin_requisitos"]


def test_los_autonomos_con_aportes_son_aportes_efectivos(noviembre, garantias_noviembre):
    servicios = (
        Servicio(date(1990, 1, 1), date(1996, 10, 31), "autonomo", con_aportes=False),
        Servicio(date(1996, 11, 1), date(2026, 10, 31), "autonomo"),
    )
    r = con_garantias(caso(servicios=servicios), noviembre, garantias_noviembre)

    assert r.suplemento_smvm.meses_aportes_efectivos == 360  # la deuda de 1990-1996 no cuenta
    assert r.suplemento_smvm.aplica


def test_las_otras_prestaciones_solo_bajan_el_bono(noviembre, garantias_noviembre):
    """Concurrencia: el decreto mira la suma de prestaciones; el suplemento es por beneficio."""
    s = caso(promedio_actualizado=Decimal("100000.00"), otras_prestaciones=Decimal("35841.54"))
    r = con_garantias(s, noviembre, garantias_noviembre)

    assert r.haber_inicial == noviembre.haber_minimo
    assert r.suplemento_smvm.monto == 0
    assert r.bono_previsional.haber_considerado == Decimal("480000.00")
    assert r.bono_previsional.monto == Decimal("34158.46")
    assert r.total_mensual == Decimal("478316.92")
    assert errores_contra("HaberInicialResultado", r.a_contrato()) == []


def test_otras_prestaciones_negativas_son_un_error(noviembre):
    with pytest.raises(ErrorDeSolicitud, match="otras prestaciones no puede ser negativo"):
        calcular_haber_inicial(caso(otras_prestaciones=Decimal("-0.01")), noviembre)
