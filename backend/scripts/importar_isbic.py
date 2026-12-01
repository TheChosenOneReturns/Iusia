"""Convierte la serie oficial del ISBIC en data/isbic.csv.

Uso, desde backend/:

    pdftotext -raw indice_isbic.pdf isbic.txt
    python scripts/importar_isbic.py isbic.txt

Fuente: Secretaría de Seguridad Social, "Índice de salarios básicos de la industria y la
construcción (ISBIC)", septiembre 2016 (https://www.argentina.gob.ar/trabajo/seguridadsocial/isbic).
Valores definitivos de enero 1988 a agosto 2015 y provisorios desde septiembre 2015.

Se toma la columna de personal no calificado, la que usaron las resoluciones ANSES 63/94 y 140/95
para actualizar remuneraciones. Controles:

- Meses consecutivos desde enero 1988, sin repetidos ("Setiembre" cuenta como septiembre).
- La variación mensual publicada coincide con la que surge de los índices (redondeo a un decimal).
  Una diferencia hasta febrero 2009, el tramo que usa el criterio judicial, frena la importación.
  Después de esa fecha solo se informa: el propio documento publica 0,1 % en marzo 2015 cuando los
  índices suben 0,25 %.
"""

import csv
import re
import sys
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from tablas.periodos import sumar_meses  # noqa: E402
from tablas.remuneraciones import (  # noqa: E402
    ARCHIVO_ISBIC,
    CARPETA_DATOS,
    FIN_TRAMO_ISBIC,
)

MESES = (
    "Enero",
    "Febrero",
    "Marzo",
    "Abril",
    "Mayo",
    "Junio",
    "Julio",
    "Agosto",
    "Septiembre",
    "Octubre",
    "Noviembre",
    "Diciembre",
)
NUMERO = r"[\d.]+,\d+"
VARIACION = r"-|-?[\d.]*\d,\d+"
VARIANTES = {"Setiembre": "Septiembre"}
"""El documento escribe "Setiembre" en 1993 y 1999."""
FILA = re.compile(
    rf"^({'|'.join((*MESES, *VARIANTES))}) ({NUMERO})( \*)? ({VARIACION}) ({NUMERO})( \*)? "
    rf"({VARIACION})$"
)
ANIO = re.compile(r"^(19[89]\d|20[01]\d)$")


def _decimal(texto: str) -> Decimal:
    return Decimal(texto.replace(".", "").replace(",", "."))


def leer(ruta: Path) -> list[tuple[str, Decimal, Decimal | None, bool]]:
    """(período, índice no calificado, variación publicada, provisorio)."""
    filas = []
    anio = None
    for linea in ruta.read_text(encoding="latin-1").splitlines():
        linea = linea.replace("\f", "").strip()
        if ANIO.match(linea):
            anio = linea
            continue
        if (fila := FILA.match(linea)) and anio:
            mes, _, _, _, indice, provisorio, variacion = fila.groups()
            mes = VARIANTES.get(mes, mes)
            periodo = f"{anio}-{MESES.index(mes) + 1:02d}"
            filas.append(
                (
                    periodo,
                    _decimal(indice),
                    None if variacion == "-" else _decimal(variacion),
                    bool(provisorio),
                )
            )
    return filas


def validar(filas: list[tuple[str, Decimal, Decimal | None, bool]]) -> None:
    periodos = [f[0] for f in filas]
    if periodos != [sumar_meses("1988-01", i) for i in range(len(periodos))]:
        raise SystemExit("Los meses no son consecutivos desde 1988-01.")
    for anterior, actual in zip(filas, filas[1:], strict=False):
        calculada = ((actual[1] / anterior[1] - 1) * 100).quantize(
            Decimal("0.1"), rounding=ROUND_HALF_UP
        )
        if actual[2] is not None and abs(calculada - actual[2]) > Decimal("0.1"):
            aviso = f"{actual[0]}: variación publicada {actual[2]}, calculada {calculada}"
            if actual[0] <= FIN_TRAMO_ISBIC:
                raise SystemExit(aviso)
            print(f"  aviso: {aviso}")


def escribir(filas, ruta: Path) -> None:
    with open(ruta, "w", encoding="utf-8", newline="") as archivo:
        escritor = csv.writer(archivo, lineterminator="\n")
        escritor.writerow(["periodo", "indice", "provisorio"])
        for periodo, indice, _, provisorio in filas:
            escritor.writerow([periodo, format(indice, "f"), "si" if provisorio else "no"])


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Uso: python scripts/importar_isbic.py isbic.txt")
    leidas = leer(Path(sys.argv[1]))
    validar(leidas)
    escribir(leidas, CARPETA_DATOS / ARCHIVO_ISBIC)
    print(f"{ARCHIVO_ISBIC}: {len(leidas)} meses, de {leidas[0][0]} a {leidas[-1][0]}")
