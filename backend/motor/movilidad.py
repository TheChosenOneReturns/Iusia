"""Movilidad de los haberes por tramos normativos, con los porcentajes oficiales de cada mes.

| Período           | Fórmula legal     | Ajuste                                             |
| ----------------- | ----------------- | -------------------------------------------------- |
| 1995-04 a 2008-12 | Ley 24.463        | Ninguno hasta 2004-08; de 2004 a 2008, por ley o decreto |
| 2009-01 a 2017-12 | Ley 26.417        | Semestral (marzo y septiembre)                      |
| 2018-01 a 2019-12 | Ley 27.426        | Trimestral (marzo, junio, septiembre, diciembre)    |
| 2020-01 a 2020-12 | Decretos de 2020  | Trimestral; marzo suma $ 1.500 (Decreto 163/2020)  |
| 2021-01 a 2024-03 | Ley 27.609        | Trimestral desde marzo de 2021                      |
| 2024-04 a 2024-06 | DNU 274/2024      | Transición (art. 4)                                |
| 2024-07 en más    | DNU 274/2024      | Mensual por IPC de t-2                             |

Cada ajuste se aplica sobre el haber del mes anterior y se redondea al centavo, igual que ANSES:
la cadena reproduce los haberes mínimos oficiales de marzo 2009 a noviembre 2026 y los máximos desde
septiembre 2004. El suplemento del Decreto 1199/2004 (10 %) no lleva el haber por encima de $ 1.000.

Una sentencia puede reemplazar la fórmula en tramos. Dentro de su vigencia, cada fórmula usa los
valores oficiales. Fuera de su vigencia se recalcula con las series de IPC y RIPTE:

- Ley 27.426 (como en Galleta, 2021-2024): 0,7 × variación del IPC + 0,3 × variación del RIPTE del
  trimestre cerrado seis meses antes, en marzo, junio, septiembre y diciembre.
- DNU 274/2024 (IPC mensual): variación del IPC del mes t-2.

Las dos fórmulas reproducen al centavo la movilidad oficial donde rigieron (2018-2019 y desde
2024-07). La Ley 24.463, la Ley 26.417, la Ley 27.609 y los decretos de 2020 no se pueden recalcular
fuera de su vigencia: dependen de la recaudación de ANSES o fueron decisiones discrecionales.

Badaro (CSJN, 2007) solo vale por sentencia entre 2002-01 y 2006-12: la variación anual del índice
de salarios del INDEC va en enero del año siguiente, como en la pauta de ANSES Prev-24-25/10, y
reemplaza los aumentos oficiales del tramo. La del último año del tramo se aplica en el enero
siguiente, antes del ajuste legal de ese mes (en enero 2007, el 13 % de la Ley 26.198). El índice
es el de la pauta (un decimal desde la base 100, 88,30 % en el período) o, si el tramo lo pide, el
exacto del INDEC (desde diciembre 2001, el 88,57 % del considerando 17).

Antes de abril 1995 no hay tablas (Ley 18.037, Chocobar, Sánchez): la movilidad sale de un tramo
`titulo`, con los ajustes, la norma y la fuente que fija la sentencia. Ese tramo vale en cualquier
período.
"""

from collections.abc import Callable, Iterable
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from motor import criterios, formato
from motor.actualizacion import DatosFaltantes
from motor.garantias import monto_por_tramos, monto_suplemento, rige_suplemento
from motor.insumos import Insumo, Uso, insumo
from motor.movilidad_especial import (
    MesRegimenEspecial,
    MovilidadRegimenEspecial,
    RegimenMovil,
    validar_regimen_especial,
)
from motor.tipos import ErrorDeSolicitud, dentro_de, texto_decimal, texto_monto
from motor.zona_austral import bonificacion_zona_austral
from tablas import SinDatos, TablaMontos
from tablas.badaro import FUENTE as FUENTE_BADARO
from tablas.badaro import FUENTE_INDEC, IndiceBadaro, TablaBadaro, VariacionBadaro, cargar_badaro
from tablas.badaro import FUENTE_URL as FUENTE_URL_BADARO
from tablas.badaro import INDICES as INDICES_BADARO
from tablas.badaro import INICIO as INICIO_BADARO
from tablas.garantias import TablaBonos, TablaSmvm, cargar_bonos, cargar_smvm
from tablas.indices import Serie, cargar_series
from tablas.movilidad import TablaMovilidadHistorica, cargar_movilidad_historica
from tablas.periodos import sumar_meses

