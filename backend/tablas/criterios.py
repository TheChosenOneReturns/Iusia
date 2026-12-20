"""Registro de criterios de interpretación (B-12): data/criterios.csv.

Una fila por criterio, en el orden en que se listan. `estado` es `validado` (con la fecha, el PR
que lo marcó y el enlace público al dictamen) o `pendiente` (con el issue donde se discutió o se
valida). El nombre del profesional no va en la tabla: figura en su dictamen.

El motor solo conoce los identificadores (motor/criterios.py); la API completa cada uno con esta
tabla.
"""

import csv
import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path

from tablas.montos import ErrorDeTabla

CARPETA_DATOS = Path(__file__).resolve().parents[1] / "data"
COLUMNAS = (
    "id",
    "estado",
    "nombre",
    "descripcion",
    "norma",
    "fuente_url",
    "issue",
    "validado",
    "pr",
    "dictamen_url",
)
PATRON_ID = re.compile(r"^[A-Z][A-Z0-9_]*$")
ESTADOS = ("validado", "pendiente")


@dataclass(frozen=True)
class Criterio:
    id: str
    estado: str
    nombre: str
    descripcion: str
    norma: str
    fuente_url: str
    issue: int | None
    validado: date | None
    pr: int | None
    dictamen_url: str = ""

    def a_contrato(self) -> dict:
        """Esquema Criterio de contracts/openapi.yaml."""
        datos: dict = {
            "id": self.id,
            "nombre": self.nombre,
            "descripcion": self.descripcion,
            "norma": self.norma,
            "estado": self.estado,
        }
        if self.fuente_url:
            datos["fuente_url"] = self.fuente_url
        if self.issue is not None:
            datos["issue"] = self.issue
        if self.validado is not None:
            datos["validado"] = self.validado.isoformat()
        if self.pr is not None:
            datos["pr"] = self.pr
        if self.dictamen_url:
            datos["dictamen_url"] = self.dictamen_url
        return datos


class RegistroDeCriterios:
    def __init__(self, criterios: list[Criterio]):
        self._criterios = criterios
        self._por_id = {c.id: c for c in criterios}
        self._orden = {c.id: i for i, c in enumerate(criterios)}

    def __iter__(self):
        return iter(self._criterios)

    def __len__(self) -> int:
        return len(self._criterios)

    def __contains__(self, identificador: str) -> bool:
        return identificador in self._por_id

    def de(self, identificador: str) -> Criterio:
        return self._por_id[identificador]

    def ordenados(self, identificadores: set[str]) -> list[Criterio]:
        """Los criterios usados, en el orden del registro. Un identificador desconocido es un
        error del código: el test del registro exige que el motor y la tabla coincidan."""
        return [self._por_id[i] for i in sorted(identificadores, key=self._orden.__getitem__)]


def _entero(texto: str, columna: str, fila: int) -> int | None:
    if not texto:
        return None
    if not texto.isdigit() or int(texto) < 1:
        raise ErrorDeTabla(f"criterios.csv, fila {fila}: {columna} tiene que ser un entero > 0.")
    return int(texto)


def cargar_criterios(ruta: Path = CARPETA_DATOS / "criterios.csv") -> RegistroDeCriterios:
    with open(ruta, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != COLUMNAS:
            raise ErrorDeTabla(f"criterios.csv: las columnas tienen que ser {', '.join(COLUMNAS)}.")
        criterios: list[Criterio] = []
        vistos: set[str] = set()
        for numero, fila in enumerate(lector, start=2):
            identificador = fila["id"]
            if not PATRON_ID.match(identificador):
                raise ErrorDeTabla(f"criterios.csv, fila {numero}: id inválido: {identificador!r}.")
            if identificador in vistos:
                raise ErrorDeTabla(f"criterios.csv, fila {numero}: {identificador} está repetido.")
            vistos.add(identificador)
            estado = fila["estado"]
            if estado not in ESTADOS:
                raise ErrorDeTabla(
                    f"criterios.csv, fila {numero}: estado tiene que ser validado o pendiente."
                )
            for columna in ("nombre", "descripcion", "norma"):
                if not fila[columna].strip():
                    raise ErrorDeTabla(f"criterios.csv, fila {numero}: falta {columna}.")
            for columna in ("fuente_url", "dictamen_url"):
                if fila[columna] and not fila[columna].startswith("https://"):
                    raise ErrorDeTabla(
                        f"criterios.csv, fila {numero}: {columna} tiene que ser https."
                    )
            validado = date.fromisoformat(fila["validado"]) if fila["validado"] else None
            pr = _entero(fila["pr"], "pr", numero)
            issue = _entero(fila["issue"], "issue", numero)
            dictamen = fila["dictamen_url"]
            if estado == "validado" and (validado is None or pr is None or not dictamen):
                raise ErrorDeTabla(
                    f"criterios.csv, fila {numero}: un criterio validado lleva la fecha, el PR y "
                    "el enlace a su dictamen."
                )
            if estado == "pendiente" and (validado is not None or pr is not None or dictamen):
                raise ErrorDeTabla(
                    f"criterios.csv, fila {numero}: un criterio pendiente no lleva fecha, PR ni "
                    "dictamen."
                )
            if estado == "pendiente" and issue is None:
                raise ErrorDeTabla(
                    f"criterios.csv, fila {numero}: un criterio pendiente lleva su issue."
                )
            criterios.append(
                Criterio(
                    identificador,
                    estado,
                    fila["nombre"],
                    fila["descripcion"],
                    fila["norma"],
                    fila["fuente_url"],
                    issue,
                    validado,
                    pr,
                    dictamen,
                )
            )
    return RegistroDeCriterios(criterios)
