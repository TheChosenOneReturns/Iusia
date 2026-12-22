"""Bono extraordinario previsional y suplemento del 82 % del SMVM (art. 125 bis de la Ley 24.241).

- Suplemento: lo que le falte al haber para llegar al 82 % del SMVM del mes. Lo reglamenta la
  Res. SSS 25-E/2017 desde el 01/01/2018 (art. 1). Cubre los beneficios otorgados con los
  requisitos de edad y servicios cumplidos sin moratoria, aunque su norma exija menos de 30 años
  (art. 2): regímenes diferenciales, retiro por invalidez con aportes regulares y las pensiones de
  esos beneficios. Se paga por beneficio y queda fuera de la movilidad (anexo, puntos 3 y 4). Los
  años por hijos (Decreto 475/2021) son un cómputo ficto (Res. SSS 17/2021): no son aportes
  efectivos (criterio).
- Bono: cada tramo da máx(0; mín(B; U + B − H)), con H la suma de las prestaciones del titular
  (el haber, el suplemento y las otras prestaciones que cobre), y el bono es el mayor de los tramos
  (casi siempre uno, con U el haber mínimo). No integra el haber ni se computa para ningún otro
  concepto.
"""

from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from motor import criterios, formato
from motor.servicios import sumar_periodos, unir_periodos
from motor.tipos import Servicio, texto_monto
from motor.zona_austral import BonificacionZonaAustral
from tablas.garantias import BonoMes, SmvmMes

PORCENTAJE_SMVM = Decimal("0.82")
INICIO_SUPLEMENTO = "2018-01"
"""Res. SSS 25-E/2017 art. 1: el suplemento rige desde el 01/01/2018."""
NORMA_125_BIS = "Ley 24.241 art. 125 bis · Res. SSS 25-E/2017"
FUENTE_URL_125_BIS = "https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/639/texact.htm"

ViaAcceso = Literal["aportes", "computo_por_hijos", "moratoria", "sin_requisitos"]
MOTIVO_VIA: dict[str, str] = {
    "computo_por_hijos": (
        "Cumple los requisitos sin moratoria solo con los años por hijos: la Res. SSS 17/2021 los "
        "trata como un cómputo ficto, no como aportes efectivos (criterio)"
    ),
    "moratoria": (
        "Cumple los requisitos solo con los meses de moratoria: el art. 125 bis excluye a quien "
        "accedió por moratoria"
    ),
    "sin_requisitos": "No cumple los requisitos de la prestación: sin beneficio no hay suplemento",
}


