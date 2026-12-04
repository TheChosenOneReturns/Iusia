from dataclasses import replace
from datetime import date
from decimal import Decimal

import pytest

from motor import (
    Afiliado,
    ErrorDeSolicitud,
    Hijos,
    Servicio,
    SolicitudHaberInicial,
    calcular_haber_inicial,
)
from motor.haber_inicial import AVISO_REQUISITOS
from motor.regimenes_diferenciales import (
    AVISO_CEGUERA,
    AVISO_DECLARADO,
    AVISO_DISCAPACIDAD,
    AVISO_EDAD_PRORRATEADA,
    AVISO_NI_REGIMEN_GENERAL,
    AVISO_POR_REGIMEN_GENERAL,
    AVISO_REQUISITOS_DECLARADOS,
    AVISO_SIMULTANEOS,
    AVISO_SUBSIDIARIA,
    CATALOGO,
    URL_DECRETO_4257,
    URL_RES_37_2009,
    aplicar_regimen_diferencial,
    edad_construccion,
    edad_en_meses,
    inicio_de_ventana,
)
from motor.tipos import DatosRegimenEspecial, RequisitosDiferenciales
from tablas import cargar_montos
from tests.contrato import errores_contra

CESE = date(2026, 10, 31)
VARON_60_Y_6 = Afiliado("varon", date(1966, 4, 15))  # 60 años y 6 meses al cese


def servicio(desde, hasta, regimen=None, tipo="dependencia"):
    return Servicio(date(*desde), date(*hasta), tipo, True, regimen)


# El caso del ejemplo dorado: 12 años comunes y 15 rurales.
COMUN_12 = servicio((1999, 11, 1), (2011, 10, 31))
RURAL_15 = servicio((2011, 11, 1), (2026, 10, 31), "rural")


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


def calcular(noviembre, *servicios, afiliado=VARON_60_Y_6, **otros):
    solicitud = SolicitudHaberInicial(
        periodo_alta="2026-11",
        fecha_cese=CESE,
        prestacion="jubilacion_ordinaria",
        afiliado=afiliado,
        servicios=servicios,
        promedio_actualizado=Decimal("1000000.00"),
    )
    return calcular_haber_inicial(replace(solicitud, **otros), noviembre)


def diferencial(resultado) -> dict:
    return resultado.a_contrato()["regimen_diferencial"]


def requisitos(resultado) -> dict[str, bool]:
    return {r.requisito: r.cumple for r in resultado.requisitos}


# --- Prorrateo --------------------------------------------------------------------------------


def test_cada_anio_rural_vale_1_2_comunes(noviembre):
    """Ejemplo del informe técnico: 25 años contra 30."""
    resultado = calcular(noviembre, COMUN_12, RURAL_15)

    assert diferencial(resultado) == {
        "regimen": "rural",
        "metodo": "prorrateo",
        "edad_general": 65,
        "anios_generales": 30,
        "edad_regimen": 57,
        "anios_regimen": 25,
        "meses_comunes": 144,
        "meses_en_regimen": 180,
        "anios_equivalentes": "30.00",
        "edad_exigida": "60.20",
    }
    assert requisitos(resultado) == {"Edad": True, "Servicios con aportes": True}
    assert errores_contra("HaberInicialResultado", resultado.a_contrato()) == []


def test_el_haber_sigue_las_reglas_generales(noviembre):
    general = calcular(noviembre, COMUN_12, replace(RURAL_15, regimen_diferencial=None))
    rural = calcular(noviembre, COMUN_12, RURAL_15)

    assert rural.haber_inicial == general.haber_inicial == Decimal("608182.22")
    assert rural.anios_pap == general.anios_pap == 27


