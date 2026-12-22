"""T-176: el retiro por invalidez y la pensión con aportes en otra caja."""

from decimal import Decimal

import pytest
from motor.criterios import PRORRATA_CAJA_PROFESIONAL, PRORRATA_EN_INVALIDEZ_Y_PENSION
from motor.reciprocidad import AVISO_POR_SU_CUENTA, REQUISITO_CAJA

from tests.contrato import ejemplo, errores_contra

RETIRO = "/v1/retiro-invalidez"
PENSION = "/v1/pension"
BASE_RETIRO = ejemplo("retiro-invalidez.solicitud.json")
PROFESION = [{"caja": "profesional", "nombre": "Caja de Abogados", "meses": 144}]
PROVINCIA = [{"caja": "provincial", "meses": 144}]
EN_ACTIVIDAD = ejemplo("pension-en-actividad.solicitud.json")
JUBILADO = {"situacion": "jubilado", "haber": "1.00"}


def _post(cliente, ruta, cuerpo, esquema):
    respuesta = cliente.post(ruta, json=cuerpo)
    assert respuesta.status_code == 200, respuesta.text
    assert errores_contra(esquema, respuesta.json()) == []
    return respuesta.json()


def _retiro(cliente, **cambios):
    return _post(cliente, RETIRO, BASE_RETIRO | cambios, "RetiroInvalidezResultado")


def _pension(cliente, causante: dict, base=EN_ACTIVIDAD):
    cuerpo = base | {"causante": base["causante"] | causante}
    return _post(cliente, PENSION, cuerpo, "PensionResultado")


