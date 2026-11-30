"""Movilidad de los haberes por tramos normativos, con los porcentajes oficiales de cada mes.

| Período           | Fórmula legal     | Ajuste                                             |
| ----------------- | ----------------- | -------------------------------------------------- |
| 2009-01 a 2017-12 | Ley 26.417        | Semestral (marzo y septiembre)                      |
| 2018-01 a 2019-12 | Ley 27.426        | Trimestral (marzo, junio, septiembre, diciembre)    |
| 2020-01 a 2020-12 | Decretos de 2020  | Trimestral; marzo suma $ 1.500 (Decreto 163/2020)  |
| 2021-01 a 2024-03 | Ley 27.609        | Trimestral desde marzo de 2021                      |
| 2024-04 a 2024-06 | DNU 274/2024      | Transición (art. 4)                                |
| 2024-07 en más    | DNU 274/2024      | Mensual por IPC de t-2                             |

Cada ajuste se aplica sobre el haber del mes anterior y se redondea al centavo, igual que ANSES:
la cadena reproduce los haberes mínimos oficiales de marzo 2009 a noviembre 2026.

Una sentencia puede reemplazar la fórmula en tramos. Dentro de su vigencia, cada fórmula usa los
valores oficiales. Fuera de su vigencia se recalcula con las series de IPC y RIPTE:

- Ley 27.426 (como en Galleta, 2021-2024): 0,7 × variación del IPC + 0,3 × variación del RIPTE del
  trimestre cerrado seis meses antes, en marzo, junio, septiembre y diciembre.
- DNU 274/2024 (IPC mensual): variación del IPC del mes t-2.

Las dos fórmulas reproducen al centavo la movilidad oficial donde rigieron (2018-2019 y desde
2024-07). La Ley 26.417, la Ley 27.609 y los decretos de 2020 no se pueden recalcular fuera de su
vigencia: dependen de la recaudación de ANSES o fueron decisiones discrecionales.
"""

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from motor import formato
from motor.actualizacion import DatosFaltantes
from motor.tipos import ErrorDeSolicitud, texto_monto
from tablas import SinDatos, TablaMontos
from tablas.indices import Serie, cargar_series
from tablas.movilidad import TablaMovilidadHistorica, cargar_movilidad_historica
from tablas.periodos import sumar_meses

FUENTE_SERIES = "IPC (INDEC) y RIPTE (SSS), vía datos.gob.ar"
MESES_TRIMESTRALES = {"03", "06", "09", "12"}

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

REGIMENES = (
    ("2009-01", "2017-12", "ley_26417"),
    ("2018-01", "2019-12", "ley_27426"),
    ("2020-01", "2020-12", "decretos_2020"),
    ("2021-01", "2024-03", "ley_27609"),
    ("2024-04", "9999-12", "dnu_274_2024"),
)
LEYES = {
    "ley_26417": "Ley 26.417",
    "ley_27426": "Ley 27.426",
    "decretos_2020": "Ley 27.541 art. 55",
    "ley_27609": "Ley 27.609",
    "dnu_274_2024": "DNU 274/2024",
}


def nombre_de_periodo(periodo: str) -> str:
    """ "2026-09" -> "septiembre 2026"."""
    anio, mes = periodo.split("-")
    return f"{MESES[int(mes) - 1]} {anio}"


def formula_legal(periodo: str) -> str:
    for desde, hasta, formula in REGIMENES:
        if desde <= periodo <= hasta:
            return formula
    raise DatosFaltantes(
        f"La movilidad anterior a 2009 (aumentos por decreto y criterio Badaro) todavía no está "
        f"cargada; {periodo} queda fuera de las tablas."
    )


@dataclass(frozen=True)
class Tramo:
    desde: str
    hasta: str
    formula: str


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


def _validar_tramos(tramos: tuple[Tramo, ...]) -> None:
    ordenados = sorted(tramos, key=lambda t: t.desde)
    for tramo in ordenados:
        if tramo.hasta < tramo.desde:
            raise ErrorDeSolicitud(f"El tramo {tramo.desde} a {tramo.hasta} está invertido.")
    for anterior, siguiente in zip(ordenados, ordenados[1:], strict=False):
        if siguiente.desde <= anterior.hasta:
            raise ErrorDeSolicitud(
                f"Los tramos {anterior.desde}-{anterior.hasta} y {siguiente.desde}-"
                f"{siguiente.hasta} se superponen."
            )


def _formula_del_mes(periodo: str, tramos: tuple[Tramo, ...]) -> str:
    for tramo in tramos:
        if tramo.desde <= periodo <= tramo.hasta and tramo.formula != "legal":
            return tramo.formula
    return formula_legal(periodo)


