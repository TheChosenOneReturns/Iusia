"""T-163 y T-164: sin los requisitos de un régimen especial, la vía del régimen general."""

from dataclasses import replace
from datetime import date
from decimal import Decimal

import pytest
from motor import calcular_haber_inicial
from motor.criterios import registrar
from motor.tipos import (
    Afiliado,
    CargoEspecial,
    DatosRegimenEspecial,
    Servicio,
    Simultaneidad,
    SolicitudHaberInicial,
)
from tablas import cargar_montos

from tests.contrato import ejemplo, errores_contra

DORADO = "haber-inicial-docente-general"
CESE = date(2026, 10, 31)
CARGO = Decimal(1_600_000)
NO_CUMPLEN = {
    "docente": DatosRegimenEspecial(
        base=CARGO, anios_servicios_regimen=5, anios_frente_a_alumnos=5
    ),
    "docente_universitario": DatosRegimenEspecial(
        base=CARGO,
        anios_servicios_regimen=10,
        anios_frente_a_alumnos=10,
        ultimo_cese_en_regimen=True,
    ),
    "investigador": DatosRegimenEspecial(base=CARGO, anios_servicios_regimen=5),
    "magistrado": DatosRegimenEspecial(base=CARGO, anios_servicios_regimen=5),
    "servicio_exterior": DatosRegimenEspecial(base=CARGO, anios_servicios_regimen=5),
}


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


def caso(regimen: str = "docente", *, nacimiento=date(1960, 3, 10), desde=date(1990, 11, 1), **c):
    return SolicitudHaberInicial(
        periodo_alta="2026-11",
        fecha_cese=CESE,
        prestacion="jubilacion_ordinaria",
        afiliado=Afiliado(sexo="varon", fecha_nacimiento=nacimiento),
        servicios=(Servicio(desde, CESE, "dependencia", True),),
        promedio_actualizado=Decimal(1_300_000),
        regimen=regimen,
        regimen_especial=NO_CUMPLEN[regimen],
        **c,
    )


def vias(resultado):
    return {a.prestacion: a for a in resultado.alternativas}


def test_el_ejemplo_dorado_sale_exacto(cliente):
    solicitud = ejemplo(f"{DORADO}.solicitud.json")
    assert errores_contra("HaberInicialSolicitud", solicitud) == []

    cuerpo = cliente.post("/v1/haber-inicial", json=solicitud).json()

    assert errores_contra("HaberInicialResultado", cuerpo) == []
    assert cuerpo == ejemplo(f"{DORADO}.resultado.json")
    general = cuerpo["alternativas"][0]
    # 4 años de PC y 32 de PAP: $ 203.182,22 + 36 × 1,5 % × $ 1.300.000.
    assert (general["regimen"], general["disponible"], general["haber"]) == (
        "general",
        True,
        "905182.22",
    )


@pytest.mark.parametrize("regimen", NO_CUMPLEN)
def test_la_via_es_el_calculo_del_regimen_general(noviembre, regimen):
    solicitud = caso(regimen)
    resultado = calcular_haber_inicial(solicitud, noviembre)
    general = calcular_haber_inicial(
        replace(solicitud, regimen="general", regimen_especial=None), noviembre
    )

    assert not all(r.cumple for r in resultado.requisitos)
    via = resultado.alternativas[0]
    assert (via.prestacion, via.regimen, via.disponible) == (
        "jubilacion_ordinaria",
        "general",
        True,
    )
    assert via.haber == general.haber_inicial
    assert via.requisitos == general.requisitos
    # Con la ordinaria disponible no se suma la edad avanzada, que paga menos.
    assert list(vias(resultado)) == ["jubilacion_ordinaria", "puam"]
    avisos = [a for a in resultado.advertencias if "requisitos del régimen general" in a]
    assert len(avisos) == 1 and "$ 905.182,22" in avisos[0]


def test_cada_regimen_cita_lo_que_cambia(noviembre):
    via = {r: calcular_haber_inicial(caso(r), noviembre).alternativas[0] for r in NO_CUMPLEN}

    assert "Decreto 473/92 art. 2 inc. 3" in via["docente"].norma
    assert "Res. SSS 33/2009" in via["docente_universitario"].norma
    for regimen in ("investigador", "magistrado", "servicio_exterior"):
        assert via[regimen].norma == "Ley 24.241 arts. 17, 19 y 20"
    for regimen, alternativa in via.items():
        assert "no hay suplemento" in alternativa.notas[0]
        assert any("10 bis" in n for n in alternativa.notas) is (regimen == "magistrado")


def test_sin_los_anios_del_general_suma_la_edad_avanzada(noviembre):
    """70 años y 15 de servicios: ni el docente ni el general, pero sí la edad avanzada."""
    resultado = calcular_haber_inicial(
        caso(nacimiento=date(1956, 1, 10), desde=date(2011, 11, 1)), noviembre
    )
    por = vias(resultado)

    assert list(por) == ["jubilacion_ordinaria", "edad_avanzada", "puam"]
    assert [por[p].disponible for p in por] == [False, True, True]
    assert por["edad_avanzada"].regimen == "general"
    assert por["puam"].regimen is None
    assert not any("requisitos del régimen general" in a for a in resultado.advertencias)


def test_si_cumple_el_especial_no_hay_otras_vias(cliente):
    cuerpo = cliente.post(
        "/v1/haber-inicial", json=ejemplo("haber-inicial-docente.solicitud.json")
    ).json()
    assert "alternativas" not in cuerpo


def test_la_simultaneidad_avisa_que_remuneraciones_faltan(noviembre):
    """Sin la prestación por simultaneidad, las remuneraciones del cargo vuelven al promedio."""
    datos = DatosRegimenEspecial(
        anios_servicios_regimen=12,
        anios_frente_a_alumnos=12,
        simultaneidad=Simultaneidad(
            mejor_cargo=CargoEspecial("Adjunto", date(2014, 11, 1), CESE, CARGO),
            horas_semanales=10,
            periodos=((date(2014, 11, 1), CESE),),
        ),
    )
    solicitud = replace(caso("docente_universitario"), regimen_especial=datos)

    general = calcular_haber_inicial(solicitud, noviembre).alternativas[0]

    assert general.disponible
    assert any("cargo simultáneo" in nota for nota in general.notas)


def test_el_comparativo_no_informa_criterios_de_vias_que_no_muestra(cliente):
    """La edad avanzada con el haber mínimo usa un criterio propio: no es del escenario."""
    solicitud = ejemplo("haber-inicial-docente-general.solicitud.json") | {
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1956-01-10"},
        "servicios": [
            {
                "desde": "2014-11-01",
                "hasta": "2026-10-31",
                "tipo": "dependencia",
                "con_aportes": True,
            }
        ],
        "promedio_actualizado": "300000.00",
    }
    haber = cliente.post("/v1/haber-inicial", json=solicitud).json()
    comparativo = cliente.post("/v1/comparativo", json={"haber_inicial": solicitud})

    assert "MINIMO_EN_EDAD_AVANZADA" in {c["id"] for c in haber["criterios"]}
    assert comparativo.status_code == 200, comparativo.json()
    assert "MINIMO_EN_EDAD_AVANZADA" not in {c["id"] for c in comparativo.json()["criterios"]}


def test_el_motor_solo_evalua_las_vias_si_se_piden(noviembre):
    with registrar():
        assert calcular_haber_inicial(caso(), noviembre, con_alternativas=False).alternativas == ()
