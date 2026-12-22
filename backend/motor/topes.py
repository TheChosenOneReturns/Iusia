"""Haber mínimo y máximo de las prestaciones del SIPA.

El haber mínimo garantizado (Ley 24.241 art. 125) y el haber máximo (Ley 24.463 art. 9 inc. 3) del
período de alta acotan la jubilación, el retiro por invalidez y la pensión por fallecimiento (#83,
pedido #159). En la pensión se aplican a la pensión del grupo, antes del reparto entre los
copartícipes.
"""

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from tablas import MontosMensuales
from tablas.montos_historicos import MontosHistoricos

from motor import formato
from motor.tipos import Paso, TopeAplicado, texto_decimal, texto_monto

FUENTE_BO = "Boletín Oficial"
NORMA_TOPES = "Ley 24.241 art. 125 · Ley 24.463 art. 9 inc. 3"
UMBRAL_RAPISARDA = Decimal(15)
"""Porcentaje de quita del haber máximo que se considera confiscatorio."""


@dataclass(frozen=True)
class ConTopes:
    sin_topes: Decimal
    haber: Decimal
    tope: TopeAplicado
    paso: Paso


def cita_haberes(montos: MontosMensuales | MontosHistoricos) -> str:
    """Artículos de la resolución del mes que fijan el haber mínimo y el máximo."""
    norma_res = montos.norma.removeprefix("Res. ANSES ")
    return getattr(montos, "cita_haberes", None) or f"Res. ANSES {norma_res} arts. 1 y 2"


def aplicar_topes(
    sin_topes: Decimal, montos: MontosMensuales | MontosHistoricos, paso: str
) -> ConTopes:
    """mín(máximo; máx(mínimo; haber)), con el paso de trazabilidad que lo cuenta."""
    haber = min(montos.haber_maximo, max(montos.haber_minimo, sin_topes))
    if sin_topes < montos.haber_minimo:
        tope: TopeAplicado = "minimo"
    elif sin_topes > montos.haber_maximo:
        tope = "maximo"
    else:
        tope = "ninguno"
    return ConTopes(
        sin_topes=sin_topes,
        haber=haber,
        tope=tope,
        paso=Paso(
            paso=paso,
            valor=str(haber),
            unidad="pesos",
            formula=(
                f"mín({formato.pesos(montos.haber_maximo)}; "
                f"máx({formato.pesos(montos.haber_minimo)}; {formato.pesos(sin_topes)}))"
            ),
            norma=f"{NORMA_TOPES} · {cita_haberes(montos)}",
            fuente=FUENTE_BO,
            fuente_url=montos.fuente_url,
        ),
    )


@dataclass(frozen=True)
class QuitaDelTope:
    """Lo que el haber máximo le saca al haber de un mes (T-196)."""

    periodo: str
    base: Decimal
    """El haber antes del tope: el denominador."""
    limite: Decimal

    @property
    def perdida(self) -> Decimal:
        return max(Decimal(0), self.base - self.limite)

    @property
    def porcentaje(self) -> Decimal | None:
        """A dos decimales. Sin base no hay sobre qué calcularlo."""
        if self.base <= 0:
            return None
        return (self.perdida / self.base * 100).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    @property
    def llega_al_umbral(self) -> bool:
        return self.porcentaje is not None and self.porcentaje >= UMBRAL_RAPISARDA

    def a_contrato(self) -> dict:
        """Esquema QuitaDelTope de contracts/openapi.yaml."""
        datos = {
            "periodo": self.periodo,
            "base": texto_monto(self.base),
            "limite": texto_monto(self.limite),
            "perdida": texto_monto(self.perdida),
        }
        if self.porcentaje is not None:
            datos["porcentaje"] = texto_decimal(self.porcentaje)
        return datos


@dataclass(frozen=True)
class TopeEnLaLiquidacion:
    """El haber máximo en los meses que se pagan."""

    quitas: tuple[QuitaDelTope, ...]
    """Una por mes que se paga. Vacío si ninguno se paga o si el haber no lleva este tope."""
    aplicado: bool

    @property
    def con_quita(self) -> tuple[QuitaDelTope, ...]:
        return tuple(q for q in self.quitas if q.perdida)

    @property
    def maxima(self) -> QuitaDelTope | None:
        """El mes de mayor quita, por la proporción exacta; a igual quita, el primero."""
        return max(self.con_quita, key=lambda q: q.perdida / q.base, default=None)

    @property
    def quita_maxima(self) -> Decimal:
        return self.maxima.porcentaje if self.maxima is not None else Decimal("0.00")

    @property
    def supera_umbral(self) -> bool:
        return self.quita_maxima >= UMBRAL_RAPISARDA

    def a_contrato(self) -> dict:
        """Esquema TopeEnLaLiquidacion de contracts/openapi.yaml."""
        datos = {
            "quita_maxima": texto_decimal(self.quita_maxima),
            "supera_umbral": self.supera_umbral,
            "aplicado": self.aplicado,
            "meses_con_quita": len(self.con_quita),
            "meses_sobre_umbral": sum(q.llega_al_umbral for q in self.con_quita),
        }
        if self.maxima is not None:
            datos["maxima"] = self.maxima.a_contrato()
        if self.quitas:
            datos["ultima"] = self.quitas[-1].a_contrato()
        return datos
