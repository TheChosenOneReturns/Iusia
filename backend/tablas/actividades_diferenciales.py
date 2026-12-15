"""Actividades diferenciales por decreto (anexo del Decreto 633/2018 y afines).

- actividades_diferenciales.csv: una fila por actividad del régimen de tareas penosas que no es del
  Decreto 4257/68. Todas con prorrateo y el haber general; la edad y los años salen de la norma de
  cada una (docs/regimenes-especiales.md, 5.4). Las del Decreto 4257/68, construcción, rural,
  discapacidad y ceguera tienen reglas propias y siguen en motor/regimenes_diferenciales.py.
- `sexos` vacío: la actividad vale para los dos sexos. `mujer` o `varon`: solo para ese sexo (las
  telefonistas del Decreto 4645/72); la edad y los años del otro repiten los del sexo de la norma.
- `contribucion`: la contribución adicional del empleador, informativa. Vacía si la norma no tiene o
  no se verificó.
"""

import csv
from dataclasses import dataclass
from functools import cache
from pathlib import Path

from tablas.montos import ErrorDeTabla

CARPETA_DATOS = Path(__file__).resolve().parents[1] / "data"
COLUMNAS = (
    "codigo",
    "actividad",
    "edad_varon",
    "edad_mujer",
    "anios_varon",
    "anios_mujer",
    "sexos",
    "modalidad",
    "norma",
    "norma_prorrateo",
    "fuente_url",
    "contribucion",
    "contribucion_norma",
    "contribucion_url",
)
SEXOS = ("mujer", "varon")
MODALIDADES = ("dependencia", "autonomo")


@dataclass(frozen=True)
class FilaActividad:
    codigo: str
    actividad: str
    edad_varon: int
    edad_mujer: int
    anios_varon: int
    anios_mujer: int
    sexos: tuple[str, ...] | None
    """None: los dos sexos."""
    modalidad: str
    norma: str
    norma_prorrateo: str
    fuente_url: str
    contribucion: str
    contribucion_norma: str
    contribucion_url: str


def _entero(valor: str, linea: int, columna: str, minimo: int, maximo: int) -> int:
    if not valor.isdigit() or not minimo <= int(valor) <= maximo:
        raise ErrorDeTabla(
            f"Línea {linea}: {columna} tiene que ser un entero entre {minimo} y {maximo}."
        )
    return int(valor)


def cargar_actividades_diferenciales(
    ruta: Path = CARPETA_DATOS / "actividades_diferenciales.csv",
) -> tuple[FilaActividad, ...]:
    with open(ruta, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != COLUMNAS:
            raise ErrorDeTabla(f"Las columnas deben ser exactamente: {', '.join(COLUMNAS)}.")
        filas = []
        for linea, d in enumerate(lector, start=2):
            sexos = tuple(d["sexos"].split("|")) if d["sexos"] else None
            if sexos is not None and (not set(sexos) <= set(SEXOS) or len(sexos) != 1):
                raise ErrorDeTabla(f"Línea {linea}: sexos inválido {d['sexos']!r}.")
            if d["modalidad"] not in MODALIDADES:
                raise ErrorDeTabla(f"Línea {linea}: modalidad inválida {d['modalidad']!r}.")
            for columna in ("codigo", "actividad", "norma", "norma_prorrateo"):
                if not d[columna].strip():
                    raise ErrorDeTabla(f"Línea {linea}: falta {columna}.")
            if not d["fuente_url"].startswith("https://"):
                raise ErrorDeTabla(f"Línea {linea}: falta el enlace https a la fuente.")
            contribucion = (d["contribucion"], d["contribucion_norma"], d["contribucion_url"])
            if any(contribucion) and not (
                all(contribucion) and d["contribucion_url"].startswith("https://")
            ):
                raise ErrorDeTabla(
                    f"Línea {linea}: la contribución lleva texto, norma y enlace https, o nada."
                )
            filas.append(
                FilaActividad(
                    codigo=d["codigo"],
                    actividad=d["actividad"].strip(),
                    edad_varon=_entero(d["edad_varon"], linea, "edad_varon", 1, 65),
                    edad_mujer=_entero(d["edad_mujer"], linea, "edad_mujer", 1, 60),
                    anios_varon=_entero(d["anios_varon"], linea, "anios_varon", 1, 30),
                    anios_mujer=_entero(d["anios_mujer"], linea, "anios_mujer", 1, 30),
                    sexos=sexos,
                    modalidad=d["modalidad"],
                    norma=d["norma"].strip(),
                    norma_prorrateo=d["norma_prorrateo"].strip(),
                    fuente_url=d["fuente_url"],
                    contribucion=d["contribucion"].strip(),
                    contribucion_norma=d["contribucion_norma"].strip(),
                    contribucion_url=d["contribucion_url"],
                )
            )
    codigos = [f.codigo for f in filas]
    if len(codigos) != len(set(codigos)):
        raise ErrorDeTabla("Hay códigos repetidos.")
    return tuple(filas)


@cache
def tabla_actividades_diferenciales() -> tuple[FilaActividad, ...]:
    """La tabla del repositorio, leída una vez."""
    return cargar_actividades_diferenciales()
