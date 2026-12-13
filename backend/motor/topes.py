"""Haber mínimo y máximo de las prestaciones del SIPA.

El haber mínimo garantizado (Ley 24.241 art. 125) y el haber máximo (Ley 24.463 art. 9 inc. 3) del
período de alta acotan la jubilación, el retiro por invalidez y la pensión por fallecimiento (#83,
pedido #159). En la pensión se aplican a la pensión del grupo, antes del reparto entre los
copartícipes.
"""

from dataclasses import dataclass
from decimal import Decimal

from motor import formato
from motor.tipos import Paso, TopeAplicado
from tablas import MontosMensuales
from tablas.montos_historicos import MontosHistoricos, insumo_de_montos

FUENTE_BO = "Boletín Oficial"
NORMA_TOPES = "Ley 24.241 art. 125 · Ley 24.463 art. 9 inc. 3"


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
            insumos=(
                insumo_de_montos(montos, "haber_minimo"),
                insumo_de_montos(montos, "haber_maximo"),
            ),
        ),
    )
