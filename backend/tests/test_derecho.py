"""Tests del módulo y endpoint de evaluación previa del derecho (`/v1/derecho`)."""

import re

import pytest

from tests.contrato import ejemplo, errores_contra
from tests.textos import textos_de


def _evaluar(cliente, solicitud, codigo_esperado=200):
    respuesta = cliente.post("/v1/derecho", json=solicitud)
    assert respuesta.status_code == codigo_esperado, respuesta.text
    cuerpo = respuesta.json()
    if codigo_esperado == 200:
        assert errores_contra("DerechoResultado", cuerpo) == []
    return cuerpo


def test_reproduce_el_ejemplo_dorado_y_cumple_el_contrato(cliente):
    solicitud = ejemplo("derecho.solicitud.json")
    assert errores_contra("DerechoSolicitud", solicitud) == []

    resultado = _evaluar(cliente, solicitud)
    assert resultado == ejemplo("derecho.resultado.json")
    assert resultado["estado_derecho"] == "cumple"
    assert resultado["tiene_derecho"] is True
    assert resultado["cumple_prestacion"] is True
    assert resultado["via_recomendada"] == "jubilacion_ordinaria"


def test_sin_derecho_informa_fecha_cumple_edad_y_meses_faltantes(cliente):
    solicitud = {
        "fecha_evaluacion": "2026-10-31",
        "prestacion": "jubilacion_ordinaria",
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1968-05-20"},
        "servicios": [
            {
                "desde": "2018-01-01",
                "hasta": "2024-12-31",
                "tipo": "dependencia",
                "con_aportes": True,
            },
        ],
    }

    resultado = _evaluar(cliente, solicitud)
    assert resultado["estado_derecho"] == "sin_derecho"
    assert resultado["tiene_derecho"] is False
    assert resultado["cumple_prestacion"] is False
    assert "via_recomendada" not in resultado
    assert resultado["edad_actual"] == 58
    assert resultado["anios_faltantes_edad"] == 7
    assert resultado["fecha_cumple_edad"] == "2033-05-20"
    assert resultado["servicios"]["anios_con_aportes"] == 7
    assert resultado["servicios"]["anios_faltantes"] == 23
    assert resultado["servicios"]["meses_faltantes"] == 276
    assert resultado["puede_analizar_moratoria"] is True


def test_solo_alternativa_puam_sin_servicios(cliente):
    solicitud = {
        "fecha_evaluacion": "2026-10-31",
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1960-01-15"},
        "servicios": [],
    }

    resultado = _evaluar(cliente, solicitud)
    assert resultado["estado_derecho"] == "solo_alternativa"
    assert resultado["tiene_derecho"] is True
    assert resultado["cumple_prestacion"] is False
    assert resultado["via_recomendada"] == "puam"
    assert resultado["puede_analizar_moratoria"] is True
    puam = next(a for a in resultado["alternativas"] if a["prestacion"] == "puam")
    assert puam["disponible"] is True


# --- La PUAM es una vía por confirmar (#404) ----------------------------------------------------

OTRA = "Sin otra jubilación, pensión o retiro"
CATEGORICO = re.compile(r"\b(califica|accede|tiene derecho a la|le corresponde)\b", re.IGNORECASE)


def _con_puam(cliente, ruta="derecho", **cambios):
    """La PUAM de la misma persona en Derecho o en las otras vías del haber inicial."""
    persona = {
        "prestacion": "jubilacion_ordinaria",
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1960-01-15"},
    }
    if ruta == "derecho":
        solicitud = persona | {"fecha_evaluacion": "2026-10-31", "servicios": []} | cambios
    else:
        solicitud = persona | {
            "periodo_alta": "2026-11",
            "fecha_cese": "2026-10-31",
            "servicios": [{"desde": "2012-01-01", "hasta": "2026-10-31", "tipo": "dependencia"}],
            "promedio_actualizado": "1200000.00",
            **cambios,
        }
    respuesta = cliente.post(f"/v1/{ruta}", json=solicitud)
    assert respuesta.status_code == 200, respuesta.text
    cuerpo = respuesta.json()
    return cuerpo, next(a for a in cuerpo["alternativas"] if a["prestacion"] == "puam")


