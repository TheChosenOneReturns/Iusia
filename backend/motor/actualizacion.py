"""Actualización de remuneraciones y promedios (Ley 24.241 art. 24, Res. SSS 3/2021)."""

from collections import defaultdict
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Protocol

from motor.tipos import CriterioActualizacion, ErrorDeSolicitud, Remuneracion
from tablas.periodos import sumar_meses

MESES_PROMEDIO_DEPENDENCIA = 120
INICIO_TOPE_REMUNERACIONES = "1994-02"
"""Las remuneraciones anteriores al 01/02/1994 no tienen tope (Res. SSS 3/2021, ap. 4 y 5)."""

GUIA_SIMULACION = "Usá promedio_actualizado (modo simulación)."


class DatosFaltantes(LookupError):
    """Faltan tablas oficiales para completar el cálculo."""


class FuenteDeActualizacion(Protocol):
    def coeficiente(
        self, periodo: str, fecha_cese: date, criterio: CriterioActualizacion
    ) -> Decimal:
        """Índice del mes de adquisición del derecho dividido por el índice del mes devengado
        (Res. SSS 3/2021, ap. 3)."""

    def base_imponible_maxima(self, periodo: str) -> Decimal:
        """Tope de la remuneración sujeta a aportes en el mes devengado (Ley 24.241 art. 9)."""


class SinCoeficientesCargados:
    """Fuente por defecto mientras no estén cargadas las disposiciones de la SSSS."""

    def coeficiente(self, periodo, fecha_cese, criterio):
        raise DatosFaltantes(
            "Todavía no están cargados los coeficientes de actualización de remuneraciones "
            f"(disposiciones de la SSSS). {GUIA_SIMULACION}"
        )

    def base_imponible_maxima(self, periodo):
        raise DatosFaltantes(
            f"No hay base imponible máxima cargada para {periodo}. {GUIA_SIMULACION}"
        )


@dataclass(frozen=True)
class Promedio:
    valor: Decimal
    meses: int
    desde: str
    hasta: str


def _sumar_por_periodo(remuneraciones: list[Remuneracion]) -> dict[str, Decimal]:
    # Servicios simultáneos: se suman las remuneraciones del mismo mes antes de aplicar el tope.
    por_periodo: dict[str, Decimal] = defaultdict(Decimal)
    for remuneracion in remuneraciones:
        por_periodo[remuneracion.periodo] += remuneracion.monto
    return dict(sorted(por_periodo.items()))


def promedio_dependencia(
    remuneraciones: tuple[Remuneracion, ...],
    fecha_cese: date,
    fuente: FuenteDeActualizacion,
    criterio: CriterioActualizacion,
) -> Promedio:
    """Promedio de las remuneraciones de los 120 meses previos al cese, con tope mensual y
    actualizadas al cese. Los meses sin remuneración no se computan."""
    hasta = fecha_cese.strftime("%Y-%m")
    desde = sumar_meses(hasta, -(MESES_PROMEDIO_DEPENDENCIA - 1))
    en_periodo = [
        r for r in remuneraciones if r.tipo == "dependencia" and desde <= r.periodo <= hasta
    ]
    if not en_periodo:
        raise ErrorDeSolicitud(
            f"No hay remuneraciones en relación de dependencia entre {desde} y {hasta}."
        )
    suma = Decimal(0)
    por_periodo = _sumar_por_periodo(en_periodo)
    for periodo, monto in por_periodo.items():
        if periodo >= INICIO_TOPE_REMUNERACIONES:
            monto = min(monto, fuente.base_imponible_maxima(periodo))
        suma += monto * fuente.coeficiente(periodo, fecha_cese, criterio)
    return Promedio(suma / len(por_periodo), len(por_periodo), desde, hasta)


def promedio_autonomo(remuneraciones: tuple[Remuneracion, ...]) -> Promedio:
    """Promedio de las rentas de referencia de toda la vida aportada como autónomo, a valores
    vigentes al cese (Ley 24.241 art. 24 inc. b, Res. SSS 3/2021 ap. 6, CSJN Makler)."""
    por_periodo = _sumar_por_periodo([r for r in remuneraciones if r.tipo == "autonomo"])
    if not por_periodo:
        raise ErrorDeSolicitud("Hay servicios autónomos pero ninguna renta de referencia.")
    periodos = list(por_periodo)
    return Promedio(
        sum(por_periodo.values()) / len(por_periodo), len(por_periodo), periodos[0], periodos[-1]
    )
