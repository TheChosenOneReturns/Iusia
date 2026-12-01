from dataclasses import replace
from datetime import date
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
from motor.regimenes_especiales import (
    AVISO_ANTIGUEDAD_JUDICIAL,
    AVISO_CARGO,
    AVISO_EDAD_MAGISTRADA,
    AVISO_ESCALA,
    AVISO_ESCALA_DOCENTE,
    AVISO_PROMEDIO,
    AVISO_REQUISITOS_INVESTIGADOR,
    AVISO_REQUISITOS_SERVICIO_EXTERIOR,
)
from motor.tipos import DatosRegimenEspecial
from tablas import cargar_montos
from tests.contrato import errores_contra

# Mismo caso que el ejemplo dorado: 31 años con aportes y promedio de $ 1.300.000, así que el
# haber general es $ 807.682,22 (PBU $ 203.182,22 + PAP $ 604.500,00).
HABER_GENERAL = Decimal("807682.22")
DOCENTE = DatosRegimenEspecial(
    base=Decimal("1600000.00"), anios_servicios_regimen=27, anios_frente_a_alumnos=18
)
UNIVERSITARIO = replace(DOCENTE, anios_frente_a_alumnos=12, ultimo_cese_en_regimen=True)
CARGO = DatosRegimenEspecial(base=Decimal("1600000.00"))
DATOS = {
    "docente": DOCENTE,
    "docente_universitario": UNIVERSITARIO,
    "investigador": CARGO,
    "magistrado": CARGO,
    "servicio_exterior": CARGO,
}
REGIMENES = list(DATOS)


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


def solicitud(regimen="docente", datos=None, sexo="mujer", nacimiento=date(1968, 3, 12), **otros):
    base = SolicitudHaberInicial(
        periodo_alta="2026-11",
        fecha_cese=date(2026, 10, 31),
        prestacion="jubilacion_ordinaria",
        afiliado=Afiliado(sexo, nacimiento),
        servicios=(Servicio(date(1996, 3, 1), date(2026, 10, 31), "dependencia"),),
        promedio_actualizado=Decimal("1300000.00"),
        regimen=regimen,
        regimen_especial=datos if datos is not None else DATOS.get(regimen),
    )
    return replace(base, **otros)


def requisitos(resultado) -> dict[str, bool]:
    return {r.requisito: r.cumple for r in resultado.requisitos}


# --- Suplemento -------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("regimen", "porcentaje", "haber_regimen"),
    [
        ("docente", "82", "1312000.00"),
        ("docente_universitario", "82", "1312000.00"),
        ("investigador", "85", "1360000.00"),
        ("magistrado", "82", "1312000.00"),
        ("servicio_exterior", "82", "1312000.00"),
    ],
)
def test_suplemento_hasta_el_porcentaje_del_regimen(noviembre, regimen, porcentaje, haber_regimen):
    resultado = calcular_haber_inicial(solicitud(regimen), noviembre)

    especial = resultado.a_contrato()["regimen_especial"]
    assert especial == {
        "regimen": regimen,
        "porcentaje": porcentaje,
        "base": "1600000.00",
        "haber_regimen": haber_regimen,
        "haber_general": str(HABER_GENERAL),
        "suplemento": str(Decimal(haber_regimen) - HABER_GENERAL),
    }
    assert resultado.haber_inicial == Decimal(haber_regimen)
    assert resultado.tope_aplicado == "ninguno"
    assert errores_contra("HaberInicialResultado", resultado.a_contrato()) == []


@pytest.mark.parametrize("regimen", REGIMENES)
def test_suplemento_cero_cuando_el_haber_general_supera_el_del_regimen(noviembre, regimen):
    # 82 % u 85 % de $ 900.000 ($ 738.000 o $ 765.000) no llega al haber general.
    datos = replace(DATOS[regimen], base=Decimal("900000.00"))

    resultado = calcular_haber_inicial(solicitud(regimen, datos), noviembre)

    assert resultado.regimen_especial.suplemento == Decimal("0.00")
    assert resultado.haber_inicial == HABER_GENERAL
    paso = next(p for p in resultado.trazabilidad if p.paso == "Suplemento del régimen especial")
    assert paso.valor == "0.00"
    assert paso.formula.startswith("máx(0; ")


def test_los_topes_se_aplican_sobre_el_haber_total(noviembre):
    alto = replace(DOCENTE, base=Decimal("4000000.00"))  # 82 % = $ 3.280.000 > máximo
    resultado = calcular_haber_inicial(solicitud(datos=alto), noviembre)

    assert resultado.haber_sin_topes == Decimal("3280000.00")
    assert resultado.tope_aplicado == "maximo"
    assert resultado.haber_inicial == noviembre.haber_maximo


def test_el_minimo_alcanza_al_haber_con_suplemento(noviembre):
    bajo = replace(DOCENTE, base=Decimal("300000.00"))  # 82 % = $ 246.000
    resultado = calcular_haber_inicial(
        solicitud(datos=bajo, promedio_actualizado=Decimal("10000.00")), noviembre
    )

    assert resultado.haber_sin_topes == Decimal("246000.00")
    assert resultado.regimen_especial.suplemento > 0
    assert resultado.tope_aplicado == "minimo"
    assert resultado.haber_inicial == noviembre.haber_minimo


def test_trazabilidad_separa_el_haber_general_del_suplemento(noviembre):
    resultado = calcular_haber_inicial(solicitud(), noviembre)

    assert [p.paso for p in resultado.trazabilidad][-6:] == [
        "Haber del régimen general",
        "Remuneración del cargo al cese",
        "Haber del régimen especial",
        "Suplemento del régimen especial",
        "Haber sin topes",
        "Haber inicial",
    ]