FUENTE_SERIES = "IPC (INDEC) y RIPTE (SSS), vía datos.gob.ar"
SIN_AJUSTE = "Sin ajuste"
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
INICIO_LEY_24463 = "1995-04"
"""Primer mes de las tablas: el haber máximo de la Ley 24.463 art. 9 inc. 3."""

REGIMENES = (
    ("1995-04", "2008-12", "ley_24463"),
    ("2009-01", "2017-12", "ley_26417"),
    ("2018-01", "2019-12", "ley_27426"),
    ("2020-01", "2020-12", "decretos_2020"),
    ("2021-01", "2024-03", "ley_27609"),
    ("2024-04", "9999-12", "dnu_274_2024"),
)
LEYES = {
    "ley_24463": "Ley 24.463",
    "badaro": "CSJN, Badaro",
    "ley_26417": "Ley 26.417",
    "ley_27426": "Ley 27.426",
    "decretos_2020": "Ley 27.541 art. 55",
    "ley_27609": "Ley 27.609",
    "dnu_274_2024": "DNU 274/2024",
    "titulo": "Regla del título",
}
NORMA_BADARO = "Badaro por sentencia (CSJN, 2007)"
NORMA_BADARO_INDEC = f"{NORMA_BADARO}, índice exacto del INDEC"
FIN_BADARO = "2006-12"
"""El ajuste del fallo rige del 1/1/2002 al 31/12/2006."""
RECALCULABLES = ("ley_27426", "dnu_274_2024")
"""Fórmulas que se pueden recalcular con series fuera de su vigencia (tramos como en Galleta)."""


def nombre_de_periodo(periodo: str) -> str:
    """ "2026-09" -> "septiembre 2026"."""
    anio, mes = periodo.split("-")
    return f"{MESES[int(mes) - 1]} {anio}"


def formula_legal(periodo: str) -> str:
    for desde, hasta, formula in REGIMENES:
        if desde <= periodo <= hasta:
            return formula
    raise DatosFaltantes(
        f"La movilidad anterior a abril 1995 (Ley 18.037, Ley 24.241 y criterios Chocobar y "
        f"Sánchez) no está cargada; {periodo} queda fuera de las tablas. Si la sentencia fija la "
        "regla de ese período, cargala como una regla del título, con sus ajustes, su norma y su "
        "fuente."
    )


@dataclass(frozen=True)
class Tramo:
    desde: str
    hasta: str
    formula: str
    indice_badaro: IndiceBadaro | Literal[""] = ""
    """Solo con Badaro: "pauta_anses" (por defecto) o "indec"."""
    ajustes: tuple[tuple[str, Decimal], ...] = ()
    """Solo con titulo: (período, porcentaje) de cada ajuste que fija la sentencia."""
    norma: str = ""
    """Solo con titulo: la regla del título."""
    fuente: str = ""
    """Solo con titulo: de dónde sale (sentencia, considerando)."""

    @property
    def indice(self) -> IndiceBadaro:
        return self.indice_badaro or "pauta_anses"

    @property
    def recalculado(self) -> bool:
        """Fórmula legal recalculada con series fuera de su vigencia, como la Ley 27.426 en Galleta.

        Son los tramos que se comparan con el piso legal en la liquidación.
        """
        if self.formula not in RECALCULABLES:
            return False
        periodo = self.desde
        while periodo <= self.hasta:
            try:
                if formula_legal(periodo) != self.formula:
                    return True
            except DatosFaltantes:
                return True
            periodo = sumar_meses(periodo, 1)
        return False


@dataclass(frozen=True)
class Ajuste:
    """Ajuste de un mes, tal como se informa (movilidad en puntos porcentuales) y se aplica."""

    movilidad: Decimal
    norma: str
    fuente: str
    suma_fija: Decimal = Decimal(0)
    tope: Decimal | None = None
    """El aumento no lleva el haber por encima de este monto (Decreto 1199/2004 art. 2)."""
    factor: Decimal | None = None
    """Multiplicador exacto, cuando no es 1 + movilidad / 100 (Badaro: índice final / inicial)."""
    insumos: tuple[Insumo, ...] = ()
    """Los valores de las tablas con que se hizo."""

    @property
    def coeficiente(self) -> Decimal:
        # DNU 274/2024, art. 32: la movilidad nunca puede reducir el haber.
        return self.factor if self.factor is not None else 1 + max(Decimal(0), self.movilidad) / 100

    def sin_tope(self, haber: Decimal) -> Decimal:
        return formato.redondear(haber * self.coeficiente + self.suma_fija)

    def aplicar(self, haber: Decimal) -> Decimal:
        """El haber del mes, al centavo, desde el del mes anterior."""
        nuevo = self.sin_tope(haber)
        return nuevo if self.tope is None else min(nuevo, max(haber, self.tope))


