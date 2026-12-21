"""Prorrata tempore del magistrado (T-182): Ley 24.018 art. 10 bis y Res. SSS 10/2020 anexo I pt. 4.

Un magistrado o funcionario que no llega a los 10 años continuos o 15 discontinuos en cargos del
Anexo I (art. 9 inc. a) no pierde el régimen: se le reconoce la diferencia entre el haber del art.
10 y el de la Ley 24.241 en proporción al tiempo en cada uno. La reglamentación dice cómo:

- inc. a: el haber teórico de cada régimen, en la proporción de sus servicios. Acá es el suplemento
  (haber del régimen − haber general otorgado) por la parte del tiempo en cargos del régimen;
- inc. b: la edad y los años exigidos son el promedio de los de cada régimen, ponderado por los años
  en cada uno. Los años son 30 en los dos; la edad del régimen puede ser menor (escala de la Ley
  27.546 art. 15);
- inc. c: los servicios simultáneos se reparten por mitades entre los dos regímenes;
- inc. e: cada tope va sobre la parte de su régimen. El haber general ya llega acotado y el del
  régimen, con el límite del cargo;
- inc. g: la movilidad es una sola, la del régimen con más años;
- inc. h: solo para beneficios otorgados desde la Ley 27.546, que es lo único que modela Iusia.
"""

from dataclasses import dataclass
from datetime import date
from decimal import ROUND_CEILING, ROUND_HALF_UP, Decimal
from fractions import Fraction
from math import ceil

from motor import criterios, formato
from motor.servicios import Computo, Periodo, texto_tiempo, unir_periodos
from motor.tipos import Requisito, SolicitudHaberInicial

NORMA = "Ley 24.018 art. 10 bis · Res. SSS 10/2020 anexo I pt. 4"
EDAD_GENERAL = {"mujer": 60, "varon": 65}
"""Ley 24.241 art. 19."""
DIAS_POR_ANIO = Decimal("365.25")
REQUISITO = "Prorrata tempore"
AVISO = (
    "Sin los años en el cargo, el suplemento va en proporción al tiempo en cargos del régimen (Ley "
    "24.018 art. 10 bis). La movilidad es una sola: la del régimen con más años (Res. SSS 10/2020 "
    "anexo I pt. 4 g). Con servicios en otra caja de la reciprocidad, rigen su caja otorgante y la "
    "Res. SSS 363/81 (inc. a): Iusia no los suma a esta cuenta."
)


@dataclass(frozen=True)
class Prorrata:
    """El tiempo en cada régimen y la edad que se exige."""

    especial: Fraction
    general: Fraction
    unidad: str
    """"anios" con los años declarados; "dias" con los servicios marcados."""
    edad_regimen: int
    edad_general: int

    @property
    def fraccion(self) -> Fraction:
        return self.especial / (self.especial + self.general)

    def _anios(self, tiempo: Fraction) -> Decimal:
        if self.unidad == "anios":
            valor = Decimal(tiempo.numerator) / Decimal(tiempo.denominator)
        else:
            valor = Decimal(tiempo.numerator) / Decimal(tiempo.denominator) / DIAS_POR_ANIO
        return valor.quantize(Decimal("0.01"), ROUND_HALF_UP)

    @property
    def anios_regimen(self) -> Decimal:
        return self._anios(self.especial)

    @property
    def anios_general(self) -> Decimal:
        return self._anios(self.general)

    @property
    def porcentaje(self) -> Decimal:
        f = self.fraccion
        return (Decimal(f.numerator) * 100 / Decimal(f.denominator)).quantize(
            Decimal("0.01"), ROUND_HALF_UP
        )

    @property
    def edad(self) -> Fraction:
        f = self.fraccion
        return self.edad_regimen * f + self.edad_general * (1 - f)

    @property
    def meses_de_edad(self) -> int:
        """La edad exigida en meses, redondeada hacia arriba: nunca menos de lo que pide."""
        return ceil(self.edad * 12)

    @property
    def edad_exigida(self) -> Decimal:
        e = self.edad
        return (Decimal(e.numerator) / Decimal(e.denominator)).quantize(
            Decimal("0.01"), ROUND_CEILING
        )

    def suplemento(self, pleno: Decimal) -> Decimal:
        f = self.fraccion
        return formato.redondear(pleno * f.numerator / f.denominator)

    def formula(self) -> str:
        especial, general = (
            formato.decimal_coma(x.normalize()) for x in (self.anios_regimen, self.anios_general)
        )
        return f"{especial} / ({especial} + {general}) años"