def _ajuste(
    periodo: str,
    formula: str,
    montos: TablaMontos,
    historica: TablaMovilidadHistorica,
    series: dict[str, Serie],
) -> tuple[Decimal, Decimal, str, str]:
    """(movilidad %, suma fija, norma, fuente) del mes: oficiales o recalculados por sentencia."""
    legal = formula_legal(periodo)
    if formula != legal:
        return _ajuste_recalculado(periodo, formula, series)
    if periodo >= INICIO_DNU_274:
        fila = montos.de(periodo)
        if fila.movilidad is None:
            raise DatosFaltantes(f"Falta la movilidad oficial de {periodo}.")
        return (
            fila.movilidad,
            Decimal(0),
            f"DNU 274/2024 · {fila.norma}",
            f"IPC INDEC, {nombre_de_periodo(fila.ipc_referencia)}",
        )
    ajuste = historica.de(periodo)
    if ajuste is None:
        return Decimal(0), Decimal(0), f"{LEYES[legal]}: sin ajuste en este mes", "Sin ajuste"
    norma = ajuste.norma
    if not norma.startswith(LEYES[legal]):
        norma = f"{LEYES[legal]} · {norma}"
    if ajuste.suma_fija:
        norma += (
            f" ({formato.decimal_coma(ajuste.movilidad)} % + {formato.pesos(ajuste.suma_fija)})"
        )
    return ajuste.movilidad, ajuste.suma_fija, norma, "Boletín Oficial"


def _porcentaje(fraccion: Decimal) -> Decimal:
    """Movilidad en puntos porcentuales con dos decimales, como la publican las resoluciones."""
    return (fraccion * 100).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def ley_27426_recalculada(periodo: str, series: dict[str, Serie]) -> Decimal:
    """Ley 27.426, anexo: 0,7 × ΔIPC + 0,3 × ΔRIPTE del trimestre que cerró seis meses antes."""
    fin, inicio = sumar_meses(periodo, -6), sumar_meses(periodo, -9)
    return _porcentaje(
        Decimal("0.7") * series["ipc"].variacion(inicio, fin)
        + Decimal("0.3") * series["ripte"].variacion(inicio, fin)
    )


def ipc_mensual_recalculado(periodo: str, series: dict[str, Serie]) -> Decimal:
    """DNU 274/2024, anexo: variación mensual del IPC del mes t-2."""
    return _porcentaje(series["ipc"].variacion(sumar_meses(periodo, -3), sumar_meses(periodo, -2)))


def _ajuste_recalculado(
    periodo: str, formula: str, series: dict[str, Serie]
) -> tuple[Decimal, Decimal, str, str]:
    try:
        if formula == "ley_27426":
            if periodo[5:] not in MESES_TRIMESTRALES:
                return (
                    Decimal(0),
                    Decimal(0),
                    "Ley 27.426 por sentencia: sin ajuste en este mes",
                    "Sin ajuste",
                )
            inicio, fin = sumar_meses(periodo, -9), sumar_meses(periodo, -6)
            return (
                ley_27426_recalculada(periodo, series),
                Decimal(0),
                f"Ley 27.426 por sentencia: 0,7 × IPC + 0,3 × RIPTE de {inicio} a {fin}",
                FUENTE_SERIES,
            )
        if formula == "dnu_274_2024":
            referencia = sumar_meses(periodo, -2)
            return (
                ipc_mensual_recalculado(periodo, series),
                Decimal(0),
                f"IPC mensual por sentencia (criterio DNU 274/2024): IPC de {referencia}",
                FUENTE_SERIES,
            )
    except SinDatos as falta:
        raise DatosFaltantes(str(falta)) from None
    raise DatosFaltantes(
        f"{LEYES[formula]} no se puede recalcular fuera de su vigencia ({periodo}): depende de la "
        "recaudación de ANSES o de decisiones discrecionales. Usá ley_27426 o dnu_274_2024."
    )


def calcular_movilidad(
    haber: Decimal,
    periodo_base: str,
    periodo_hasta: str,
    montos: TablaMontos,
    historica: TablaMovilidadHistorica | None = None,
    tramos_sentencia: tuple[Tramo, ...] = (),
    series: dict[str, Serie] | None = None,
) -> ResultadoMovilidad:
    """Reajusta `haber`, vigente en `periodo_base`, mes a mes hasta `periodo_hasta`."""
    if periodo_hasta < periodo_base:
        raise ErrorDeSolicitud(
            f"periodo_hasta ({periodo_hasta}) es anterior a periodo_base ({periodo_base})."
        )
    _validar_tramos(tramos_sentencia)
    historica = historica or cargar_movilidad_historica()
    series = series or cargar_series()

    actual = haber
    meses = []
    periodo = periodo_base
    while periodo < periodo_hasta:
        periodo = sumar_meses(periodo, 1)
        formula = _formula_del_mes(periodo, tramos_sentencia)
        movilidad, suma_fija, norma, fuente = _ajuste(periodo, formula, montos, historica, series)
        # DNU 274/2024, art. 32: la movilidad nunca puede reducir el haber.
        movilidad = max(Decimal(0), movilidad)
        actual = formato.redondear(actual * (1 + movilidad / 100) + suma_fija)
        meses.append(MesMovilidad(periodo, formula, movilidad, actual, norma, fuente))

    variacion = formato.redondear((actual / haber - 1) * 100) if haber else Decimal(0)
    return ResultadoMovilidad(
        periodo_base=periodo_base,
        haber_base=haber,
        periodo_final=periodo_hasta,
        haber_final=actual,
        variacion_acumulada=variacion,
        meses=tuple(meses),
        version_datos=montos.ultimo_periodo,
    )
