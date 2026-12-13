"""Validación de respuestas contra contracts/openapi.yaml.

Carga el contrato una vez y valida instancias contra un esquema de components/schemas,
resolviendo las referencias internas (#/components/schemas/...).
"""

import json
from functools import cache
from pathlib import Path

import yaml
from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource
from referencing.jsonschema import DRAFT202012

RAIZ_CONTRATOS = Path(__file__).resolve().parents[2] / "contracts"
VERSION_DATOS_DORADA = "2026-12"
"""La `version_datos` de los ejemplos dorados. Los tests fijan la API en esta versión
(`Configuracion.version_datos`), así sumar un mes de datos no cambia los ejemplos."""
URI_CONTRATO = "urn:iusia:contrato"


@cache
def contrato() -> dict:
    with open(RAIZ_CONTRATOS / "openapi.yaml", encoding="utf-8") as archivo:
        return yaml.safe_load(archivo)


@cache
def _registro() -> Registry:
    recurso = Resource.from_contents(contrato(), default_specification=DRAFT202012)
    return Registry().with_resource(URI_CONTRATO, recurso)


def validador(esquema: str) -> Draft202012Validator:
    referencia = {"$ref": f"{URI_CONTRATO}#/components/schemas/{esquema}"}
    return Draft202012Validator(referencia, registry=_registro(), format_checker=FormatChecker())


def errores_contra(esquema: str, instancia: object) -> list[str]:
    """Lista de violaciones del esquema; vacía si la instancia cumple el contrato."""
    return [
        f"{'/'.join(map(str, e.absolute_path)) or '(raíz)'}: {e.message}"
        for e in validador(esquema).iter_errors(instancia)
    ]


def ejemplo(nombre: str) -> object:
    """Valor (`value`) de un ejemplo de contracts/ejemplos/."""
    with open(RAIZ_CONTRATOS / "ejemplos" / nombre, encoding="utf-8") as archivo:
        return sin_criterios_t113(json.load(archivo)["value"])


# Hasta T-113 (#322) el backend no informa los criterios aplicados (B-12): los ejemplos se comparan
# sin `criterios` ni el aviso de los criterios pendientes.
AVISO_CRITERIOS = "todavía no validó un previsionalista"


def sin_criterios_t113(valor: object) -> object:
    """El ejemplo sin lo que llega con T-113, para compararlo con el backend actual."""
    if isinstance(valor, dict):
        return {
            k: sin_criterios_t113(v)
            for k, v in valor.items()
            if not (k == "criterios" and isinstance(v, list))
        }
    if isinstance(valor, list):
        return [
            sin_criterios_t113(v)
            for v in valor
            if not (isinstance(v, str) and AVISO_CRITERIOS in v)
        ]
    return valor
