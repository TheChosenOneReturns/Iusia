"""Bono extraordinario previsional y salario mínimo, vital y móvil (SMVM).

- bono_previsional.csv: una fila por mes con decreto de bono, desde abril 2020. Cada tramo da
  máx(0; mín(B; U + B − H)) y el bono es el mayor de los tramos. Casi siempre hay un tramo, con U el
  haber mínimo del mes (en 2021 y mayo 2022, a veces 1,5 o 2 mínimos); de septiembre 2022 a agosto
  2023 hubo dos (el segundo hasta dos mínimos). Hasta junio 2024 la tabla guarda U en pesos; desde
  julio 2024 el decreto remite al haber mínimo del art. 125 de la Ley 24.241, que sale de
  montos_mensuales.csv.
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
COLUMNAS_BONO = (
    "periodo",
    "maximo",
    "umbral",
    "maximo_2",
    "umbral_2",
    "decreto",
    "articulos",
    "modificado_por",
    "fuente_url",
    "nota",
)
INICIO_UMBRAL_POR_MONTOS = "2024-07"
"""Desde acá el haber mínimo del mes sale de montos_mensuales.csv; antes, del umbral de la fila."""
COLUMNAS_SMVM = ("periodo", "smvm", "norma", "fuente_url", "nota")
PATRON_MONTO = re.compile(r"^\d+\.\d{2}$")


@dataclass(frozen=True)
class BonoMes:
    periodo: str
    maximo: Decimal
    umbral: Decimal | None
    """Umbral en pesos (hasta junio 2024); después, el haber mínimo del mes."""
    maximo_2: Decimal | None
    """Monto del segundo tramo (septiembre 2022 a agosto 2023)."""
    umbral_2: Decimal | None
    """Umbral del segundo tramo: dos haberes mínimos."""
    decreto: str
    articulos: str
    """Artículos que fijan el monto y el tope: "1, 3 y 4", "1 y 3" o "1 y 2"."""
    modificado_por: str
    fuente_url: str
    nota: str

    def tramos(self, haber_minimo: Decimal) -> list[tuple[Decimal, Decimal]]:
        """(monto, umbral) de cada tramo; sin umbral cargado, el tramo 1 usa `haber_minimo`."""
        tramos = [(self.maximo, self.umbral if self.umbral is not None else haber_minimo)]
        if self.maximo_2 is not None and self.umbral_2 is not None:
            tramos.append((self.maximo_2, self.umbral_2))
        return tramos

    @property
    def norma_maximo(self) -> str:
        return f"Decreto {self.decreto} art. 1"

    @property
    def norma(self) -> str:
        norma = f"Decreto {self.decreto} arts. {self.articulos}"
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

    @property
    def ultimo_periodo(self) -> str:
        """Hasta acá, un mes sin fila es un mes sin bono; después, uno sin cargar."""
        return self._filas[-1].periodo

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
        if d["periodo"] < INICIO_UMBRAL_POR_MONTOS and not d["umbral"]:
            raise ErrorDeTabla(f"Línea {linea}: antes de 2024-07 hace falta el umbral en pesos.")
        if bool(d["maximo_2"]) != bool(d["umbral_2"]):
            raise ErrorDeTabla(f"Línea {linea}: el segundo tramo necesita monto y umbral.")
        filas.append(
            BonoMes(
                periodo=d["periodo"],
                maximo=_monto(d["maximo"], "maximo", linea),
                umbral=_monto(d["umbral"], "umbral", linea, True),
                maximo_2=_monto(d["maximo_2"], "maximo_2", linea, True),
                umbral_2=_monto(d["umbral_2"], "umbral_2", linea, True),
                decreto=d["decreto"],
                articulos=d["articulos"],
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
