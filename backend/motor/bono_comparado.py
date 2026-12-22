"""El bono previsional en las dos partes del comparativo de escenarios (T-222, B48).

En cada mes que se reclama, el bono que corresponde con lo que pagó ANSES y el que correspondería
con el haber del escenario. El bono es, como mucho, lo que falta para llegar al límite del decreto:
si el haber sube, baja. Por eso se informa el de las dos partes y no uno solo.

Se informa y no se suma: el bono no integra el haber ni se computa para ningún otro concepto (cada
decreto), así que no entra en la diferencia del mes ni en el retroactivo.
"""

from collections.abc import Callable, Mapping
from dataclasses import dataclass
from decimal import Decimal

from motor.garantias import BonoPrevisional, Garantias
from motor.tipos import ResultadoHaberInicial, SolicitudHaberInicial, texto_monto

GarantiasDelMes = Callable[[Decimal, str, bool], Garantias]
"""(haber, período, si tiene derecho al suplemento del art. 125 bis) → suplemento y bono del mes."""

AVISO_OTRAS_PRESTACIONES = (
    "No se compara el bono: el caso informa otras prestaciones y el decreto mira la suma de todas "
    "(arts. 3 y 4). Acá falta su importe de cada mes."
)
AVISO_EN_PROPORCION = (
    "No se compara el bono: el haber es la parte de ANSES, en proporción con otra caja, y ninguna "
    "norma leída dice cómo va el bono en ese caso."
)


def motivo_sin_bono(s: SolicitudHaberInicial, resultado: ResultadoHaberInicial) -> str | None:
    """Por qué no se puede comparar el bono de este caso; None si se puede."""
    if s.otras_prestaciones:
        return AVISO_OTRAS_PRESTACIONES
    if resultado.reciprocidad is not None and resultado.reciprocidad.prorrata is not None:
        return AVISO_EN_PROPORCION
    return None


def aviso_sin_cargar(ultimo: str) -> str:
    return (
        f"El bono está cargado hasta {ultimo[5:]}/{ultimo[:4]}: los meses siguientes no entran en "
        "la comparación del bono."
    )


@dataclass(frozen=True)
class BonoDeUnaParte:
    """El bono de los meses que se reclaman, con los haberes de una de las dos partes."""

    meses: tuple[tuple[str, BonoPrevisional], ...]
    """Los que tienen decreto, en orden."""
    total_mensual: Decimal | None
    """Haber + suplemento + bono del último mes. None si su decreto no está cargado."""

    @property
    def total(self) -> Decimal:
        return sum((bono.monto for _, bono in self.meses), Decimal(0))

    def a_contrato(self) -> dict:
        """Esquema BonoDelComparativo: el de lo que pagó ANSES, con el decreto de cada mes."""
        datos: dict = {"total": texto_monto(self.total)}
        if self.total_mensual is not None:
            datos["total_mensual"] = texto_monto(self.total_mensual)
        datos["meses"] = [
            {"periodo": p, "limite": texto_monto(b.limite), "bono": b.a_contrato()}
            for p, b in self.meses
        ]
        return datos


def bono_de_una_parte(
    haberes: Mapping[str, Decimal], con_suplemento: bool, garantias: GarantiasDelMes, ultimo: str
) -> BonoDeUnaParte:
    """`haberes`: el haber de cada mes que se reclama. `ultimo`: el último mes con bono cargado."""
    meses = []
    for periodo in sorted(haberes):
        bono = garantias(haberes[periodo], periodo, con_suplemento).bono
        if bono is not None:
            meses.append((periodo, bono))
    final = max(haberes)
    total_mensual = None
    if final <= ultimo:
        total_mensual = garantias(haberes[final], final, con_suplemento).total(haberes[final])
    return BonoDeUnaParte(tuple(meses), total_mensual)


@dataclass(frozen=True)
class BonoDelEscenario:
    propio: BonoDeUnaParte
    cobrado: BonoDeUnaParte

    def a_contrato(self) -> dict:
        """Esquema BonoDelEscenario del contrato."""
        datos: dict = {
            "total": texto_monto(self.propio.total),
            "diferencia": texto_monto(self.propio.total - self.cobrado.total),
        }
        if self.propio.total_mensual is not None and self.cobrado.total_mensual is not None:
            datos["total_mensual"] = texto_monto(self.propio.total_mensual)
            datos["diferencia_total_mensual"] = texto_monto(
                self.propio.total_mensual - self.cobrado.total_mensual
            )
        datos["meses"] = [
            {
                "periodo": periodo,
                "haber_considerado": texto_monto(bono.haber_considerado),
                "monto": texto_monto(bono.monto),
                "diferencia": texto_monto(bono.monto - cobrado.monto),
                "formula": bono.formula,
            }
            for (periodo, bono), (_, cobrado) in zip(
                self.propio.meses, self.cobrado.meses, strict=True
            )
            if bono.monto or cobrado.monto
        ]
        return datos