def test_solo_servicios_rurales_usa_los_limites_del_regimen(noviembre):
    resultado = calcular(noviembre, servicio((2001, 11, 1), (2026, 10, 31), "rural"))

    assert diferencial(resultado)["anios_equivalentes"] == "30.00"
    assert diferencial(resultado)["edad_exigida"] == "57.00"
    assert requisitos(resultado) == {"Edad": True, "Servicios con aportes": True}
    assert resultado.requisitos[0].detalle == (
        "60 años y 6 meses al cese; se exigen 57 del régimen: 25 años en el régimen cubren "
        "los 25 exigidos."
    )
    assert AVISO_EDAD_PRORRATEADA not in resultado.advertencias


def test_servicios_insuficientes_tampoco_cumplen_el_regimen_general(noviembre):
    resultado = calcular(
        noviembre,
        servicio((2006, 11, 1), (2016, 10, 31)),
        servicio((2016, 11, 1), (2026, 10, 31), "rural"),
    )

    assert diferencial(resultado)["anios_equivalentes"] == "22.00"  # 10 + 10 × 1,2
    assert "requisitos_aplicados" not in diferencial(resultado)
    assert requisitos(resultado)["Servicios con aportes"] is False
    paso = next(p for p in resultado.trazabilidad if p.paso == "Requisitos del régimen general")
    assert paso.valor == "no cumple"
    assert paso.formula == (
        "Con los servicios diferenciales como comunes. Edad: 60 años al cese; se exigen 65 "
        "(varón). Servicios con aportes: 20 años; se exigen 30."
    )
    assert AVISO_NI_REGIMEN_GENERAL in resultado.advertencias
    assert AVISO_REQUISITOS in resultado.advertencias


@pytest.mark.parametrize(
    ("nacimiento", "cumple"),
    [
        (date(1966, 8, 15), False),  # 60 años y 2 meses: 722 meses < 60,20 × 12 = 722,4
        (date(1966, 7, 15), True),  # 60 años y 3 meses
    ],
)
def test_la_edad_prorrateada_se_compara_en_meses(noviembre, nacimiento, cumple):
    resultado = calcular(noviembre, COMUN_12, RURAL_15, afiliado=Afiliado("varon", nacimiento))

    assert requisitos(resultado)["Edad"] is cumple


def test_mujer_rural_prorratea_desde_los_60(noviembre):
    resultado = calcular(
        noviembre, COMUN_12, RURAL_15, afiliado=Afiliado("mujer", date(1966, 4, 15))
    )

    assert diferencial(resultado)["edad_general"] == 60
    assert diferencial(resultado)["edad_exigida"] == "58.20"  # 60 − 3 × 15 / 25


def test_un_servicio_comun_simultaneo_cuenta_en_el_regimen(noviembre):
    """Revisión del PR #93: el común superpuesto al rural no suma meses."""
    comun_superpuesto = servicio((1999, 11, 1), (2013, 10, 31))

    resultado = calcular(noviembre, comun_superpuesto, RURAL_15)

    assert diferencial(resultado)["meses_comunes"] == 144
    assert diferencial(resultado)["meses_en_regimen"] == 180
    assert diferencial(resultado)["anios_equivalentes"] == "30.00"
    assert AVISO_SIMULTANEOS in resultado.advertencias


def test_dos_comunes_simultaneos_cuentan_una_vez(noviembre):
    resultado = calcular(noviembre, COMUN_12, servicio((2005, 1, 1), (2008, 12, 31)), RURAL_15)

    assert diferencial(resultado)["meses_comunes"] == 144
    assert AVISO_SIMULTANEOS not in resultado.advertencias


def test_regimen_declarado_usa_la_edad_y_los_anios_del_usuario(noviembre):
    resultado = calcular(
        noviembre,
        COMUN_12,
        replace(RURAL_15, regimen_diferencial="tareas_penosas"),
        requisitos_diferenciales=RequisitosDiferenciales(edad=55, anios_servicios=25),
    )

    assert diferencial(resultado)["edad_exigida"] == "59.00"  # 65 − 10 × 15 / 25
    paso = next(p for p in resultado.trazabilidad if p.paso == "Edad exigida (prorrateo)")
    assert paso.norma == "Ley 24.241 art. 19 · Decreto 4257/68"
    assert paso.fuente == "Dato de entrada"
    assert AVISO_REQUISITOS_DECLARADOS in resultado.advertencias


