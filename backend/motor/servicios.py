"""Cómputo de años de servicio: edad, años con aportes y su división entre PC y PAP."""

from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta

from motor.tipos import ErrorDeSolicitud, Servicio, TipoServicio

FECHA_CORTE_PC = date(1994, 7, 15)
"""Inicio del Libro I de la Ley 24.241 (SIJP). Los servicios anteriores computan para la PC
(art. 23 inc. b) y los posteriores para la PAP (art. 30). Criterio a validar en H-02 (#15):
la revisión de antigravity cita el anexo III de la Res. SSS 3/2021 con corte al 01/07/1994."""


@dataclass(frozen=True)
class Duracion:
    """Años, meses y días de servicio, con meses de 30 días como en el cómputo previsional."""

    anios: int = 0
    meses: int = 0
    dias: int = 0

    def __add__(self, otra: "Duracion") -> "Duracion":
        dias = self.dias + otra.dias
        meses = self.meses + otra.meses + dias // 30
        anios = self.anios + otra.anios + meses // 12
        return Duracion(anios, meses % 12, dias % 30)

    @property
    def anios_computables(self) -> int:
        """Cada año o fracción mayor de seis meses cuenta como un año (Ley 24.241 art. 24)."""
        fraccion_mayor_de_seis_meses = self.meses > 6 or (self.meses == 6 and self.dias > 0)
        return self.anios + (1 if fraccion_mayor_de_seis_meses else 0)


def duracion(desde: date, hasta: date) -> Duracion:
    """Duración entre dos fechas, ambas incluidas."""
    if hasta < desde:
        raise ErrorDeSolicitud(f"El servicio termina ({hasta}) antes de empezar ({desde}).")
    fin = hasta + timedelta(days=1)
    anios = fin.year - desde.year
    meses = fin.month - desde.month
    dias = fin.day - desde.day
    if dias < 0:
        meses -= 1
        dias += 30
    if meses < 0:
        anios -= 1
        meses += 12
    return Duracion(anios, meses, dias)


def edad_cumplida(nacimiento: date, al: date) -> int:
    anios = al.year - nacimiento.year
    if (al.month, al.day) < (nacimiento.month, nacimiento.day):
        anios -= 1
    return anios


@dataclass(frozen=True)
class Computo:
    """Años computables por tramo (PC antes del corte, PAP desde el corte) y tipo de servicio."""

    pc: dict[TipoServicio, int]
    pap: dict[TipoServicio, int]
    anios_con_aportes: int
    """Años completos con aportes, para el requisito de servicios."""

    @property
    def total(self) -> int:
        return sum(self.pc.values()) + sum(self.pap.values())


def computar(servicios: tuple[Servicio, ...], corte: date = FECHA_CORTE_PC) -> Computo:
    tramos: dict[str, dict[TipoServicio, Duracion]] = {
        "pc": defaultdict(Duracion),
        "pap": defaultdict(Duracion),
    }
    total = Duracion()
    for servicio in servicios:
        if not servicio.con_aportes:
            continue
        total = total + duracion(servicio.desde, servicio.hasta)
        if servicio.desde < corte:
            fin_pc = min(servicio.hasta, corte - timedelta(days=1))
            tramos["pc"][servicio.tipo] += duracion(servicio.desde, fin_pc)
        if servicio.hasta >= corte:
            inicio_pap = max(servicio.desde, corte)
            tramos["pap"][servicio.tipo] += duracion(inicio_pap, servicio.hasta)
    return Computo(
        pc={t: d.anios_computables for t, d in tramos["pc"].items()},
        pap={t: d.anios_computables for t, d in tramos["pap"].items()},
        anios_con_aportes=total.anios,
    )


def servicios_en_los_ultimos_anios(servicios: tuple[Servicio, ...], cese: date, anios: int) -> int:
    """Años completos con aportes en los `anios` previos al cese (edad avanzada, art. 34 bis)."""
    inicio = date(cese.year - anios, cese.month, min(cese.day, 28)) + timedelta(days=1)
    total = Duracion()
    for servicio in servicios:
        if not servicio.con_aportes or servicio.hasta < inicio or servicio.desde > cese:
            continue
        total = total + duracion(max(servicio.desde, inicio), min(servicio.hasta, cese))
    return total.anios
