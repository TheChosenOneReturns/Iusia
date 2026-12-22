"""T-179: la jubilación de la Ley 27.675 con el suplemento de un régimen especial."""

from dataclasses import replace
from datetime import date
from decimal import Decimal

import pytest

from motor import calcular_haber_inicial
from motor.criterios import LEY_27675_CON_SUPLEMENTO_ESPECIAL, registrar
from motor.ley_27675 import AVISO_SUPLEMENTO, PRESTACION
from motor.tipos import Afiliado, DatosRegimenEspecial, Servicio, SolicitudHaberInicial
from tablas import cargar_montos
from tests.contrato import ejemplo, errores_contra

CESE = date(2026, 10, 31)
CARGO = Decimal(1_600_000)
DORADO = "haber-inicial-ley-27675-docente"


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


def docente(edad=52, anios=26, frente=26, diagnostico=12, sexo="varon", **cambios):
    """Un docente con `anios` años hasta el cese, todos docentes, y el diagnóstico hace
    `diagnostico` años."""
    return SolicitudHaberInicial(
        **{
            "periodo_alta": "2026-11",
            "fecha_cese": CESE,
            "prestacion": PRESTACION,
            "afiliado": Afiliado(sexo, date(CESE.year - edad, 5, 20)),
            "servicios": (Servicio(date(CESE.year - anios, 11, 1), CESE, "dependencia"),),
            "promedio_actualizado": Decimal("1200000.00"),
            "fecha_solicitud": CESE,
            "fecha_diagnostico": date(CESE.year - diagnostico, 3, 15),
            "regimen": "docente",
            "regimen_especial": DatosRegimenEspecial(
                base=CARGO, anios_servicios_regimen=anios, anios_frente_a_alumnos=frente
            ),
        }
        | cambios
    )


def requisitos(resultado) -> dict[str, bool]:
    return {r.requisito: r.cumple for r in resultado.requisitos}


def test_el_ejemplo_sale_exacto(cliente):
    respuesta = cliente.post("/v1/haber-inicial", json=ejemplo(f"{DORADO}.solicitud.json"))

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json() == ejemplo(f"{DORADO}.resultado.json")
    assert errores_contra("HaberInicialResultado", respuesta.json()) == []


def test_suma_el_suplemento_sin_la_edad_del_regimen(noviembre):
    """Con 52 años no llega a los 60 del docente, y aun así cobra el 82 % del cargo."""
    with registrar() as usados:
        resultado = calcular_haber_inicial(docente(), noviembre)
    ordinaria = calcular_haber_inicial(
        replace(docente(), prestacion="jubilacion_ordinaria", fecha_diagnostico=None), noviembre
    )

    assert resultado.cumple_requisitos
    assert resultado.haber_inicial == CARGO * Decimal("0.82")
    assert requisitos(resultado) == {
        "Edad": True,
        "Servicios con aportes": True,
        "Antigüedad del diagnóstico": True,
        "Servicios docentes": True,
    }
    assert not requisitos(ordinaria)["Edad"]
    assert LEY_27675_CON_SUPLEMENTO_ESPECIAL in usados
    assert AVISO_SUPLEMENTO in resultado.advertencias


def test_sin_los_anios_del_regimen_no_hay_suplemento(noviembre):
    """22 años docentes: alcanzan para la ley, no para el régimen. Las alternativas empiezan por
    el mismo régimen y siguen por el general."""
    resultado = calcular_haber_inicial(docente(anios=22, frente=22), noviembre)

    assert requisitos(resultado)["Servicios docentes"] is False
    assert [(a.prestacion, a.regimen, a.disponible) for a in resultado.alternativas] == [
        ("jubilacion_ordinaria", None, False),
        ("jubilacion_ordinaria", "general", False),
        ("edad_avanzada", "general", False),
        ("puam", None, False),
    ]


def test_sin_el_diagnostico_queda_el_regimen_por_su_via(noviembre):
    """Una docente de 58 años cumple su régimen aunque el diagnóstico tenga 5 años."""
    resultado = calcular_haber_inicial(docente(edad=58, sexo="mujer", diagnostico=5), noviembre)
    primera = resultado.alternativas[0]

    assert not requisitos(resultado)["Antigüedad del diagnóstico"]
    assert (primera.prestacion, primera.regimen, primera.disponible) == (
        "jubilacion_ordinaria",
        None,
        True,
    )
    assert primera.haber == CARGO * Decimal("0.82")
    assert [a.prestacion for a in resultado.alternativas] == ["jubilacion_ordinaria", "puam"]


def test_el_magistrado_necesita_sus_anios_en_el_cargo(noviembre):
    """30 años en cualquier régimen y 10 seguidos en el cargo; la edad la reemplaza la ley."""
    datos = DatosRegimenEspecial(
        base=Decimal(3_000_000),
        anios_servicios_regimen=12,
        anios_continuos_regimen=12,
        ultimo_cese_en_regimen=True,
    )
    con = calcular_haber_inicial(
        docente(anios=31, regimen="magistrado", regimen_especial=datos), noviembre
    )
    pocos = calcular_haber_inicial(
        docente(anios=25, regimen="magistrado", regimen_especial=datos), noviembre
    )

    assert con.cumple_requisitos and "Edad" in requisitos(con)
    assert requisitos(pocos)["Servicios con aportes"] is False


def test_con_una_caja_profesional_rige_el_convenio(noviembre):
    """Res. SSS 42/2022 art. 2: también en la Ley 27.675, con el régimen general."""
    base = docente(anios=24, regimen="general", regimen_especial=None)
    profesion = Servicio(date(1996, 11, 1), date(2002, 10, 31), "autonomo", caja="profesional")
    resultado = calcular_haber_inicial(
        replace(base, servicios=(profesion, *base.servicios)), noviembre
    )

    assert resultado.reciprocidad.sistema == "sin_convenio"
    assert resultado.cumple_requisitos

    corto = docente(anios=15, regimen="general", regimen_especial=None)
    resultado = calcular_haber_inicial(
        replace(corto, servicios=(profesion, *corto.servicios)), noviembre
    )
    assert resultado.reciprocidad.sistema == "resolucion_363"
    assert resultado.reciprocidad.prorrata.meses_anses == 180


def test_el_encuadre_avisa_que_puede_sumar_el_suplemento(cliente):
    solicitud = ejemplo(f"{DORADO}.solicitud.json")
    cuerpo = {
        clave: valor
        for clave, valor in solicitud.items()
        if clave not in ("prestacion", "regimen", "regimen_especial")
    }
    cuerpo["regimenes"] = [{"regimen": "docente", "datos": solicitud["regimen_especial"]}]
    respuesta = cliente.post("/v1/encuadre", json=cuerpo)
    via = next(v for v in respuesta.json()["vias"] if v["codigo"] == "jubilacion_ley_27675")

    assert respuesta.status_code == 200
    assert any("Res. SSS 42/2022 art. 3" in nota for nota in via["notas"])
