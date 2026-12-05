"""El backend redondea mitad hacia arriba, siempre de forma explícita.

Un `quantize` sin `rounding` usa el contexto decimal del hilo, que por defecto redondea al par:
2,345 daría 2,34 en lugar de los 2,35 que publica ANSES. Ver el principio 4 de
docs/guia-backend-lanzamiento.md.
"""

import ast
from decimal import ROUND_DOWN, Decimal, localcontext
from pathlib import Path

import pytest

from motor.tipos import texto_decimal, texto_monto

RAIZ = Path(__file__).resolve().parents[1]
CARPETAS = ("api", "motor", "persistencia", "scripts", "tablas")


def _quantize_sin_redondeo() -> list[str]:
    encontrados = []
    for carpeta in CARPETAS:
        for archivo in sorted((RAIZ / carpeta).glob("*.py")):
            arbol = ast.parse(archivo.read_text(encoding="utf-8"))
            for nodo in ast.walk(arbol):
                if (
                    isinstance(nodo, ast.Call)
                    and isinstance(nodo.func, ast.Attribute)
                    and nodo.func.attr == "quantize"
                    and len(nodo.args) < 2
                    and not any(k.arg == "rounding" for k in nodo.keywords)
                ):
                    encontrados.append(f"{archivo.relative_to(RAIZ).as_posix()}:{nodo.lineno}")
    return encontrados


def _formatos_con_precision() -> list[str]:
    """f"{valor:.2f}" sobre un Decimal también redondea con el contexto del hilo."""
    encontrados = []
    for carpeta in ("api", "motor", "tablas"):
        for archivo in sorted((RAIZ / carpeta).glob("*.py")):
            arbol = ast.parse(archivo.read_text(encoding="utf-8"))
            for nodo in ast.walk(arbol):
                if isinstance(nodo, ast.FormattedValue) and nodo.format_spec is not None:
                    spec = "".join(
                        str(parte.value)
                        for parte in nodo.format_spec.values
                        if isinstance(parte, ast.Constant)
                    )
                    if "." in spec and spec.rstrip().endswith(("f", "%")):
                        encontrados.append(f"{archivo.relative_to(RAIZ).as_posix()}:{nodo.lineno}")
    return encontrados


def test_ningun_quantize_depende_del_contexto():
    assert _quantize_sin_redondeo() == []


def test_ningun_formato_con_precision_depende_del_contexto():
    """Para dos decimales se usa motor.tipos.texto_decimal."""
    assert _formatos_con_precision() == []


@pytest.mark.parametrize(
    ("valor", "texto"),
    [
        ("2.345", "2.35"),
        ("0.005", "0.01"),
        ("-2.345", "-2.35"),
        ("1E+3", "1000.00"),
        ("1253182.2249", "1253182.22"),
    ],
)
def test_texto_monto_redondea_como_anses(valor, texto):
    assert texto_monto(Decimal(valor)) == texto


@pytest.mark.parametrize("valor", ["-0.004", "-0.00", "0E-7"])
def test_texto_monto_no_devuelve_cero_negativo(valor):
    """El texto «-0.00» no cumple el patrón de MontoNoNegativo del contrato."""
    assert texto_monto(Decimal(valor)) == "0.00"


def test_texto_monto_no_depende_del_contexto_del_hilo():
    with localcontext() as contexto:
        contexto.rounding = ROUND_DOWN
        assert texto_monto(Decimal("2.345")) == "2.35"


def test_texto_decimal_para_porcentajes():
    assert texto_decimal(Decimal("5.705")) == "5.71"
    assert texto_decimal(Decimal("12")) == "12.00"