def test_trazabilidad_y_advertencias_del_ejemplo(noviembre):
    resultado = calcular(noviembre, COMUN_12, RURAL_15)

    pasos = [p.paso for p in resultado.trazabilidad]
    assert pasos[1:4] == [
        "Años computados",
        "Años equivalentes (prorrateo)",
        "Edad exigida (prorrateo)",
    ]
    assert resultado.advertencias[1:] == (AVISO_DECLARADO, AVISO_EDAD_PRORRATEADA)


# --- Construcción (Ley 26.494 y Res. SSS 18/2009) --------------------------------------------


def test_construccion_con_requisitos_propios(noviembre):
    # 25 años en la construcción y 56 años de edad.
    resultado = calcular(
        noviembre,
        servicio((2001, 11, 1), (2026, 10, 31), "construccion"),
        afiliado=Afiliado("varon", date(1970, 4, 15)),
    )

    assert "actividad" not in diferencial(resultado)
    assert diferencial(resultado)["metodo"] == "requisitos_propios"
    assert diferencial(resultado)["meses_ventana"] == 180
    assert diferencial(resultado)["meses_en_ventana"] == 180
    assert "anios_equivalentes" not in diferencial(resultado)
    assert diferencial(resultado)["edad_exigida"] == "55.00"
    assert requisitos(resultado) == {
        "Edad": True,
        "Servicios con aportes": True,
        "Servicios en la construcción": True,
    }
    assert resultado.requisitos[0].detalle == (
        "56 años y 6 meses al cese; se exigen 55, sin distinción de sexo."
    )
    assert errores_contra("HaberInicialResultado", resultado.a_contrato()) == []


def test_la_ventana_son_los_180_meses_calendario_previos_al_cese():
    assert inicio_de_ventana(CESE, 180) == date(2011, 11, 1)
    assert inicio_de_ventana(date(2026, 10, 15), 180) == date(2011, 10, 16)
    assert inicio_de_ventana(date(2024, 2, 29), 120) == date(2014, 3, 1)


@pytest.mark.parametrize(
    ("reanuda", "en_ventana", "metodo"),
    [
        # 12 meses vacíos (2016-11 a 2017-10): 60 + 108 = 168 de 180, más de 144.
        (date(2017, 11, 1), 168, "requisitos_propios"),
        # 37 meses vacíos (2016-11 a 2019-11): 60 + 83 = 143 de 180, menos de 144.
        (date(2019, 12, 1), 143, "prorrateo_subsidiario"),
    ],
)
def test_los_meses_sin_servicios_dentro_de_la_ventana_cuentan_como_faltantes(
    noviembre, reanuda, en_ventana, metodo
):
    """Con la ventana sobre los servicios, los meses vacíos se saltaban y daba 180 en los dos."""
    resultado = calcular(
        noviembre,
        servicio((2000, 11, 1), (2016, 10, 31), "construccion"),
        Servicio(reanuda, CESE, "dependencia", True, "construccion"),
        afiliado=Afiliado("varon", date(1970, 4, 15)),
    )

    assert diferencial(resultado)["meses_en_ventana"] == en_ventana
    assert diferencial(resultado)["metodo"] == metodo
    paso = next(p for p in resultado.trazabilidad if p.paso == "Servicios en la construcción")
    assert paso.valor == f"{en_ventana} de 180 meses"
    assert paso.formula.startswith(
        "Meses con servicios en la construcción del 01/11/2011 al 31/10/2026"
    )


