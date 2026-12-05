"""Manifiesto de datos: qué tablas cargó el backend, con su huella y su cobertura.

Cada paso de un cálculo ya cita su norma y su fuente. El manifiesto agrega la versión exacta de
los datos: el SHA-256 de cada CSV de backend/data y una huella global. Con la misma huella y la
misma versión del código, un cálculo se reproduce igual.

El hash se calcula sobre el contenido con fin de línea LF: el repo tiene `* text=auto`, así que
un checkout en Windows (CRLF) y la imagen de Linux (LF) dan la misma huella.
"""

import csv
import hashlib
import io
from dataclasses import dataclass
from pathlib import Path

CARPETA_DATOS = Path(__file__).resolve().parents[1] / "data"


@dataclass(frozen=True)
class TablaDeDatos:
    archivo: str
    sha256: str
    filas: int
    """Filas de datos, sin el encabezado."""
    desde: str | None
    """Primer período (o fecha) de la primera columna, en orden ISO."""
    hasta: str | None


@dataclass(frozen=True)
class Manifiesto:
    tablas: tuple[TablaDeDatos, ...]

    @property
    def huella(self) -> str:
        """SHA-256 de la lista «archivo sha256», una por línea y en orden alfabético."""
        lineas = "".join(f"{t.archivo} {t.sha256}\n" for t in self.tablas)
        return hashlib.sha256(lineas.encode("utf-8")).hexdigest()

    def tabla(self, archivo: str) -> TablaDeDatos:
        for tabla in self.tablas:
            if tabla.archivo == archivo:
                return tabla
        raise KeyError(f"El manifiesto no tiene {archivo}.")

    def a_dict(self) -> dict:
        return {
            "huella": self.huella,
            "tablas": [
                {
                    "archivo": t.archivo,
                    "sha256": t.sha256,
                    "filas": t.filas,
                    "desde": t.desde,
                    "hasta": t.hasta,
                }
                for t in self.tablas
            ],
        }


def describir_tabla(ruta: Path) -> TablaDeDatos:
    contenido = ruta.read_bytes().replace(b"\r\n", b"\n")
    filas = list(csv.reader(io.StringIO(contenido.decode("utf-8-sig"))))[1:]
    claves = sorted(fila[0] for fila in filas if fila and fila[0])
    return TablaDeDatos(
        archivo=ruta.name,
        sha256=hashlib.sha256(contenido).hexdigest(),
        filas=sum(1 for fila in filas if any(fila)),
        desde=claves[0] if claves else None,
        hasta=claves[-1] if claves else None,
    )


def generar_manifiesto(carpeta: Path = CARPETA_DATOS) -> Manifiesto:
    rutas = sorted(carpeta.glob("*.csv"), key=lambda r: r.name)
    return Manifiesto(tuple(describir_tabla(ruta) for ruta in rutas))