@pytest.mark.parametrize(
    "ruta, nombre",
    [(RETIRO, "retiro-invalidez-caja-profesional"), (PENSION, "pension-jubilado-en-proporcion")],
)
def test_los_ejemplos_salen_exactos(cliente, ruta, nombre):
    respuesta = cliente.post(ruta, json=ejemplo(f"{nombre}.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(f"{nombre}.resultado.json")


def test_sin_otra_caja_el_retiro_no_cambia(cliente):
    assert "reciprocidad" not in _retiro(cliente)


# --- Retiro por invalidez ------------------------------------------------------------------------


@pytest.mark.parametrize("anses, otra", [(240, 144), (60, 300), (300, 12), (1, 899)])
def test_el_retiro_paga_la_parte_de_anses(cliente, anses, otra):
    completo = _retiro(cliente)
    parte = _retiro(cliente, meses_anses=anses, otras_cajas=[PROFESION[0] | {"meses": otra}])

    teorico = Decimal(completo["haber_sin_topes"])
    esperado = (teorico * anses / (anses + otra)).quantize(Decimal("0.01"))
    assert abs(Decimal(parte["haber_inicial"]) - esperado) <= Decimal("0.01")
    assert parte["reciprocidad"]["prorrata"]["meses_total"] == anses + otra
    assert parte["tope_aplicado"] == "ninguno"
    assert {"suplemento_smvm", "bono_previsional", "criterios_judiciales"}.isdisjoint(parte)
    assert AVISO_POR_SU_CUENTA in parte["advertencias"]
    usados = {c["id"] for c in parte["criterios"]}
    assert PRORRATA_EN_INVALIDEZ_Y_PENSION in usados
    assert PRORRATA_CAJA_PROFESIONAL not in usados


def test_el_retiro_con_una_provincia_que_tiene_mas_meses(cliente):
    otorga_otra = _retiro(cliente, meses_anses=100, otras_cajas=[PROVINCIA[0] | {"meses": 200}])
    otorga_anses = _retiro(cliente, meses_anses=200, otras_cajas=[PROVINCIA[0] | {"meses": 100}])
    completo = _retiro(cliente)

    assert otorga_otra["requisitos"][-1] == {
        "requisito": REQUISITO_CAJA,
        "cumple": False,
        "detalle": otorga_otra["reciprocidad"]["explicacion"],
    }
    assert otorga_otra["haber_inicial"] == completo["haber_inicial"]
    assert otorga_anses["requisitos"][-1]["cumple"]
    assert otorga_anses["haber_inicial"] == completo["haber_inicial"]


def test_dos_provincias_con_el_mismo_nombre_son_una(cliente):
    otras = [PROVINCIA[0] | {"nombre": "Caja X", "meses": 80}] * 2
    cuerpo = _retiro(cliente, meses_anses=120, otras_cajas=otras)

    assert [c["meses"] for c in cuerpo["reciprocidad"]["cajas"]] == [120, 160]
    assert cuerpo["reciprocidad"]["otorga"] == "otra_caja"


# --- Pensión ---------------------------------------------------------------------------------


def test_la_pension_de_un_afiliado_en_actividad_reparte_la_referencia(cliente):
    completa = _pension(cliente, {})
    parte = _pension(cliente, {"meses_anses": 240, "otras_cajas": PROFESION})

    referencia = Decimal(completa["haber_base"])
    assert Decimal(parte["haber_base"]) == (referencia * 240 / 384).quantize(Decimal("0.01"))
    assert parte["parte_de_anses"] == "62.50"
    assert parte["reciprocidad"]["sistema"] == "resolucion_363"
    assert "bono_previsional" not in parte


def test_la_pension_de_un_jubilado_en_proporcion_no_sube_al_minimo(cliente):
    base = ejemplo("pension-jubilado-en-proporcion.solicitud.json")
    sin = base | {"causante": {"situacion": "jubilado", "haber": "600000.00"}}
    completa = _post(cliente, PENSION, sin, "PensionResultado")
    parte = _post(cliente, PENSION, base, "PensionResultado")

    assert completa["total_pensiones"] == completa["haber_minimo"]
    assert parte["total_pensiones"] == "420000.00"
    assert "reciprocidad" not in parte


def test_la_pension_con_una_provincia_que_otorga(cliente):
    cuerpo = _pension(cliente, {"meses_anses": 100, "otras_cajas": PROVINCIA})

    assert cuerpo["reciprocidad"]["otorga"] == "otra_caja"
    assert cuerpo["advertencias"][-1].startswith("Usa ")
    assert any(a.startswith("ANSES no otorga la pensión.") for a in cuerpo["advertencias"])
    assert "parte_de_anses" not in cuerpo


# --- Lo que se rechaza -------------------------------------------------------------------------


@pytest.mark.parametrize(
    "ruta, cuerpo, campo",
    [
        (RETIRO, BASE_RETIRO | {"otras_cajas": PROFESION}, "meses_anses"),
        (RETIRO, BASE_RETIRO | {"meses_anses": 10}, "otras_cajas"),
        (
            RETIRO,
            BASE_RETIRO | {"meses_anses": 10, "otras_cajas": [{"caja": "anses", "meses": 5}]},
            "otras_cajas.0.caja",
        ),
        (RETIRO, BASE_RETIRO | {"meses_anses": 10, "otras_cajas": PROFESION * 6}, "otras_cajas"),
        (
            RETIRO,
            ejemplo("retiro-invalidez-docente.solicitud.json")
            | {"meses_anses": 10, "otras_cajas": PROFESION},
            "otras_cajas",
        ),
        (
            PENSION,
            ejemplo("pension.solicitud.json")
            | {
                "causante": {
                    "situacion": "jubilado",
                    "haber": "1.00",
                    "otras_cajas": PROFESION,
                    "meses_anses": 1,
                }
            },
            "causante.otras_cajas",
        ),
        (
            PENSION,
            EN_ACTIVIDAD | {"causante": EN_ACTIVIDAD["causante"] | {"porcentaje_anses": "50"}},
            "causante.porcentaje_anses",
        ),
        (
            PENSION,
            ejemplo("pension.solicitud.json")
            | {"causante": JUBILADO | {"porcentaje_anses": "100"}},
            "causante.porcentaje_anses",
        ),
    ],
)
def test_lo_incoherente_se_rechaza(cliente, ruta, cuerpo, campo):
    respuesta = cliente.post(ruta, json=cuerpo)

    assert respuesta.status_code == 422, respuesta.text
    assert respuesta.json()["detalles"][0]["campo"] == campo
