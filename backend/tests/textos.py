"""Ayudas para revisar los textos que ve el usuario (T-142 y T-143)."""

import re
from collections.abc import Iterator
from pathlib import Path

RAIZ_BACKEND = Path(__file__).resolve().parents[1]
CLAVE = re.compile(r"\b[a-z]+(?:_[a-z0-9]+)+\b")
MARCADOR = re.compile(r"\{[^{}]*\}")


def nombres_internos(texto: str) -> list[str]:
    """Las claves de la API escritas en un texto (`pagos_reconocidos`, `ley_27426`), sin contar los
    marcadores de una plantilla (`{con_tope}`)."""
    return CLAVE.findall(MARCADOR.sub("", texto))


def textos_de(valor: object) -> Iterator[str]:
    """Los textos para leer de una respuesta: los que tienen un espacio. Un valor como
    `decreto_4257_art3` es un código, no un texto."""
    if isinstance(valor, dict):
        for hijo in valor.values():
            yield from textos_de(hijo)
    elif isinstance(valor, list):
        for hijo in valor:
            yield from textos_de(hijo)
    elif isinstance(valor, str) and " " in valor:
        yield valor
