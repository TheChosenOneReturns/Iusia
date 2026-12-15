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


AVISO_CRITERIOS = "todavía no validó un previsionalista"
"""Parte fija del aviso que suma la API por los criterios pendientes (B-12)."""


def sin_criterios(resultado: dict) -> dict:
    """El resultado sin lo que suma la API sobre el motor (B-12): `criterios` y el aviso de los
    pendientes. Sirve para comparar lo que da el motor solo, o la última advertencia propia."""
    copia = {k: v for k, v in resultado.items() if k != "criterios"}
    if copia.get("advertencias"):
        copia["advertencias"] = [a for a in copia["advertencias"] if AVISO_CRITERIOS not in a]
    return copia


def ejemplo(nombre: str) -> object:
    """Valor (`value`) de un ejemplo de contracts/ejemplos/."""
    with open(RAIZ_CONTRATOS / "ejemplos" / nombre, encoding="utf-8") as archivo:
        return json.load(archivo)["value"]


CAMPOS_T121 = ("anios_servicios_mujer", "sexos", "contribucion_adicional", "prueba")


def catalogo_hasta_t122(catalogo: dict) -> dict:
    """El catálogo de T-121 como lo responde el backend hasta T-122: sin las 19 actividades por
    decreto, que van entre las 10 primeras y las 3 últimas, ni los campos nuevos."""
    actividades = catalogo["actividades"]
    return {
        "actividades": [
            {k: v for k, v in a.items() if k not in CAMPOS_T121}
            for a in actividades[:10] + actividades[-3:]
        ]
    }
