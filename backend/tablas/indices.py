"""Series de índices oficiales: IPC nacional e índice de salarios (INDEC) y RIPTE (Secretaría de
Seguridad Social).

Se guardan como CSV versionados en backend/data/. scripts/actualizar_series.py actualiza las que
siguen saliendo: el IPC y el RIPTE desde la API de Series de Tiempo (datos.gob.ar), y el índice de
salarios desde el archivo del INDEC.

El índice de salarios son dos series (T-244), porque el INDEC no publicó el nivel general entre
noviembre 2015 y septiembre 2016 ni un empalme entre la anterior y la actual. El motor no las une.
"""

import csv
import re
from dataclasses import dataclass, field
from decimal import Decimal
from pathlib import Path

from tablas.montos import ErrorDeTabla, SinDatos
from tablas.periodos import es_periodo, sumar_meses

CARPETA_DATOS = Path(__file__).resolve().parents[1] / "data"
API_SERIES = "https://apis.datos.gob.ar/series/api/series/?ids={id}&format=csv"
PATRON_VALOR = re.compile(r"^\d+(\.\d+)?$")


@dataclass(frozen=True)
class DefinicionSerie:
    nombre: str
    archivo: str
    id_datos_gob: str
    descripcion: str
    unidad: str
    fuente: str
    fuente_url: str
    nota: str | None = None
    """Lo que hay que saber para usarla: dónde se corta y qué aclara el organismo."""


NOMBRE_SERIE = {
    "ipc": "del IPC",
    "ripte": "del RIPTE",
    "salarios_indec": "del índice de salarios del INDEC",
    "salarios_indec_2001": "anterior del índice de salarios del INDEC",
    "isbic": "del ISBIC",
    "tasa_pasiva_bcra": "de la tasa pasiva del BCRA",
    "remuneraciones": "del índice de remuneraciones",
}
"""Cómo se nombra cada serie en un mensaje: «La serie del IPC…»."""

SERIES = {
    "ipc": DefinicionSerie(
        nombre="ipc",
        archivo="ipc_nacional.csv",
        id_datos_gob="148.3_INIVELNAL_DICI_M_26",
        descripcion="Índice de Precios al Consumidor, nivel general nacional",
        unidad="índice base diciembre 2016 = 100",
        fuente="INDEC, vía Series de Tiempo de datos.gob.ar",
        fuente_url=API_SERIES.format(id="148.3_INIVELNAL_DICI_M_26"),
    ),
    "ripte": DefinicionSerie(
        nombre="ripte",
        archivo="ripte.csv",
        id_datos_gob="158.1_REPTE_0_0_5",
        descripcion="Remuneración Imponible Promedio de los Trabajadores Estables",
        unidad="pesos",
        fuente="Secretaría de Seguridad Social, vía Series de Tiempo de datos.gob.ar",
        fuente_url="https://www.argentina.gob.ar/trabajo/seguridadsocial/ripte",
    ),
    "salarios_indec": DefinicionSerie(
        nombre="salarios_indec",
        archivo="salarios_indec.csv",
        id_datos_gob="149.1_TL_INDIIOS_OCTU_0_21",
        descripcion="Índice de salarios, total",
        unidad="índice base octubre 2016 = 100",
        fuente="INDEC, Índice de salarios",
        fuente_url="https://www.indec.gob.ar/ftp/cuadros/sociedad/indice_salarios.csv",
        nota=(
            "Empieza en octubre de 2016. Hasta octubre de 2015 está la serie anterior. El INDEC no "
            "publicó un empalme entre las dos y Iusia no las une."
        ),
    ),
    "salarios_indec_2001": DefinicionSerie(
        nombre="salarios_indec_2001",
        archivo="salarios_indec_2001.csv",
        id_datos_gob="",
        descripcion="Índice de salarios, nivel general, serie anterior",
        unidad="índice base cuarto trimestre de 2001 = 100",
        fuente="INDEC, Índices de salarios desde octubre 2001",
        fuente_url="https://www.indec.gob.ar/ftp/cuadros/sociedad/serie_is_2012.xls",
        nota=(
            "Termina en octubre de 2015. Desde octubre de 2016 está la serie actual. El INDEC no "
            "publicó un empalme entre las dos y Iusia no las une. Además, pide tomar con reservas "
            "las series que publicó después del primer trimestre de 2007 y hasta fin de 2015."
        ),
    ),
}
"""Las series que se guardan en un CSV con período, valor y fuente."""

SALARIOS_CON_RESERVAS_DESDE = "2007-01"
"""Primer mes de la serie anterior que Iusia da por alcanzado por la reserva del INDEC."""


@dataclass(frozen=True)
class Serie:
    definicion: DefinicionSerie
    valores: dict[str, Decimal] = field(repr=False)

    @property
    def primer_periodo(self) -> str:
        return next(iter(self.valores))

    @property
    def ultimo_periodo(self) -> str:
        return next(reversed(self.valores))

    def valor(self, periodo: str) -> Decimal:
        try:
            return self.valores[periodo]
        except KeyError:
            raise SinDatos(
                f"La serie {NOMBRE_SERIE[self.definicion.nombre]} no tiene dato para {periodo} "
                f"(cubre {self.primer_periodo} a {self.ultimo_periodo})."
                f"{self._del_otro_lado(periodo)}"
            ) from None

    def _del_otro_lado(self, periodo: str) -> str:
        """Con el índice de salarios, si el mes puede estar en la otra serie."""
        nombre = self.definicion.nombre
        if nombre == "salarios_indec" and periodo < self.primer_periodo:
            otra = "Hasta 2015-10 está la serie anterior"
        elif nombre == "salarios_indec_2001" and periodo > self.ultimo_periodo:
            otra = "Desde 2016-10 está la serie actual"
        else:
            return ""
        return f" {otra}, y el INDEC no publicó un empalme entre las dos."

    def variacion(self, desde: str, hasta: str) -> Decimal:
        """Variación entre dos meses como fracción (0.0571 = 5,71 %)."""
        return self.valor(hasta) / self.valor(desde) - 1


def cargar_serie(nombre: str, carpeta: Path = CARPETA_DATOS) -> Serie:
    definicion = SERIES[nombre]
    with open(carpeta / definicion.archivo, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != ("periodo", "valor", "fuente"):
            raise ErrorDeTabla(f"{definicion.archivo}: columnas esperadas periodo, valor, fuente.")
        valores: dict[str, Decimal] = {}
        anterior = None
        for linea, fila in enumerate(lector, start=2):
            periodo, valor = fila["periodo"], fila["valor"]
            if not es_periodo(periodo) or not PATRON_VALOR.match(valor) or not fila["fuente"]:
                raise ErrorDeTabla(f"{definicion.archivo}, línea {linea}: fila inválida.")
            if anterior and periodo != sumar_meses(anterior, 1):
                raise ErrorDeTabla(f"{definicion.archivo}: falta el mes siguiente a {anterior}.")
            valores[periodo] = Decimal(valor)
            anterior = periodo
    if not valores:
        raise ErrorDeTabla(f"{definicion.archivo} está vacío.")
    return Serie(definicion, valores)


def cargar_series(carpeta: Path = CARPETA_DATOS) -> dict[str, Serie]:
    return {nombre: cargar_serie(nombre, carpeta) for nombre in SERIES}