def test_el_ejemplo_de_la_puam_sale_exacto(cliente):
    solicitud = ejemplo("derecho-puam.solicitud.json")
    assert errores_contra("DerechoSolicitud", solicitud) == []
    assert _evaluar(cliente, solicitud) == ejemplo("derecho-puam.resultado.json")


def test_la_respuesta_no_afirma_la_puam(cliente):
    resultado, puam = _con_puam(cliente)

    assert resultado["a_confirmar"] == puam["a_confirmar"]
    assert "sin confirmar" in resultado["resumen"]
    final = resultado["trazabilidad"][-1]
    assert final["valor"] == "alternativa a confirmar"
    assert final["formula"] == resultado["resumen"]
    assert "Ley 27.260" in final["norma"]
    assert [t for t in textos_de(resultado) if CATEGORICO.search(t)] == []


def test_sin_condiciones_pendientes_no_viene_a_confirmar(cliente):
    assert "a_confirmar" not in _evaluar(cliente, ejemplo("derecho.solicitud.json"))
    menor, _ = _con_puam(cliente, afiliado={"sexo": "varon", "fecha_nacimiento": "1990-05-01"})
    assert menor["estado_derecho"] == "sin_derecho"
    assert "a_confirmar" not in menor


@pytest.mark.parametrize("ruta", ["derecho", "haber-inicial"])
@pytest.mark.parametrize(
    ("declarado", "cumple", "condicion"),
    [
        ({}, None, "Otras prestaciones: falta saber"),
        ({"otras_prestaciones": "0.00"}, True, "Derecho a otra prestación: declara que no cobra"),
        ({"otras_prestaciones": "50000.00"}, False, "Opción: si cobra una sola prestación"),
    ],
)
def test_distingue_el_dato_que_falta_la_declaracion_y_el_importe(
    cliente, ruta, declarado, cumple, condicion
):
    _, puam = _con_puam(cliente, ruta, **declarado)

    control = [r["cumple"] for r in puam["requisitos"] if r["requisito"] == OTRA]
    assert control == ([] if cumple is None else [cumple])
    assert puam["disponible"] is (cumple is not False)
    assert any(c.startswith(condicion) for c in puam["a_confirmar"])


@pytest.mark.parametrize("ruta", ["derecho", "haber-inicial"])
def test_cada_condicion_cita_su_inciso(cliente, ruta):
    _, puam = _con_puam(cliente, ruta)

    citas = {c.split(":")[0]: c for c in puam["a_confirmar"]}
    assert list(citas) == [
        "Residencia",
        "Otras prestaciones",
        "Desempleo",
        "Trabajo",
        "Evaluación de ANSES",
    ]
    assert "art. 13 inc. 1" in citas["Residencia"]
    assert "inc. 5" in citas["Residencia"]
    assert "art. 13 inc. 2 y Decreto 110/2018" in citas["Otras prestaciones"]
    assert "art. 13 inc. 3" in citas["Desempleo"]
    assert "art. 16" in citas["Trabajo"]


def test_derecho_y_haber_inicial_dicen_lo_mismo_de_la_puam(cliente):
    _, derecho = _con_puam(cliente)
    _, haber = _con_puam(cliente, "haber-inicial")

    for campo in ("disponible", "requisitos", "a_confirmar", "norma", "fuente_url"):
        assert derecho[campo] == haber[campo]


def test_antes_de_la_ley_la_puam_no_esta_disponible(cliente):
    afiliado = {"sexo": "varon", "fecha_nacimiento": "1949-05-01"}
    resultado, puam = _con_puam(cliente, afiliado=afiliado, fecha_evaluacion="2016-07-21")
    assert resultado["estado_derecho"] == "sin_derecho"
    assert puam["requisitos"][-1]["requisito"] == "Vigencia"

    resultado, puam = _con_puam(cliente, afiliado=afiliado, fecha_evaluacion="2016-07-22")
    assert resultado["via_recomendada"] == "puam"
    assert puam["disponible"] is True


