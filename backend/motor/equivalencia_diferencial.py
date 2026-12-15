"""Años equivalentes del servicio diferencial para la PC y la PAP: un reclamo, no lo que paga ANSES.

Un régimen de tareas penosas da la jubilación con menos años (N_dif, por ejemplo 25), pero ANSES
cuenta cada uno como uno solo en la PC y la PAP: quien trabajó 25 años en tareas penosas cobra menos
que quien trabajó 30 en comunes. Varias salas de la Cámara Federal de la Seguridad Social ordenaron
computar cada año diferencial como 30 / N_dif años comunes (1,2 con 25), porque el art. 156 de la
Ley 24.241 deja vigentes, en lo no previsto, la Ley 18.037 (art. 32) y su Decreto 8525/68 (art. 16
inc. c). Hay dos lecturas (`Lectura`):

- `equivalencia_diferencial`: todos los años diferenciales. Es la de «López» (Sala I, 16/05/2022) y
  «Nieva» (Sala II, 29/11/2019).
- `equivalencia_diferencial_excedente`: solo los años que pasan de N_dif. La pidió la parte en
  «Cucurullo» (Cám. Fed. Paraná, 30/07/2020; la copia leída no llega a la cuenta) y la votó la
  disidencia en «Von Diezelski». No se encontró un fallo que la aplique por mayoría.

En contra: en «Von Diezelski» (Sala I, 28/04/2011) la mayoría rechazó la equivalencia, porque el
actor no necesitó servicios comunes para jubilarse. El detalle está en
`docs/regimenes-especiales.md`, sección 5.5.

Solo con tareas penosas: los fallos son de actividades de la Ley 18.037 y sus decretos. Los años
equivalentes se suman a los de ANSES en cada tramo (antes y desde el 01/07/1994) y después se
cuentan igual: una fracción mayor de seis meses es un año (Ley 24.241 art. 24) y la PC llega a 35.
"""

from dataclasses import dataclass
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from fractions import Fraction
from typing import Literal, get_args

from motor import criterios, formato
from motor.regimenes_diferenciales import ANIOS_GENERALES
from motor.servicios import (
    FECHA_CORTE_PC,
    Duracion,
    Periodo,
    anios_por_dias,
    computan_para_el_haber,
    duracion,
    duraciones_por_tramo,
    unir_periodos,
)
from motor.tipos import CENTAVO, Paso, Servicio, TipoServicio

Lectura = Literal["equivalencia_diferencial", "equivalencia_diferencial_excedente"]
LECTURAS: tuple[Lectura, ...] = get_args(Lectura)

DIAS_POR_ANIO = 360
"""Años de doce meses de 30 días, como `Duracion`."""

NORMA_EQUIVALENCIA = "Ley 24.241 art. 156 · Ley 18.037 art. 32 · Decreto 8525/68 art. 16 inc. c)"
PASO_ANIOS = "Años equivalentes para la PC y la PAP"


@dataclass(frozen=True)
class AniosEquivalentes:
    """Los años de cada tramo y tipo de servicio con la equivalencia, antes del tope de la PC."""

    lectura: Lectura
    anios_regimen: int
    pc: dict[TipoServicio, int]
    pap: dict[TipoServicio, int]
    dias_en_regimen: int
    dias_excedentes: int
    formula: str

    @property
    def factor(self) -> str:
        """30 / N_dif, con dos decimales y coma: "1,20"."""
        valor = Decimal(ANIOS_GENERALES) / self.anios_regimen
        return str(valor.quantize(CENTAVO, ROUND_HALF_UP)).replace(".", ",")

    @property
    def alcanza_solo(self) -> bool:
        """Los servicios diferenciales llegan solos a los años del régimen («Von Diezelski»)."""
        return self.dias_en_regimen >= self.anios_regimen * DIAS_POR_ANIO


def texto_anios(dias: int | Fraction) -> str:
    """Años de unos días, con hasta dos decimales y coma: "15", "15,5", "28,77"."""
    exacto = Fraction(dias) / DIAS_POR_ANIO
    valor = Decimal(exacto.numerator) / Decimal(exacto.denominator)
    return formato.decimal_coma(valor.quantize(CENTAVO, ROUND_HALF_UP).normalize())


def _dias(desde: date, hasta: date) -> int:
    return duracion(desde, hasta).total_dias if desde <= hasta else 0


def _dias_hasta(periodos: list[Periodo], fecha: date) -> int:
    """Días de los períodos hasta una fecha, incluida."""
    return sum(_dias(desde, min(hasta, fecha)) for desde, hasta in periodos)


def _por_tramo(desde: date, hasta: date) -> list[tuple[str, date, date]]:
    """El período partido en el corte entre la PC y la PAP."""
    antes = ("pc", desde, min(hasta, FECHA_CORTE_PC - timedelta(days=1)))
    despues = ("pap", max(desde, FECHA_CORTE_PC), hasta)
    return [(tramo, a, b) for tramo, a, b in (antes, despues) if a <= b]


