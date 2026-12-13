"""Series de índices oficiales: IPC nacional (INDEC) y RIPTE (Secretaría de Seguridad Social).

Se guardan como CSV versionados (backend/data/ipc_nacional.csv y ripte.csv), que actualiza
scripts/actualizar_series.py desde la API de Series de Tiempo (datos.gob.ar).
"""

import csv
import re
from dataclasses import dataclass, field
from decimal import Decimal
from pathlib import Path

from tablas.insumos import Insumo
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
    columna: str | None = "valor"
    """La columna del CSV con el valor de cada mes. None si la serie se deriva de otra tabla (como
    la tasa pasiva mensual, que sale de la diaria): entonces no informa insumos."""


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
}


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
                f"La serie {self.definicion.nombre} no tiene dato para {periodo} "
                f"(cubre {self.primer_periodo} a {self.ultimo_periodo})."
            ) from None

    def insumo(self, periodo: str, concepto: str, norma: str = "", fuente_url: str = ""):
        """El valor del mes como insumo de un paso (B-12), o None si la serie es derivada."""
        if self.definicion.columna is None:
            return None
        return Insumo(
            concepto=concepto,
            valor=self.valor(periodo),
            unidad="coeficiente",
            tabla=self.definicion.archivo,
            clave=periodo,
            campo=self.definicion.columna,
            norma=norma,
            fuente_url=fuente_url or self.definicion.fuente_url,
        )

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