def test_sin_los_144_meses_rige_el_prorrateo_subsidiario(noviembre):
    """Res. SSS 18/2009 ap. 4 (Res. SSS 37/2009): 12 años de construcción que terminan en 2020."""
    resultado = calcular(
        noviembre,
        servicio((1996, 11, 1), (2008, 10, 31)),
        servicio((2008, 11, 1), (2020, 10, 31), "construccion"),
        servicio((2020, 11, 1), (2026, 10, 31)),
        afiliado=Afiliado("varon", date(1965, 4, 15)),  # 61 años y 6 meses
    )

    assert diferencial(resultado) == {
        "regimen": "construccion",
        "metodo": "prorrateo_subsidiario",
        "edad_general": 65,
        "anios_generales": 30,
        "edad_regimen": 55,
        "anios_regimen": 25,
        "meses_comunes": 216,
        "meses_en_regimen": 144,
        "meses_ventana": 180,
        "meses_en_ventana": 108,
        "anios_equivalentes": "32.40",  # 18 + 12 × 30 / 25
        "edad_exigida": "60.20",  # 65 − 10 × 12 / 25
    }
    assert requisitos(resultado) == {"Edad": True, "Servicios con aportes": True}
    paso = next(p for p in resultado.trazabilidad if p.paso == "Edad exigida (prorrateo)")
    assert paso.norma == (
        "Ley 24.241 art. 19 · Res. SSS 18/2009 anexo ap. 4, sustituido por la Res. SSS 37/2009"
    )
    assert paso.fuente_url == URL_RES_37_2009
    assert AVISO_SUBSIDIARIA in resultado.advertencias
    assert errores_contra("HaberInicialResultado", resultado.a_contrato()) == []


# Revisión de antigravity en el PR #100: el mismo historial, con una fila común entera o partida.
HISTORIAL_CONSTRUCCION = (
    servicio((2001, 10, 1), (2011, 9, 30)),
    servicio((2011, 10, 1), (2011, 10, 31), "construccion"),
    servicio((2011, 11, 1), (2014, 11, 30)),
    servicio((2014, 12, 1), (2026, 10, 31), "construccion"),
)
PARTIDO = (
    servicio((2011, 11, 1), (2014, 10, 31)),
    servicio((2014, 11, 1), (2014, 11, 15)),
    servicio((2014, 11, 16), (2014, 11, 30)),
)


@pytest.mark.parametrize(
    "servicios",
    [HISTORIAL_CONSTRUCCION, HISTORIAL_CONSTRUCCION[:2] + PARTIDO + HISTORIAL_CONSTRUCCION[3:]],
    ids=["fila_entera", "fila_partida"],
)
def test_la_ventana_de_construccion_no_depende_de_como_se_parten_las_filas(noviembre, servicios):
    """La ventana va del 01/11/2011 al cese: 143 meses de construcción, sin el mes de 2011-10."""
    resultado = calcular(noviembre, *servicios, afiliado=Afiliado("varon", date(1970, 4, 15)))

    assert diferencial(resultado)["meses_en_ventana"] == 143
    assert diferencial(resultado)["metodo"] == "prorrateo_subsidiario"
    assert diferencial(resultado)["meses_comunes"] == 157
    assert diferencial(resultado)["meses_en_regimen"] == 144


def test_construccion_sin_300_meses_no_cumple(noviembre):
    resultado = calcular(
        noviembre,
        servicio((2002, 9, 1), (2026, 10, 31), "construccion"),  # 290 meses
        afiliado=Afiliado("varon", date(1970, 4, 15)),
    )

    assert requisitos(resultado)["Servicios con aportes"] is False
    assert resultado.requisitos[1].detalle == "290 meses; se exigen 300."
    assert AVISO_NI_REGIMEN_GENERAL in resultado.advertencias


@pytest.mark.parametrize(
    ("sexo", "cese", "edad"),
    [
        ("varon", date(2009, 5, 1), 60),
        ("varon", date(2010, 4, 30), 60),
        ("varon", date(2010, 5, 1), 57),
        ("varon", date(2011, 4, 30), 57),
        ("varon", date(2011, 5, 1), 56),
        ("varon", date(2012, 4, 30), 56),
        ("varon", date(2012, 5, 1), 55),
        ("mujer", date(2009, 5, 1), 55),
    ],
)
def test_escala_de_edad_de_la_ley_26494(sexo, cese, edad):
    assert edad_construccion(sexo, cese) == edad