@dataclass(frozen=True)
class MesMovilidad:
    periodo: str
    formula: str
    movilidad: Decimal
    haber: Decimal
    norma: str
    fuente: str
    suplemento_smvm: Decimal | None = None
    """Art. 125 bis, con `treinta_anios_efectivos`; no se arrastra al mes siguiente."""
    bono_previsional: Decimal | None = None
    """Bono del mes sobre el haber más el suplemento; no integra el haber."""
    bonificacion_zona_austral: Decimal | None = None
    """Ley 19.485, con `zona_austral`: (haber + suplemento) × (coeficiente − 1). No se arrastra."""
    haber_minimo: Decimal | None = None
    """Con `minimo_garantizado`: el haber mínimo del mes (Ley 24.241 art. 125)."""
    haber_garantizado: Decimal | None = None
    """Con `minimo_garantizado`: máx(haber; haber mínimo). Es el que se paga; no se arrastra."""
    regimen_especial: MesRegimenEspecial | None = None
    """Con `regimen_especial`: el haber del régimen, el general del mes y el suplemento (T-124)."""
    insumos: tuple[Insumo, ...] = ()
    """Los valores de las tablas con que se hizo el ajuste. La movilidad oficial ya está en el mes,
    con su norma: en la respuesta van solo los índices de un ajuste recalculado."""

    def a_contrato(self) -> dict:
        """Esquema MesMovilidad del contrato."""
        mes = {
            "periodo": self.periodo,
            "formula": self.formula,
            "movilidad": texto_decimal(self.movilidad),
            "haber": texto_monto(self.haber),
            "norma": self.norma,
            "fuente": self.fuente,
        }
        if self.suplemento_smvm is not None:
            mes["suplemento_smvm"] = texto_monto(self.suplemento_smvm)
        if self.bono_previsional is not None:
            mes["bono_previsional"] = texto_monto(self.bono_previsional)
        if self.bonificacion_zona_austral is not None:
            mes["bonificacion_zona_austral"] = texto_monto(self.bonificacion_zona_austral)
        if self.haber_minimo is not None:
            mes["haber_minimo"] = texto_monto(self.haber_minimo)
            mes["haber_garantizado"] = texto_monto(self.haber_garantizado)
        if self.regimen_especial is not None:
            mes["regimen_especial"] = self.regimen_especial.a_contrato()
        if indices := [i.a_contrato() for i in self.insumos if i.dato != "movilidad"]:
            mes["insumos"] = indices
        return mes


@dataclass(frozen=True)
class ResultadoMovilidad:
    periodo_base: str
    haber_base: Decimal
    periodo_final: str
    haber_final: Decimal
    variacion_acumulada: Decimal
    meses: tuple[MesMovilidad, ...]
    version_datos: str
    meses_con_minimo: int | None = None
    """Con `minimo_garantizado`: los meses en que el haber quedó debajo del mínimo."""

    def a_contrato(self) -> dict:
        """Esquema MovilidadResultado de contracts/openapi.yaml."""
        resultado = {
            "periodo_base": self.periodo_base,
            "haber_base": texto_monto(self.haber_base),
            "periodo_final": self.periodo_final,
            "haber_final": texto_monto(self.haber_final),
            "variacion_acumulada": texto_decimal(self.variacion_acumulada),
            "meses": [m.a_contrato() for m in self.meses],
            "version_datos": self.version_datos,
        }
        if self.meses_con_minimo is not None:
            resultado["meses_con_minimo"] = self.meses_con_minimo
        return resultado


def _formula_de(tramo: Tramo) -> str:
    return LEYES.get(tramo.formula, "movilidad legal")


