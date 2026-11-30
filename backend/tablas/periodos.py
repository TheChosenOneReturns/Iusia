"""Aritmética de períodos mensuales AAAA-MM."""

import re

PATRON_PERIODO = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


def es_periodo(valor: str) -> bool:
    return bool(PATRON_PERIODO.match(valor))


def sumar_meses(periodo: str, meses: int) -> str:
    """sumar_meses("2026-01", -2) == "2025-11"."""
    anio, mes = map(int, periodo.split("-"))
    total = anio * 12 + (mes - 1) + meses
    return f"{total // 12:04d}-{total % 12 + 1:02d}"
