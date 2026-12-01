"""Convierte el anexo de una disposición SSSS (índice combinado) en data/indice_remuneraciones.csv.

Uso, desde backend/:

    pdftotext -raw anexo.pdf anexo.txt
    python scripts/importar_indice_remuneraciones.py anexo.txt

El anexo trae el índice anual de 1950 a 1969 ("Año 1950 0,0000000000147...") y mensual desde enero
1970 ("ene-1970 0,0000000008..."), con coma decimal y punto de miles.

Detalles de la extracción que el script resuelve y controla:

- El PDF tiene una segunda capa de texto, sin período y a veces con formato inglés, que no es la
  tabla visible. Se toman solo las líneas con período.
- En enero 2019 pdftotext separa la etiqueta de su valor. Se toma el primer número que sigue.
- Se verifica que los meses sean consecutivos desde enero 1970 y que no haya repetidos.

Después de importar, correr pytest: los tests comparan cada salto trimestral desde 2021 con la
variación del RIPTE (Res. SSS 3/2021) y la serie con la publicada en la Res. SSS 3/2021.
"""

import csv
import re
import sys
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from tablas.periodos import sumar_meses  # noqa: E402
from tablas.remuneraciones import ARCHIVO_INDICE, CARPETA_DATOS  # noqa: E402

MESES = ("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic")
FILA = re.compile(r"^(?:A.o (\d{4})|([a-z]{3})-(\d{4})) ([\d.]+,\d+)$")
SOLO_ETIQUETA = re.compile(r"^([a-z]{3})-(\d{4})$")
SOLO_VALOR = re.compile(r"^[\d.]+,\d+$")


def _numero(texto: str) -> str:
    valor = Decimal(texto.replace(".", "").replace(",", "."))
    return format(valor.normalize(), "f")


def _periodo(mes: str, anio: str) -> str:
    return f"{anio}-{MESES.index(mes) + 1:02d}"


def leer_anexo(ruta: Path) -> dict[str, str]:
    valores: dict[str, str] = {}
    pendiente: str | None = None
    for linea in ruta.read_text(encoding="latin-1").splitlines():
        linea = linea.replace("\f", "").strip()
        if pendiente and SOLO_VALOR.match(linea):
            valores[pendiente] = _numero(linea)
            pendiente = None
            continue
        if fila := FILA.match(linea):
            anual, mes, anio, valor = fila.groups()
            clave = anual or _periodo(mes, anio)
            if clave in valores:
                raise SystemExit(f"Período repetido en el anexo: {clave}")
            valores[clave] = _numero(valor)
        elif etiqueta := SOLO_ETIQUETA.match(linea):
            pendiente = _periodo(*etiqueta.groups())
    return valores


def validar(valores: dict[str, str]) -> None:
    anuales = [k for k in valores if len(k) == 4]
    mensuales = [k for k in valores if len(k) == 7]
    if anuales != [str(a) for a in range(1950, 1970)]:
        raise SystemExit("Faltan años entre 1950 y 1969.")
    esperados = [sumar_meses("1970-01", i) for i in range(len(mensuales))]
    if mensuales != esperados:
        faltan = sorted(set(esperados) - set(mensuales))
        raise SystemExit(f"Los meses no son consecutivos desde 1970-01; faltan {faltan[:5]}")


def escribir(valores: dict[str, str], ruta: Path) -> None:
    with open(ruta, "w", encoding="utf-8", newline="") as archivo:
        escritor = csv.writer(archivo, lineterminator="\n")
        escritor.writerow(["periodo", "indice"])
        for periodo, indice in valores.items():
            escritor.writerow([periodo, indice])


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Uso: python scripts/importar_indice_remuneraciones.py anexo.txt")
    leidos = leer_anexo(Path(sys.argv[1]))
    validar(leidos)
    escribir(leidos, CARPETA_DATOS / ARCHIVO_INDICE)
    print(f"{ARCHIVO_INDICE}: {len(leidos)} filas, hasta {list(leidos)[-1]}")
