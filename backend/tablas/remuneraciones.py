"""Tablas para actualizar remuneraciones en el haber inicial (Ley 24.241 art. 24 inc. a).

- indice_remuneraciones.csv: índice combinado de la Ley 26.417 art. 2 (texto de la Ley 27.609),
  tal como lo publica la Subsecretaría de Seguridad Social en el anexo de cada disposición. Anual
  de 1950 a 1969 y mensual desde 1970. Desde 2021 se actualiza en marzo, junio, septiembre y
  diciembre por la variación trimestral del RIPTE y repite el valor los dos meses siguientes
  (Res. SSS 3/2021).
- Las bases imponibles máximas están en montos_historicos.csv (2009-03 a 2024-06) y en
  montos_mensuales.csv (desde 2024-07).
- disposiciones_indice.csv: la disposición SSSS de cada anexo, con el primer mes de adquisición
  del derecho para el que rige. Es lo que cita cada haber.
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

from tablas.indices import DefinicionSerie, Serie
from tablas.insumos import Insumo
from tablas.montos import ErrorDeTabla, SinDatos
from tablas.periodos import es_periodo

CARPETA_DATOS = Path(__file__).resolve().parents[1] / "data"
ARCHIVO_INDICE = "indice_remuneraciones.csv"
ARCHIVO_ISBIC = "isbic.csv"
ARCHIVO_DISPOSICIONES = "disposiciones_indice.csv"
FIN_TRAMO_ISBIC = "2009-02"
"""Último mes que el criterio judicial actualiza con el ISBIC (Elliff, Blanco)."""
FUENTE_ISBIC = "Secretaría de Seguridad Social, ISBIC personal no calificado (septiembre 2016)"
FUENTE_URL_ISBIC = "https://www.argentina.gob.ar/sites/default/files/indice_isbic.pdf"
DEFINICION_ISBIC = DefinicionSerie(
    nombre="isbic",
    archivo=ARCHIVO_ISBIC,
    id_datos_gob="",
    descripcion="Índice de Salarios Básicos de la Industria y la Construcción, personal no "
    "calificado. Actualiza las remuneraciones hasta 02/2009 en el criterio de Elliff y Blanco.",
    unidad="índice base 1988 = 100",
    fuente=FUENTE_ISBIC,
    fuente_url=FUENTE_URL_ISBIC,
    columna="indice",
)


@dataclass(frozen=True)
class DisposicionIndice:
    """Disposición SSSS cuyo anexo trae la serie del índice combinado."""

    desde: str
    """Primer mes de adquisición del derecho (el del día siguiente al cese) que cubre."""
    nombre: str
    anexo: str
    fuente_url: str

    @property
    def fuente(self) -> str:
        return f"{self.nombre}, anexo {self.anexo}"


COLUMNAS_DISPOSICIONES = ("desde", "disposicion", "anexo", "fuente_url")


def cargar_disposiciones_indice(
    ruta: Path = CARPETA_DATOS / ARCHIVO_DISPOSICIONES,
) -> tuple[DisposicionIndice, ...]:
    """Lee disposiciones_indice.csv: la primera fila va sin `desde` y rige para todos los meses
    anteriores a la segunda; cada una de las siguientes, desde su mes."""
    with open(ruta, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != COLUMNAS_DISPOSICIONES:
            raise ErrorDeTabla(f"{ruta.name}: las columnas tienen que ser {COLUMNAS_DISPOSICIONES}")
        filas = list(lector)
    if not filas:
        raise ErrorDeTabla(f"{ruta.name}: no tiene ninguna disposición")
    disposiciones = []
    for numero, fila in enumerate(filas, start=2):
        desde = fila["desde"].strip()
        if numero == 2 and desde:
            raise ErrorDeTabla(f"{ruta.name}, fila 2: la primera disposición va sin `desde`")
        if numero > 2 and (not es_periodo(desde) or desde <= disposiciones[-1].desde):
            raise ErrorDeTabla(
                f"{ruta.name}, fila {numero}: `desde` tiene que ser un período AAAA-MM posterior "
                "al de la fila anterior"
            )
        if not fila["disposicion"].strip() or not fila["anexo"].strip():
            raise ErrorDeTabla(f"{ruta.name}, fila {numero}: falta la disposición o el anexo")
        if not fila["fuente_url"].startswith("https://"):
            raise ErrorDeTabla(f"{ruta.name}, fila {numero}: la fuente tiene que ser https://")
        disposiciones.append(
            DisposicionIndice(
                desde, fila["disposicion"].strip(), fila["anexo"].strip(), fila["fuente_url"]
            )
        )
    return tuple(disposiciones)


DISPOSICIONES_INDICE = cargar_disposiciones_indice()
"""Cada una repite la serie entera; la que se cita es la que rige para el mes de adquisición."""
DISPOSICION_INDICE = DISPOSICIONES_INDICE[-1].nombre
ANEXO_INDICE = DISPOSICIONES_INDICE[-1].anexo
FUENTE_URL_INDICE = DISPOSICIONES_INDICE[-1].fuente_url
DEFINICION_REMUNERACIONES = DefinicionSerie(
    nombre="remuneraciones",
    archivo=ARCHIVO_INDICE,
    id_datos_gob="",
    descripcion="Índice combinado de la Subsecretaría de Seguridad Social, con que el haber "
    "inicial actualiza cada remuneración",
    unidad="índice sin base fija: vale el cociente entre dos meses",
    fuente=DISPOSICIONES_INDICE[-1].fuente,
    fuente_url=FUENTE_URL_INDICE,
    columna="indice",
)
"""GET /v1/indices/remuneraciones cita la última disposición: su anexo trae la serie entera."""


def disposicion_del_periodo(periodo: str) -> DisposicionIndice:
    """Disposición que rige para un mes de adquisición del derecho."""
    vigente = DISPOSICIONES_INDICE[0]
    for disposicion in DISPOSICIONES_INDICE:
        if disposicion.desde <= periodo:
            vigente = disposicion
    return vigente


PATRON_INDICE = re.compile(r"^\d+(\.\d+)?$")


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

    def insumo(self, periodo: str, concepto: str, norma: str, fuente_url: str) -> Insumo:
        """El índice de un mes como insumo de un paso (B-12)."""
        return Insumo(
            concepto=concepto,
            valor=self.valor(periodo),
            unidad="coeficiente",
            tabla=ARCHIVO_INDICE,
            clave=periodo if periodo in self.mensuales else periodo[:4],
            campo="indice",
            norma=norma,
            fuente_url=fuente_url,
        )

    def serie(self) -> Serie:
        """Meses desde 1970-01, para GET /v1/indices/remuneraciones y el actualizador.

        Los valores anuales de 1950 a 1969 no van: no son mensuales, y ningún haber inicial que
        el motor calcula llega a esos años. Desde 07/2008 la serie es escalonada: cada
        valor se repite hasta el ajuste siguiente (marzo y septiembre de 2009 a 2017; marzo,
        junio, septiembre y diciembre desde 2018).
        """
        return Serie(DEFINICION_REMUNERACIONES, dict(self.mensuales))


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

    def serie(self) -> Serie:
        """Meses definitivos, para GET /v1/indices/isbic. Los provisorios (desde 2015-09) no van."""
        definitivos = {p: v for p, v in self.valores.items() if p not in self.provisorios}
        return Serie(DEFINICION_ISBIC, definitivos)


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


def periodo_de_cese(fecha_cese: date) -> str:
    """Mes cuyo índice se aplica a un cese: el del día siguiente al cese.

    Las disposiciones rigen para quienes "cesen desde el último día" de febrero, mayo, agosto o
    noviembre: un cese el 31/08 toma el índice de septiembre; uno el 29/11, el de noviembre.
    """
    siguiente = date.fromordinal(fecha_cese.toordinal() + 1)
    return f"{siguiente:%Y-%m}"
