"""Movilidad legal de los haberes con los porcentajes oficiales de cada mes (DNU 274/2024).

Aplica, mes a mes, la movilidad publicada en la resolución mensual de ANSES y redondea al
centavo, igual que ANSES con el haber mínimo, el máximo y la PBU. Las fórmulas anteriores al
DNU 274/2024 y las de sentencia (tramos) llegan con T-05.
"""

from dataclasses import dataclass
from decimal import Decimal

from motor import formato
from motor.actualizacion import DatosFaltantes
from motor.tipos import ErrorDeSolicitud, texto_monto
from tablas import TablaMontos
from tablas.periodos import sumar_meses

MESES = (
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
)
INICIO_DNU_274 = "2024-07"
"""Primera actualización mensual por IPC (DNU 274/2024, art. 2)."""


def nombre_de_periodo(periodo: str) -> str:
    """ "2026-09" -> "septiembre 2026"."""
    anio, mes = periodo.split("-")
    return f"{MESES[int(mes) - 1]} {anio}"


@dataclass(frozen=True)
class MesMovilidad:
    periodo: str
    formula: str
    movilidad: Decimal
    haber: Decimal
    norma: str
    fuente: str


@dataclass(frozen=True)
class ResultadoMovilidad:
    periodo_base: str
    haber_base: Decimal
    periodo_final: str
    haber_final: Decimal
    variacion_acumulada: Decimal
    meses: tuple[MesMovilidad, ...]
    version_datos: str

    def a_contrato(self) -> dict:
        """Esquema MovilidadResultado de contracts/openapi.yaml."""
        return {
            "periodo_base": self.periodo_base,
            "haber_base": texto_monto(self.haber_base),
            "periodo_final": self.periodo_final,
            "haber_final": texto_monto(self.haber_final),
            "variacion_acumulada": f"{self.variacion_acumulada:.2f}",
            "meses": [
                {
                    "periodo": m.periodo,
                    "formula": m.formula,
                    "movilidad": f"{m.movilidad:.2f}",
                    "haber": texto_monto(m.haber),
                    "norma": m.norma,
                    "fuente": m.fuente,
                }
                for m in self.meses
            ],
            "version_datos": self.version_datos,
        }


def calcular_movilidad(
    haber: Decimal,
    periodo_base: str,
    periodo_hasta: str,
    tabla: TablaMontos,
    tramos_sentencia: tuple = (),
) -> ResultadoMovilidad:
    """Reajusta `haber`, vigente en `periodo_base`, hasta `periodo_hasta` con la fórmula legal."""
    if tramos_sentencia:
        raise DatosFaltantes(
            "Las fórmulas de sentencia por tramos todavía no están implementadas (llegan con T-05)."
        )
    if periodo_hasta < periodo_base:
        raise ErrorDeSolicitud(
            f"periodo_hasta ({periodo_hasta}) es anterior a periodo_base ({periodo_base})."
        )
    if sumar_meses(periodo_base, 1) < INICIO_DNU_274:
        raise DatosFaltantes(
            "Antes de julio de 2024 rigen fórmulas anteriores al DNU 274/2024; llegan con T-05."
        )

    actual = haber
    meses = []
    periodo = periodo_base
    while periodo < periodo_hasta:
        periodo = sumar_meses(periodo, 1)
        fila = tabla.de(periodo)
        if fila.movilidad is None:
            raise DatosFaltantes(f"Falta la movilidad oficial de {periodo}.")
        # DNU 274/2024, art. 32: la movilidad nunca puede reducir el haber.
        movilidad = max(Decimal(0), fila.movilidad)
        actual = formato.redondear(actual * (1 + movilidad / 100))
        meses.append(
            MesMovilidad(
                periodo=periodo,
                formula="dnu_274_2024",
                movilidad=movilidad,
                haber=actual,
                norma=f"DNU 274/2024 · {fila.norma}",
                fuente=f"IPC INDEC, {nombre_de_periodo(fila.ipc_referencia)}",
            )
        )

    variacion = formato.redondear((actual / haber - 1) * 100) if haber else Decimal(0)
    return ResultadoMovilidad(
        periodo_base=periodo_base,
        haber_base=haber,
        periodo_final=periodo_hasta,
        haber_final=actual,
        variacion_acumulada=variacion,
        meses=tuple(meses),
        version_datos=tabla.ultimo_periodo,
    )