def test_la_escala_transitoria_se_cita_en_el_requisito_de_edad():
    solicitud = SolicitudHaberInicial(
        periodo_alta="2010-12",
        fecha_cese=date(2010, 11, 30),
        prestacion="jubilacion_ordinaria",
        afiliado=Afiliado("varon", date(1952, 6, 15)),  # 58 años y 5 meses
        servicios=(servicio((1985, 11, 1), (2010, 11, 30), "construccion"),),
    )

    aplicado = aplicar_regimen_diferencial(solicitud, "construccion")

    assert aplicado.resultado.edad_regimen == 57
    assert aplicado.requisitos[0].detalle == (
        "58 años y 5 meses al cese; se exigen 57 (Ley 26.494 art. 3, ceses de varones del "
        "01/05/2010 al 30/04/2011)."
    )


def test_construccion_antes_de_la_ley_26494_es_422():
    solicitud = SolicitudHaberInicial(
        periodo_alta="2009-05",
        fecha_cese=date(2009, 4, 30),
        prestacion="jubilacion_ordinaria",
        afiliado=Afiliado("varon", date(1950, 1, 1)),
        servicios=(servicio((1980, 1, 1), (2009, 4, 30), "construccion"),),
    )

    with pytest.raises(ErrorDeSolicitud, match="rige para ceses desde el 01/05/2009"):
        aplicar_regimen_diferencial(solicitud, "construccion")


# --- Catálogo por actividad -------------------------------------------------------------------


def test_cada_actividad_cita_su_norma_y_su_fuente():
    assert len(CATALOGO) == 13
    for actividad in CATALOGO.values():
        assert actividad.fuente_url.startswith("https://")
        assert actividad.reglas[-1].norma.endswith("Ley 24.241 art. 19")
        assert all(r.fuente_url.startswith("https://") for r in actividad.reglas)
        assert errores_contra("ActividadDiferencialDetalle", actividad.a_contrato()) == []
    assert CATALOGO["decreto_4257_art1_a"].edad("mujer") == 52
    assert CATALOGO["decreto_4257_art2_b"].edad("mujer") == 50


def test_actividad_del_catalogo_fija_los_limites_del_prorrateo(noviembre):
    resultado = calcular(
        noviembre,
        COMUN_12,
        replace(RURAL_15, regimen_diferencial="tareas_penosas"),
        actividad_diferencial="decreto_4257_art2_b",
    )

    assert diferencial(resultado)["actividad"] == "decreto_4257_art2_b"
    assert diferencial(resultado)["edad_regimen"] == 50
    assert diferencial(resultado)["anios_equivalentes"] == "30.00"  # 12 + 15 × 30 / 25
    assert diferencial(resultado)["edad_exigida"] == "56.00"  # 65 − 15 × 15 / 25
    paso = next(p for p in resultado.trazabilidad if p.paso == "Edad exigida (prorrateo)")
    assert paso.norma == "Ley 24.241 art. 19 · Decreto 4257/68 art. 2 inc. b) y art. 7"
    assert paso.fuente == "Boletín Oficial"
    assert paso.fuente_url == URL_DECRETO_4257
    assert AVISO_REQUISITOS_DECLARADOS not in resultado.advertencias


def test_mujer_del_art_1_prorratea_con_52_anios_y_30_de_servicios(noviembre):
    resultado = calcular(
        noviembre,
        COMUN_12,
        replace(RURAL_15, regimen_diferencial="tareas_penosas"),
        afiliado=Afiliado("mujer", date(1966, 4, 15)),
        actividad_diferencial="decreto_4257_art1_d",
    )

    assert diferencial(resultado)["edad_exigida"] == "56.00"  # 60 − 8 × 15 / 30
    assert diferencial(resultado)["anios_equivalentes"] == "27.00"  # 12 + 15 × 30 / 30


