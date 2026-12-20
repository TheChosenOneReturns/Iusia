"""Cómputo de años de servicio: edad, años con aportes y su división entre PC y PAP."""

from collections import defaultdict
from collections.abc import Collection, Mapping
from dataclasses import dataclass, field, replace
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from fractions import Fraction

from motor import criterios
from motor.tipos import Afiliado, ErrorDeSolicitud, Servicio, TipoServicio

FECHA_CORTE_PC = date(1994, 7, 1)
"""Primer día del tramo PAP. Los servicios anteriores computan para la PC (Ley 24.241 arts. 23 y 24)
y los posteriores para la PAP (art. 30). El Libro I rige desde el 15/07/1994 (Decreto 56/94), pero
los aportes son mensuales: el Decreto 679/95 (art. 30) cuenta la PAP "a partir del mes de julio de
1994 inclusive" y el anexo III de la Res. SSS 3/2021 cuenta la PC por los "períodos anteriores al
1º de julio de 1994". Julio de 1994 entero va a la PAP (criterio de #15, pedido #159)."""

INICIO_LIBRO_I = date(1994, 7, 15)
"""El Libro I de la Ley 24.241 rige desde el 15/07/1994 (Decreto 56/94): un servicio con días del
01/07 al 14/07/1994 es el que distingue el corte mensual del corte por la vigencia."""

NORMA_CORTE_PC = "Decreto 679/95 art. 30 · Res. SSS 3/2021 anexo III"
FUENTE_CORTE_PC = "Res. SSS 3/2021, anexo III (IF-2021-13792765-APN-DNCRSS#MT)"
FUENTE_URL_CORTE_PC = "https://www.boletinoficial.gob.ar/detalleAviso/primera/241052/20210222"


NOMBRE_CLASE: dict[TipoServicio, str] = {
    "dependencia": "en dependencia",
    "autonomo": "como autónomo",
}
DIAS_POR_ANIO = 360
"""Años de doce meses de 30 días, como `Duracion`."""


@dataclass(frozen=True)
class Duracion:
    """Años, meses y días de servicio, con meses de 30 días como en el cómputo previsional."""

    anios: int = 0
    meses: int = 0
    dias: int = 0

    def __add__(self, otra: "Duracion") -> "Duracion":
        dias = self.dias + otra.dias
        meses = self.meses + otra.meses + dias // 30
        anios = self.anios + otra.anios + meses // 12
        return Duracion(anios, meses % 12, dias % 30)

    @property
    def total_dias(self) -> int:
        """Días, con años de 360 y meses de 30."""
        return self.anios * 360 + self.meses * 30 + self.dias

    @property
    def anios_computables(self) -> int:
        return anios_por_dias(self.total_dias)


def texto_meses(dias: int | Fraction) -> str:
    """«388 meses», «6,5 meses», «1 mes»: unos días en meses de 30, con hasta dos decimales."""
    meses = Fraction(dias) / 30
    valor = (Decimal(meses.numerator) / Decimal(meses.denominator)).quantize(
        Decimal("0.01"), ROUND_HALF_UP
    )
    entero = valor == valor.to_integral_value()
    texto = str(int(valor)) if entero else format(valor.normalize(), "f").replace(".", ",")
    return f"{texto} {'mes' if valor == 1 else 'meses'}"


def texto_tiempo(meses: int) -> str:
    """Para los textos: "1 año", "58 años y 2 meses", "4 meses"."""
    anios, resto = divmod(meses, 12)
    partes = []
    if anios or not resto:
        partes.append("1 año" if anios == 1 else f"{anios} años")
    if resto:
        partes.append("1 mes" if resto == 1 else f"{resto} meses")
    return " y ".join(partes)


def anios_por_dias(dias: int | Fraction) -> int:
    """Cada año o fracción mayor de seis meses cuenta como un año (Ley 24.241 art. 24)."""
    anios, resto = divmod(dias, 360)
    return int(anios) + (1 if resto > 180 else 0)