def _validar_titulo(tramo: Tramo) -> None:
    nombre = f"El tramo con la regla del título, de {tramo.desde} a {tramo.hasta},"
    if tramo.formula != "titulo":
        for campo in ("ajustes", "norma", "fuente"):
            if getattr(tramo, campo):
                raise ErrorDeSolicitud(
                    "Los ajustes, la norma y la fuente van solo en un tramo con la regla del "
                    f"título; el de {tramo.desde} lleva otra fórmula ({_formula_de(tramo)}).",
                    campo,
                )
        return
    if not tramo.norma.strip() or not tramo.fuente.strip():
        raise ErrorDeSolicitud(
            f"{nombre} necesita la norma y la fuente de la regla.",
            "fuente" if tramo.norma.strip() else "norma",
        )
    vistos = set()
    for i, (periodo, porcentaje) in enumerate(tramo.ajustes):
        if not tramo.desde <= periodo <= tramo.hasta:
            raise ErrorDeSolicitud(
                f"{nombre} tiene un ajuste en {periodo}, fuera del tramo.", f"ajustes.{i}.periodo"
            )
        if periodo in vistos:
            raise ErrorDeSolicitud(
                f"{nombre} repite el ajuste de {periodo}.", f"ajustes.{i}.periodo"
            )
        if porcentaje < 0:
            raise ErrorDeSolicitud(
                f"{nombre} tiene un ajuste negativo en {periodo}.", f"ajustes.{i}.porcentaje"
            )
        vistos.add(periodo)


def _validar_tramo(tramo: Tramo) -> None:
    if tramo.hasta < tramo.desde:
        raise ErrorDeSolicitud(f"El tramo {tramo.desde} a {tramo.hasta} está invertido.", "hasta")
    if tramo.indice_badaro and tramo.formula != "badaro":
        raise ErrorDeSolicitud(
            f"El índice de Badaro va solo en un tramo con Badaro; el de {tramo.desde} lleva otra "
            f"fórmula ({_formula_de(tramo)}).",
            "indice_badaro",
        )
    if tramo.indice_badaro and tramo.indice_badaro not in INDICES_BADARO:
        raise ErrorDeSolicitud(
            f"Índice de Badaro desconocido: {tramo.indice_badaro!r}.", "indice_badaro"
        )
    _validar_titulo(tramo)
    if tramo.formula == "badaro" and not INICIO_BADARO <= tramo.desde <= tramo.hasta <= FIN_BADARO:
        raise ErrorDeSolicitud(
            f"Badaro rige de {INICIO_BADARO} a {FIN_BADARO}; el tramo {tramo.desde} a "
            f"{tramo.hasta} queda afuera.",
            "hasta" if INICIO_BADARO <= tramo.desde <= FIN_BADARO else "desde",
        )


def _validar_tramos(tramos: tuple[Tramo, ...]) -> None:
    ordenados = sorted(enumerate(tramos), key=lambda fila: fila[1].desde)
    for i, tramo in ordenados:
        with dentro_de(f"tramos_sentencia.{i}"):
            _validar_tramo(tramo)
    for (_, anterior), (i, siguiente) in zip(ordenados, ordenados[1:], strict=False):
        if siguiente.desde <= anterior.hasta:
            raise ErrorDeSolicitud(
                f"Los tramos {anterior.desde}-{anterior.hasta} y {siguiente.desde}-"
                f"{siguiente.hasta} se superponen.",
                f"tramos_sentencia.{i}.desde",
            )


def _tramo_del_mes(periodo: str, tramos: tuple[Tramo, ...]) -> Tramo | None:
    """Tramo de la sentencia que reemplaza la fórmula legal en el mes, si hay."""
    for tramo in tramos:
        if tramo.desde <= periodo <= tramo.hasta and tramo.formula != "legal":
            return tramo
    return None


def _ajuste_titulo(periodo: str, tramo: Tramo) -> Ajuste:
    """Mes de un tramo titulo: el porcentaje que fija la sentencia, con su norma y su fuente."""
    norma = f"Regla del título: {tramo.norma}"
    porcentajes = dict(tramo.ajustes)
    if periodo in porcentajes:
        return Ajuste(porcentajes[periodo], norma, tramo.fuente)
    return Ajuste(Decimal(0), f"{norma}; sin ajuste en este mes", tramo.fuente)


