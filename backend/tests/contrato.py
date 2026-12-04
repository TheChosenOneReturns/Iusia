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


def ejemplo(nombre: str) -> object:
    """Valor (`value`) de un ejemplo de contracts/ejemplos/."""
    with open(RAIZ_CONTRATOS / "ejemplos" / nombre, encoding="utf-8") as archivo:
        return json.load(archivo)["value"]


# Hasta T-45 (#110) el backend no informa H en el bono, la vía de acceso al suplemento ni las
# garantías del retiro por invalidez y de la pensión.
CAMPOS_T45 = frozenset({"haber_considerado", "via_acceso"})
GARANTIAS_T45 = frozenset({"suplemento_smvm", "bono_previsional", "total_mensual"})
AVISOS_T45 = frozenset(
    {
        "Con varios beneficiarios con derecho, el bono se calculó solo con la pensión del grupo: "
        "la API no suma otras prestaciones de los copartícipes."
    }
)


def sin_campos_t45(valor: object, campos: frozenset[str] = CAMPOS_T45) -> object:
    """El ejemplo sin los campos que llegan con T-45, para compararlo con el backend actual.

    Para el retiro y la pensión, `campos=CAMPOS_T45 | GARANTIAS_T45` quita también las garantías.
    Quita además de `advertencias` los avisos que suma T-45 (`AVISOS_T45`).
    """
    if isinstance(valor, dict):
        return {
            k: [a for a in v if a not in AVISOS_T45]
            if k == "advertencias"
            else sin_campos_t45(v, campos)
            for k, v in valor.items()
            if k not in campos
        }
    if isinstance(valor, list):
        return [sin_campos_t45(v, campos) for v in valor]
    return valor