def _invertido(desde: date, hasta: date) -> str:
    return f"El servicio termina ({hasta}) antes de empezar ({desde})."


def duracion(desde: date, hasta: date) -> Duracion:
    """Duración entre dos fechas, ambas incluidas."""
    if hasta < desde:
        raise ErrorDeSolicitud(_invertido(desde, hasta), None)
    fin = hasta + timedelta(days=1)
    anios = fin.year - desde.year
    meses = fin.month - desde.month
    dias = fin.day - desde.day
    if dias < 0:
        meses -= 1
        dias += 30
    if meses < 0:
        anios -= 1
        meses += 12
    return Duracion(anios, meses, dias)


def edad_cumplida(nacimiento: date, al: date) -> int:
    anios = al.year - nacimiento.year
    if (al.month, al.day) < (nacimiento.month, nacimiento.day):
        anios -= 1
    return anios


@dataclass(frozen=True)
class TiempoDelTramo:
    """Tiempo con aportes de un tramo, en días (meses de 30), total y por clase de servicio.

    Es el n, m y p del anexo III de la Res. SSS 3/2021 (anexo I del Decreto 679/95): `por_clase`
    tiene n + p en dependencia y m + p como autónomo, y `total`, n + m + p. Un día trabajado de las
    dos formas está en las dos clases y una sola vez en el total.
    """

    por_clase: Mapping[TipoServicio, int | Fraction] = field(default_factory=dict)
    total: int | Fraction = 0

    @property
    def anios(self) -> int:
        """N: los años del total, donde una fracción mayor de seis meses es un año."""
        return anios_por_dias(self.total)

    @property
    def clases(self) -> tuple[TipoServicio, ...]:
        """Las que tienen algún tiempo en el tramo, en el orden W y R de la fórmula."""
        return tuple(tipo for tipo in NOMBRE_CLASE if self.por_clase.get(tipo))

    @property
    def simultaneo(self) -> int | Fraction:
        """p: los días trabajados de las dos formas."""
        return max(0, sum(self.por_clase.values()) - self.total)

    def solo_con(self, clases: Collection[TipoServicio]) -> "TiempoDelTramo":
        """El tramo sin las demás clases: el tiempo que era solo de ellas sale del total."""
        quedan = {tipo: dias for tipo, dias in self.por_clase.items() if tipo in clases}
        if len(quedan) == len(self.por_clase):
            return self
        return TiempoDelTramo(quedan, sum(quedan.values()))

    def hasta(self, dias: int, promedios: Mapping[TipoServicio, Decimal]) -> "TiempoDelTramo":
        """El tramo limitado a unos días, sin los menos favorables (art. 24 ap. 5 d).

        Un mes de una sola clase vale su promedio, y uno simultáneo, la suma de los dos: primero
        salen los de la clase de menor promedio, después los de la otra y al final los simultáneos.
        """
        exceso = self.total - dias
        if exceso <= 0:
            return self
        quedan = dict(self.por_clase)
        for tipo in sorted(quedan, key=lambda t: promedios.get(t, Decimal(0))):
            solo = self.total - sum(d for otro, d in self.por_clase.items() if otro != tipo)
            quita = min(exceso, max(0, solo))
            quedan[tipo] -= quita
            exceso -= quita
        return TiempoDelTramo({t: d - exceso for t, d in quedan.items()}, dias)


@dataclass(frozen=True)
class Computo:
    """Tiempo computable de la PC (antes del corte) y de la PAP (desde el corte)."""

    pc: TiempoDelTramo
    pap: TiempoDelTramo
    anios_con_aportes: int
    """Años completos con aportes, para el requisito de servicios."""

    @property
    def total(self) -> int:
        return self.pc.anios + self.pap.anios

    def solo_con(self, clases: Collection[TipoServicio]) -> "Computo":
        return replace(self, pc=self.pc.solo_con(clases), pap=self.pap.solo_con(clases))


Periodo = tuple[date, date]