def _ajuste(
    periodo: str,
    formula: str,
    montos: TablaMontos,
    historica: TablaMovilidadHistorica,
    series: dict[str, Serie],
) -> Ajuste:
    """Ajuste del mes: oficial o recalculado por sentencia."""
    legal = formula_legal(periodo)
    if formula != legal:
        return _ajuste_recalculado(periodo, formula, series)
    if periodo >= INICIO_DNU_274:
        fila = montos.de(periodo)
        if fila.movilidad is None:
            raise DatosFaltantes(f"Falta la movilidad oficial de {periodo}.")
        return Ajuste(
            fila.movilidad,
            f"DNU 274/2024 · {fila.norma}",
            f"IPC INDEC, {nombre_de_periodo(fila.ipc_referencia)}",
            insumos=movilidad_oficial(periodo, montos, historica),
        )
    ajuste = historica.de(periodo)
    if ajuste is None:
        return Ajuste(Decimal(0), f"{LEYES[legal]}: sin ajuste en este mes", SIN_AJUSTE)
    norma = ajuste.norma
    if not norma.startswith(LEYES[legal]):
        norma = f"{LEYES[legal]} · {norma}"
    if ajuste.suma_fija:
        norma += (
            f" ({formato.decimal_coma(ajuste.movilidad)} % + {formato.pesos(ajuste.suma_fija)})"
        )
    return Ajuste(
        ajuste.movilidad,
        norma,
        "Boletín Oficial",
        ajuste.suma_fija,
        ajuste.tope_aumento,
        insumos=movilidad_oficial(periodo, montos, historica),
    )


def ajuste_legal(periodo: str, montos: TablaMontos, historica: TablaMovilidadHistorica) -> Ajuste:
    """El ajuste oficial de un mes, sin sentencia."""
    try:
        return _ajuste(periodo, formula_legal(periodo), montos, historica, {})
    except SinDatos as falta:
        raise DatosFaltantes(str(falta)) from None


def movilidad_oficial(
    periodo: str, montos: TablaMontos, historica: TablaMovilidadHistorica
) -> tuple[Insumo, ...]:
    """El porcentaje de la movilidad legal del mes con la norma que lo fijó, si hubo ajuste."""
    fila = montos.de(periodo) if periodo >= INICIO_DNU_274 else historica.de(periodo)
    if fila is None or not fila.movilidad:
        return ()
    norma = fila.norma
    if suma_fija := getattr(fila, "suma_fija", None):
        norma += f", más {formato.pesos(suma_fija)}"
    return insumo("movilidad", (Uso(periodo, fila.movilidad, norma, fila.fuente_url),))


def _de_las_series(series: dict[str, Serie], periodos: tuple[str, ...], *nombres: str):
    """Los valores de las series con que se recalcula un ajuste."""
    return tuple(
        i
        for nombre in nombres
        for i in insumo(
            nombre,
            [Uso(p, series[nombre].valor(p)) for p in periodos],
            fuente=series[nombre].definicion.fuente,
            fuente_url=series[nombre].definicion.fuente_url,
        )
    )


def insumos_de_badaro(
    variaciones: Iterable[VariacionBadaro], indice: IndiceBadaro
) -> tuple[Insumo, ...]:
    """El índice de salarios al comienzo y al final de cada variación."""
    usos = []
    for variacion in variaciones:
        inicial, final = variacion.indices(indice)
        base = variacion.desde_de(indice).startswith("base")
        usos.append(
            Uso(
                f"{variacion.anio - 1}-12",
                inicial,
                "Base de la serie (IV trimestre 2001 = 100)" if base else None,
            )
        )
        usos.append(Uso(f"{variacion.anio}-12", final))
    return insumo(
        "indice_salarios", usos, fuente=_fuente_badaro(indice), fuente_url=FUENTE_URL_BADARO
    )


def _tramo_badaro(periodo: str, tramos: tuple[Tramo, ...]) -> Tramo | None:
    return next(
        (t for t in tramos if t.formula == "badaro" and t.desde <= periodo <= t.hasta), None
    )


def _en_tramo_badaro(periodo: str, tramos: tuple[Tramo, ...]) -> bool:
    return _tramo_badaro(periodo, tramos) is not None


def _texto_badaro(variacion: VariacionBadaro, indice: IndiceBadaro = "pauta_anses") -> str:
    inicial, final = variacion.indices(indice)
    return (
        f"índice de salarios diciembre {variacion.anio} / {variacion.desde_de(indice)} = "
        f"{formato.decimal_coma(final)} / {formato.decimal_coma(inicial)}"
    )


def _norma_badaro(indice: IndiceBadaro) -> str:
    return NORMA_BADARO_INDEC if indice == "indec" else NORMA_BADARO


def _fuente_badaro(indice: IndiceBadaro) -> str:
    return FUENTE_INDEC if indice == "indec" else FUENTE_BADARO


