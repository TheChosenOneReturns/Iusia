"""Montos mensuales que fija ANSES: haber mínimo y máximo, bases imponibles, PBU, PUAM y movilidad.

Cada fila sale de una resolución mensual de ANSES (DNU 274/2024, Ley 26.417 arts. 8 y 9,
Ley 24.241 arts. 9 y 19, Ley 27.260 art. 14) y lleva su norma y su fuente.
"""

import csv
import re
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from tablas.periodos import es_periodo, sumar_meses

RUTA_POR_DEFECTO = Path(__file__).resolve().parents[1] / "data" / "montos_mensuales.csv"

COLUMNAS = (
    "periodo",
    "movilidad",
    "ipc_referencia",
    "haber_minimo",
    "haber_maximo",
    "base_imponible_minima",
    "base_imponible_maxima",
    "pbu",
    "puam",
    "norma",
    "publicacion_bo",
    "fuente",
    "fuente_url",
)
COLUMNAS_MONTO = COLUMNAS[3:9]
"""Columnas en pesos, en el orden en que las fija cada resolución."""

PROPORCION_PUAM = Decimal("0.80")
"""La PUAM es el 80 % del haber mínimo (Ley 27.260, art. 14; el art. 13 la crea)."""

CENTAVO = Decimal("0.01")
PATRON_MONTO = re.compile(r"^\d+\.\d{2}$")
PATRON_PORCENTAJE = re.compile(r"^\d+\.\d{2}$")


class ErrorDeTabla(ValueError):
    """El CSV no cumple el formato o las reglas de la tabla."""


class SinDatos(LookupError):
    """No hay datos cargados para el período pedido."""


@dataclass(frozen=True)
class MontosMensuales:
    periodo: str
    movilidad: Decimal | None
    """Movilidad aplicada en el período, en puntos porcentuales ("1.93" = 1,93 %)."""
    ipc_referencia: str | None
    haber_minimo: Decimal
    haber_maximo: Decimal
    base_imponible_minima: Decimal
    base_imponible_maxima: Decimal
    pbu: Decimal
    puam: Decimal
    norma: str
    publicacion_bo: date
    fuente: str
    fuente_url: str


class TablaMontos:
    """Montos ordenados por período, sin huecos entre el primero y el último."""

    def __init__(self, filas: list[MontosMensuales]):
        if not filas:
            raise ErrorDeTabla("La tabla de montos está vacía.")
        self._filas = filas
        self._por_periodo = {f.periodo: f for f in filas}

    def de(self, periodo: str) -> MontosMensuales:
        try:
            return self._por_periodo[periodo]
        except KeyError:
            raise SinDatos(f"No hay montos oficiales cargados para el período {periodo}.") from None

    @property
    def primer_periodo(self) -> str:
        return self._filas[0].periodo

    @property
    def ultimo_periodo(self) -> str:
        return self._filas[-1].periodo

    def __iter__(self) -> Iterator[MontosMensuales]:
        return iter(self._filas)

    def __len__(self) -> int:
        return len(self._filas)


def _monto(valor: str, columna: str, linea: int) -> Decimal:
    if not PATRON_MONTO.match(valor):
        raise ErrorDeTabla(
            f"Línea {linea}: {columna} debe tener la forma 123456.78, llegó {valor!r}."
        )
    return Decimal(valor)


