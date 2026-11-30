"""Movilidad de los haberes por tramos normativos, con los porcentajes oficiales de cada mes.

| Período           | Fórmula legal     | Ajuste                                             |
| ----------------- | ----------------- | -------------------------------------------------- |
| 2018-01 a 2019-12 | Ley 27.426        | Trimestral (marzo, junio, septiembre, diciembre)    |
| 2020-01 a 2020-12 | Decretos de 2020  | Trimestral; marzo suma $ 1.500 (Decreto 163/2020)  |
| 2021-01 a 2024-03 | Ley 27.609        | Trimestral desde marzo de 2021                      |
| 2024-04 a 2024-06 | DNU 274/2024      | Transición (art. 4)                                |
| 2024-07 en más    | DNU 274/2024      | Mensual por IPC de t-2                             |

Cada ajuste se aplica sobre el haber del mes anterior y se redondea al centavo, igual que ANSES:
la cadena reproduce los haberes mínimos oficiales de marzo 2018 a noviembre 2026.

Una sentencia puede reemplazar la fórmula en tramos. Por ahora solo se aceptan fórmulas que
tengan valores oficiales en esos meses; recalcular una fórmula fuera de su vigencia (por ejemplo
la Ley 27.426 entre 2021 y 2024, como en Galleta) necesita las series de IPC y RIPTE.
"""

from dataclasses import dataclass
from decimal import Decimal

from motor import formato
from motor.actualizacion import DatosFaltantes
from motor.tipos import ErrorDeSolicitud, texto_monto
from tablas import TablaMontos
from tablas.movilidad import TablaMovilidadHistorica, cargar_movilidad_historica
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

REGIMENES = (
    ("2018-01", "2019-12", "ley_27426"),
    ("2020-01", "2020-12", "decretos_2020"),
    ("2021-01", "2024-03", "ley_27609"),
    ("2024-04", "9999-12", "dnu_274_2024"),
)
LEYES = {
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
        f"La movilidad anterior a 2018 (Ley 26.417) todavía no está cargada; {periodo} queda "
        "fuera de las tablas."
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
    periodo: str, formula: str, montos: TablaMontos, historica: TablaMovilidadHistorica
) -> tuple[Decimal, Decimal, str, str]:
    """(movilidad %, suma fija, norma, fuente) oficiales del mes para la fórmula indicada."""
    legal = formula_legal(periodo)
    if formula != legal:
        raise DatosFaltantes(
            f"Aplicar {formula} en {periodo}, fuera de su vigencia, requiere recalcular la fórmula "
            "con las series de IPC y RIPTE, que todavía no están cargadas."
        )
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


def calcular_movilidad(
    haber: Decimal,
    periodo_base: str,
    periodo_hasta: str,
    montos: TablaMontos,
    historica: TablaMovilidadHistorica | None = None,
    tramos_sentencia: tuple[Tramo, ...] = (),
) -> ResultadoMovilidad:
    """Reajusta `haber`, vigente en `periodo_base`, mes a mes hasta `periodo_hasta`."""
    if periodo_hasta < periodo_base:
        raise ErrorDeSolicitud(
            f"periodo_hasta ({periodo_hasta}) es anterior a periodo_base ({periodo_base})."
        )
    _validar_tramos(tramos_sentencia)
    historica = historica or cargar_movilidad_historica()

    actual = haber
    meses = []
    periodo = periodo_base
    while periodo < periodo_hasta:
        periodo = sumar_meses(periodo, 1)
        formula = _formula_del_mes(periodo, tramos_sentencia)
        movilidad, suma_fija, norma, fuente = _ajuste(periodo, formula, montos, historica)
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
