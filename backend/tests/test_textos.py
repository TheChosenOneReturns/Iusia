"""Ningún texto que ve el usuario nombra un dato con su clave interna (T-142).

Las advertencias, las fórmulas y los requisitos se imprimen en el expediente: un nombre como
`pagos_reconocidos` no le dice nada a quien lo lee.
"""

import ast
import json

import pytest

from tests.contrato import RAIZ_CONTRATOS
from tests.textos import RAIZ_BACKEND, nombres_internos, textos_de

INTERNOS = {"ValueError"}
"""Errores de programación: no llegan al usuario."""


def test_reconoce_un_nombre_interno():
    assert nombres_internos("Falta pagos_reconocidos en 2024-03.") == ["pagos_reconocidos"]
    assert nombres_internos("Usá ley_27426.") == ["ley_27426"]
    assert nombres_internos("Usá la Ley 27.426 (art. 1).") == []


@pytest.mark.parametrize(
    "archivo", sorted((RAIZ_CONTRATOS / "ejemplos").glob("*.json")), ids=lambda a: a.stem
)
def test_los_ejemplos_del_contrato_no_muestran_nombres_internos(archivo):
    valor = json.loads(archivo.read_text(encoding="utf-8")).get("value")

    encontrados = {
        texto: nombres for texto in textos_de(valor) if (nombres := nombres_internos(texto))
    }

    assert encontrados == {}


def _textos_del_motor():
    """Cada texto escrito en el motor, sin la documentación del código."""
    for archivo in sorted((RAIZ_BACKEND / "motor").glob("*.py")):
        arbol = ast.parse(archivo.read_text(encoding="utf-8"))
        aparte = {
            id(hijo)
            for nodo in ast.walk(arbol)
            if isinstance(nodo, ast.Expr)
            or (isinstance(nodo, ast.Call) and getattr(nodo.func, "id", "") in INTERNOS)
            for hijo in ast.walk(nodo)
        }
        for nodo in ast.walk(arbol):
            es_texto = isinstance(nodo, ast.Constant) and isinstance(nodo.value, str)
            if es_texto and id(nodo) not in aparte and " " in nodo.value:
                yield f"{archivo.name}:{nodo.lineno}", nodo.value


def test_los_textos_del_motor_no_muestran_nombres_internos():
    encontrados = {
        lugar: nombres
        for lugar, texto in _textos_del_motor()
        if (nombres := nombres_internos(texto))
    }

    assert encontrados == {}
