"""Los valores de tablas oficiales que usó cada paso (B-12, T-229).

Un paso dice su fórmula y su norma. Los insumos suman los valores que tomó de las tablas, con el mes
o el día, la norma que los fija y su enlace, para rehacer la cuenta sin buscarlos.

Van solo los que entraron en la cuenta. Las bases imponibles máximas de un promedio, por ejemplo,
son las de los meses que limitaron. Los datos que cargó la persona o que fija la sentencia no son
insumos.
"""

from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, replace
from decimal import Decimal
from typing import Literal

from tablas import MontosMensuales
from tablas.montos_historicos import MontosHistoricos
from tablas.periodos import sumar_meses

Dato = Literal[
    "haber_minimo",
    "haber_maximo",
    "pbu",
    "base_imponible_minima",
    "base_imponible_maxima",
    "indice_remuneraciones",
    "isbic",
    "ipc",
    "ripte",
    "indice_salarios",
    "movilidad",
    "tasa_pasiva_bcra",
    "tasa_arca",
    "zona_austral",
    "paridad_monetaria",
]
Monto = Literal[
    "haber_minimo", "haber_maximo", "pbu", "base_imponible_minima", "base_imponible_maxima"
]
Montos = MontosMensuales | MontosHistoricos
MontosDe = Callable[[str], Montos]
"""Los montos oficiales de un mes."""

CONCEPTOS: dict[str, tuple[str, str]] = {
    "haber_minimo": ("Haber mínimo", "pesos"),
    "haber_maximo": ("Haber máximo", "pesos"),
    "pbu": ("Prestación Básica Universal", "pesos"),
    "base_imponible_minima": ("Base imponible mínima", "pesos"),
    "base_imponible_maxima": ("Base imponible máxima", "pesos"),
    "indice_remuneraciones": ("Índice de remuneraciones", "indice"),
    "isbic": ("ISBIC, personal no calificado", "indice"),
    "ipc": ("IPC, nivel general nacional", "indice"),
    "ripte": ("RIPTE", "pesos"),
    "indice_salarios": ("Índice de salarios, nivel general", "indice"),
    "movilidad": ("Movilidad", "porcentaje"),
    "tasa_pasiva_bcra": ("Índice de la tasa pasiva", "indice"),
    "tasa_arca": ("Tasa mensual de ARCA", "porcentaje"),
    "zona_austral": ("Coeficiente por zona austral", "coeficiente"),
    "paridad_monetaria": ("Unidades de la moneda anterior por cada una de la nueva", "coeficiente"),
}
"""El nombre y la unidad de cada dato."""


@dataclass(frozen=True)
class Uso:
    """Un valor de una tabla, en un mes (AAAA-MM) o un día (AAAA-MM-DD)."""

    desde: str
    valor: Decimal
    norma: str | None = None
    fuente_url: str | None = None
    hasta: str | None = None
    """Hasta cuándo rige, si la tabla lo dice (las tasas de ARCA)."""


@dataclass(frozen=True)
class Insumo:
    dato: Dato
    usos: tuple[Uso, ...]
    norma: str | None = None
    """La de todos los valores, si es una sola (el índice de remuneraciones)."""
    fuente: str | None = None
    fuente_url: str | None = None

    def a_contrato(self) -> dict:
        """Esquema InsumoOficial de contracts/openapi.yaml."""
        concepto, unidad = CONCEPTOS[self.dato]
        tramos = _unir(self.usos)
        norma, enlace = self.norma, self.fuente_url
        citas = {(t.norma, t.fuente_url) for t in tramos}
        if len(citas) == 1 and citas != {(None, None)}:
            # Una sola norma para todos: va una vez.
            ((norma, enlace),) = citas
            tramos = [Uso(t.desde, t.valor, hasta=t.hasta) for t in tramos]
        datos = {"dato": self.dato, "concepto": concepto, "unidad": unidad}
        datos |= _con(norma=norma, fuente=self.fuente, fuente_url=enlace)
        datos["valores"] = [
            {"desde": t.desde}
            | _con(hasta=t.hasta if t.hasta != t.desde else None)
            | {"valor": format(t.valor, "f")}
            | _con(norma=t.norma, fuente_url=t.fuente_url)
            for t in tramos
        ]
        return datos