def _fila(datos: dict[str, str], linea: int) -> MontosMensuales:
    periodo = datos["periodo"]
    if not es_periodo(periodo):
        raise ErrorDeTabla(f"Línea {linea}: período inválido {periodo!r}.")

    movilidad = None
    ipc_referencia = None
    if datos["movilidad"]:
        if not PATRON_PORCENTAJE.match(datos["movilidad"]):
            raise ErrorDeTabla(f"Línea {linea}: movilidad inválida {datos['movilidad']!r}.")
        movilidad = Decimal(datos["movilidad"])
        ipc_referencia = datos["ipc_referencia"]
        # DNU 274/2024: la movilidad del mes t es la variación del IPC del mes t-2.
        if ipc_referencia != sumar_meses(periodo, -2):
            raise ErrorDeTabla(
                f"Línea {linea}: el IPC de referencia de {periodo} debe ser "
                f"{sumar_meses(periodo, -2)}, llegó {ipc_referencia!r}."
            )
    elif datos["ipc_referencia"]:
        raise ErrorDeTabla(f"Línea {linea}: hay IPC de referencia sin movilidad.")

    for columna in ("norma", "fuente"):
        if not datos[columna].strip():
            raise ErrorDeTabla(f"Línea {linea}: falta {columna}.")
    if not datos["fuente_url"].startswith("https://"):
        raise ErrorDeTabla(f"Línea {linea}: fuente_url debe ser un enlace https.")

    try:
        publicacion = date.fromisoformat(datos["publicacion_bo"])
    except ValueError:
        raise ErrorDeTabla(f"Línea {linea}: publicacion_bo debe ser AAAA-MM-DD.") from None
    if publicacion.strftime("%Y-%m") > periodo:
        raise ErrorDeTabla(f"Línea {linea}: la resolución se publicó después de {periodo}.")

    montos = {c: _monto(datos[c], c, linea) for c in COLUMNAS_MONTO}
    return MontosMensuales(
        periodo=periodo,
        movilidad=movilidad,
        ipc_referencia=ipc_referencia,
        norma=datos["norma"].strip(),
        publicacion_bo=publicacion,
        fuente=datos["fuente"].strip(),
        fuente_url=datos["fuente_url"],
        **montos,
    )


def cargar_montos(ruta: Path = RUTA_POR_DEFECTO) -> TablaMontos:
    """Lee y valida el CSV. Falla con ErrorDeTabla ante cualquier dato fuera de formato."""
    with open(ruta, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != COLUMNAS:
            raise ErrorDeTabla(f"Las columnas deben ser exactamente: {', '.join(COLUMNAS)}.")
        filas = [_fila(datos, linea) for linea, datos in enumerate(lector, start=2)]

    for anterior, actual in zip(filas, filas[1:], strict=False):
        if actual.periodo != sumar_meses(anterior.periodo, 1):
            raise ErrorDeTabla(
                f"Los períodos deben ser consecutivos: después de {anterior.periodo} "
                f"viene {actual.periodo}."
            )
    return TablaMontos(filas)


def _redondear(valor: Decimal) -> Decimal:
    return valor.quantize(CENTAVO, rounding=ROUND_HALF_UP)


def verificar_cadena(tabla: TablaMontos) -> list[str]:
    """Controla la coherencia interna de la tabla y devuelve las diferencias encontradas.

    - Cada monto (salvo la PUAM) es el del mes anterior por (1 + movilidad), redondeado al centavo.
    - La PUAM es el 80 % del haber mínimo del mismo mes, redondeado al centavo.

    Una diferencia suele indicar un número mal transcripto.
    """
    diferencias = []
    filas = list(tabla)
    for fila in filas:
        esperada = _redondear(fila.haber_minimo * PROPORCION_PUAM)
        if fila.puam != esperada:
            diferencias.append(f"{fila.periodo} puam: {fila.puam} != 80 % del mínimo ({esperada})")

    encadenadas = [c for c in COLUMNAS_MONTO if c != "puam"]
    for anterior, actual in zip(filas, filas[1:], strict=False):
        if actual.movilidad is None:
            continue
        factor = 1 + actual.movilidad / 100
        for columna in encadenadas:
            esperado = _redondear(getattr(anterior, columna) * factor)
            publicado = getattr(actual, columna)
            if publicado != esperado:
                diferencias.append(
                    f"{actual.periodo} {columna}: publicado {publicado}, por cadena {esperado}"
                )
    return diferencias