def _ajuste_badaro(
    periodo: str,
    tramos: tuple[Tramo, ...],
    badaro: TablaBadaro,
    historica: TablaMovilidadHistorica,
) -> Ajuste:
    """Mes dentro de un tramo Badaro: en enero, la variación del año anterior si estaba en el tramo.

    Los aumentos oficiales del tramo no se suman (el fallo autoriza deducir el del Decreto 764/06).
    """
    indice = _tramo_badaro(periodo, tramos).indice
    variacion = badaro.de(periodo)
    anterior = _tramo_badaro(sumar_meses(periodo, -1), tramos)
    if variacion is not None and anterior is not None:
        indice = anterior.indice
        factor = variacion.factor_de(indice)
        return Ajuste(
            _porcentaje(factor - 1),
            f"{_norma_badaro(indice)}: {_texto_badaro(variacion, indice)}",
            _fuente_badaro(indice),
            factor=factor,
            insumos=insumos_de_badaro((variacion,), indice),
        )
    norma = f"{_norma_badaro(indice)}: sin ajuste en este mes"
    oficial = historica.de(periodo)
    if oficial is not None:
        norma += f"; reemplaza {oficial.norma}"
    return Ajuste(Decimal(0), norma, SIN_AJUSTE)


def _badaro_diferida(
    periodo: str, tramos: tuple[Tramo, ...], badaro: TablaBadaro
) -> tuple[VariacionBadaro, IndiceBadaro] | None:
    """Variación del último año de un tramo Badaro: va en el enero siguiente, ya fuera del tramo."""
    if periodo[5:] != "01" or _en_tramo_badaro(periodo, tramos):
        return None
    anterior = _tramo_badaro(sumar_meses(periodo, -1), tramos)
    variacion = badaro.de(periodo)
    if anterior is None or variacion is None:
        return None
    return variacion, anterior.indice


def _marcar_badaro(indice: IndiceBadaro) -> None:
    criterios.aplicar(criterios.BADARO_EN_ENERO)
    if indice == "pauta_anses":
        criterios.aplicar(criterios.BADARO_PAUTA_ANSES)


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


def _ajuste_recalculado(periodo: str, formula: str, series: dict[str, Serie]) -> Ajuste:
    if formula in ("ley_27426", "dnu_274_2024"):
        criterios.aplicar(criterios.FORMULA_FUERA_DE_VIGENCIA)
    try:
        if formula == "ley_27426":
            if periodo[5:] not in MESES_TRIMESTRALES:
                return Ajuste(
                    Decimal(0), "Ley 27.426 por sentencia: sin ajuste en este mes", SIN_AJUSTE
                )
            inicio, fin = sumar_meses(periodo, -9), sumar_meses(periodo, -6)
            return Ajuste(
                ley_27426_recalculada(periodo, series),
                f"Ley 27.426 por sentencia: 0,7 × IPC + 0,3 × RIPTE de {inicio} a {fin}",
                FUENTE_SERIES,
                insumos=_de_las_series(series, (inicio, fin), "ipc", "ripte"),
            )
        if formula == "dnu_274_2024":
            referencia = sumar_meses(periodo, -2)
            return Ajuste(
                ipc_mensual_recalculado(periodo, series),
                f"IPC mensual por sentencia (criterio DNU 274/2024): IPC de {referencia}",
                FUENTE_SERIES,
                insumos=_de_las_series(series, (sumar_meses(periodo, -3), referencia), "ipc"),
            )
    except SinDatos as falta:
        raise DatosFaltantes(str(falta)) from None
    raise DatosFaltantes(
        f"{LEYES[formula]} no se puede recalcular fuera de su vigencia ({periodo}): depende de la "
        "recaudación de ANSES o de decisiones discrecionales. Usá la Ley 27.426 o el DNU 274/2024."
    )


def garantias_del_mes(
    periodo: str,
    haber: Decimal,
    montos: TablaMontos,
    bonos: TablaBonos,
    smvm: TablaSmvm,
    treinta_anios_efectivos: bool,
) -> tuple[Decimal | None, Decimal | None]:
    """(suplemento del art. 125 bis, bono) del mes; None si no corresponde informarlos.

    El suplemento rige desde enero 2018 (Res. SSS 25-E/2017 art. 1), aunque el SMVM esté cargado
    desde julio 2017.
    """
    suplemento = None
    con_suplemento = treinta_anios_efectivos and rige_suplemento(periodo)
    vigente = smvm.vigente(periodo) if con_suplemento else None
    if vigente is not None:
        suplemento = monto_suplemento(haber, vigente.monto)
    bono = bonos.de(periodo)
    if bono is None:
        return suplemento, None
    try:
        minimo = montos.de(periodo).haber_minimo if bono.umbral is None else bono.umbral
    except SinDatos as falta:
        raise DatosFaltantes(str(falta)) from None
    if suplemento:
        criterios.aplicar(criterios.BONO_SOBRE_HABER_CON_SUPLEMENTO)
    return suplemento, monto_por_tramos(haber + (suplemento or 0), bono.tramos(minimo))


