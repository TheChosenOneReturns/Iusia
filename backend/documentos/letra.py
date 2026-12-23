"""El texto que escribe el PDF, con los caracteres que su letra tiene (B-15, T-246).

IBM Plex Sans va incrustada con latín, latín extendido y griego. Lo que arma Iusia entra, pero el
nombre de la persona o la norma de una sentencia pueden venir pegados de Word o de otro PDF, con
caracteres que la letra no tiene. fpdf2 los saltea sin decirlo: «≥ 30 años» salía «30 años».

- Lo que tiene un equivalente se escribe con él: el guion que no se corta, la «ﬁ» en un solo signo,
  los espacios finos, «№», «≥».
- Lo invisible se saca: caracteres de control y de formato.
- Lo demás (emojis, otros alfabetos) lleva una marca, y el PDF avisa que el texto entero está en el
  adjunto.
"""

import unicodedata
from collections.abc import Container

MARCA = "[?]"
"""Va donde había uno o más caracteres seguidos que la letra no tiene."""

EQUIVALENTES = {
    "\u2010": "-",
    "\u2011": "-",  # el guion de Word que no se corta
    "\u2012": "–",
    "\u2015": "—",
    "\u2028": "\n",
    "\u2029": "\n",
    "\t": " ",
    "→": "->",
    "≤": "<=",
    "≥": ">=",
}
INVISIBLES = {"Cc", "Cf"}
"""Categorías de Unicode: control y formato (ancho cero, guion opcional, marcas de dirección)."""


def _uno(caracter: str, letra: Container[int]) -> str:
    """El caracter como se puede escribir; vacío si no se ve, la marca si no hay cómo."""
    if caracter == "\n":
        return caracter
    if caracter not in EQUIVALENTES:
        if unicodedata.category(caracter) in INVISIBLES:
            return ""
        if ord(caracter) in letra:
            return caracter
    equivalente = EQUIVALENTES.get(caracter) or unicodedata.normalize("NFKC", caracter)
    return equivalente if all(ord(c) in letra or c == "\n" for c in equivalente) else MARCA


def escribible(texto: str, letra: Container[int]) -> tuple[str, bool]:
    """El texto con los caracteres de `letra` (sus códigos Unicode) y si quedó alguna marca."""
    if texto.isascii() and texto.isprintable():
        return texto, False
    partes: list[str] = []
    marcado = False
    for caracter in unicodedata.normalize("NFC", texto):
        parte = _uno(caracter, letra)
        if parte == MARCA:
            marcado = True
            if partes and partes[-1] == MARCA:
                continue
        if parte:
            partes.append(parte)
    return "".join(partes), marcado
