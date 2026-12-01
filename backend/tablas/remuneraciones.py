"""Tablas para actualizar remuneraciones en el haber inicial (Ley 24.241 art. 24 inc. a).

- indice_remuneraciones.csv: índice combinado de la Ley 26.417 art. 2 (texto de la Ley 27.609),
  tal como lo publica la Subsecretaría de Seguridad Social en el anexo de cada disposición. Anual
  de 1950 a 1969 y mensual desde 1970. Desde 2021 se actualiza en marzo, junio, septiembre y
  diciembre por la variación trimestral del RIPTE y repite el valor los dos meses siguientes
  (Res. SSS 3/2021).
- bases_imponibles.csv: bases imponibles mínima y máxima (Ley 24.241 art. 9) de cada resolución,
  de marzo 2009 a junio 2024. Desde julio 2024 están en montos_mensuales.csv.
- isbic.csv: Índice de Salarios Básicos de la Industria y la Construcción, personal no calificado
  (Secretaría de Seguridad Social), de 1988 a 2016. Es el índice del criterio judicial de Elliff y
  Blanco para las remuneraciones hasta febrero 2009.
"""

import csv
import re
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from pathlib import Path

from tablas.montos import ErrorDeTabla, SinDatos
from tablas.periodos import es_periodo

CARPETA_DATOS = Path(__file__).resolve().parents[1] / "data"
ARCHIVO_INDICE = "indice_remuneraciones.csv"
ARCHIVO_BASES = "bases_imponibles.csv"
ARCHIVO_ISBIC = "isbic.csv"
FIN_TRAMO_ISBIC = "2009-02"
"""Último mes que el criterio judicial actualiza con el ISBIC (Elliff, Blanco)."""
FUENTE_ISBIC = "Secretaría de Seguridad Social, ISBIC personal no calificado (septiembre 2016)"
FUENTE_URL_ISBIC = "https://www.argentina.gob.ar/sites/default/files/indice_isbic.pdf"

DISPOSICION_INDICE = "Disposición SSSS 10/2026 (DI-2026-10-APN-SSSS#MCH)"
ANEXO_INDICE = "IF-2026-73017425-APN-DNPSS#MCH"
FUENTE_URL_INDICE = (
    "https://servicios.infoleg.gob.ar/infolegInternet/anexos/425000-429999/428831/disp10ss.pdf"
)
PATRON_INDICE = re.compile(r"^\d+(\.\d+)?$")
PATRON_MONTO = re.compile(r"^\d+\.\d{2}$")
COLUMNAS_BASES = (
    "periodo",
    "base_imponible_minima",
    "base_imponible_maxima",
    "norma",
    "fuente_url",
)


@dataclass(frozen=True)
class IndiceRemuneraciones:
    anuales: dict[str, Decimal] = field(repr=False)
    """Año (AAAA) → índice, de 1950 a 1969."""
    mensuales: dict[str, Decimal] = field(repr=False)
    """Período (AAAA-MM) → índice, desde 1970-01."""

    @property
    def ultimo_periodo(self) -> str:
        return next(reversed(self.mensuales))

    def valor(self, periodo: str) -> Decimal:
        if periodo in self.mensuales:
            return self.mensuales[periodo]
        if periodo[:4] in self.anuales:
            return self.anuales[periodo[:4]]
        raise SinDatos(
            f"El índice de remuneraciones ({DISPOSICION_INDICE}) llega hasta "
            f"{self.ultimo_periodo}; falta {periodo}."
        )


@dataclass(frozen=True)
class BaseImponible:
    periodo: str
    """Primer mes devengado en que rige."""
    minima: Decimal
    maxima: Decimal
    norma: str
    fuente_url: str


@dataclass(frozen=True)
class TablaBasesImponibles:
    filas: tuple[BaseImponible, ...]

    def vigente(self, periodo: str) -> BaseImponible:
        """Bases que rigen en el mes devengado `periodo`."""
        anteriores = [f for f in self.filas if f.periodo <= periodo]
        if not anteriores:
            raise SinDatos(
                f"Las bases imponibles están cargadas desde {self.filas[0].periodo}; "
                f"falta {periodo}."
            )
        return anteriores[-1]


@dataclass(frozen=True)
class Isbic:
    valores: dict[str, Decimal] = field(repr=False)
    provisorios: frozenset[str] = frozenset()
    """Meses con datos provisorios (desde septiembre 2015)."""

    @property
    def primer_periodo(self) -> str:
        return next(iter(self.valores))

    def valor(self, periodo: str) -> Decimal:
        if periodo not in self.valores:
            raise SinDatos(
                f"El ISBIC está cargado de {self.primer_periodo} a {next(reversed(self.valores))}; "
                f"falta {periodo}."
            )
        return self.valores[periodo]


