"""Textos de las fórmulas de trazabilidad, en formato argentino."""

from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from motor.tipos import CENTAVO


def redondear(valor: Decimal) -> Decimal:
    """Redondeo al centavo, mitad hacia arriba (el que usa ANSES en sus resoluciones)."""
    return valor.quantize(CENTAVO, rounding=ROUND_HALF_UP)


def pesos(valor: Decimal) -> str:
    """$ 2.000.000,00"""
    entero, decimales = f"{redondear(valor):.2f}".split(".")
    signo = "-" if entero.startswith("-") else ""
    entero = entero.lstrip("-")
    grupos = []
    while entero:
        grupos.insert(0, entero[-3:])
        entero = entero[:-3]
    return f"{signo}$ {'.'.join(grupos)},{decimales}"


def decimal_coma(valor: Decimal) -> str:
    """0,015"""
    return format(valor, "f").replace(".", ",")


def fecha(valor: date) -> str:
    """15/07/1994"""
    return valor.strftime("%d/%m/%Y")
