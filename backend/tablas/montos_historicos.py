"""Montos históricos: resoluciones de ANSES de 2009 a 2024 y bases imponibles desde 1994.

- montos_historicos.csv: una fila por resolución de ANSES de marzo 2009 a junio 2024, con el primer
  mes en que rige: haber mínimo y máximo (Ley 26.417 arts. 8 y 9), bases imponibles (Ley 24.241
  art. 9) y PBU (Ley 24.241 art. 19). Desde julio 2024 los montos están en montos_mensuales.csv.
- bases_imponibles_1994_2009.csv: bases imponibles de febrero 1994 (primer tope) a febrero 2009,
  primero en AMPO (60 de máximo, 3 de mínimo), desde 1997 en MOPRE de $ 80, desde abril 2007 con la
  Ley 26.222 y en 2007-2008 por decreto.
"""

import csv
import re
from dataclasses import dataclass, replace
from decimal import Decimal
from pathlib import Path

from tablas.montos import ErrorDeTabla, MontosMensuales, SinDatos, TablaMontos
from tablas.periodos import es_periodo

CARPETA_DATOS = Path(__file__).resolve().parents[1] / "data"
ARCHIVO = "montos_historicos.csv"
ARCHIVO_BASES_ANTERIORES = "bases_imponibles_1994_2009.csv"
COLUMNAS_BASES = (
    "periodo",
    "base_imponible_minima",
    "base_imponible_maxima",
    "norma",
    "fuente_url",
)
COLUMNAS = (
    "periodo",
    "haber_minimo",
    "haber_maximo",
    "base_imponible_minima",
    "base_imponible_maxima",
    "pbu",
    "norma",
    "nota",
    "fuente_url",
)
MONTOS = ("haber_minimo", "haber_maximo", "base_imponible_minima", "base_imponible_maxima", "pbu")
PATRON_MONTO = re.compile(r"^\d+\.\d{2}$")
ULTIMA_RESOLUCION_LEY_26417 = "2017-09"
"""Hasta 2017 las resoluciones fijan mínimo y máximo en los arts. 5 y 6 y la PBU en el art. 8."""


@dataclass(frozen=True)
class MontosHistoricos:
    periodo: str
    """Mes consultado (por ejemplo, el del alta)."""
    vigente_desde: str
    """Primer mes en que rige la resolución."""
    haber_minimo: Decimal
    haber_maximo: Decimal
    base_imponible_minima: Decimal
    base_imponible_maxima: Decimal
    pbu: Decimal
    norma: str
    nota: str
    fuente_url: str

    @property
    def articulos_haberes(self) -> str:
        """Artículos de la resolución que fijan el haber mínimo y el máximo."""
        return "arts. 5 y 6" if self.vigente_desde <= ULTIMA_RESOLUCION_LEY_26417 else "arts. 1 y 2"

    @property
    def articulo_pbu(self) -> str:
        return "art. 8" if self.vigente_desde <= ULTIMA_RESOLUCION_LEY_26417 else "art. 4"


class TablaMontosHistoricos:
    def __init__(self, filas: list[MontosHistoricos]):
        self._filas = filas

    @property
    def primer_periodo(self) -> str:
        return self._filas[0].vigente_desde

    def vigente(self, periodo: str) -> MontosHistoricos:
        """Montos que rigen en `periodo`, con `periodo` como mes consultado."""
        anteriores = [f for f in self._filas if f.vigente_desde <= periodo]
        if not anteriores:
            raise SinDatos(
                f"Los montos históricos están cargados desde {self.primer_periodo}; "
                f"falta {periodo}."
            )
        return replace(anteriores[-1], periodo=periodo)

    def __iter__(self):
        return iter(self._filas)

    def __len__(self) -> int:
        return len(self._filas)