def unir_periodos(periodos: list[Periodo]) -> list[Periodo]:
    """Une los períodos que se superponen, para que cada día cuente una sola vez.

    Decreto 679/95: el requisito de servicios (art. 19 ap. 2) y la PAP (art. 30) se cuentan en meses
    con aportes, y las remuneraciones simultáneas se suman dentro de cada mes (art. 24 ap. 3), así
    que un mismo período no suma dos veces. Los períodos solo contiguos no se unen: su cómputo no
    cambia respecto de sumarlos por separado.
    """
    unidos: list[Periodo] = []
    for desde, hasta in sorted(periodos):
        if hasta < desde:
            raise ErrorDeSolicitud(_invertido(desde, hasta), None)
        if unidos and desde <= unidos[-1][1]:
            unidos[-1] = (unidos[-1][0], max(unidos[-1][1], hasta))
        else:
            unidos.append((desde, hasta))
    return unidos


def sumar_periodos(periodos: list[Periodo]) -> Duracion:
    total = Duracion()
    for desde, hasta in periodos:
        total = total + duracion(desde, hasta)
    return total


def _hay_simultaneos_entre_clases(servicios: list[Servicio]) -> bool:
    """Algún día con servicios en relación de dependencia y como autónomo a la vez."""
    clases = {
        tipo: unir_periodos([(s.desde, s.hasta) for s in servicios if s.tipo == tipo])
        for tipo in ("dependencia", "autonomo")
    }
    return any(
        desde_a <= hasta_b and desde_b <= hasta_a
        for desde_a, hasta_a in clases["dependencia"]
        for desde_b, hasta_b in clases["autonomo"]
    )


def verificar_fechas(servicios: tuple[Servicio, ...]) -> None:
    """Ningún servicio termina antes de empezar, tampoco uno sin aportes.

    Sin aportes no suma años, pero igual cuenta: marcado en un régimen diferencial cambia los
    requisitos, y en la moratoria ocupa meses que no se pueden regularizar. Con las fechas al revés
    el cálculo no avisaría nada, y lo más probable es un error de carga.
    """
    for i, s in enumerate(servicios):
        if s.hasta < s.desde:
            raise ErrorDeSolicitud(_invertido(s.desde, s.hasta), f"servicios.{i}.hasta")


def computan_para_el_haber(servicio: Servicio) -> bool:
    """Servicios que suman años a la PC y la PAP.

    Los meses de una moratoria con régimen cuentan para el requisito, no para PC ni PAP (T-39).
    """
    return servicio.con_aportes and servicio.regimen_moratoria is None


def duraciones_por_tramo(
    computables: tuple[Servicio, ...], corte: date = FECHA_CORTE_PC
) -> dict[str, dict[TipoServicio, Duracion]]:
    """Duración de los servicios por tramo (`pc` antes del corte, `pap` desde el corte) y tipo."""
    tramos: dict[str, dict[TipoServicio, Duracion]] = {"pc": {}, "pap": {}}
    for tipo in sorted({s.tipo for s in computables}):
        del_tipo = _partir([s for s in computables if s.tipo == tipo], corte)
        for tramo, tiempo in del_tipo.items():
            tramos[tramo][tipo] = tiempo
    return tramos


def _partir(servicios: list[Servicio], corte: date) -> dict[str, Duracion]:
    """La duración de unos servicios antes y desde el corte, con cada día contado una vez."""
    tramos: dict[str, Duracion] = defaultdict(Duracion)
    for desde, hasta in unir_periodos([(s.desde, s.hasta) for s in servicios]):
        if desde < corte:
            tramos["pc"] += duracion(desde, min(hasta, corte - timedelta(days=1)))
        if hasta >= corte:
            tramos["pap"] += duracion(max(desde, corte), hasta)
    return tramos


