"""Actualización de remuneraciones y promedios (Ley 24.241 art. 24, Res. SSS 3/2021)."""

from collections import defaultdict
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Protocol

from motor.tipos import CriterioActualizacion, ErrorDeSolicitud, Remuneracion
from tablas import SinDatos, TablaMontos
from tablas.periodos import sumar_meses
from tablas.remuneraciones import (
    ANEXO_INDICE,
    DISPOSICION_INDICE,
    FUENTE_URL_INDICE,
    IndiceRemuneraciones,
    TablaBasesImponibles,
    periodo_de_cese,
)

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


FALTAN_TABLAS = (
    "Esta fuente no tiene cargados los coeficientes de actualización de remuneraciones "
    "(disposiciones de la SSSS) ni las bases imponibles históricas."
)


class SinCoeficientesCargados:
    """Fuente vacía: obliga al modo simulación (sirve para tests y para el motor sin tablas)."""

    def coeficiente(self, periodo, fecha_cese, criterio):
        raise DatosFaltantes(f"{FALTAN_TABLAS} {GUIA_SIMULACION}")

    def base_imponible_maxima(self, periodo):
        raise DatosFaltantes(f"{FALTAN_TABLAS} {GUIA_SIMULACION}")


CESES_DESDE = date(2021, 2, 28)
"""Primer cese con el índice combinado de la Ley 27.609 (Res. SSS 3/2021)."""
FIN_ISBIC = "2009-02"
"""Último mes que el criterio judicial actualiza con el ISBIC (Elliff, Blanco)."""
INICIO_MONTOS_MENSUALES = "2024-07"


class FuenteOficial:
    """Índice combinado de la SSSS y bases imponibles de las resoluciones de ANSES.

    El coeficiente de cada mes es el índice del mes que sigue al cese dividido por el índice del
    mes devengado (Res. SSS 3/2021). La serie de la Disposición SSSS 10/2026 repite sin cambios
    los valores anteriores, así que sirve para todos los ceses desde el 28/02/2021.
    """

    def __init__(
        self,
        indice: IndiceRemuneraciones,
        bases: TablaBasesImponibles,
        montos: TablaMontos,
    ):
        self.indice = indice
        self.bases = bases
        self.montos = montos
        self.fuente = f"{DISPOSICION_INDICE}, anexo {ANEXO_INDICE}"
        self.fuente_url = FUENTE_URL_INDICE

    def _indice_del_cese(self, fecha_cese: date) -> tuple[str, Decimal]:
        if fecha_cese < CESES_DESDE:
            raise DatosFaltantes(
                f"Para ceses anteriores al {formato_fecha(CESES_DESDE)} faltan los índices de "
                "las leyes 26.417 y 27.426. " + GUIA_SIMULACION
            )
        periodo = periodo_de_cese(fecha_cese)
        try:
            return periodo, self.indice.valor(periodo)
        except SinDatos:
            raise DatosFaltantes(
                f"El índice cargado ({DISPOSICION_INDICE}) cubre ceses hasta el "
                f"{_ultimo_cese(self.indice.ultimo_periodo)}; para un cese posterior hace falta "
                "la disposición siguiente. " + GUIA_SIMULACION
            ) from None

    def coeficiente(
        self, periodo: str, fecha_cese: date, criterio: CriterioActualizacion
    ) -> Decimal:
        if criterio == "judicial_isbic" and periodo <= FIN_ISBIC:
            raise DatosFaltantes(
                f"El criterio judicial actualiza con el ISBIC las remuneraciones hasta {FIN_ISBIC} "
                f"y {periodo} cae en ese tramo, pero el ISBIC todavía no está cargado."
            )
        _, indice_cese = self._indice_del_cese(fecha_cese)
        try:
            return indice_cese / self.indice.valor(periodo)
        except SinDatos as falta:
            raise DatosFaltantes(str(falta)) from None

    def base_imponible_maxima(self, periodo: str) -> Decimal:
        try:
            if periodo >= INICIO_MONTOS_MENSUALES:
                return self.montos.de(periodo).base_imponible_maxima
            return self.bases.vigente(periodo).maxima
        except SinDatos as falta:
            raise DatosFaltantes(str(falta)) from None

    def descripcion_coeficientes(self, fecha_cese: date, criterio: CriterioActualizacion) -> str:
        periodo, indice = self._indice_del_cese(fecha_cese)
        texto = (
            f"coeficiente = índice de {periodo} ({format(indice, 'f').replace('.', ',')}) / "
            "índice del mes devengado"
        )
        if criterio == "judicial_isbic":
            texto += f"; el ISBIC judicial solo cambia los meses hasta {FIN_ISBIC}"
        return texto


def formato_fecha(valor: date) -> str:
    return valor.strftime("%d/%m/%Y")


def _ultimo_cese(ultimo_periodo: str) -> str:
    """Último día de cese cubierto: el anterior al primer día del mes siguiente al índice."""
    anio, mes = int(ultimo_periodo[:4]), int(ultimo_periodo[5:])
    primero_siguiente = date(anio + mes // 12, mes % 12 + 1, 1)
    return formato_fecha(date.fromordinal(primero_siguiente.toordinal() - 2))


@dataclass(frozen=True)
class Promedio:
    valor: Decimal
    meses: int
    desde: str
    hasta: str
    meses_con_tope: int = 0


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
    con_tope = 0
    por_periodo = _sumar_por_periodo(en_periodo)
    for periodo, monto in por_periodo.items():
        if periodo >= INICIO_TOPE_REMUNERACIONES:
            maxima = fuente.base_imponible_maxima(periodo)
            if monto > maxima:
                monto, con_tope = maxima, con_tope + 1
        suma += monto * fuente.coeficiente(periodo, fecha_cese, criterio)
    return Promedio(suma / len(por_periodo), len(por_periodo), desde, hasta, con_tope)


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
