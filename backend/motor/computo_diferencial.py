"""Cómputo del tiempo diferencial: bonificaciones y prorrateo entre varias actividades (T-140, #94).

Son las cuentas que usa `motor/regimenes_diferenciales.py`, sin el catálogo ni los requisitos.

Tiempo bonificado (Decreto 4257/68 arts. 3 y 4):

- Aeronavegantes: un año más por cada tantas horas de vuelo, según la función. Las fracciones valen
  como tales, sin redondear («ni las fracciones de tiempo que excedan de 6 meses se computarán como
  años enteros»). La bonificación no pasa del 50 % del total computado. El ejemplo de la Circular
  ANSeS (GP) 62/93 toma como total la suma del tiempo simple y la bonificación sin tope: con 20 años
  y 12.552 horas / 400, 31 años, 4 meses y 16 días quedan en 25 años, 8 meses y 8 días. Se leyó en
  un trabajo de Guillermo Jáuregui, no en el texto oficial. Con la letra del decreto, la
  bonificación no pasaría del tiempo simple (criterio BONIFICACION_HORAS_DE_VUELO).
- Antártida e Islas del Atlántico Sur: el tiempo se computa doble.

Prorrateo entre actividades. El Decreto 8525/68 (art. 18 del texto original, art. 16 del t.o. 1975)
da el procedimiento para «servicios comprendidos en distintos regímenes»:

- inc. c: primero se lleva el tiempo de cada régimen a un mismo tiempo exigido. Es la regla del
  Decreto 55.211/35 art. 65, al que remite el Decreto 4257/68 art. 7: se suma el porcentaje que
  cada tiempo es del que exige su régimen, y hay derecho desde el 100 %;
- incs. a y c: lo que pasa del mínimo se descuenta del régimen que exige más antigüedad;
- inc. a: la diferencia de edad de cada régimen se proporciona al tiempo computado en él;
- inc. e: en los cómputos finales no cuentan las fracciones menores de un mes.

A igual antigüedad, la norma no dice de cuál se descuenta: se descuenta del que exige más edad, que
es lo más favorable (criterio DOS_REGIMENES_DIFERENCIALES).
"""

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from decimal import ROUND_DOWN, ROUND_HALF_UP, Decimal
from fractions import Fraction

from motor.tipos import CENTAVO, CategoriaHorasVuelo, HorasVuelo

ANIOS_GENERALES = 30
DIAS_POR_ANIO = 360
DIAS_POR_MES = 30


@dataclass(frozen=True)
class CategoriaVuelo:
    """Una función del Decreto 4257/68 art. 3 y las horas de vuelo que suman un año."""

    categoria: CategoriaHorasVuelo
    nombre: str
    horas_por_anio: int
    inciso: str

    @property
    def norma(self) -> str:
        return f"Decreto 4257/68 art. 3 inc. {self.inciso})"

    def a_contrato(self) -> dict:
        return {
            "categoria": self.categoria,
            "nombre": self.nombre,
            "horas_por_anio": self.horas_por_anio,
            "norma": self.norma,
        }


CATEGORIAS_VUELO = (
    CategoriaVuelo("trabajo_aereo", "Trabajo aéreo, sin taxi, propaganda ni fotografía", 400, "a"),
    CategoriaVuelo("instructor_inspector", "Instructor o inspector de vuelo", 600, "b"),
    CategoriaVuelo("piloto_solo", "Piloto que actúa solo", 620, "c"),
    CategoriaVuelo(
        "pilotos_alternados",
        "Pilotos que se alternan y demás aeronavegantes con función aeronáutica",
        775,
        "d",
    ),
    CategoriaVuelo("auxiliar", "Auxiliar: comisario, auxiliar de a bordo o similar", 1000, "e"),
)
_POR_CATEGORIA = {c.categoria: c for c in CATEGORIAS_VUELO}


def texto_dias(dias: int) -> str:
    """Años, meses y días de un tiempo en días de 360: "31 años, 4 meses y 16 días"."""
    anios, resto = divmod(dias, DIAS_POR_ANIO)
    meses, sueltos = divmod(resto, DIAS_POR_MES)
    partes = [
        f"{valor} {uno if valor == 1 else varios}"
        for valor, uno, varios in (
            (anios, "año", "años"),
            (meses, "mes", "meses"),
            (sueltos, "día", "días"),
        )
        if valor
    ]
    if not partes:
        return "0 días"
    return " y ".join([", ".join(partes[:-1]), partes[-1]]) if len(partes) > 1 else partes[0]


def redondear(valor: Fraction, modo: str) -> Decimal:
    """Una fracción exacta con dos decimales."""
    return (Decimal(valor.numerator) / Decimal(valor.denominator)).quantize(CENTAVO, modo)