def cargar_montos_historicos(carpeta: Path = CARPETA_DATOS) -> TablaMontosHistoricos:
    filas = []
    with open(carpeta / ARCHIVO, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != COLUMNAS:
            raise ErrorDeTabla(f"{ARCHIVO}: las columnas deben ser {', '.join(COLUMNAS)}.")
        for linea, fila in enumerate(lector, start=2):
            if not es_periodo(fila["periodo"]):
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: período inválido.")
            if not all(PATRON_MONTO.match(fila[c]) for c in MONTOS):
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: los montos llevan dos decimales.")
            valores = {c: Decimal(fila[c]) for c in MONTOS}
            if valores["haber_minimo"] >= valores["haber_maximo"]:
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: el haber mínimo supera al máximo.")
            if valores["base_imponible_minima"] >= valores["base_imponible_maxima"]:
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: la base mínima supera a la máxima.")
            if not fila["norma"].strip() or not fila["fuente_url"].startswith("https://"):
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: faltan la norma o el enlace.")
            filas.append(
                MontosHistoricos(
                    periodo=fila["periodo"],
                    vigente_desde=fila["periodo"],
                    norma=fila["norma"].strip(),
                    nota=fila["nota"].strip(),
                    fuente_url=fila["fuente_url"],
                    **valores,
                )
            )
    periodos = [f.vigente_desde for f in filas]
    if not filas or periodos != sorted(set(periodos)):
        raise ErrorDeTabla(f"{ARCHIVO}: los períodos van ordenados y sin repetir.")
    return TablaMontosHistoricos(filas)


@dataclass(frozen=True)
class BaseImponibleAnterior:
    vigente_desde: str
    base_imponible_minima: Decimal | None
    """None en febrero y marzo 1994, antes de que existiera la base mínima."""
    base_imponible_maxima: Decimal
    norma: str
    fuente_url: str


class TablaBasesAnteriores:
    def __init__(self, filas: list[BaseImponibleAnterior]):
        self._filas = filas

    def vigente(self, periodo: str) -> BaseImponibleAnterior:
        anteriores = [f for f in self._filas if f.vigente_desde <= periodo]
        if not anteriores:
            raise SinDatos(
                f"No hay tope de remuneraciones antes de {self._filas[0].vigente_desde}; "
                f"{periodo} no se topea."
            )
        return anteriores[-1]

    def __iter__(self):
        return iter(self._filas)

    def __len__(self) -> int:
        return len(self._filas)


def cargar_bases_anteriores(carpeta: Path = CARPETA_DATOS) -> TablaBasesAnteriores:
    filas = []
    with open(carpeta / ARCHIVO_BASES_ANTERIORES, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != COLUMNAS_BASES:
            raise ErrorDeTabla(f"{ARCHIVO_BASES_ANTERIORES}: columnas {', '.join(COLUMNAS_BASES)}.")
        for linea, fila in enumerate(lector, start=2):
            minima, maxima = fila["base_imponible_minima"], fila["base_imponible_maxima"]
            if not es_periodo(fila["periodo"]) or not PATRON_MONTO.match(maxima):
                raise ErrorDeTabla(f"{ARCHIVO_BASES_ANTERIORES}, línea {linea}: período o máxima.")
            if minima and not PATRON_MONTO.match(minima):
                raise ErrorDeTabla(f"{ARCHIVO_BASES_ANTERIORES}, línea {linea}: base mínima.")
            if not fila["norma"].strip() or not fila["fuente_url"].startswith("https://"):
                raise ErrorDeTabla(f"{ARCHIVO_BASES_ANTERIORES}, línea {linea}: norma o enlace.")
            filas.append(
                BaseImponibleAnterior(
                    vigente_desde=fila["periodo"],
                    base_imponible_minima=Decimal(minima) if minima else None,
                    base_imponible_maxima=Decimal(maxima),
                    norma=fila["norma"].strip(),
                    fuente_url=fila["fuente_url"],
                )
            )
    periodos = [f.vigente_desde for f in filas]
    if not filas or periodos != sorted(set(periodos)):
        raise ErrorDeTabla(f"{ARCHIVO_BASES_ANTERIORES}: períodos ordenados y sin repetir.")
    return TablaBasesAnteriores(filas)


def montos_del_mes(
    periodo: str, montos: TablaMontos, historicos: TablaMontosHistoricos
) -> MontosMensuales | MontosHistoricos:
    """Montos oficiales de un mes: la tabla mensual desde julio 2024, la histórica antes."""
    if periodo >= montos.primer_periodo:
        return montos.de(periodo)
    return historicos.vigente(periodo)
