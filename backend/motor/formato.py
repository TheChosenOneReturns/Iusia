"""Textos de las fórmulas de trazabilidad, en formato argentino."""

from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from motor.tipos import CENTAVO, texto_decimal


def redondear(valor: Decimal) -> Decimal:
    """Redondeo al centavo, mitad hacia arriba (el que usa ANSES en sus resoluciones)."""
    return valor.quantize(CENTAVO, rounding=ROUND_HALF_UP)


def repartir(total: Decimal, pesos: list[Decimal]) -> list[Decimal]:
    """Reparte `total` (al centavo) en proporción a `pesos`, sin perder ni sumar centavos.

    Cada parte toma su proporción truncada al centavo; los centavos que quedan van, de a uno, a las
    partes con mayor resto (a igual resto, a la primera). Así la suma de las partes es exactamente
    `total`. Un peso cero recibe cero.
    """
    suma = sum(pesos, Decimal(0))
    if suma <= 0:
        return [Decimal("0.00") for _ in pesos]
    centavos = int(redondear(total) / CENTAVO)
    exactas = [Decimal(centavos) * p / suma for p in pesos]
    partes = [int(e) for e in exactas]
    sobrantes = centavos - sum(partes)
    orden = sorted(range(len(pesos)), key=lambda i: (-(exactas[i] - partes[i]), i))
    for i in orden[:sobrantes]:
        partes[i] += 1
    return [Decimal(p) * CENTAVO for p in partes]


def pesos(valor: Decimal) -> str:
    """$ 2.000.000,00"""
    entero, decimales = texto_decimal(valor).split(".")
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