def texto_fraccion(valor: Fraction) -> str:
    """Con hasta dos decimales y coma: "15", "15,5", "8,33"."""
    return format(redondear(valor, ROUND_HALF_UP).normalize(), "f").replace(".", ",")


def anios_equivalentes_de(meses: int, anios_regimen: int) -> Decimal:
    """Los años de una actividad, llevados a los 30 del régimen general, hacia abajo."""
    return redondear(Fraction(meses * ANIOS_GENERALES, anios_regimen * 12), ROUND_DOWN)


def _miles(valor: int) -> str:
    return f"{valor:,}".replace(",", ".")


@dataclass(frozen=True)
class BonificacionVuelo:
    """Los días que suman las horas de vuelo, con su tope y su cuenta."""

    dias: int
    sin_tope: int
    limite_literal: int
    """El tope con la letra del decreto: la bonificación no pasa del tiempo simple."""
    formula: str
    norma: str

    @property
    def con_tope(self) -> bool:
        return self.dias < self.sin_tope


def bonificacion_por_vuelo(simple: int, horas: Iterable[HorasVuelo]) -> BonificacionVuelo | None:
    """La bonificación de `horas` sobre `simple` días de servicios, o None sin horas."""
    por_categoria: dict[str, int] = {}
    for h in horas:
        por_categoria[h.categoria] = por_categoria.get(h.categoria, 0) + h.horas
    if not por_categoria:
        return None
    usadas = [c for c in CATEGORIAS_VUELO if c.categoria in por_categoria]
    sin_tope = int(
        sum(Fraction(por_categoria[c.categoria] * DIAS_POR_ANIO, c.horas_por_anio) for c in usadas)
    )
    cuenta = " + ".join(
        f"{_miles(por_categoria[c.categoria])} h / {_miles(c.horas_por_anio)}" for c in usadas
    )
    formula = f"{cuenta} = {texto_dias(sin_tope)}"
    incisos = [f"{c.inciso})" for c in usadas]
    norma = f"Decreto 4257/68 art. 3 inc{'s' if len(incisos) > 1 else ''}. {', '.join(incisos)}"
    dias = min(sin_tope, (simple + sin_tope) // 2)
    if dias < sin_tope:
        formula += (
            f"; pasa del 50 % del total ({texto_dias(simple)} simples más la bonificación: "
            f"{texto_dias(simple + sin_tope)}) y queda en {texto_dias(dias)}"
        )
        norma += " · Circular ANSeS (GP) 62/93"
    return BonificacionVuelo(dias, sin_tope, min(simple, sin_tope), formula, norma)


@dataclass(frozen=True)
class Tramo:
    """El tiempo computado de una clase de servicios y los límites de su régimen."""

    edad: int
    anios: int
    meses: int

    @property
    def proporcion(self) -> Fraction:
        """Qué parte de los años que exige el régimen cubre el tiempo computado."""
        return Fraction(self.meses, self.anios * 12)

    @property
    def equivalentes(self) -> Fraction:
        """Los años computados, llevados a los 30 del régimen general."""
        return self.proporcion * ANIOS_GENERALES


@dataclass(frozen=True)
class Prorrateo:
    equivalentes: Fraction
    """Años equivalentes a los del régimen general, comunes incluidos."""
    considerados: tuple[Fraction, ...]
    """Años de cada tramo que entran en la edad, sin lo que pasa del mínimo (en su orden)."""
    comunes_considerados: Fraction
    edad_meses: int
    """Edad exigida, en meses enteros."""

    @property
    def excedente(self) -> Fraction:
        return max(Fraction(0), self.equivalentes - ANIOS_GENERALES)


def prorratear(tramos: Sequence[Tramo], meses_comunes: int, edad_general: int) -> Prorrateo:
    """La edad y los servicios con varias actividades diferenciales y servicios comunes."""
    comun = Tramo(edad_general, ANIOS_GENERALES, meses_comunes)
    todos = [comun, *tramos]
    total = sum((t.proporcion for t in todos), Fraction(0))
    sobra = max(Fraction(0), total - 1)
    quedan = [t.proporcion for t in todos]
    # El común va primero en la lista: con la misma antigüedad y la misma edad, se descuenta antes.
    for i in sorted(range(len(todos)), key=lambda i: (-todos[i].anios, -todos[i].edad, i)):
        quita = min(sobra, quedan[i])
        quedan[i] -= quita
        sobra -= quita
    # Lo que falta para los 30 años se toma con la edad general, como en una sola actividad.
    edad = edad_general - sum(
        ((edad_general - t.edad) * p for t, p in zip(tramos, quedan[1:], strict=True)), Fraction(0)
    )
    return Prorrateo(
        equivalentes=total * ANIOS_GENERALES,
        considerados=tuple(p * t.anios for t, p in zip(tramos, quedan[1:], strict=True)),
        comunes_considerados=quedan[0] * ANIOS_GENERALES,
        edad_meses=int(edad * 12),
    )
