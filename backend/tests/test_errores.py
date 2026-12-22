"""Los errores de formato salen en español, con su campo (T-143)."""

from typing import get_args

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field
from pydantic_core import core_schema

from api import solicitudes
from api.problemas import FORMATOS, GENERICO, INCOHERENTE, PROBLEMAS, problema_de
from tests.contrato import ejemplo, errores_contra
from tests.test_rechazos import QUITAR, con


def test_ruta_inexistente_devuelve_error_del_contrato(cliente):
    respuesta = cliente.get("/v1/no-existe")

    assert respuesta.status_code == 404
    assert errores_contra("Error", respuesta.json()) == []
    assert respuesta.json()["codigo"] == "SIN_DATOS"


def test_validacion_devuelve_422_con_detalles_por_campo(app):
    class Solicitud(BaseModel):
        periodo_alta: str = Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")

    @app.post("/prueba/validacion")
    def ruta_de_prueba(solicitud: Solicitud) -> dict:
        return {}

    respuesta = TestClient(app).post("/prueba/validacion", json={"periodo_alta": "2026-13"})

    assert respuesta.status_code == 422
    # Es, exacto, el ejemplo del contrato.
    assert respuesta.json() == ejemplo("error-validacion.json")


FECHA = "Debe ser una fecha válida, con el formato AAAA-MM-DD."
OPCION = "No es una de las opciones admitidas."
IMPORTE = "Debe ser un importe con dos decimales, por ejemplo 1253182.22."


@pytest.mark.parametrize(
    ("ruta", "nombre", "cambios", "problema"),
    [
        ("/v1/haber-inicial", "haber-inicial", {"fecha_cese": QUITAR}, "Falta este dato."),
        ("/v1/haber-inicial", "haber-inicial", {"afiliado.sexo": QUITAR}, "Falta este dato."),
        ("/v1/haber-inicial", "haber-inicial", {"meses": 3}, "Este dato no se admite."),
        ("/v1/haber-inicial", "haber-inicial", {"fecha_cese": "31/10/2026"}, FECHA),
        ("/v1/haber-inicial", "haber-inicial", {"fecha_cese": "2026-02-30"}, FECHA),
        ("/v1/haber-inicial", "haber-inicial", {"fecha_cese": None}, FECHA),
        ("/v1/haber-inicial", "haber-inicial", {"fecha_cese": "2026-10-31T10:00:00"}, FECHA),
        ("/v1/haber-inicial", "haber-inicial", {"prestacion": "puam"}, OPCION),
        ("/v1/haber-inicial", "haber-inicial", {"servicios.1.tipo": "publico"}, OPCION),
        ("/v1/haber-inicial", "haber-inicial", {"promedio_actualizado": "2.000,00"}, IMPORTE),
        (
            "/v1/haber-inicial",
            "haber-inicial",
            {"promedio_actualizado": 2000},
            "Debe ser un texto.",
        ),
        (
            "/v1/haber-inicial",
            "haber-inicial",
            {"otras_prestaciones": "-1.00"},
            "Debe ser un importe de cero o más, con dos decimales, por ejemplo 1253182.22.",
        ),
        ("/v1/haber-inicial", "haber-inicial", {"servicios": []}, "Falta cargar al menos uno."),
        ("/v1/haber-inicial", "haber-inicial", {"servicios": "dos"}, "Debe ser una lista."),
        (
            "/v1/haber-inicial",
            "haber-inicial",
            {"afiliado": "Pérez"},
            "Debe ser un grupo de datos.",
        ),
        (
            "/v1/haber-inicial",
            "haber-inicial",
            {"servicios.0.con_aportes": "quizás"},
            "Debe ser sí o no.",
        ),
        (
            "/v1/retiro-invalidez",
            "retiro-invalidez",
            {"porcentaje_incapacidad": "70 %"},
            "Debe ser un porcentaje, con punto para los decimales, por ejemplo 3.45.",
        ),
        ("/v1/moratoria", "moratoria", {"cuotas": 121}, "Debe ser 120 o menos."),
        ("/v1/moratoria", "moratoria", {"cuotas": 0}, "Debe ser 1 o más."),
        ("/v1/moratoria", "moratoria", {"cuotas": 1.5}, "Debe ser un número entero."),
        ("/v1/moratoria", "moratoria", {"cuotas": "x"}, "Debe ser un número entero."),
        (
            "/v1/haber-inicial",
            "haber-inicial-aeronavegante",
            {"servicios.0.horas_vuelo.0.horas": 100_001},
            "Debe ser 100.000 o menos.",
        ),
        (
            "/v1/liquidacion",
            "liquidacion-pagos",
            {"pagos_a_cuenta": [{"fecha": "2026-07-15", "monto": "1.00"}] * 16},
            "Admite hasta 15.",
        ),
        (
            "/v1/liquidacion",
            "liquidacion-pagos",
            {"pagos_a_cuenta.0.concepto": ""},
            "No puede quedar vacío.",
        ),
        (
            "/v1/liquidacion",
            "liquidacion-pagos",
            {"pagos_a_cuenta.0.concepto": "x" * 121},
            "Admite hasta 120 caracteres.",
        ),
        (
            "/v1/intereses",
            "intereses-adicional-titulo",
            {"adicional_titulo.sentencia": "x"},
            "Debe tener al menos 3 caracteres.",
        ),
        (
            "/v1/intereses",
            "intereses-adicional-titulo",
            {"adicional_titulo.porcentaje_mensual": "uno"},
            "Debe ser un porcentaje de hasta cuatro decimales, con punto, por ejemplo 1.5.",
        ),
    ],
)
def test_los_errores_de_formato_salen_en_espanol(cliente, ruta, nombre, cambios, problema):
    respuesta = cliente.post(ruta, json=con(ejemplo(f"{nombre}.solicitud.json"), cambios))

    assert respuesta.status_code == 422
    cuerpo = respuesta.json()
    assert errores_contra("Error", cuerpo) == []
    assert cuerpo["mensaje"] == "La solicitud no cumple el contrato."
    assert cuerpo["detalles"] == [{"campo": next(iter(cambios)), "problema": problema}]


