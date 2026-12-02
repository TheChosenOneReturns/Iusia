"""Bono extraordinario previsional y salario mínimo, vital y móvil (SMVM).

- bono_previsional.csv: una fila por mes con decreto de bono, desde marzo 2024 (de marzo a junio se
  llamaba "ayuda económica previsional"). Cada decreto fija el monto máximo (art. 1); hasta junio
  2024 también el umbral en pesos, que es el haber mínimo del mes, y desde julio 2024 remite al
  haber mínimo del art. 125 de la Ley 24.241.
- smvm.csv: una fila por cambio del SMVM mensual (jornada completa), según las resoluciones del
  Consejo Nacional del Empleo, la Productividad y el Salario Mínimo, Vital y Móvil. Cada fila rige
  hasta la siguiente.
"""

import csv
import re
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path

from tablas.montos import ErrorDeTabla
from tablas.periodos import es_periodo

CARPETA_DATOS = Path(__file__).resolve().parents[1] / "data"
COLUMNAS_BONO = ("periodo", "maximo", "umbral", "decreto", "modificado_por", "fuente_url", "nota")
COLUMNAS_SMVM = ("periodo", "smvm", "norma", "fuente_url", "nota")
PATRON_MONTO = re.compile(r"^\d+\.\d{2}$")


@dataclass(frozen=True)
class BonoMes:
    periodo: str
    maximo: Decimal
    umbral: Decimal | None
    """Umbral en pesos del decreto (marzo a junio 2024); después, el haber mínimo del mes."""
    decreto: str
    modificado_por: str
    fuente_url: str
    nota: str

    @property
    def norma_maximo(self) -> str:
        return f"Decreto {self.decreto} art. 1"

    @property
    def norma(self) -> str:
        norma = f"Decreto {self.decreto} arts. 1, 3 y 4"
        if self.modificado_por:
            norma += f" (arts. 3 y 4 según el Decreto {self.modificado_por})"
        return norma


@dataclass(frozen=True)
class SmvmMes:
    periodo: str
    """Primer mes en que rige."""
    monto: Decimal
    norma: str
    fuente_url: str
    nota: str


class TablaBonos:
    def __init__(self, filas: list[BonoMes]):
        self._por_periodo = {f.periodo: f for f in filas}
        self._filas = filas

    def de(self, periodo: str) -> BonoMes | None:
        """Bono del mes, o None si ese mes no tiene decreto cargado."""
        return self._por_periodo.get(periodo)

    def __iter__(self):
        return iter(self._filas)

    def __len__(self) -> int:
        return len(self._filas)


class TablaSmvm:
    def __init__(self, filas: list[SmvmMes]):
        self._filas = filas

    def vigente(self, periodo: str) -> SmvmMes | None:
        """SMVM que rige en el mes, o None si es anterior a la primera fila cargada."""
        vigente = None
        for fila in self._filas:
            if fila.periodo > periodo:
                break
            vigente = fila
        return vigente

    def __iter__(self):
        return iter(self._filas)

    def __len__(self) -> int:
        return len(self._filas)


def _monto(valor: str, columna: str, linea: int, opcional: bool = False) -> Decimal | None:
    if opcional and not valor:
        return None
    if not PATRON_MONTO.match(valor):
        raise ErrorDeTabla(f"Línea {linea}: {columna} debe tener la forma 123.45, llegó {valor!r}.")
    return Decimal(valor)


def _leer(ruta: Path, columnas: tuple[str, ...]) -> list[tuple[int, dict]]:
    with open(ruta, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != columnas:
            raise ErrorDeTabla(f"Las columnas deben ser exactamente: {', '.join(columnas)}.")
        filas = list(enumerate(lector, start=2))
    for linea, datos in filas:
        if not es_periodo(datos["periodo"]):
            raise ErrorDeTabla(f"Línea {linea}: período inválido {datos['periodo']!r}.")
        if not datos["fuente_url"].startswith("https://"):
            raise ErrorDeTabla(f"Línea {linea}: falta el enlace https a la fuente.")
    periodos = [d["periodo"] for _, d in filas]
    if periodos != sorted(set(periodos)):
        raise ErrorDeTabla("Los períodos deben estar ordenados y sin repetir.")
    return filas


def cargar_bonos(ruta: Path = CARPETA_DATOS / "bono_previsional.csv") -> TablaBonos:
    filas = []
    for linea, d in _leer(ruta, COLUMNAS_BONO):
        if not re.match(r"^\d+/\d{4}$", d["decreto"]):
            raise ErrorDeTabla(f"Línea {linea}: decreto inválido {d['decreto']!r}.")
        filas.append(
            BonoMes(
                periodo=d["periodo"],
                maximo=_monto(d["maximo"], "maximo", linea),
                umbral=_monto(d["umbral"], "umbral", linea, True),
                decreto=d["decreto"],
                modificado_por=d["modificado_por"],
                fuente_url=d["fuente_url"],
                nota=d["nota"].strip(),
            )
        )
    return TablaBonos(filas)


def cargar_smvm(ruta: Path = CARPETA_DATOS / "smvm.csv") -> TablaSmvm:
    filas = []
    for linea, d in _leer(ruta, COLUMNAS_SMVM):
        if not d["norma"].strip():
            raise ErrorDeTabla(f"Línea {linea}: falta la norma.")
        filas.append(
            SmvmMes(
                periodo=d["periodo"],
                monto=_monto(d["smvm"], "smvm", linea),
                norma=d["norma"].strip(),
                fuente_url=d["fuente_url"],
                nota=d["nota"].strip(),
            )
        )
    return TablaSmvm(filas)
