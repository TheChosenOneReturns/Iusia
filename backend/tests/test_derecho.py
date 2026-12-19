"""Tests del módulo y endpoint de evaluación previa del derecho (`/v1/derecho`)."""

from tests.contrato import ejemplo, errores_contra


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


def test_el_ejemplo_de_la_puam_cumple_el_contrato():
    """Las condiciones de la respuesta son las de su alternativa (T-145)."""
    resultado = ejemplo("derecho-puam.resultado.json")
    assert errores_contra("DerechoSolicitud", ejemplo("derecho-puam.solicitud.json")) == []
    assert errores_contra("DerechoResultado", resultado) == []
    puam = next(a for a in resultado["alternativas"] if a["prestacion"] == "puam")
    assert resultado["a_confirmar"] == puam["a_confirmar"]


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