def anios_equivalentes(
    servicios: tuple[Servicio, ...], anios_regimen: int, lectura: Lectura
) -> AniosEquivalentes | None:
    """Los años con la equivalencia, o None si la lectura no suma ninguno.

    Los años por encima de N_dif son los últimos trabajados en el régimen: lo exige el reparto entre
    la PC y la PAP, que ningún fallo leído resuelve (criterio).
    """
    if anios_regimen >= ANIOS_GENERALES:
        return None
    computables = [s for s in servicios if computan_para_el_haber(s)]
    del_regimen = [s for s in computables if s.regimen_diferencial]
    linea = unir_periodos([(s.desde, s.hasta) for s in del_regimen])
    umbral = anios_regimen * DIAS_POR_ANIO
    en_regimen: dict[tuple[str, TipoServicio], int] = {}
    contados: dict[tuple[str, TipoServicio], int] = {}
    for tipo in sorted({s.tipo for s in del_regimen}):
        periodos = unir_periodos([(s.desde, s.hasta) for s in del_regimen if s.tipo == tipo])
        for periodo in periodos:
            for tramo, desde, hasta in _por_tramo(*periodo):
                clave = (tramo, tipo)
                dias = _dias(desde, hasta)
                if lectura == "equivalencia_diferencial_excedente":
                    previos = _dias_hasta(linea, desde - timedelta(days=1))
                    sobre = max(0, previos + dias - umbral) - max(0, previos - umbral)
                else:
                    sobre = dias
                en_regimen[clave] = en_regimen.get(clave, 0) + dias
                contados[clave] = contados.get(clave, 0) + sobre
    if not any(contados.values()):
        return None

    reales = duraciones_por_tramo(tuple(computables))
    anios: dict[str, dict[TipoServicio, int]] = {"pc": {}, "pap": {}}
    partes: list[str] = []
    for tramo, nombre in (
        ("pc", f"antes del {formato.fecha(FECHA_CORTE_PC)} (PC)"),
        ("pap", f"desde el {formato.fecha(FECHA_CORTE_PC)} (PAP)"),
    ):
        for tipo, real in sorted(reales[tramo].items()):
            clave = (tramo, tipo)
            sobre = contados.get(clave, 0)
            equivalente = real.total_dias + Fraction(
                sobre * (ANIOS_GENERALES - anios_regimen), anios_regimen
            )
            anios[tramo][tipo] = anios_por_dias(equivalente)
            partes.append(
                f"{nombre}: "
                + _cuenta(real, en_regimen.get(clave, 0), sobre, equivalente, anios_regimen)
            )
    return AniosEquivalentes(
        lectura=lectura,
        anios_regimen=anios_regimen,
        pc=anios["pc"],
        pap=anios["pap"],
        dias_en_regimen=_dias_hasta(linea, date.max),
        dias_excedentes=max(0, _dias_hasta(linea, date.max) - umbral),
        formula="; ".join(partes),
    )


def _cuenta(
    real: Duracion, en_regimen: int, sobre: int, equivalente: Fraction, anios_regimen: int
) -> str:
    """«12 años comunes + 15 años en el régimen × 30 / 25 = 30 años»."""
    sin_factor = real.total_dias - sobre
    terminos = []
    if en_regimen == sobre:
        if sin_factor > 0:
            terminos.append(f"{texto_anios(sin_factor)} años comunes")
        nombre = "años en el régimen"
    else:
        terminos.append(f"{texto_anios(sin_factor)} años")
        nombre = "años de más"
    if sobre:
        terminos.append(f"{texto_anios(sobre)} {nombre} × {ANIOS_GENERALES} / {anios_regimen}")
    cuenta = " + ".join(terminos)
    computan = anios_por_dias(equivalente)
    if equivalente == computan * DIAS_POR_ANIO:
        return f"{cuenta} = {computan} años" if sobre else f"{computan} años"
    return f"{cuenta} = {texto_anios(equivalente)}, que computan {computan} años"


def paso_anios(equivalentes: AniosEquivalentes, total_pc: int, total_pap: int) -> Paso:
    """El paso de los años, con el tope de 35 de la PC ya aplicado."""
    sin_tope = sum(equivalentes.pc.values())
    formula = equivalentes.formula[0].upper() + equivalentes.formula[1:]
    if sin_tope > total_pc:
        formula += f"; la PC toma {total_pc}"
    return Paso(
        PASO_ANIOS,
        str(total_pc + total_pap),
        "anios",
        formula,
        f"{NORMA_EQUIVALENCIA} (criterio judicial)",
    )


def aplicar_criterio() -> None:
    criterios.aplicar(criterios.EQUIVALENCIA_DIFERENCIAL_PC_PAP)