def test_ley_20475_con_los_10_anios_previos_en_el_regimen(noviembre):
    resultado = calcular(
        noviembre,
        servicio((2006, 11, 1), (2016, 10, 31)),
        servicio((2016, 11, 1), (2026, 10, 31), "discapacidad"),
        afiliado=Afiliado("mujer", date(1980, 4, 15)),  # 46 años y 6 meses
        actividad_diferencial="ley_20475_dependencia",
    )

    assert diferencial(resultado)["metodo"] == "requisitos_propios"
    assert diferencial(resultado)["edad_exigida"] == "45.00"
    assert diferencial(resultado)["meses_en_ventana"] == 120
    assert requisitos(resultado) == {
        "Edad": True,
        "Servicios con aportes": True,
        "Servicios en estado de disminución": True,
    }
    assert resultado.requisitos[1].detalle == "240 meses; se exigen 240 (20 años)."
    assert AVISO_DISCAPACIDAD in resultado.advertencias
    assert errores_contra("HaberInicialResultado", resultado.a_contrato()) == []


def test_ley_20475_con_un_hueco_en_los_10_anios_no_cumple(noviembre):
    resultado = calcular(
        noviembre,
        servicio((2004, 11, 1), (2016, 10, 31)),
        servicio((2016, 11, 1), (2020, 10, 31), "discapacidad"),
        servicio((2021, 11, 1), (2026, 10, 31), "discapacidad"),
        afiliado=Afiliado("mujer", date(1975, 4, 15)),
        actividad_diferencial="ley_20475_dependencia",
    )

    assert diferencial(resultado)["meses_en_ventana"] == 108
    assert requisitos(resultado)["Servicios en estado de disminución"] is False
    assert resultado.requisitos[2].detalle == (
        "108 de los 120 meses calendario previos al cese (del 01/11/2016 al 31/10/2026) en el "
        "régimen; se exigen los 120."
    )


def test_ley_20475_autonomo_exige_50_anios(noviembre):
    resultado = calcular(
        noviembre,
        servicio((2006, 11, 1), (2026, 10, 31), "discapacidad", "autonomo"),
        afiliado=Afiliado("varon", date(1978, 4, 15)),  # 48 años y 6 meses
        actividad_diferencial="ley_20475_autonomo",
    )

    assert requisitos(resultado)["Edad"] is False
    assert resultado.requisitos[0].detalle == (
        "48 años y 6 meses al cese; se exigen 50 (Ley 20.475 art. 2)."
    )


@pytest.mark.parametrize(
    ("nacimiento", "desde", "cumple"),
    [
        (date(1981, 4, 15), date(2006, 11, 1), True),  # 45 años y 20 de servicios
        (date(1982, 4, 15), date(2006, 11, 1), False),  # 44 años
        (date(1981, 4, 15), date(2007, 11, 1), False),  # 19 años de servicios
    ],
)
def test_ley_20888_exige_45_anios_y_20_de_servicios(noviembre, nacimiento, desde, cumple):
    resultado = calcular(
        noviembre,
        Servicio(desde, CESE, "dependencia", True, "ceguera"),
        afiliado=Afiliado("varon", nacimiento),
        actividad_diferencial="ley_20888",
    )

    assert all(requisitos(resultado).values()) is cumple
    assert AVISO_CEGUERA in resultado.advertencias
    pasos = [p.paso for p in resultado.trazabilidad]
    assert "Límites del régimen" in pasos


# --- Régimen general (Ley 24.241 art. 19) -----------------------------------------------------


