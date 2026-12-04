"""Variaciones anuales del índice de salarios para el criterio Badaro (CSJN, 26/11/2007).

El fallo ordena ajustar el haber "a partir del 1° de enero de 2002 y hasta el 31 de diciembre de
2006, según las variaciones anuales del índice de salarios, nivel general" del INDEC. badaro.csv
tiene una fila por variación, en el mes en que la aplica la pauta de ANSES Prev-24-25/10 (vigente
desde el 25/01/2010): enero del año siguiente, de 2003 a 2007. Cada fila trae dos perfiles del
mismo índice (base IV trimestre 2001 = 100):

- pauta_anses: a un decimal, como el anexo I de la pauta, y desde la base 100. Da 88,30 % en el
  período.
- indec: el índice exacto del INDEC, a dos decimales, desde diciembre 2001 (99,87). Da el 88,57 %
  del considerando 17 del fallo.
"""

import csv
import re
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from typing import Literal

from tablas.montos import ErrorDeTabla
from tablas.periodos import es_periodo

RUTA_POR_DEFECTO = Path(__file__).resolve().parents[1] / "data" / "badaro.csv"
COLUMNAS = (
    "periodo",
    "anio",
    "indice_inicial",
    "indice_final",
    "indec_inicial",
    "indec_final",
    "nota",
)
PATRON_INDICE = re.compile(r"^\d+\.\d$")
PATRON_INDEC = re.compile(r"^\d+\.\d{2}$")

IndiceBadaro = Literal["pauta_anses", "indec"]
INDICES: tuple[IndiceBadaro, ...] = ("pauta_anses", "indec")

INICIO = "2002-01"
FIN = "2006-12"
"""Período del fallo: el ajuste rige del 1/1/2002 al 31/12/2006."""
FUENTE = "INDEC, índice de salarios (Anexo I de la Prev-24-25/10 de ANSES)"
FUENTE_INDEC = "INDEC, índice de salarios, nivel general (base IV trimestre 2001 = 100)"
FUENTE_URL = "https://www.indec.gob.ar/ftp/cuadros/sociedad/serie_is_2012.xls"


@dataclass(frozen=True)
class VariacionBadaro:
    periodo: str
    """Mes en que se aplica: enero del año siguiente al de la variación."""
    anio: int
    indice_inicial: Decimal
    """Índice de diciembre del año anterior; para 2002, la base de la serie (100)."""
    indice_final: Decimal
    """Índice de diciembre del año."""
    indec_inicial: Decimal
    """Índice exacto de diciembre del año anterior; para 2002, diciembre 2001 (99,87)."""
    indec_final: Decimal
    nota: str

    @property
    def factor(self) -> Decimal:
        return self.factor_de("pauta_anses")

    def indices(self, indice: IndiceBadaro) -> tuple[Decimal, Decimal]:
        """(inicial, final) del perfil elegido."""
        if indice == "indec":
            return self.indec_inicial, self.indec_final
        return self.indice_inicial, self.indice_final

    def factor_de(self, indice: IndiceBadaro) -> Decimal:
        inicial, final = self.indices(indice)
        return final / inicial

    @property
    def desde(self) -> str:
        return self.desde_de("pauta_anses")

    def desde_de(self, indice: IndiceBadaro) -> str:
        """ "diciembre 2004"; para 2002, "base (IV trimestre 2001)" en la pauta de ANSES."""
        if self.anio == 2002 and indice == "pauta_anses":
            return "base (IV trimestre 2001)"
        return f"diciembre {self.anio - 1}"


class TablaBadaro:
    def __init__(self, filas: list[VariacionBadaro]):
        self._por_periodo = {f.periodo: f for f in filas}
        self._filas = filas

    def de(self, periodo: str) -> VariacionBadaro | None:
        """Variación que se aplica en el mes, o None si ese mes no tiene."""
        return self._por_periodo.get(periodo)

    def __iter__(self):
        return iter(self._filas)

    def __len__(self) -> int:
        return len(self._filas)


def _indice(valor: str, columna: str, linea: int) -> Decimal:
    if not PATRON_INDICE.match(valor):
        raise ErrorDeTabla(f"Línea {linea}: {columna} debe tener la forma 123.4, llegó {valor!r}.")
    return Decimal(valor)


def _indec(valor: str, columna: str, linea: int) -> Decimal:
    if not PATRON_INDEC.match(valor):
        raise ErrorDeTabla(f"Línea {linea}: {columna} debe tener la forma 123.45, llegó {valor!r}.")
    return Decimal(valor)


def cargar_badaro(ruta: Path = RUTA_POR_DEFECTO) -> TablaBadaro:
    with open(ruta, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != COLUMNAS:
            raise ErrorDeTabla(f"Las columnas deben ser exactamente: {', '.join(COLUMNAS)}.")
        filas = []
        for linea, datos in enumerate(lector, start=2):
            periodo = datos["periodo"]
            if not es_periodo(periodo) or periodo[5:] != "01":
                raise ErrorDeTabla(
                    f"Línea {linea}: el período debe ser un enero, llegó {periodo!r}."
                )
            anio = int(datos["anio"])
            if int(periodo[:4]) != anio + 1:
                raise ErrorDeTabla(
                    f"Línea {linea}: la variación de {anio} va en enero de {anio + 1}."
                )
            filas.append(
                VariacionBadaro(
                    periodo=periodo,
                    anio=anio,
                    indice_inicial=_indice(datos["indice_inicial"], "indice_inicial", linea),
                    indice_final=_indice(datos["indice_final"], "indice_final", linea),
                    indec_inicial=_indec(datos["indec_inicial"], "indec_inicial", linea),
                    indec_final=_indec(datos["indec_final"], "indec_final", linea),
                    nota=datos["nota"].strip(),
                )
            )
    for anterior, siguiente in zip(filas, filas[1:], strict=False):
        if (
            siguiente.anio != anterior.anio + 1
            or siguiente.indice_inicial != anterior.indice_final
            or siguiente.indec_inicial != anterior.indec_final
        ):
            raise ErrorDeTabla(
                f"La variación de {siguiente.anio} debe partir del índice final de {anterior.anio}."
            )
    return TablaBadaro(filas)