def test_mujer_completa_con_tareas_de_cuidado_por_hijos(cliente):
    solicitud = {
        "fecha_evaluacion": "2026-10-31",
        "afiliado": {
            "sexo": "mujer",
            "fecha_nacimiento": "1965-03-10",
            "hijos": {"nacidos": 2},
        },
        "servicios": [
            {
                "desde": "1998-01-01",
                "hasta": "2025-12-31",
                "tipo": "dependencia",
                "con_aportes": True,
            },
        ],
    }

    resultado = _evaluar(cliente, solicitud)
    assert resultado["estado_derecho"] == "cumple"
    assert resultado["via_acceso"] == "computo_por_hijos"
    assert resultado["servicios"]["anios_con_aportes"] == 28
    assert resultado["servicios"]["anios_por_hijos"] == 2
    assert resultado["servicios"]["anios_acreditados_total"] == 30


def test_varon_con_exceso_de_edad_compensa_dos_por_uno(cliente):
    solicitud = {
        "fecha_evaluacion": "2026-10-31",
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1957-01-10"},
        "servicios": [
            {
                "desde": "1998-01-01",
                "hasta": "2025-12-31",
                "tipo": "dependencia",
                "con_aportes": True,
            },
        ],
    }

    resultado = _evaluar(cliente, solicitud)
    assert resultado["estado_derecho"] == "cumple"
    assert resultado["edad_actual"] == 69
    assert resultado["servicios"]["anios_por_exceso_edad"] == 2
    assert resultado["servicios"]["anios_acreditados_total"] == 30


def test_edad_avanzada_disponible_como_alternativa_y_directa(cliente):
    solicitud = {
        "fecha_evaluacion": "2026-10-31",
        "prestacion": "jubilacion_ordinaria",
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1955-02-01"},
        "servicios": [
            {
                "desde": "2014-01-01",
                "hasta": "2025-12-31",
                "tipo": "dependencia",
                "con_aportes": True,
            },
        ],
    }

    resultado = _evaluar(cliente, solicitud)
    assert resultado["estado_derecho"] == "solo_alternativa"
    assert resultado["via_recomendada"] == "edad_avanzada"
    ea = next(a for a in resultado["alternativas"] if a["prestacion"] == "edad_avanzada")
    assert ea["disponible"] is True
    assert "a_confirmar" not in resultado
    assert resultado["resumen"] == (
        "No cumple los requisitos de la jubilación ordinaria al 31/10/2026, pero sí los de la "
        "prestación por edad avanzada."
    )


def test_regimen_diferencial_y_ley_27675_y_fecha_futura(cliente):
    diferencial = _evaluar(
        cliente,
        {
            "fecha_evaluacion": "2029-09-01",
            "afiliado": {"sexo": "varon", "fecha_nacimiento": "1974-01-01"},
            "actividad_diferencial": "ley_20740_dependencia",
            "servicios": [
                {
                    "desde": "2003-01-01",
                    "hasta": "2028-12-31",
                    "tipo": "dependencia",
                    "regimen_diferencial": "tareas_penosas",
                }
            ],
        },
    )
    assert diferencial["estado_derecho"] == "cumple"
    assert "regimen_diferencial" in diferencial

    ley = _evaluar(
        cliente,
        {
            "fecha_evaluacion": "2026-10-31",
            "prestacion": "jubilacion_ley_27675",
            "fecha_diagnostico": "2014-05-01",
            "afiliado": {"sexo": "varon", "fecha_nacimiento": "1974-01-01"},
            "servicios": [
                {"desde": "2004-01-01", "hasta": "2025-12-31", "tipo": "dependencia"},
            ],
        },
    )
    assert ley["estado_derecho"] == "cumple"
    assert ley["prestacion"] == "jubilacion_ley_27675"


def test_fecha_evaluacion_no_posterior_al_nacimiento_devuelve_422(cliente):
    error = _evaluar(
        cliente,
        {
            "fecha_evaluacion": "1970-01-01",
            "afiliado": {"sexo": "varon", "fecha_nacimiento": "1970-01-01"},
            "servicios": [],
        },
        codigo_esperado=422,
    )
    assert error["codigo"] == "SOLICITUD_INVALIDA"
