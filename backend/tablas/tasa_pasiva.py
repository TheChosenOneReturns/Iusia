"""Tasa pasiva del BCRA para uso de la justicia (Comunicado P 14.290), diaria.

El BCRA la publica como porcentaje acumulado con capitalización desde el 01/04/1991: el valor de
cada día es el interés total desde esa fecha. El factor de crecimiento entre dos fechas es

    (100 + I_hasta) / (100 + I_desde)

Es la tasa que fijó la Corte en Spitale (2004) para las deudas previsionales. Se guarda en
backend/data/tasa_pasiva_bcra.csv, que actualiza scripts/actualizar_series.py desde la API de
estadísticas del BCRA (variable 43).
"""

import csv
import re
from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

from tablas.indices import CARPETA_DATOS, DefinicionSerie, Serie
from tablas.insumos import Insumo
from tablas.montos import ErrorDeTabla, SinDatos

ARCHIVO = "tasa_pasiva_bcra.csv"
VARIABLE_BCRA = 43
API_BCRA = "https://api.bcra.gob.ar/estadisticas/v4.0/monetarias/{variable}"
FUENTE = "BCRA, Comunicado P 14.290 (tasa de interés para uso de la justicia)"
FUENTE_URL = API_BCRA.format(variable=VARIABLE_BCRA)
PATRON_VALOR = re.compile(r"^\d+\.\d{4}$")

DEFINICION_MENSUAL = DefinicionSerie(
    nombre="tasa_pasiva_bcra",
    archivo=ARCHIVO,
    id_datos_gob="",
    descripcion=(
        "Tasa pasiva promedio del BCRA para uso de la justicia (Comunicado P 14.290), "
        "al último día de cada mes"
    ),
    unidad="índice base 31/03/1991 = 100 (100 + porcentaje acumulado)",
    fuente=f"{FUENTE}, API de estadísticas, variable {VARIABLE_BCRA}",
    fuente_url=FUENTE_URL,
    columna=None,
)


def ultimo_dia(periodo: str) -> date:
    anio, mes = int(periodo[:4]), int(periodo[5:])
    siguiente = date(anio + mes // 12, mes % 12 + 1, 1)
    return siguiente - timedelta(days=1)


@dataclass(frozen=True)
class TasaPasiva:
    acumulado: dict[date, Decimal] = field(repr=False)
    """Porcentaje acumulado desde el 01/04/1991, por día."""

    @property
    def primera_fecha(self) -> date:
        return min(self.acumulado)

    @property
    def ultima_fecha(self) -> date:
        return max(self.acumulado)

    def indice(self, fecha: date) -> Decimal:
        """100 + porcentaje acumulado: índice base 31/03/1991 = 100."""
        if fecha not in self.acumulado:
            raise SinDatos(
                f"La tasa pasiva del BCRA está cargada del {self.primera_fecha:%d/%m/%Y} al "
                f"{self.ultima_fecha:%d/%m/%Y}; falta el {fecha:%d/%m/%Y}."
            )
        return 100 + self.acumulado[fecha]

    def insumo(self, fecha: date, concepto: str) -> Insumo:
        """El porcentaje acumulado del día como insumo de un paso (B-12)."""
        self.indice(fecha)  # mismo error que el cálculo si falta el día
        return Insumo(
            concepto=concepto,
            valor=self.acumulado[fecha],
            unidad="porcentaje",
            tabla=ARCHIVO,
            clave=fecha.isoformat(),
            campo="valor",
            norma="BCRA, Comunicado P 14.290",
            fuente_url=FUENTE_URL,
        )

    def coeficiente(self, desde: date, hasta: date) -> Decimal:
        """Factor de capital más intereses entre dos fechas."""
        return self.indice(hasta) / self.indice(desde)

    def serie_mensual(self) -> Serie:
        """Índice al último día de cada mes completo, para GET /v1/indices/tasa_pasiva_bcra."""
        valores = {}
        dia = self.primera_fecha.replace(day=1)
        while dia <= self.ultima_fecha:
            periodo = f"{dia:%Y-%m}"
            cierre = ultimo_dia(periodo)
            if cierre in self.acumulado:
                valores[periodo] = self.indice(cierre)
            dia = cierre + timedelta(days=1)
        return Serie(DEFINICION_MENSUAL, valores)


def cargar_tasa_pasiva(carpeta: Path = CARPETA_DATOS) -> TasaPasiva:
    ruta = carpeta / ARCHIVO
    with open(ruta, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != ("fecha", "valor"):
            raise ErrorDeTabla(f"{ARCHIVO}: las columnas deben ser fecha y valor.")
        acumulado: dict[date, Decimal] = {}
        anterior: tuple[date, Decimal] | None = None
        for linea, fila in enumerate(lector, start=2):
            try:
                fecha = date.fromisoformat(fila["fecha"])
            except ValueError:
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: fecha inválida.") from None
            if not PATRON_VALOR.match(fila["valor"]):
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: el valor lleva 4 decimales.")
            valor = Decimal(fila["valor"])
            if anterior and fecha != anterior[0] + timedelta(days=1):
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: falta el día anterior a {fecha}.")
            if anterior and valor < anterior[1]:
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: el acumulado no puede bajar.")
            acumulado[fecha] = valor
            anterior = (fecha, valor)
    if not acumulado:
        raise ErrorDeTabla(f"{ARCHIVO} está vacío.")
    return TasaPasiva(acumulado)
