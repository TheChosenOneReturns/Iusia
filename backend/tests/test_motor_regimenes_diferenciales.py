from dataclasses import replace
from datetime import date, timedelta
from decimal import Decimal

import pytest

from motor import (
    Afiliado,
    ErrorDeSolicitud,
    Servicio,
    SolicitudHaberInicial,
    calcular_haber_inicial,
)
from motor.haber_inicial import AVISO_REQUISITOS
from motor.regimenes_diferenciales import (
    AVISO_DECLARADO,
    AVISO_EDAD_PRORRATEADA,
    AVISO_REQUISITOS_DECLARADOS,
    AVISO_SIMULTANEOS,
    AVISO_SIN_COMPENSACIONES,
    AVISO_VENTANA_CONSTRUCCION,
    edad_en_meses,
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


def test_servicios_insuficientes_lo_avisan_sin_compensaciones(noviembre):
    resultado = calcular(
        noviembre,
        servicio((2006, 11, 1), (2016, 10, 31)),
        servicio((2016, 11, 1), (2026, 10, 31), "rural"),
    )

    assert diferencial(resultado)["anios_equivalentes"] == "22.00"  # 10 + 10 × 1,2
    assert requisitos(resultado)["Servicios con aportes"] is False
    assert AVISO_SIN_COMPENSACIONES in resultado.advertencias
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


# --- Construcción -----------------------------------------------------------------------------


def test_construccion_con_requisitos_propios(noviembre):
    # 25 años en la construcción y 56 años de edad.
    resultado = calcular(
        noviembre,
        servicio((2001, 11, 1), (2026, 10, 31), "construccion"),
        afiliado=Afiliado("varon", date(1970, 4, 15)),
    )

    assert diferencial(resultado)["metodo"] == "requisitos_propios"
    assert "anios_equivalentes" not in diferencial(resultado)
    assert diferencial(resultado)["edad_exigida"] == "55.00"
    assert requisitos(resultado) == {
        "Edad": True,
        "Servicios con aportes": True,
        "Servicios en la construcción": True,
    }
    assert AVISO_VENTANA_CONSTRUCCION in resultado.advertencias
    assert errores_contra("HaberInicialResultado", resultado.a_contrato()) == []


@pytest.mark.parametrize(
    ("desde_construccion", "en_ventana", "cumple"),
    [
        (date(2014, 5, 1), 150, True),  # 150 de los últimos 180 meses: más del 80 %
        (date(2016, 11, 1), 120, False),  # 120 de 180: menos de 144
    ],
)
def test_construccion_exige_el_80_por_ciento_de_los_ultimos_180_meses(
    noviembre, desde_construccion, en_ventana, cumple
):
    resultado = calcular(
        noviembre,
        Servicio(date(2001, 11, 1), desde_construccion - timedelta(days=1), "dependencia"),
        Servicio(desde_construccion, CESE, "dependencia", True, "construccion"),
        afiliado=Afiliado("mujer", date(1970, 4, 15)),
    )

    assert requisitos(resultado)["Servicios con aportes"] is True  # 300 meses en total
    assert requisitos(resultado)["Servicios en la construcción"] is cumple
    assert resultado.requisitos[2].detalle.startswith(f"{en_ventana} de los últimos 180 meses")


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
    """143 + 37 meses llenan la ventana desde 2011-11; los dos períodos de 15 días suman un mes."""
    resultado = calcular(noviembre, *servicios, afiliado=Afiliado("varon", date(1970, 4, 15)))

    assert resultado.requisitos[1].detalle == "301 meses; se exigen 300."
    assert resultado.requisitos[2].detalle.startswith("143 de los últimos 180 meses")
    assert requisitos(resultado)["Servicios en la construcción"] is False


def test_construccion_sin_300_meses_no_cumple(noviembre):
    resultado = calcular(
        noviembre,
        servicio((2002, 9, 1), (2026, 10, 31), "construccion"),  # 290 meses
        afiliado=Afiliado("varon", date(1970, 4, 15)),
    )

    assert requisitos(resultado)["Servicios con aportes"] is False
    assert resultado.requisitos[1].detalle == "290 meses; se exigen 300."
    assert AVISO_SIN_COMPENSACIONES in resultado.advertencias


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
        ((COMUN_12, replace(RURAL_15, regimen_diferencial="ceguera")), {}, "exige requisitos"),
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