def test_regimen_general_no_trae_desglose_especial(noviembre):
    resultado = calcular_haber_inicial(
        solicitud("general", datos=None, regimen_especial=None), noviembre
    )

    assert resultado.regimen_especial is None
    assert "regimen_especial" not in resultado.a_contrato()
    assert [r.requisito for r in resultado.requisitos] == ["Edad", "Servicios con aportes"]


# --- Requisitos -------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("sexo", "nacimiento", "anios", "frente", "edad", "servicios"),
    [
        ("mujer", date(1968, 3, 12), 27, 18, True, True),  # 58 años; 25 con 10 frente a alumnos
        ("mujer", date(1970, 3, 12), 27, 18, False, True),  # 56 años: no compensa con servicios
        ("varon", date(1968, 3, 12), 27, 18, False, True),  # 58 años; el varón necesita 60
        ("varon", date(1966, 1, 1), 30, 0, True, True),  # 30 años docentes
        ("mujer", date(1968, 3, 12), 25, 10, True, True),
        ("mujer", date(1968, 3, 12), 25, 9, True, False),
        ("mujer", date(1968, 3, 12), 24, 24, True, False),
    ],
)
def test_requisitos_docente(noviembre, sexo, nacimiento, anios, frente, edad, servicios):
    datos = replace(DOCENTE, anios_servicios_regimen=anios, anios_frente_a_alumnos=frente)

    resultado = calcular_haber_inicial(
        solicitud(datos=datos, sexo=sexo, nacimiento=nacimiento), noviembre
    )

    assert requisitos(resultado) == {"Edad": edad, "Servicios docentes": servicios}
    assert (AVISO_REQUISITOS in resultado.advertencias) is not (edad and servicios)


def test_requisitos_docente_universitario(noviembre):
    datos = replace(UNIVERSITARIO, anios_frente_a_alumnos=9, ultimo_cese_en_regimen=False)

    resultado = calcular_haber_inicial(solicitud("docente_universitario", datos), noviembre)

    assert requisitos(resultado) == {
        "Edad": False,  # 58 años; la mujer necesita 60
        "Servicios docentes universitarios": True,
        "Servicios frente a alumnos": False,
        "Último cese en la universidad": False,
    }
    assert resultado.requisitos[3].detalle == (
        "El último cese no fue en la universidad; la Ley 26.508 lo exige."
    )
    assert AVISO_REQUISITOS in resultado.advertencias


def test_magistrado_varon_evalua_edad_y_servicios(noviembre):
    resultado = calcular_haber_inicial(
        solicitud("magistrado", sexo="varon", nacimiento=date(1960, 5, 1)), noviembre
    )

    assert requisitos(resultado) == {"Edad": True, "Servicios con aportes": True}
    assert resultado.requisitos[1].detalle == "30 años; se exigen 30."
    assert AVISO_ANTIGUEDAD_JUDICIAL in resultado.advertencias
    assert AVISO_EDAD_MAGISTRADA not in resultado.advertencias


def test_magistrada_no_evalua_la_edad_y_lo_avisa(noviembre):
    resultado = calcular_haber_inicial(solicitud("magistrado"), noviembre)

    assert requisitos(resultado) == {"Servicios con aportes": True}
    assert AVISO_EDAD_MAGISTRADA in resultado.advertencias
    assert AVISO_ANTIGUEDAD_JUDICIAL in resultado.advertencias


@pytest.mark.parametrize(
    ("regimen", "aviso"),
    [
        ("investigador", AVISO_REQUISITOS_INVESTIGADOR),
        ("servicio_exterior", AVISO_REQUISITOS_SERVICIO_EXTERIOR),
    ],
)
def test_requisitos_sin_precisar_se_avisan(noviembre, regimen, aviso):
    resultado = calcular_haber_inicial(solicitud(regimen), noviembre)

    assert resultado.requisitos == ()
    assert aviso in resultado.advertencias
    assert AVISO_REQUISITOS not in resultado.advertencias


# --- Advertencias -----------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("regimen", "dato", "escala"),
    [
        ("docente", AVISO_CARGO, AVISO_ESCALA_DOCENTE),
        ("docente_universitario", AVISO_CARGO, AVISO_ESCALA),
        ("investigador", AVISO_CARGO, AVISO_ESCALA),
        ("magistrado", AVISO_PROMEDIO, AVISO_ESCALA),
        ("servicio_exterior", AVISO_PROMEDIO, AVISO_ESCALA),
    ],
)
def test_avisa_el_dato_informado_y_la_escala_pendiente(noviembre, regimen, dato, escala):
    resultado = calcular_haber_inicial(solicitud(regimen), noviembre)

    assert dato in resultado.advertencias
    assert escala in resultado.advertencias


# --- Solicitudes incoherentes -----------------------------------------------------------------


@pytest.mark.parametrize(
    ("cambios", "mensaje"),
    [
        ({"regimen_especial": None}, "exige regimen_especial"),
        ({"prestacion": "edad_avanzada"}, "jubilacion_ordinaria"),
        ({"regimen_especial": replace(DOCENTE, base=Decimal(0))}, "mayor que cero"),
        ({"regimen_especial": replace(DOCENTE, anios_frente_a_alumnos=None)}, "docentes exigen"),
        (
            {"regimen": "docente_universitario", "regimen_especial": DOCENTE},
            "ultimo_cese_en_regimen",
        ),
    ],
)
def test_solicitud_incoherente(noviembre, cambios, mensaje):
    with pytest.raises(ErrorDeSolicitud, match=mensaje):
        calcular_haber_inicial(replace(solicitud(), **cambios), noviembre)
