"""Bono extraordinario previsional y suplemento del 82 % del SMVM (art. 125 bis de la Ley 24.241).

- Suplemento: quien cobra la PBU y acredita 30 años o más de servicios con aportes efectivos recibe
  lo que le falte para llegar al 82 % del SMVM del mes. Los servicios por moratoria no son aportes
  efectivos (el art. 125 bis excluye las Leyes 24.476, 25.994 art. 6 y 26.970).
- Bono: cada tramo da máx(0; mín(B; U + B − H)), con H el haber más el suplemento, y el bono es el
  mayor de los tramos (casi siempre uno, con U el haber mínimo). No integra el haber ni se computa
  para ningún otro concepto.
"""

from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal

from motor import formato
from motor.servicios import sumar_periodos, unir_periodos
from motor.tipos import Servicio, texto_monto
from tablas.garantias import BonoMes, SmvmMes

MESES_EFECTIVOS = 360
PORCENTAJE_SMVM = Decimal("0.82")
NORMA_125_BIS = "Ley 24.241 art. 125 bis"
FUENTE_URL_125_BIS = "https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/639/texact.htm"


@dataclass(frozen=True)
class SuplementoSmvm:
    aplica: bool
    meses_aportes_efectivos: int
    smvm: Decimal
    piso: Decimal
    monto: Decimal
    formula: str
    norma: str

    def a_contrato(self) -> dict:
        """Esquema SuplementoSmvm del contrato."""
        return {
            "aplica": self.aplica,
            "meses_aportes_efectivos": self.meses_aportes_efectivos,
            "smvm": texto_monto(self.smvm),
            "piso": texto_monto(self.piso),
            "monto": texto_monto(self.monto),
            "formula": self.formula,
            "norma": self.norma,
            "fuente_url": FUENTE_URL_125_BIS,
        }


@dataclass(frozen=True)
class BonoPrevisional:
    monto: Decimal
    maximo: Decimal
    formula: str
    norma: str
    fuente_url: str

    def a_contrato(self) -> dict:
        """Esquema BonoPrevisional del contrato."""
        return {
            "monto": texto_monto(self.monto),
            "maximo": texto_monto(self.maximo),
            "formula": self.formula,
            "norma": self.norma,
            "fuente_url": self.fuente_url,
        }


def meses_aportes_efectivos(servicios: Iterable[Servicio]) -> int:
    """Meses con aportes sin los servicios por moratoria; cada día cuenta una vez."""
    periodos = unir_periodos(
        [(s.desde, s.hasta) for s in servicios if s.con_aportes and not s.moratoria]
    )
    total = sumar_periodos(periodos)
    return total.anios * 12 + total.meses


def piso_smvm(smvm: Decimal) -> Decimal:
    """82 % del SMVM, redondeado al centavo."""
    return formato.redondear(smvm * PORCENTAJE_SMVM)


def monto_suplemento(haber: Decimal, smvm: Decimal) -> Decimal:
    """Lo que falta para llegar al 82 % del SMVM, para quien cumple el art. 125 bis."""
    return max(Decimal(0), piso_smvm(smvm) - haber)


def suplemento_smvm(haber: Decimal, meses: int, smvm: SmvmMes) -> SuplementoSmvm:
    aplica = meses >= MESES_EFECTIVOS
    monto = monto_suplemento(haber, smvm.monto) if aplica else Decimal(0)
    if aplica:
        formula = (
            f"máx(0; 82 % × {formato.pesos(smvm.monto)} − {formato.pesos(haber)}) = "
            f"{formato.pesos(monto)}"
        )
    else:
        formula = f"{meses} meses con aportes efectivos; el art. 125 bis exige {MESES_EFECTIVOS}"
    return SuplementoSmvm(
        aplica=aplica,
        meses_aportes_efectivos=meses,
        smvm=smvm.monto,
        piso=piso_smvm(smvm.monto),
        monto=monto,
        formula=formula,
        norma=f"{NORMA_125_BIS} · {smvm.norma}",
    )


def monto_por_tramos(haber: Decimal, tramos: list[tuple[Decimal, Decimal]]) -> Decimal:
    """El mayor de máx(0; mín(B; U + B − H)) entre los tramos (monto B, umbral U)."""
    return max(Decimal(0), *(min(monto, umbral + monto - haber) for monto, umbral in tramos))


def monto_bono(haber: Decimal, haber_minimo: Decimal, maximo: Decimal) -> Decimal:
    """Un solo tramo: máx(0; mín(B; H_min + B − H)), con H el haber previsional total del mes."""
    return monto_por_tramos(haber, [(maximo, haber_minimo)])


def bono_previsional(haber: Decimal, haber_minimo: Decimal, bono: BonoMes) -> BonoPrevisional:
    """Bono del mes para `haber` (con el suplemento incluido)."""
    tramos = bono.tramos(haber_minimo)
    monto = monto_por_tramos(haber, tramos)
    terminos = "; ".join(
        f"mín({formato.pesos(b)}; {formato.pesos(u)} + {formato.pesos(b)} − {formato.pesos(haber)})"
        for b, u in tramos
    )
    formula = f"máx(0; {terminos}) = {formato.pesos(monto)}"
    return BonoPrevisional(monto, bono.maximo, formula, bono.norma, bono.fuente_url)