def test_un_cuerpo_que_no_es_json_no_inventa_un_campo(cliente):
    respuesta = cliente.post(
        "/v1/movilidad", content="{haber", headers={"content-type": "application/json"}
    )

    assert respuesta.status_code == 422
    cuerpo = respuesta.json()
    assert errores_contra("Error", cuerpo) == []
    assert [d["campo"] for d in cuerpo.get("detalles", [])] in ([], ["solicitud"])
    assert "JSON" in str(cuerpo)


def test_cada_patron_de_las_solicitudes_dice_que_se_espera():
    def patrones(valor):
        if isinstance(valor, dict):
            yield from (v for k, v in valor.items() if k == "pattern" and isinstance(v, str))
            for hijo in valor.values():
                yield from patrones(hijo)
        elif isinstance(valor, list):
            for hijo in valor:
                yield from patrones(hijo)

    modelos = [
        m
        for m in vars(solicitudes).values()
        if isinstance(m, type) and issubclass(m, BaseModel) and m.__module__ == "api.solicitudes"
    ]
    usados = {p for m in modelos for p in patrones(m.model_json_schema())}

    assert usados
    assert usados <= set(FORMATOS)


def test_los_tipos_previstos_son_de_pydantic():
    assert set(PROBLEMAS) <= set(get_args(core_schema.ErrorType))


def test_un_error_que_no_esta_previsto_cae_en_el_texto_generico():
    assert "uuid_parsing" not in PROBLEMAS
    assert problema_de({"type": "uuid_parsing", "msg": "Input should be a valid UUID"}) == GENERICO
    assert problema_de({"type": INCOHERENTE, "ctx": {"problema": "No va."}}) == "No va."