def test_sin_el_regimen_diferencial_cumple_el_general_con_la_compensacion_2_por_1(noviembre):
    """15 años comunes y 12 en minas: 29,40 años equivalentes; con 71 años, 27 + 3 por edad."""
    resultado = calcular(
        noviembre,
        servicio((1999, 11, 1), (2014, 10, 31)),
        servicio((2014, 11, 1), (2026, 10, 31), "tareas_penosas"),
        afiliado=Afiliado("varon", date(1955, 4, 15)),
        actividad_diferencial="decreto_4257_art2_b",
    )

    assert diferencial(resultado)["anios_equivalentes"] == "29.40"
    assert diferencial(resultado)["requisitos_aplicados"] == "regimen_general"
    assert [(r.requisito, r.cumple, r.detalle) for r in resultado.requisitos] == [
        ("Edad", True, "71 años al cese; se exigen 65 (varón)."),
        ("Servicios con aportes", True, "27 años + 3 por exceso de edad; se exigen 30."),
    ]
    paso = next(p for p in resultado.trazabilidad if p.paso == "Requisitos del régimen general")
    assert paso.valor == "cumple"
    assert paso.norma == "Ley 24.241 art. 19"
    assert AVISO_POR_REGIMEN_GENERAL in resultado.advertencias
    assert AVISO_REQUISITOS not in resultado.advertencias


def test_el_regimen_general_suma_los_anios_por_hijos(noviembre):
    """Mujer de 60 con 15 años comunes y 12 rurales: 29,40 equivalentes; con 3 hijos, 27 + 3."""
    resultado = calcular(
        noviembre,
        servicio((1999, 11, 1), (2014, 10, 31)),
        servicio((2014, 11, 1), (2026, 10, 31), "rural"),
        afiliado=replace(Afiliado("mujer", date(1966, 9, 15)), hijos=Hijos(nacidos=3)),
    )

    assert diferencial(resultado)["anios_equivalentes"] == "29.40"
    assert diferencial(resultado)["requisitos_aplicados"] == "regimen_general"
    assert resultado.requisitos[1].detalle == "27 años + 3 por hijos; se exigen 30."


def test_si_cumple_el_regimen_diferencial_no_evalua_el_general(noviembre):
    resultado = calcular(noviembre, COMUN_12, RURAL_15)

    pasos = [p.paso for p in resultado.trazabilidad]
    assert "Requisitos del régimen general" not in pasos


# --- Solicitudes incoherentes -----------------------------------------------------------------


DECLARADOS = RequisitosDiferenciales(edad=45, anios_servicios=20)


@pytest.mark.parametrize(
    ("servicios", "otros", "mensaje"),
    [
        ((replace(COMUN_12, regimen_diferencial="construccion"), RURAL_15), {}, "mismo régimen"),
        ((COMUN_12, RURAL_15), {"prestacion": "edad_avanzada"}, "jubilacion_ordinaria"),
        (
            (COMUN_12, RURAL_15),
            {
                "regimen": "investigador",
                "regimen_especial": DatosRegimenEspecial(base=Decimal("1000000.00")),
            },
            "régimen especial",
        ),
        ((COMUN_12, RURAL_15), {"requisitos_diferenciales": DECLARADOS}, "requisitos fijos"),
        (
            (COMUN_12, replace(RURAL_15, regimen_diferencial="ceguera")),
            {},
            "exige actividad_diferencial o requisitos_diferenciales",
        ),
        ((COMUN_12, RURAL_15), {"actividad_diferencial": "ley_20888"}, "es del régimen ceguera"),
        (
            (COMUN_12, replace(RURAL_15, regimen_diferencial="ceguera")),
            {"actividad_diferencial": "ley_20888", "requisitos_diferenciales": DECLARADOS},
            "salen del catálogo",
        ),
        (
            (COMUN_12, replace(RURAL_15, regimen_diferencial="ceguera")),
            {"requisitos_diferenciales": RequisitosDiferenciales(edad=66, anios_servicios=20)},
            "entre 1 y 65",
        ),
    ],
)
def test_solicitud_incoherente(noviembre, servicios, otros, mensaje):
    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        calcular(noviembre, *servicios, **otros)


def test_edad_en_meses():
    assert edad_en_meses(date(1966, 4, 15), date(2026, 10, 31)) == 726
    assert edad_en_meses(date(1966, 4, 15), date(2026, 10, 14)) == 725
