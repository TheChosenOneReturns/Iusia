"""Tasas de interés resarcitorio y punitorio de ARCA (ex AFIP), por período.

- Resarcitorio: Ley 11.683 art. 37 (intereses por la falta de pago a su vencimiento).
- Punitorio: Ley 11.683 art. 52 (intereses por la deuda reclamada judicialmente).

tasas_arca.csv tiene una fila por cada período de la tabla oficial de ARCA «Evolución de tasas de
intereses», desde el 02/04/1991 (el primer período del régimen actual de esa tabla). Cada fila rige
desde su fecha hasta el día anterior a la siguiente; la última, hasta que una norma la cambie.
Las tasas son mensuales, en porcentaje.

Normas leídas en el Boletín Oficial:
- Res. MH 598/2019 (BO 18/07/2019): tasa del trimestre según la del Banco Nación (arts. 1 y 2),
  publicada por la AFIP (art. 6); la tasa diaria es la mensual dividida por 30 (art. 7); cada
  régimen se aplica en su período (art. 8).
- Res. ME 559/2022 (BO 25/08/2022): 5,91 % y 7,37 % desde el 01/09/2022.
- Res. ME 3/2024 (BO 22/01/2024): tasa del bimestre según la del Banco Nación, desde el 01/02/2024.
- Res. ME 199/2025 (BO 28/02/2025): 4 % y 5 % desde el 01/03/2025.
- Res. ME 823/2025 (BO 25/06/2025): 2,75 % y 3,50 % desde el 01/07/2025.
Las tasas variables y las anteriores a 2019 salen de la tabla de ARCA, que cita la norma de cada
período.
"""

import csv
import re
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal
from functools import cache
from pathlib import Path

from tablas.montos import ErrorDeTabla

CARPETA_DATOS = Path(__file__).resolve().parents[1] / "data"
ARCHIVO = "tasas_arca.csv"
COLUMNAS = ("desde", "resarcitorio", "punitorio", "norma", "fuente_url", "nota")
FUENTE = "ARCA, cálculo de intereses resarcitorios y punitorios: evolución de tasas de intereses"
FUENTE_URL = "https://serviciosweb.afip.gob.ar/genericos/calculoInteres/punitorios.aspx"
PATRON_TASA = re.compile(r"^\d+\.\d{2}$")
TIPOS = ("resarcitorio", "punitorio")


@dataclass(frozen=True)
class TasaArca:
    desde: date
    """Primer día en que rige."""
    hasta: date | None
    """Último día en que rige; None si rige hasta que una norma la cambie."""
    resarcitorio: Decimal
    punitorio: Decimal
    norma: str
    fuente_url: str
    nota: str

    def tasa(self, tipo: str) -> Decimal:
        """Tasa mensual, en porcentaje."""
        return self.resarcitorio if tipo == "resarcitorio" else self.punitorio


class TablaTasasArca:
    def __init__(self, filas: list[TasaArca]):
        self._filas = filas

    @property
    def primera_fecha(self) -> date:
        return self._filas[0].desde

    def vigentes(self, desde: date, hasta: date) -> list[TasaArca]:
        """Las filas que tienen algún día entre `desde` y `hasta`, inclusive."""
        return [
            fila
            for fila in self._filas
            if fila.desde <= hasta and (fila.hasta is None or fila.hasta >= desde)
        ]

    def __iter__(self):
        return iter(self._filas)

    def __len__(self) -> int:
        return len(self._filas)


def cargar_tasas_arca(ruta: Path = CARPETA_DATOS / ARCHIVO) -> TablaTasasArca:
    with open(ruta, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != COLUMNAS:
            raise ErrorDeTabla(f"{ARCHIVO}: las columnas deben ser {', '.join(COLUMNAS)}.")
        crudas = []
        for linea, fila in enumerate(lector, start=2):
            try:
                desde = date.fromisoformat(fila["desde"])
            except ValueError:
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: fecha inválida.") from None
            for tipo in TIPOS:
                if not PATRON_TASA.match(fila[tipo]):
                    raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: {tipo} lleva 2 decimales.")
            if crudas and desde <= crudas[-1][0]:
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: las fechas deben crecer.")
            if not fila["norma"] or not fila["fuente_url"].startswith("https://"):
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: falta la norma o la fuente.")
            crudas.append((desde, fila))
    if not crudas:
        raise ErrorDeTabla(f"{ARCHIVO} está vacío.")
    filas = []
    for i, (desde, fila) in enumerate(crudas):
        hasta = crudas[i + 1][0] - timedelta(days=1) if i + 1 < len(crudas) else None
        filas.append(
            TasaArca(
                desde=desde,
                hasta=hasta,
                resarcitorio=Decimal(fila["resarcitorio"]),
                punitorio=Decimal(fila["punitorio"]),
                norma=fila["norma"],
                fuente_url=fila["fuente_url"],
                nota=fila["nota"],
            )
        )
    return TablaTasasArca(filas)


@cache
def tabla_tasas_arca() -> TablaTasasArca:
    return cargar_tasas_arca()