def _con(**campos: str | None) -> dict:
    return {clave: valor for clave, valor in campos.items() if valor}


def _unir(usos: Iterable[Uso]) -> list[Uso]:
    """Los usos en orden y sin repetir, con los seguidos del mismo valor en un solo renglón.

    Con norma propia, el valor es el de esa norma y rige también en los meses del medio que no se
    usaron. Sin ella (una serie), se unen solo los meses consecutivos.
    """
    tramos: list[Uso] = []
    for uso in sorted({u.desde: u for u in usos}.values(), key=lambda u: u.desde):
        fin = uso.hasta or uso.desde
        if tramos:
            ultimo = tramos[-1]
            mismo = (ultimo.valor, ultimo.norma, ultimo.fuente_url) == (
                uso.valor,
                uso.norma,
                uso.fuente_url,
            )
            if mismo and (uso.norma or _siguen(ultimo.hasta or ultimo.desde, uso.desde)):
                tramos[-1] = Uso(ultimo.desde, uso.valor, uso.norma, uso.fuente_url, fin)
                continue
        tramos.append(Uso(uso.desde, uso.valor, uso.norma, uso.fuente_url, fin))
    return tramos


def _siguen(anterior: str, periodo: str) -> bool:
    return len(anterior) == len(periodo) == 7 and sumar_meses(anterior, 1) == periodo


def insumo(
    dato: Dato,
    usos: Iterable[Uso],
    norma: str | None = None,
    fuente: str | None = None,
    fuente_url: str | None = None,
) -> tuple[Insumo, ...]:
    """El insumo, o nada si el paso no usó ningún valor."""
    reunidos = tuple(usos)
    return (Insumo(dato, reunidos, norma, fuente, fuente_url),) if reunidos else ()


def reunir(insumos: Iterable[Insumo]) -> tuple[Insumo, ...]:
    """Los de un mismo dato y una misma fuente, en uno solo: suma los de varios meses."""
    juntos: dict[tuple, list[Uso]] = {}
    for i in insumos:
        juntos.setdefault((i.dato, i.norma, i.fuente, i.fuente_url), []).extend(i.usos)
    return tuple(
        Insumo(dato, tuple(usos), norma, fuente, enlace)
        for (dato, norma, fuente, enlace), usos in juntos.items()
    )


def cita_haberes(montos: Montos) -> str:
    """Artículos de la resolución del mes que fijan el haber mínimo y el máximo."""
    return getattr(montos, "cita_haberes", None) or f"{montos.norma} arts. 1 y 2"


def cita_pbu(montos: Montos) -> str:
    return getattr(montos, "cita_pbu", None) or f"{montos.norma} art. 4"


def uso_del_monto(montos: Montos, dato: Monto) -> Uso:
    """Un monto oficial del mes, con la norma que lo fija."""
    if dato == "pbu":
        norma = cita_pbu(montos)
    elif dato in ("haber_minimo", "haber_maximo"):
        norma = cita_haberes(montos)
    else:
        norma = getattr(montos, "cita_bases", None) or montos.norma
    enlace = montos.fuente_url
    if isinstance(montos, MontosHistoricos):
        # Antes de 2009, cada monto tiene su norma y su enlace.
        _, enlace = montos.origen_de(dato)
    return Uso(montos.periodo, getattr(montos, dato), norma, enlace)


def del_mes(montos: Montos, *datos: Monto) -> tuple[Insumo, ...]:
    """Los montos oficiales de un mes que usó el paso."""
    return tuple(i for dato in datos for i in insumo(dato, (uso_del_monto(montos, dato),)))


def de_los_meses(
    montos_de: MontosDe | None, dato: Monto, valores: Mapping[str, Decimal]
) -> tuple[Insumo, ...]:
    """El monto que se usó en cada mes, con la norma que lo fija. Sin las tablas, nada."""
    if montos_de is None:
        return ()
    return insumo(
        dato, [replace(uso_del_monto(montos_de(p), dato), valor=v) for p, v in valores.items()]
    )
