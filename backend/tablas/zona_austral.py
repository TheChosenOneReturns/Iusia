"""Bonificación por zona austral (Ley 19.485): el coeficiente de cada período y sus zonas.

- zona_austral.csv: una fila por cambio del coeficiente o de las zonas. Cada fila rige hasta la
  siguiente. Hoy, coeficiente 1,40 en Río Negro, Neuquén, Chubut, Santa Cruz, La Pampa, Tierra del
  Fuego y el partido de Carmen de Patagones (Ley 19.485 art. 1, texto del Decreto 1472/2008 art.
  15).
- Una zona que todavía no tenía la bonificación en un mes (La Pampa y Patagones antes de diciembre
  2004) tiene coeficiente 1: la bonificación es cero.
"""

import csv
import re
from dataclasses import dataclass
from decimal import Decimal
from functools import cache
from pathlib import Path

from tablas.montos import ErrorDeTabla
from tablas.periodos import es_periodo

CARPETA_DATOS = Path(__file__).resolve().parents[1] / "data"
COLUMNAS = ("periodo", "coeficiente", "zonas", "norma", "fuente_url", "nota")
ZONAS: dict[str, str] = {
    "rio_negro": "Río Negro",
    "neuquen": "Neuquén",
    "chubut": "Chubut",
    "santa_cruz": "Santa Cruz",
    "la_pampa": "La Pampa",
    "tierra_del_fuego": "Tierra del Fuego",
    "carmen_de_patagones": "Carmen de Patagones",
}
"""Las zonas del contrato (`ZonaAustral`) con su nombre."""
PATRON_COEFICIENTE = re.compile(r"^\d\.\d{2}$")


@dataclass(frozen=True)
class ZonaAustralDesde:
    periodo: str
    """Primer mes en que rige."""
    coeficiente: Decimal
    zonas: frozenset[str]
    norma: str
    fuente_url: str
    nota: str


class TablaZonaAustral:
    def __init__(self, filas: list[ZonaAustralDesde]):
        self._filas = filas

    def vigente(self, periodo: str) -> ZonaAustralDesde | None:
        """La fila que rige en el mes, o None si es anterior a la primera."""
        vigente = None
        for fila in self._filas:
            if fila.periodo > periodo:
                break
            vigente = fila
        return vigente

    def coeficiente(self, zona: str, periodo: str) -> tuple[Decimal, ZonaAustralDesde | None]:
        """Coeficiente de la zona en el mes (1 si todavía no lo tenía) y la fila que lo fija."""
        fila = self.vigente(periodo)
        if fila is None or zona not in fila.zonas:
            return Decimal(1), None
        return fila.coeficiente, fila

    def desde(self, zona: str) -> ZonaAustralDesde | None:
        """La primera fila que alcanza a la zona."""
        return next((fila for fila in self._filas if zona in fila.zonas), None)

    def __iter__(self):
        return iter(self._filas)

    def __len__(self) -> int:
        return len(self._filas)


def cargar_zona_austral(ruta: Path = CARPETA_DATOS / "zona_austral.csv") -> TablaZonaAustral:
    with open(ruta, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != COLUMNAS:
            raise ErrorDeTabla(f"Las columnas deben ser exactamente: {', '.join(COLUMNAS)}.")
        filas = []
        for linea, d in enumerate(lector, start=2):
            if not es_periodo(d["periodo"]):
                raise ErrorDeTabla(f"Línea {linea}: período inválido {d['periodo']!r}.")
            if not PATRON_COEFICIENTE.match(d["coeficiente"]) or Decimal(d["coeficiente"]) < 1:
                raise ErrorDeTabla(f"Línea {linea}: coeficiente inválido {d['coeficiente']!r}.")
            zonas = frozenset(d["zonas"].split("|"))
            if not zonas <= ZONAS.keys():
                raise ErrorDeTabla(
                    f"Línea {linea}: zonas desconocidas {sorted(zonas - ZONAS.keys())}."
                )
            if not d["norma"].strip():
                raise ErrorDeTabla(f"Línea {linea}: falta la norma.")
            if not d["fuente_url"].startswith("https://"):
                raise ErrorDeTabla(f"Línea {linea}: falta el enlace https a la fuente.")
            filas.append(
                ZonaAustralDesde(
                    periodo=d["periodo"],
                    coeficiente=Decimal(d["coeficiente"]),
                    zonas=zonas,
                    norma=d["norma"].strip(),
                    fuente_url=d["fuente_url"],
                    nota=d["nota"].strip(),
                )
            )
    periodos = [f.periodo for f in filas]
    if periodos != sorted(set(periodos)):
        raise ErrorDeTabla("Los períodos deben estar ordenados y sin repetir.")
    return TablaZonaAustral(filas)


@cache
def tabla_zona_austral() -> TablaZonaAustral:
    """La tabla del repositorio, leída una vez."""
    return cargar_zona_austral()