def _dias(periodos: list[Periodo]) -> int:
    return sum((hasta - desde).days + 1 for desde, hasta in periodos)


def _interseccion(a: list[Periodo], b: list[Periodo]) -> list[Periodo]:
    """Los días que están en los dos conjuntos de períodos, ya unidos."""
    salida, i, j = [], 0, 0
    while i < len(a) and j < len(b):
        desde, hasta = max(a[i][0], b[j][0]), min(a[i][1], b[j][1])
        if desde <= hasta:
            salida.append((desde, hasta))
        if a[i][1] < b[j][1]:
            i += 1
        else:
            j += 1
    return salida


def tiempos(s: SolicitudHaberInicial, computo: Computo) -> tuple[Fraction, Fraction, str]:
    """El tiempo en cargos del régimen y en los demás servicios con aportes (inc. c)."""
    con_aportes = [x for x in s.servicios if x.con_aportes]
    suyos = [x for x in con_aportes if x.regimen_especial == "magistrado"]
    if suyos:
        especial = unir_periodos([(x.desde, x.hasta) for x in suyos])
        otros = unir_periodos([(x.desde, x.hasta) for x in con_aportes if x not in suyos])
        ambos = _dias(_interseccion(especial, otros))
        mitad = Fraction(ambos, 2)
        return (
            _dias(especial) - ambos + mitad,
            _dias(otros) - ambos + mitad,
            "dias",
        )
    anios = s.regimen_especial.anios_servicios_regimen or 0
    return Fraction(anios), Fraction(max(computo.anios_con_aportes - anios, 0)), "anios"


def prorrata(
    s: SolicitudHaberInicial, computo: Computo, en_el_cargo: Requisito, edad_regimen: int
) -> Prorrata | None:
    """La prorrata si el magistrado tiene años en el cargo, pero no los del art. 9 inc. a."""
    datos = s.regimen_especial
    if s.regimen != "magistrado" or en_el_cargo.cumple or not datos.anios_servicios_regimen:
        return None
    if datos.anios_servicios_regimen >= 10 and datos.anios_continuos_regimen is None:
        # Pueden ser 10 continuos: sin el dato no se prorratea, y el requisito pide cargarlo.
        return None
    especial, general, unidad = tiempos(s, computo)
    if especial <= 0 or especial + general <= 0:
        return None
    return Prorrata(especial, general, unidad, edad_regimen, EDAD_GENERAL[s.afiliado.sexo])


def edad_en_meses(nacimiento: date, al: date) -> int:
    meses = (al.year - nacimiento.year) * 12 + al.month - nacimiento.month
    return meses - 1 if al.day < nacimiento.day else meses


def requisitos(
    s: SolicitudHaberInicial,
    p: Prorrata,
    servicios: Requisito,
    en_el_cargo: Requisito,
    ultimo_cese: Requisito,
) -> list[Requisito]:
    """Los requisitos con la prorrata (criterio PRORRATA_TEMPORE_MAGISTRADOS)."""
    criterios.aplicar(criterios.PRORRATA_TEMPORE_MAGISTRADOS)
    tiene = edad_en_meses(s.afiliado.fecha_nacimiento, s.fecha_cese)
    exige = p.meses_de_edad
    if p.edad_regimen == p.edad_general:
        ponderada = f"la del régimen y la del régimen general son {p.edad_general}"
    else:
        ponderada = (
            f"{p.edad_regimen} del régimen y {p.edad_general} del general, ponderadas por los años "
            "en cada uno (Res. SSS 10/2020 anexo I pt. 4 b)"
        )
    return [
        Requisito(
            "Edad",
            tiene >= exige,
            f"{texto_tiempo(tiene)} al cese; se exigen {texto_tiempo(exige)}: {ponderada}.",
        ),
        servicios,
        Requisito(
            REQUISITO,
            True,
            f"{en_el_cargo.detalle[:-1]}: el suplemento va en proporción, el "
            f"{formato.decimal_coma(p.porcentaje)} % del tiempo (Ley 24.018 art. 10 bis).",
        ),
        ultimo_cese,
    ]


__all__ = ["AVISO", "NORMA", "Prorrata", "REQUISITO", "prorrata", "requisitos", "tiempos"]
