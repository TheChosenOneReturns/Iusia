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


CAMPOS_T83 = ("tasa_sustitucion", "neto_estimado", "alternativas", "criterios_judiciales")
"""Campos de T-82 en el resultado del haber inicial. El backend los devuelve desde T-83 (#249):
hasta entonces, los ejemplos se comparan sin ellos. T-83 quita este filtro."""


def sin_campos_t83(valor: object) -> object:
    if isinstance(valor, list):
        return [sin_campos_t83(v) for v in valor]
    if not isinstance(valor, dict):
        return valor
    if "haber_inicial" in valor and "total_mensual" in valor:
        valor = {k: v for k, v in valor.items() if k not in CAMPOS_T83}
    return {k: sin_campos_t83(v) for k, v in valor.items()}


def ejemplo(nombre: str) -> object:
    """Valor (`value`) de un ejemplo de contracts/ejemplos/, sin los campos de T-83."""
    with open(RAIZ_CONTRATOS / "ejemplos" / nombre, encoding="utf-8") as archivo:
        return sin_campos_t83(json.load(archivo)["value"])