def calcular_movilidad(
    haber: Decimal,
    periodo_base: str,
    periodo_hasta: str,
    montos: TablaMontos,
    historica: TablaMovilidadHistorica | None = None,
    tramos_sentencia: tuple[Tramo, ...] = (),
    series: dict[str, Serie] | None = None,
    badaro: TablaBadaro | None = None,
    bonos: TablaBonos | None = None,
    smvm: TablaSmvm | None = None,
    treinta_anios_efectivos: bool = False,
    zona_austral: str | None = None,
    version_datos: str | None = None,
    minimo_garantizado: bool = False,
    haber_minimo: Callable[[str], Decimal] | None = None,
    regimen_especial: MovilidadRegimenEspecial | None = None,
) -> ResultadoMovilidad:
    """Reajusta `haber`, vigente en `periodo_base`, mes a mes hasta `periodo_hasta`.

    Cada mes con decreto de bono informa el bono; con `treinta_anios_efectivos`, el suplemento
    del art. 125 bis, y con `zona_austral`, la bonificación de la Ley 19.485. Ninguno entra en
    la cadena: la movilidad sigue sobre el haber.

    Con `minimo_garantizado`, cada mes compara el haber con el mínimo del mes (`haber_minimo`,
    Ley 24.241 art. 125) e informa el haber garantizado, el mayor. Es una comprobación del mes,
    fuera de la cadena (criterio del issue #105); el suplemento, el bono y la zona austral se
    calculan sobre el haber garantizado, que es el que se paga.
    """
    if minimo_garantizado and haber_minimo is None:
        raise DatosFaltantes("Falta el haber mínimo de cada mes para el mínimo garantizado.")
    if periodo_hasta < periodo_base:
        raise ErrorDeSolicitud(
            f"El último mes ({periodo_hasta}) es anterior al mes base ({periodo_base}).",
            "periodo_hasta",
        )
    _validar_tramos(tramos_sentencia)
    if regimen_especial is not None and tramos_sentencia:
        raise ErrorDeSolicitud(
            "Los tramos de la sentencia no van con un régimen especial: el haber del régimen sigue "
            "la remuneración del cargo, no la movilidad general que reemplazan los tramos.",
            "tramos_sentencia",
        )
    historica = historica or cargar_movilidad_historica()
    series = series or cargar_series()
    if badaro is None:
        badaro = cargar_badaro()
    bonos = bonos if bonos is not None else cargar_bonos()
    smvm = smvm if smvm is not None else cargar_smvm()

    regimen = None
    if regimen_especial is not None:
        with dentro_de("regimen_especial", salvo=("periodo_base",)):
            validar_regimen_especial(regimen_especial, periodo_base, periodo_hasta)
        primero = sumar_meses(periodo_base, 1)
        maximos = (
            haberes_maximos(primero, periodo_hasta, montos, historica)
            if regimen_especial.con_deduccion and primero <= periodo_hasta
            else {}
        )
        regimen = RegimenMovil(regimen_especial, periodo_base, maximos)
    # Con régimen especial, la cadena es la del haber general (H_gen); `haber` es el del régimen.
    actual = haber if regimen is None else regimen_especial.haber_general_inicial
    final = haber
    meses = []
    con_minimo = 0
    periodo = periodo_base
    while periodo < periodo_hasta:
        periodo = sumar_meses(periodo, 1)
        tramo = _tramo_del_mes(periodo, tramos_sentencia)
        formula = tramo.formula if tramo is not None else formula_legal(periodo)
        diferida = None
        if formula == "badaro":
            _marcar_badaro(tramo.indice)
            ajuste = _ajuste_badaro(periodo, tramos_sentencia, badaro, historica)
        else:
            if formula == "titulo":
                ajuste = _ajuste_titulo(periodo, tramo)
            else:
                ajuste = _ajuste(periodo, formula, montos, historica, series)
            diferida = _badaro_diferida(periodo, tramos_sentencia, badaro)
        if diferida is not None:
            _marcar_badaro(diferida[1])
        factor_diferido = diferida[0].factor_de(diferida[1]) if diferida is not None else None
        base = actual if diferida is None else formato.redondear(actual * factor_diferido)
        movilidad = max(Decimal(0), ajuste.movilidad)
        nuevo = ajuste.aplicar(base)
        norma, fuente, usados = ajuste.norma, ajuste.fuente, ajuste.insumos
        if ajuste.tope is not None and nuevo < ajuste.sin_tope(base):
            movilidad = _porcentaje(nuevo / base - 1)
            tope = formato.pesos(ajuste.tope)
            norma += f": llega al tope de {tope}" if nuevo > base else f": ya supera {tope}"
        if diferida is not None:
            variacion, indice = diferida
            movilidad = _porcentaje(factor_diferido * (1 + movilidad / 100) - 1)
            usados = (*insumos_de_badaro((variacion,), indice), *usados)
            texto = f"variación {variacion.anio} de Badaro: {_texto_badaro(variacion, indice)}"
            if fuente == SIN_AJUSTE:
                norma, fuente = f"{norma}; se aplica la {texto}", _fuente_badaro(indice)
            else:
                norma = f"{norma}, sobre el haber con la {texto}"
                fuente = f"{fuente} e {_fuente_badaro(indice)}"
        actual = nuevo
        especial = regimen.mes(periodo, actual) if regimen is not None else None
        final = especial.haber if especial is not None else actual
        minimo = garantizado = None
        pagado = final
        if minimo_garantizado:
            criterios.aplicar(criterios.MINIMO_GARANTIZADO)
            minimo = haber_minimo(periodo)
            garantizado = pagado = max(final, minimo)
            con_minimo += garantizado > final
        suplemento, bono = garantias_del_mes(
            periodo, pagado, montos, bonos, smvm, treinta_anios_efectivos
        )
        zona = None
        if zona_austral is not None:
            zona = bonificacion_zona_austral(
                zona_austral, periodo, pagado, suplemento or Decimal(0)
            ).monto
            if zona and bono is not None:
                criterios.aplicar(criterios.BONO_SIN_ZONA_AUSTRAL)
        meses.append(
            MesMovilidad(
                periodo,
                formula,
                movilidad,
                final,
                norma,
                fuente,
                suplemento,
                bono,
                zona,
                haber_minimo=minimo,
                haber_garantizado=garantizado,
                regimen_especial=especial,
                insumos=usados,
            )
        )

    variacion = formato.redondear((final / haber - 1) * 100) if haber else Decimal(0)
    return ResultadoMovilidad(
        periodo_base=periodo_base,
        haber_base=haber,
        periodo_final=periodo_hasta,
        haber_final=final,
        variacion_acumulada=variacion,
        meses=tuple(meses),
        version_datos=version_datos or montos.ultimo_periodo,
        meses_con_minimo=con_minimo if minimo_garantizado else None,
    )


