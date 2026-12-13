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
        return json.load(archivo)["value"]


CAMPOS_T95 = ("normas", "notas")
"""Campos de `Montos` que suma el contrato T-94 y el backend recién en T-95 (#281)."""


def sin_campos_t95(montos: dict) -> dict:
    """`Montos` sin los campos de T-94, para comparar con el backend hasta T-95."""
    return {clave: valor for clave, valor in montos.items() if clave not in CAMPOS_T95}


def errores_de_montos_t95(montos: dict) -> list[str]:
    """Violaciones de `Montos` sin contar la falta de `normas`, que el backend suma en T-95."""
    return [e for e in errores_contra("Montos", montos) if "'normas' is a required" not in e]
