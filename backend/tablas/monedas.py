"""Las monedas de curso legal desde 1881 y la paridad de cada cambio (T-235, B-25).

- monedas.csv: una fila por moneda, desde el día en que empezó a regir. `unidades_anterior` dice
  cuántas unidades de la moneda anterior hacen una de la nueva; la primera no lo tiene.
- Las paridades son potencias de diez, así que toda conversión es exacta.
- Junio de 1985 tiene dos monedas: pesos argentinos hasta el 14 y australes desde el 15.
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
COLUMNAS = ("desde", "moneda", "unidades_anterior", "norma", "fuente_url", "nota")
MONEDAS: dict[str, tuple[str, str]] = {
    "pesos_moneda_nacional": ("peso moneda nacional", "pesos moneda nacional"),
    "pesos_ley": ("peso ley", "pesos ley"),
    "pesos_argentinos": ("peso argentino", "pesos argentinos"),
    "australes": ("austral", "australes"),
    "pesos": ("peso", "pesos"),
}
"""Las monedas del contrato (`Moneda`), de la más antigua a la vigente, en singular y plural."""
PATRON_PARIDAD = re.compile(r"^10+$")


@dataclass(frozen=True)
class MonedaDesde:
    moneda: str
    desde: date
    """Primer día en que rige."""
    hasta: date | None
    """Último día en que rigió; None en la vigente."""
    unidades_anterior: Decimal | None
    norma: str
    fuente_url: str
    nota: str

    def rige_en(self, periodo: str) -> bool:
        """Si rigió al menos un día del mes."""
        desde = self.desde.strftime("%Y-%m")
        return desde <= periodo and (self.hasta is None or periodo <= f"{self.hasta:%Y-%m}")


class TablaMonedas:
    def __init__(self, filas: list[MonedaDesde]):
        self._filas = filas
        self._posicion = {fila.moneda: i for i, fila in enumerate(filas)}

    def de(self, moneda: str) -> MonedaDesde:
        return self._filas[self._posicion[moneda]]

    def del_mes(self, periodo: str) -> tuple[MonedaDesde, ...]:
        """Las que rigieron algún día del mes: dos en junio de 1985, ninguna antes de 1881-11."""
        return tuple(fila for fila in self._filas if fila.rige_en(periodo))

    def cambios_desde(self, moneda: str) -> tuple[MonedaDesde, ...]:
        """Los cambios que siguieron a la moneda, hasta el peso vigente."""
        return tuple(self._filas[self._posicion[moneda] + 1 :])

    def unidades_por_peso(self, moneda: str) -> Decimal:
        unidades = Decimal(1)
        for cambio in self.cambios_desde(moneda):
            unidades *= cambio.unidades_anterior or 1
        return unidades

    def __iter__(self):
        return iter(self._filas)

    def __len__(self) -> int:
        return len(self._filas)


def cargar_monedas(ruta: Path = CARPETA_DATOS / "monedas.csv") -> TablaMonedas:
    with open(ruta, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != COLUMNAS:
            raise ErrorDeTabla(f"Las columnas deben ser exactamente: {', '.join(COLUMNAS)}.")
        crudas = list(lector)
    if [d["moneda"] for d in crudas] != list(MONEDAS):
        raise ErrorDeTabla(f"Las monedas deben ser, en orden: {', '.join(MONEDAS)}.")
    fechas = []
    for linea, d in enumerate(crudas, start=2):
        try:
            fechas.append(date.fromisoformat(d["desde"]))
        except ValueError:
            raise ErrorDeTabla(f"Línea {linea}: fecha inválida {d['desde']!r}.") from None
        primera = linea == 2
        if primera != (d["unidades_anterior"] == "") or (
            not primera and not PATRON_PARIDAD.match(d["unidades_anterior"])
        ):
            raise ErrorDeTabla(f"Línea {linea}: paridad inválida {d['unidades_anterior']!r}.")
        if not d["norma"].strip():
            raise ErrorDeTabla(f"Línea {linea}: falta la norma.")
        if not d["fuente_url"].startswith("https://"):
            raise ErrorDeTabla(f"Línea {linea}: falta el enlace https a la fuente.")
    if fechas != sorted(set(fechas)):
        raise ErrorDeTabla("Las fechas deben estar ordenadas y sin repetir.")
    finales = [f - timedelta(days=1) for f in fechas[1:]] + [None]
    return TablaMonedas(
        [
            MonedaDesde(
                moneda=d["moneda"],
                desde=desde,
                hasta=hasta,
                unidades_anterior=Decimal(d["unidades_anterior"])
                if d["unidades_anterior"]
                else None,
                norma=d["norma"].strip(),
                fuente_url=d["fuente_url"],
                nota=d["nota"].strip(),
            )
            for d, desde, hasta in zip(crudas, fechas, finales, strict=True)
        ]
    )


@cache
def tabla_monedas() -> TablaMonedas:
    """La tabla del repositorio, leída una vez."""
    return cargar_monedas()