def haberes_maximos(
    desde: str, hasta: str, montos: TablaMontos, historica: TablaMovilidadHistorica
) -> dict[str, Decimal]:
    """Haber máximo de cada mes entre `desde` y `hasta` (Ley 26.417, art. 9)."""
    anclas = [a for a in historica if a.haber_maximo]
    if not anclas or desde < INICIO_LEY_24463:
        inicio = INICIO_LEY_24463 if anclas else INICIO_DNU_274
        raise DatosFaltantes(
            f"El haber máximo está cargado desde {inicio}; {desde} queda fuera de las tablas."
        )
    ancla = anclas[0]
    maximos: dict[str, Decimal] = {}
    # De abril 1995 al primer ajuste (septiembre 2004) no hubo movilidad: el máximo no cambió.
    periodo = desde
    while periodo < ancla.periodo and periodo <= hasta:
        maximos[periodo] = ancla.haber_maximo
        periodo = sumar_meses(periodo, 1)
    desde = max(desde, ancla.periodo)
    if desde > hasta:
        return maximos
    if desde < INICIO_DNU_274:
        fin = min(hasta, sumar_meses(INICIO_DNU_274, -1))
        cadena = calcular_movilidad(ancla.haber_maximo, ancla.periodo, fin, montos, historica)
        valores = {ancla.periodo: ancla.haber_maximo} | {m.periodo: m.haber for m in cadena.meses}
        maximos.update({p: v for p, v in valores.items() if p >= desde})
    periodo = max(desde, INICIO_DNU_274)
    while periodo <= hasta:
        try:
            maximos[periodo] = montos.de(periodo).haber_maximo
        except SinDatos as falta:
            raise DatosFaltantes(str(falta)) from None
        periodo = sumar_meses(periodo, 1)
    return maximos