@dataclass(frozen=True)
class SuplementoSmvm:
    aplica: bool
    smvm: Decimal
    piso: Decimal
    monto: Decimal
    formula: str
    norma: str
    via_acceso: ViaAcceso | None = None
    """Solo en el haber inicial."""
    meses_aportes_efectivos: int | None = None
    """Solo en el haber inicial; informativo."""

    def a_contrato(self) -> dict:
        """Esquema SuplementoSmvm del contrato."""
        datos: dict = {"aplica": self.aplica}
        if self.via_acceso is not None:
            datos["via_acceso"] = self.via_acceso
        if self.meses_aportes_efectivos is not None:
            datos["meses_aportes_efectivos"] = self.meses_aportes_efectivos
        return datos | {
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
    haber_considerado: Decimal
    maximo: Decimal
    formula: str
    norma: str
    fuente_url: str
    limite: Decimal
    """Con este haber o más no hay bono: U + B, el mayor de los tramos."""

    def a_contrato(self) -> dict:
        """Esquema BonoPrevisional del contrato."""
        return {
            "monto": texto_monto(self.monto),
            "haber_considerado": texto_monto(self.haber_considerado),
            "maximo": texto_monto(self.maximo),
            "formula": self.formula,
            "norma": self.norma,
            "fuente_url": self.fuente_url,
        }


def meses_aportes_efectivos(servicios: Iterable[Servicio]) -> int:
    """Meses con aportes sin los servicios por moratoria (incluida la Ley 27.705); cada día cuenta
    una vez. Los servicios como autónomo con aportes cuentan igual que los de dependencia."""
    periodos = unir_periodos(
        [(s.desde, s.hasta) for s in servicios if s.con_aportes and not s.moratoria]
    )
    total = sumar_periodos(periodos)
    return total.anios * 12 + total.meses


def rige_suplemento(periodo: str) -> bool:
    return periodo >= INICIO_SUPLEMENTO


def piso_smvm(smvm: Decimal) -> Decimal:
    """82 % del SMVM, redondeado al centavo."""
    return formato.redondear(smvm * PORCENTAJE_SMVM)


def monto_suplemento(haber: Decimal, smvm: Decimal) -> Decimal:
    """Lo que falta para llegar al 82 % del SMVM, para un beneficio con derecho."""
    return max(Decimal(0), piso_smvm(smvm) - haber)


def suplemento_smvm(
    haber: Decimal,
    smvm: SmvmMes,
    aplica: bool,
    motivo: str = "",
    via_acceso: ViaAcceso | None = None,
    meses: int | None = None,
) -> SuplementoSmvm:
    """Suplemento del mes para un beneficio; `motivo` explica en la fórmula por qué no aplica."""
    monto = monto_suplemento(haber, smvm.monto) if aplica else Decimal(0)
    if aplica:
        formula = (
            f"máx(0; 82 % × {formato.pesos(smvm.monto)} − {formato.pesos(haber)}) = "
            f"{formato.pesos(monto)}"
        )
    else:
        formula = motivo
    return SuplementoSmvm(
        aplica=aplica,
        smvm=smvm.monto,
        piso=piso_smvm(smvm.monto),
        monto=monto,
        formula=formula,
        norma=f"{NORMA_125_BIS} · {smvm.norma}",
        via_acceso=via_acceso,
        meses_aportes_efectivos=meses,
    )


def monto_por_tramos(haber: Decimal, tramos: list[tuple[Decimal, Decimal]]) -> Decimal:
    """El mayor de máx(0; mín(B; U + B − H)) entre los tramos (monto B, umbral U)."""
    return max(Decimal(0), *(min(monto, umbral + monto - haber) for monto, umbral in tramos))


def monto_bono(haber: Decimal, haber_minimo: Decimal, maximo: Decimal) -> Decimal:
    """Un solo tramo: máx(0; mín(B; H_min + B − H)), con H el haber previsional total del mes."""
    return monto_por_tramos(haber, [(maximo, haber_minimo)])


def bono_previsional(
    haber: Decimal,
    haber_minimo: Decimal,
    bono: BonoMes,
    suplemento: Decimal = Decimal(0),
    otras_prestaciones: Decimal = Decimal(0),
) -> BonoPrevisional:
    """Bono del mes del titular: H = haber + suplemento + otras prestaciones (arts. 3 y 4)."""
    h = haber + suplemento + otras_prestaciones
    if suplemento:
        criterios.aplicar(criterios.BONO_SOBRE_HABER_CON_SUPLEMENTO)
    tramos = bono.tramos(haber_minimo)
    monto = monto_por_tramos(h, tramos)
    terminos = "; ".join(
        f"mín({formato.pesos(b)}; {formato.pesos(u)} + {formato.pesos(b)} − {formato.pesos(h)})"
        for b, u in tramos
    )
    formula = f"máx(0; {terminos}) = {formato.pesos(monto)}"
    if h != haber:
        partes = [f"{formato.pesos(haber)} (haber)"]
        if suplemento:
            partes.append(f"{formato.pesos(suplemento)} (suplemento)")
        if otras_prestaciones:
            partes.append(f"{formato.pesos(otras_prestaciones)} (otras prestaciones)")
        formula = f"H = {' + '.join(partes)} = {formato.pesos(h)}; {formula}"
    return BonoPrevisional(
        monto,
        h,
        bono.maximo,
        formula,
        bono.norma,
        bono.fuente_url,
        limite=max(b + u for b, u in tramos),
    )


@dataclass(frozen=True)
class Garantias:
    """Suplemento, bono y bonificación por zona austral del mes de alta; cada uno falta (None) si
    no corresponde informarlo."""

    suplemento: SuplementoSmvm | None
    bono: BonoPrevisional | None
    zona: BonificacionZonaAustral | None = None

    def total(self, haber: Decimal) -> Decimal:
        """Lo que se cobra en el mes: haber + suplemento + bonificación + bono (que no integra el
        haber)."""
        total = haber
        if self.suplemento is not None:
            total += self.suplemento.monto
        if self.zona is not None:
            total += self.zona.monto
        if self.bono is not None:
            total += self.bono.monto
        return total

    def a_contrato(self, haber: Decimal) -> dict:
        datos: dict = {}
        if self.suplemento is not None:
            datos["suplemento_smvm"] = self.suplemento.a_contrato()
        if self.bono is not None:
            datos["bono_previsional"] = self.bono.a_contrato()
        if self.zona is not None:
            datos["bonificacion_zona_austral"] = self.zona.a_contrato()
        return datos | {"total_mensual": texto_monto(self.total(haber))}


def garantias_del_alta(
    haber: Decimal,
    periodo: str,
    haber_minimo: Decimal,
    smvm: SmvmMes | None,
    bono: BonoMes | None,
    aplica: bool,
    motivo: str = "",
    otras_prestaciones: Decimal = Decimal(0),
    via_acceso: ViaAcceso | None = None,
    meses: int | None = None,
) -> Garantias:
    """Suplemento (desde enero 2018, con el SMVM cargado) y bono del mes de alta de un beneficio."""
    suplemento = None
    if smvm is not None and rige_suplemento(periodo):
        suplemento = suplemento_smvm(haber, smvm, aplica, motivo, via_acceso, meses)
    con_suplemento = suplemento.monto if suplemento is not None else Decimal(0)
    return Garantias(
        suplemento=suplemento,
        bono=(
            bono_previsional(haber, haber_minimo, bono, con_suplemento, otras_prestaciones)
            if bono is not None
            else None
        ),
    )