def tiempo_por_tramo(
    computables: tuple[Servicio, ...], corte: date = FECHA_CORTE_PC
) -> dict[str, TiempoDelTramo]:
    """El tiempo de cada tramo, por clase y en total."""
    todos = _partir(list(computables), corte)
    tiempos = {}
    for tramo, clases in duraciones_por_tramo(computables, corte).items():
        dias = {tipo: d.total_dias for tipo, d in clases.items()}
        # Los meses de 30 días pueden correr un día la unión de dos períodos.
        total = max([todos[tramo].total_dias, *dias.values()])
        tiempos[tramo] = TiempoDelTramo(dias, total)
    return tiempos


def computar(servicios: tuple[Servicio, ...], corte: date = FECHA_CORTE_PC) -> Computo:
    """Tiempo por tramo, con cada día contado una vez aunque haya varios servicios.

    El requisito de servicios usa todos los períodos con aportes unidos. En la PC y la PAP, un
    período simultáneo en dependencia y como autónomo pesa en las dos clases y suma una sola vez a
    los años (Decreto 679/95 art. 24 ap. 5 y anexo I).
    """
    verificar_fechas(servicios)
    con_aportes = [s for s in servicios if s.con_aportes]
    computables = [s for s in servicios if computan_para_el_haber(s)]
    if any(s.desde < INICIO_LIBRO_I and s.hasta >= corte for s in computables):
        criterios.aplicar(criterios.PAP_DESDE_JULIO_1994)
    if _hay_simultaneos_entre_clases(computables):
        criterios.aplicar(criterios.SIMULTANEOS_DEPENDENCIA_Y_AUTONOMO)
    tramos = tiempo_por_tramo(tuple(computables), corte)
    total = sumar_periodos(unir_periodos([(s.desde, s.hasta) for s in con_aportes]))
    return Computo(
        pc=tramos["pc"],
        pap=tramos["pap"],
        anios_con_aportes=total.anios,
    )


@dataclass(frozen=True)
class ServiciosAcreditados:
    """Cómo se llega a los años de servicio exigidos y cuántos faltan."""

    faltan: int
    por_hijos: int
    por_edad: int
    detalle: str


def acreditar_servicios(
    anios: int, exigidos: int, afiliado: Afiliado, edad: int, edad_ordinaria: int
) -> ServiciosAcreditados:
    """Los años con aportes más los que completan el requisito, en este orden: por hijos (Ley
    24.241 art. 22 bis, solo la mujer) y por exceso de edad sobre `edad_ordinaria` (art. 19)."""
    faltan = max(0, exigidos - anios)
    hijos = afiliado.hijos
    anios_por_hijos = 0
    if afiliado.sexo == "mujer":
        # Decreto 475/2021: 1 año por hijo, 2 por adopción, +1 por discapacidad, +2 por AUH.
        anios_por_hijos = (
            hijos.nacidos + 2 * hijos.adoptados + hijos.con_discapacidad + 2 * hijos.con_auh
        )
    por_hijos = min(anios_por_hijos, faltan)
    faltan -= por_hijos

    # Ley 24.241 art. 19: 2 años de edad excedente compensan 1 año de servicio faltante.
    por_edad = min(max(0, edad - edad_ordinaria) // 2, faltan)
    faltan -= por_edad

    partes = [f"{anios} años"]
    if por_hijos:
        partes.append(f"{por_hijos} por hijos")
    if por_edad:
        partes.append(f"{por_edad} por exceso de edad")
    return ServiciosAcreditados(faltan, por_hijos, por_edad, " + ".join(partes))


def servicios_en_los_ultimos_anios(servicios: tuple[Servicio, ...], cese: date, anios: int) -> int:
    """Años completos con aportes en los `anios` previos al cese (edad avanzada, art. 34 bis)."""
    inicio = date(cese.year - anios, cese.month, min(cese.day, 28)) + timedelta(days=1)
    periodos = [
        (max(s.desde, inicio), min(s.hasta, cese))
        for s in servicios
        if s.con_aportes and s.hasta >= inicio and s.desde <= cese
    ]
    return sumar_periodos(unir_periodos(periodos)).anios
