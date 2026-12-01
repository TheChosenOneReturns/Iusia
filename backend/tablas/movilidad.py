"""Movilidad oficial anterior al régimen mensual del DNU 274/2024 (abril 1995 a junio 2024).

Una fila por mes con ajuste: los aumentos de 2004 a 2008 bajo la Ley 24.463, Ley 26.417
(semestral), Ley 27.426 (trimestral), decretos de 2020, Ley 27.609 (trimestral) y la transición de
abril a junio de 2024. Los meses sin fila dentro de esos regímenes no tienen ajuste (de abril 1995
a agosto 2004 no hubo ninguno). Desde julio de 2024 la movilidad está en montos_mensuales.csv.
"""

import csv
import re
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path

from tablas.montos import ErrorDeTabla
from tablas.periodos import es_periodo

RUTA_POR_DEFECTO = Path(__file__).resolve().parents[1] / "data" / "movilidad_historica.csv"
COLUMNAS = (
    "periodo",
    "formula",
    "movilidad",
    "suma_fija",
    "tope_aumento",
    "haber_minimo",
    "haber_maximo",
    "norma",
    "fuente_url",
)
FORMULAS = ("ley_24463", "ley_26417", "ley_27426", "decretos_2020", "ley_27609", "dnu_274_2024")
PATRON_DECIMAL = re.compile(r"^\d+\.\d{2}$")


@dataclass(frozen=True)
class AjusteHistorico:
    periodo: str
    formula: str
    movilidad: Decimal
    """Puntos porcentuales ("5.71" = 5,71 %)."""
    suma_fija: Decimal
    """Importe fijo sumado al haber (Decreto 163/2020); 0 si no hay."""
    tope_aumento: Decimal | None
    """El aumento no lleva el haber por encima de este monto, y quien ya lo supera no lo recibe
    (Decreto 1199/2004 art. 2: suplemento del 10 % hasta $ 1.000). None si no hay tope."""
    haber_minimo: Decimal | None
    """Haber mínimo oficial del mes, cuando sale de la cadena (desde 2009); sirve para validarla."""
    haber_maximo: Decimal | None
    """Haber máximo oficial del mes (Ley 24.463 art. 9 inc. 3 y Ley 26.417 art. 9)."""
    norma: str
    fuente_url: str


class TablaMovilidadHistorica:
    def __init__(self, filas: list[AjusteHistorico]):
        self._por_periodo = {f.periodo: f for f in filas}
        self._filas = filas

    def de(self, periodo: str) -> AjusteHistorico | None:
        """Ajuste del mes, o None si en ese mes no hubo ajuste."""
        return self._por_periodo.get(periodo)

    def __iter__(self):
        return iter(self._filas)

    def __len__(self) -> int:
        return len(self._filas)


def _decimal(valor: str, columna: str, linea: int, opcional: bool = False) -> Decimal | None:
    if opcional and not valor:
        return None
    if not PATRON_DECIMAL.match(valor):
        raise ErrorDeTabla(f"Línea {linea}: {columna} debe tener la forma 123.45, llegó {valor!r}.")
    return Decimal(valor)


def cargar_movilidad_historica(ruta: Path = RUTA_POR_DEFECTO) -> TablaMovilidadHistorica:
    with open(ruta, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != COLUMNAS:
            raise ErrorDeTabla(f"Las columnas deben ser exactamente: {', '.join(COLUMNAS)}.")
        filas = []
        for linea, datos in enumerate(lector, start=2):
            if not es_periodo(datos["periodo"]):
                raise ErrorDeTabla(f"Línea {linea}: período inválido {datos['periodo']!r}.")
            if datos["formula"] not in FORMULAS:
                raise ErrorDeTabla(f"Línea {linea}: fórmula desconocida {datos['formula']!r}.")
            if not datos["norma"].strip() or not datos["fuente_url"].startswith("https://"):
                raise ErrorDeTabla(f"Línea {linea}: faltan la norma o el enlace https a la fuente.")
            filas.append(
                AjusteHistorico(
                    periodo=datos["periodo"],
                    formula=datos["formula"],
                    movilidad=_decimal(datos["movilidad"], "movilidad", linea),
                    suma_fija=_decimal(datos["suma_fija"], "suma_fija", linea, True) or Decimal(0),
                    tope_aumento=_decimal(datos["tope_aumento"], "tope_aumento", linea, True),
                    haber_minimo=_decimal(datos["haber_minimo"], "haber_minimo", linea, True),
                    haber_maximo=_decimal(datos["haber_maximo"], "haber_maximo", linea, True),
                    norma=datos["norma"].strip(),
                    fuente_url=datos["fuente_url"],
                )
            )
    periodos = [f.periodo for f in filas]
    if periodos != sorted(set(periodos)):
        raise ErrorDeTabla("Los períodos deben estar ordenados y sin repetir.")
    return TablaMovilidadHistorica(filas)
