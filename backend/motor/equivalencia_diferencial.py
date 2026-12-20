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
    DIAS_POR_ANIO,
    FECHA_CORTE_PC,
    NOMBRE_CLASE,
    Duracion,
    Periodo,
    TiempoDelTramo,
    anios_por_dias,
    computan_para_el_haber,
    duracion,
    duraciones_por_tramo,
    tiempo_por_tramo,
    unir_periodos,
)
from motor.tipos import CENTAVO, Paso, Servicio, TipoServicio

Lectura = Literal["equivalencia_diferencial", "equivalencia_diferencial_excedente"]
LECTURAS: tuple[Lectura, ...] = get_args(Lectura)

NORMA_EQUIVALENCIA = "Ley 24.241 art. 156 · Ley 18.037 art. 32 · Decreto 8525/68 art. 16 inc. c)"
PASO_ANIOS = "Años equivalentes para la PC y la PAP"


@dataclass(frozen=True)
class AniosEquivalentes:
    """El tiempo de cada tramo con la equivalencia, antes del tope de la PC."""

    lectura: Lectura
    anios_regimen: int
    pc: TiempoDelTramo
    pap: TiempoDelTramo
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
    tiempos: dict[str, TiempoDelTramo] = {}
    totales = tiempo_por_tramo(tuple(computables))
    partes: list[str] = []
    for tramo, nombre in (
        ("pc", f"antes del {formato.fecha(FECHA_CORTE_PC)} (PC)"),
        ("pap", f"desde el {formato.fecha(FECHA_CORTE_PC)} (PAP)"),
    ):
        dias: dict[TipoServicio, int | Fraction] = {}
        de_mas: int | Fraction = 0
        cuentas: list[str] = []
        clases = [tipo for tipo in NOMBRE_CLASE if tipo in reales[tramo]]
        for tipo in clases:
            real = reales[tramo][tipo]
            clave = (tramo, tipo)
            sobre = contados.get(clave, 0)
            extra = Fraction(sobre * (ANIOS_GENERALES - anios_regimen), anios_regimen)
            dias[tipo] = real.total_dias + extra
            de_mas += extra
            cuentas.append(
                _cuenta(real, en_regimen.get(clave, 0), sobre, dias[tipo], anios_regimen)
            )
        # Un día simultáneo está en las dos clases y una sola vez en el total, y los años de más se
        # suman a los dos: lo que se equipara es ese tiempo de servicios.
        tiempos[tramo] = TiempoDelTramo(dias, totales[tramo].total + de_mas)
        if len(cuentas) == 1:
            partes.append(f"{nombre}: {_con_computo(cuentas[0], tiempos[tramo].total)}")
        elif cuentas:
            por_clase = "; ".join(
                f"{NOMBRE_CLASE[tipo]}, {cuenta}"
                for tipo, cuenta in zip(clases, cuentas, strict=True)
            )
            total = tiempos[tramo].total
            partes.append(
                f"{nombre}: {por_clase}; en total, con cada mes una vez, "
                + _con_computo(f"{texto_anios(total)} años", total)
            )
    return AniosEquivalentes(
        lectura=lectura,
        anios_regimen=anios_regimen,
        pc=tiempos["pc"],
        pap=tiempos["pap"],
        dias_en_regimen=_dias_hasta(linea, date.max),
        dias_excedentes=max(0, _dias_hasta(linea, date.max) - umbral),
        formula="; ".join(partes),
    )


def _cuenta(
    real: Duracion, en_regimen: int, sobre: int, equivalente: Fraction, anios_regimen: int
) -> str:
    """«12 años comunes + 15 años en el régimen × 30 / 25 = 30 años», sin redondear."""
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
    anios = f"{texto_anios(equivalente)} años"
    return f"{cuenta} = {anios}" if sobre else anios


def _con_computo(cuenta: str, dias: int | Fraction) -> str:
    """«… = 29,4, que computan 29 años»: los años que cuentan, si el tiempo no da justo."""
    computan = anios_por_dias(dias)
    if dias == computan * DIAS_POR_ANIO:
        return cuenta
    return f"{cuenta.removesuffix(' años')}, que computan {computan} años"


def paso_anios(equivalentes: AniosEquivalentes, total_pc: int, total_pap: int) -> Paso:
    """El paso de los años, con el tope de 35 de la PC ya aplicado."""
    sin_tope = equivalentes.pc.anios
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