def cargar_isbic(carpeta: Path = CARPETA_DATOS) -> Isbic:
    valores: dict[str, Decimal] = {}
    provisorios = set()
    with open(carpeta / ARCHIVO_ISBIC, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != ("periodo", "indice", "provisorio"):
            raise ErrorDeTabla(
                f"{ARCHIVO_ISBIC}: las columnas deben ser periodo, indice, provisorio."
            )
        for linea, fila in enumerate(lector, start=2):
            if not es_periodo(fila["periodo"]) or not PATRON_INDICE.match(fila["indice"]):
                raise ErrorDeTabla(f"{ARCHIVO_ISBIC}, línea {linea}: período o índice inválido.")
            if fila["provisorio"] not in ("si", "no"):
                raise ErrorDeTabla(f"{ARCHIVO_ISBIC}, línea {linea}: provisorio debe ser si o no.")
            valores[fila["periodo"]] = Decimal(fila["indice"])
            if fila["provisorio"] == "si":
                provisorios.add(fila["periodo"])
    periodos = list(valores)
    if not periodos or periodos != sorted(set(periodos)):
        raise ErrorDeTabla(f"{ARCHIVO_ISBIC}: períodos ordenados y sin repetir.")
    return Isbic(valores, frozenset(provisorios))


def cargar_indice_remuneraciones(carpeta: Path = CARPETA_DATOS) -> IndiceRemuneraciones:
    anuales: dict[str, Decimal] = {}
    mensuales: dict[str, Decimal] = {}
    with open(carpeta / ARCHIVO_INDICE, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != ("periodo", "indice"):
            raise ErrorDeTabla(f"{ARCHIVO_INDICE}: las columnas deben ser periodo e indice.")
        for linea, fila in enumerate(lector, start=2):
            periodo, valor = fila["periodo"], fila["indice"]
            if not PATRON_INDICE.match(valor) or Decimal(valor) <= 0:
                raise ErrorDeTabla(f"{ARCHIVO_INDICE}, línea {linea}: índice inválido {valor!r}.")
            if re.fullmatch(r"\d{4}", periodo):
                anuales[periodo] = Decimal(valor)
            elif es_periodo(periodo):
                mensuales[periodo] = Decimal(valor)
            else:
                raise ErrorDeTabla(f"{ARCHIVO_INDICE}, línea {linea}: período {periodo!r}.")
    periodos = list(mensuales)
    if periodos != sorted(set(periodos)) or not periodos or periodos[0] != "1970-01":
        raise ErrorDeTabla(f"{ARCHIVO_INDICE}: los meses deben empezar en 1970-01, en orden.")
    return IndiceRemuneraciones(anuales, mensuales)


def cargar_bases_imponibles(carpeta: Path = CARPETA_DATOS) -> TablaBasesImponibles:
    filas = []
    with open(carpeta / ARCHIVO_BASES, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != COLUMNAS_BASES:
            raise ErrorDeTabla(f"{ARCHIVO_BASES}: columnas {', '.join(COLUMNAS_BASES)}.")
        for linea, fila in enumerate(lector, start=2):
            minima, maxima = fila["base_imponible_minima"], fila["base_imponible_maxima"]
            if not es_periodo(fila["periodo"]):
                raise ErrorDeTabla(f"{ARCHIVO_BASES}, línea {linea}: período inválido.")
            if not (PATRON_MONTO.match(minima) and PATRON_MONTO.match(maxima)):
                raise ErrorDeTabla(f"{ARCHIVO_BASES}, línea {linea}: montos con 2 decimales.")
            if Decimal(minima) >= Decimal(maxima):
                raise ErrorDeTabla(f"{ARCHIVO_BASES}, línea {linea}: la mínima supera la máxima.")
            if not fila["norma"].strip() or not fila["fuente_url"].startswith("https://"):
                raise ErrorDeTabla(f"{ARCHIVO_BASES}, línea {linea}: faltan norma o enlace.")
            filas.append(
                BaseImponible(
                    fila["periodo"],
                    Decimal(minima),
                    Decimal(maxima),
                    fila["norma"].strip(),
                    fila["fuente_url"],
                )
            )
    periodos = [f.periodo for f in filas]
    if not filas or periodos != sorted(set(periodos)):
        raise ErrorDeTabla(f"{ARCHIVO_BASES}: períodos ordenados y sin repetir.")
    for anterior, siguiente in zip(filas, filas[1:], strict=False):
        if siguiente.maxima < anterior.maxima:
            raise ErrorDeTabla(f"{ARCHIVO_BASES}: la máxima de {siguiente.periodo} baja.")
    return TablaBasesImponibles(tuple(filas))


def periodo_de_cese(fecha_cese: date) -> str:
    """Mes cuyo índice se aplica a un cese: el del día siguiente al cese.

    Las disposiciones rigen para quienes "cesen desde el último día" de febrero, mayo, agosto o
    noviembre: un cese el 31/08 toma el índice de septiembre; uno el 29/11, el de noviembre.
    """
    siguiente = date.fromordinal(fecha_cese.toordinal() + 1)
    return f"{siguiente:%Y-%m}"
