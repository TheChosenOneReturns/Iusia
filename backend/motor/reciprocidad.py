"""Servicios en otra caja: quién otorga el beneficio y qué parte paga ANSES (T-173, #468).

Hay dos sistemas, que se excluyen entre sí:

- **Decreto-Ley 9316/46**, para las cajas provinciales y municipales. Otorga una sola caja, la que
  tiene más años con aportes, y con igual cantidad elige el afiliado (Ley 24.241 art. 168; Decreto
  78/94 ap. 3). La que otorga aplica su ley como si todos los servicios y las remuneraciones fueran
  suyos (art. 7). Si es ANSES, el cálculo de siempre es el que corresponde: la PC cuenta los
  servicios de la reciprocidad (Ley 24.241 arts. 23 inc. b y 24) y la PAP también (Decreto 679/95,
  reglamentación del art. 30).
- **Resolución SSS 363/81**, cuando interviene una caja de profesionales. Cada caja calcula el
  haber teórico con su ley y paga la proporción del tiempo que reconoce, sin haber mínimo (arts. 5 y
  7). Si los requisitos se cumplen sin la caja profesional, ANSES paga por su cuenta (art. 13).

El haber teórico de ANSES cuenta todos los años como propios. Multiplicado por la proporción da la
PBU en proporción más la PC y la PAP de los años en ANSES: 1,5 % × total × (ANSES / total) es
1,5 % × ANSES. Así se calcula acá (criterio PRORRATA_CAJA_PROFESIONAL).

La Res. MTEySS 833/2006 mantiene los dos sistemas hasta que opere el Convenio 49/05.
"""

from collections.abc import Callable
from dataclasses import dataclass, replace
from decimal import Decimal
from fractions import Fraction
from typing import Literal

from motor import criterios, formato
from motor.insumos import cita_haberes, del_mes
from motor.servicios import (
    sumar_periodos,
    texto_meses,
    texto_tiempo,
    unir_periodos,
    verificar_fechas,
)
from motor.tipos import (
    Caja,
    ErrorDeSolicitud,
    OtraCaja,
    Paso,
    Requisito,
    Servicio,
    SolicitudHaberInicial,
    texto_decimal,
)
from motor.topes import FUENTE_BO, NORMA_TOPES, ConTopes

NORMA_9316 = "Ley 24.241 art. 168 · Decreto-Ley 9316/46 art. 7 · Decreto 78/94 ap. 3"
URL_9316 = "https://www.argentina.gob.ar/normativa/nacional/norma-639/actualizacion"
NORMA_363 = "Res. SSS 363/81 arts. 5 y 7"
NORMA_DEL_REPARTO = "Res. SSS 363/81 arts. 3, 5 y 7"
NORMA_POR_SU_CUENTA = "Res. SSS 363/81 art. 13"
URL_363 = "https://www.argentina.gob.ar/normativa/nacional/norma-61660/texto"

REQUISITO_CAJA = "Caja otorgante"
CON_EL_CONVENIO = ("jubilacion_ordinaria", "jubilacion_ley_27675")
"""Las jubilaciones del régimen general en que rige la Res. SSS 363/81: la ordinaria (art. 1) y la
de la Ley 27.675, que la Res. SSS 42/2022 art. 2 remite a ese convenio."""
PASO_CAJA = "Caja otorgante"
PASO_PROPORCION = "Proporción a cargo de ANSES"
ANIOS_PARA_OTORGAR = 10
"""En la Res. 363/81 puede otorgar cualquier caja con 10 años; sin ninguna, la de más tiempo."""
DIAS_DEL_ANIO = 360

AVISO_REMUNERACIONES = (
    "Cargá también las remuneraciones de la otra caja: ANSES las computa como propias "
    "(Decreto-Ley 9316/46 arts. 2 y 7)."
)
AVISO_RECONOCIMIENTO = (
    "Los servicios en otra caja cuentan si esa caja los reconoce (Decreto-Ley 9316/46 art. 1). "
    "Pedí el reconocimiento antes de iniciar el trámite."
)
AVISO_MORATORIA = (
    "Los meses de la Ley 27.705 no se cuentan para elegir la caja: regularizan aportes, no "
    "acreditan servicios. Si se contaran, el resultado sería otro. Los de la Ley 24.476 sí cuentan "
    "(Res. SSS 16/2010 art. 2)."
)
AVISO_EDAD_PRORRATEADA = (
    "La edad y los años que se exigen se prorratean con los de la caja profesional (Res. SSS "
    "363/81 art. 6). Iusia no tiene la ley de esa caja: evaluó los de ANSES. Confirmalos con ella."
)
AVISO_SOLO_ANSES = (
    "El haber es solo la parte de ANSES. Falta la de la otra caja, que la calcula con su propia "
    "ley. No incluye el bono ni el suplemento del 82 % del SMVM, y no se evalúan reclamos: ninguna "
    "norma leída dice cómo van en un haber en proporción."
)
AVISO_POR_SU_CUENTA = (
    "Si con los aportes en ANSES ya tiene derecho, ANSES paga el haber completo por su cuenta "
    "(Res. SSS 363/81 art. 13): en ese caso no cargues la otra caja."
)
AVISO_MATRICULA = (
    "El convenio exige cancelar la matrícula profesional en todo el país (Res. SSS 363/81 art. 11) "
    "y alcanza a las cajas adheridas (art. 1): confirmá que la caja lo esté."
)

Tiempos = dict[tuple[str, str], tuple[str | None, int]]
"""Cada caja, por (tipo, nombre normalizado): el nombre cargado y sus días con aportes."""
AVISOS_DE_LA_JUBILACION = (AVISO_SOLO_ANSES, AVISO_EDAD_PRORRATEADA, AVISO_MATRICULA)
AVISOS_DE_LA_CONTINGENCIA = (AVISO_SOLO_ANSES, AVISO_POR_SU_CUENTA, AVISO_MATRICULA)


@dataclass(frozen=True)
class CajaComputada:
    caja: Caja
    nombre: str | None
    dias: int
    puede_otorgar: bool

    def a_contrato(self) -> dict:
        datos: dict = {"caja": self.caja}
        if self.nombre:
            datos["nombre"] = self.nombre
        return datos | {"meses": self.dias // 30, "puede_otorgar": self.puede_otorgar}


@dataclass(frozen=True)
class Prorrata:
    """La parte de ANSES en la Res. SSS 363/81: su tiempo sobre el total, cada mes una vez. En la
    pensión de un jubilado que ya cobraba en proporción, el porcentaje de su beneficio."""

    fraccion: Fraction
    cuenta: str
    """Cómo se llega a la fracción, para las fórmulas."""
    meses_anses: int | None = None
    meses_total: int | None = None

    @classmethod
    def de_los_dias(cls, dias_anses: int, dias_total: int) -> "Prorrata":
        return cls(
            Fraction(dias_anses, dias_total),
            f"{texto_meses(dias_anses)} / {texto_meses(dias_total)}",
            dias_anses // 30,
            dias_total // 30,
        )

    @classmethod
    def del_porcentaje(cls, porcentaje: Decimal) -> "Prorrata":
        return cls(Fraction(porcentaje) / 100, f"{formato.decimal_coma(porcentaje)} %")

    def de(self, monto: Decimal) -> Decimal:
        exacto = Fraction(monto) * self.fraccion
        return formato.redondear(Decimal(exacto.numerator) / Decimal(exacto.denominator))

    @property
    def porcentaje(self) -> Decimal:
        return self.de(Decimal(100))

    def paso(self) -> Paso:
        return Paso(
            paso=PASO_PROPORCION,
            valor=texto_decimal(self.porcentaje),
            unidad="porcentaje",
            formula=f"{self.cuenta} (los de ANSES sobre el total, cada mes una vez)",
            norma=NORMA_363,
            fuente_url=URL_363,
        )

    def topes(self, sin_topes: Decimal, montos, paso: str = "Haber inicial") -> ConTopes:
        """El máximo en proporción. El haber mínimo no rige (art. 7 inc. a)."""
        maximo = self.de(montos.haber_maximo)
        haber = min(maximo, sin_topes)
        return ConTopes(
            sin_topes=sin_topes,
            haber=haber,
            tope="maximo" if sin_topes > maximo else "ninguno",
            paso=Paso(
                paso=f"{paso} (parte de ANSES)",
                valor=str(haber),
                unidad="pesos",
                formula=(
                    f"mín({formato.pesos(montos.haber_maximo)} × {self.cuenta}; "
                    f"{formato.pesos(sin_topes)}); el haber mínimo no rige"
                ),
                norma=f"{NORMA_363} · {NORMA_TOPES} · {cita_haberes(montos)}",
                fuente=FUENTE_BO,
                fuente_url=montos.fuente_url,
                insumos=del_mes(montos, "haber_maximo"),
            ),
        )

    def a_contrato(self) -> dict:
        return {
            "meses_anses": self.meses_anses,
            "meses_total": self.meses_total,
            "porcentaje": texto_decimal(self.porcentaje),
        }


@dataclass(frozen=True)
class Reciprocidad:
    sistema: Literal["decreto_ley_9316", "resolucion_363", "sin_convenio"]
    otorga: Literal["anses", "otra_caja", "a_opcion"]
    cajas: tuple[CajaComputada, ...]
    explicacion: str
    norma: str
    fuente_url: str
    prorrata: Prorrata | None = None
    advertencias: tuple[str, ...] = ()

    @property
    def requisito(self) -> Requisito | None:
        """Solo con una caja provincial: si otorga otra, en ANSES no hay beneficio."""
        if self.sistema != "decreto_ley_9316":
            return None
        return Requisito(REQUISITO_CAJA, self.otorga != "otra_caja", self.explicacion)

    @property
    def paso(self) -> Paso:
        return Paso(
            paso=PASO_CAJA,
            valor={
                "anses": "ANSES",
                "otra_caja": "otra caja",
                "a_opcion": "a opción del afiliado",
            }[self.otorga],
            unidad="texto",
            formula=self.explicacion,
            norma=self.norma,
            fuente_url=self.fuente_url,
        )

    def a_contrato(self) -> dict:
        """Esquema Reciprocidad de contracts/openapi.yaml."""
        datos: dict = {
            "sistema": self.sistema,
            "otorga": self.otorga,
            "cajas": [c.a_contrato() for c in self.cajas],
            "explicacion": self.explicacion,
            "norma": self.norma,
            "fuente_url": self.fuente_url,
        }
        if self.prorrata is not None:
            datos["prorrata"] = self.prorrata.a_contrato()
        return datos


def _clave(s: Servicio) -> tuple[str, str]:
    """Cada caja, por su tipo y su nombre. Sin nombre, las del mismo tipo son una sola."""
    return s.caja, " ".join((s.caja_nombre or "").casefold().split())


def _dias(servicios) -> int:
    periodos = unir_periodos([(s.desde, s.hasta) for s in servicios if s.con_aportes])
    return sumar_periodos(periodos).total_dias


def _tiempos(servicios) -> Tiempos:
    """El nombre cargado y los días con aportes de cada caja; ANSES, primero."""
    grupos: dict[tuple[str, str], list[Servicio]] = {("anses", ""): []}
    for s in servicios:
        if s.con_aportes:
            grupos.setdefault(_clave(s), []).append(s)
    return {
        clave: (next((s.caja_nombre for s in suyos if s.caja_nombre), None), _dias(suyos))
        for clave, suyos in grupos.items()
    }


def _tiempo(dias: int) -> str:
    return texto_tiempo(dias // 30)


def nombre_de(caja: str, nombre: str | None) -> str:
    if caja == "anses":
        return "ANSES"
    tipo = "la caja profesional" if caja == "profesional" else "la caja provincial o municipal"
    return f"{tipo} «{nombre}»" if nombre else tipo


def sin_aportes(servicios: tuple[Servicio, ...], salvo: Callable[[Servicio], bool]):
    """Los servicios, en su misma posición, con los demás sin aportes: así no cuentan y un rechazo
    sigue señalando el servicio que corresponde."""
    return tuple(s if salvo(s) else replace(s, con_aportes=False) for s in servicios)


def _acredita_servicios(s: Servicio) -> bool:
    return s.regimen_moratoria != "ley_27705"


def _la_de_mas_anios(servicios: tuple[Servicio, ...]) -> Reciprocidad | None:
    """El Decreto-Ley 9316/46. Sin servicios con aportes en otra caja, None."""
    tiempos = _tiempos([s for s in servicios if _acredita_servicios(s)])
    if len(tiempos) == 1:
        return None
    reciprocidad = _por_anios(tiempos)
    de_anses, de_otra = tiempos[("anses", "")][1], max(c.dias for c in reciprocidad.cajas[1:])
    con_moratoria = _dias([s for s in servicios if s.caja == "anses"])
    if (con_moratoria > de_otra) != (de_anses > de_otra):
        reciprocidad = replace(
            reciprocidad, advertencias=(*reciprocidad.advertencias, AVISO_MORATORIA)
        )
    return reciprocidad


def _por_anios(tiempos: Tiempos) -> Reciprocidad:
    criterios.aplicar(criterios.CAJA_OTORGANTE_POR_TIEMPO)
    de_anses = tiempos[("anses", "")][1]
    otra, (nombre, de_otra) = max(
        ((clave, dato) for clave, dato in tiempos.items() if clave[0] != "anses"),
        key=lambda par: par[1][1],
    )
    quien, mayor = nombre_de(otra[0], nombre), max(de_anses, de_otra)
    if de_anses > de_otra:
        otorga = "anses"
        explicacion = (
            f"Otorga ANSES: tiene {_tiempo(de_anses)} con aportes, contra {_tiempo(de_otra)} en "
            f"{quien}. Computa todos los servicios como propios."
        )
    elif de_anses == de_otra:
        otorga = "a_opcion"
        explicacion = (
            f"ANSES y {quien} tienen el mismo tiempo, {_tiempo(de_anses)}: elige el afiliado. El "
            "cálculo supone que elige ANSES."
        )
    else:
        otorga = "otra_caja"
        explicacion = (
            f"Otorga {quien}: tiene {_tiempo(de_otra)} con aportes, contra {_tiempo(de_anses)} en "
            "ANSES. Lo liquida con su propia ley; ANSES solo reconoce sus servicios."
        )
    avisos = [AVISO_RECONOCIMIENTO]
    if otorga != "otra_caja":
        avisos.append(AVISO_REMUNERACIONES)
    if de_anses != de_otra and de_anses // DIAS_DEL_ANIO == de_otra // DIAS_DEL_ANIO:
        avisos.append(
            f"En años enteros, ANSES y {quien} empatan. Iusia compara el tiempo exacto; la Ley "
            "24.241 art. 168 habla de «cantidad de años»: confirmá si se puede elegir."
        )
    return Reciprocidad(
        sistema="decreto_ley_9316",
        otorga=otorga,
        cajas=tuple(
            CajaComputada(clave[0], dato[0], dato[1], dato[1] == mayor)
            for clave, dato in tiempos.items()
        ),
        explicacion=explicacion,
        norma=NORMA_9316,
        fuente_url=URL_9316,
        advertencias=tuple(avisos),
    )


def _las_del_convenio(
    tiempos: Tiempos,
) -> tuple[CajaComputada, ...]:
    minimo = ANIOS_PARA_OTORGAR * DIAS_DEL_ANIO
    mayor = max(dias for _, dias in tiempos.values())
    alguna = mayor >= minimo
    return tuple(
        CajaComputada(clave[0], nombre, dias, dias >= minimo if alguna else dias == mayor)
        for clave, (nombre, dias) in tiempos.items()
    )


def _sin_la_profesional(
    servicios: tuple[Servicio, ...], por_anios: Reciprocidad | None, motivo: str
) -> Reciprocidad:
    if por_anios is not None:
        return replace(por_anios, advertencias=(*por_anios.advertencias, motivo))
    return Reciprocidad(
        sistema="sin_convenio",
        otorga="anses",
        cajas=_las_del_convenio(_tiempos(servicios)),
        explicacion=motivo,
        norma=NORMA_POR_SU_CUENTA,
        fuente_url=URL_363,
    )


def _en_proporcion(servicios: tuple[Servicio, ...]) -> Reciprocidad:
    criterios.aplicar(criterios.PRORRATA_CAJA_PROFESIONAL)
    reciprocidad = _proporcion(_tiempos(servicios), _dias(servicios), AVISOS_DE_LA_JUBILACION)
    if simultaneos := sum(c.dias for c in reciprocidad.cajas) - _dias(servicios):
        aviso = (
            f"Hay {texto_meses(simultaneos)} con aportes en más de una caja a la vez. En el total "
            "cuentan una sola vez, y acá van a la parte de ANSES. Si son cinco años seguidos o "
            "más, también aumentan la parte de la otra caja (Res. SSS 363/81 art. 7 inc. a)."
        )
        reciprocidad = replace(reciprocidad, advertencias=(*reciprocidad.advertencias, aviso))
    return reciprocidad


def _proporcion(tiempos: Tiempos, total: int, avisos: tuple[str, ...]) -> Reciprocidad:
    cajas = _las_del_convenio(tiempos)
    de_anses = cajas[0].dias
    prorrata = Prorrata.de_los_dias(de_anses, total)
    eligen = [nombre_de(c.caja, c.nombre) for c in cajas if c.puede_otorgar]
    inicio = (
        f"El trámite se inicia en {eligen[0]}"
        if len(eligen) == 1
        else f"El trámite se puede iniciar en {', en '.join(eligen[:-1])} o en {eligen[-1]}"
    )
    otorga = "a_opcion" if len(eligen) > 1 else "anses" if cajas[0].puede_otorgar else "otra_caja"
    return Reciprocidad(
        sistema="resolucion_363",
        otorga=otorga,
        cajas=cajas,
        explicacion=(
            f"Cada caja paga su parte. La de ANSES es el "
            f"{formato.decimal_coma(prorrata.porcentaje)} % de su haber: {_tiempo(de_anses)} de "
            f"un total de {_tiempo(total)}. {inicio}."
        ),
        norma=NORMA_DEL_REPARTO,
        fuente_url=URL_363,
        prorrata=prorrata,
        advertencias=avisos,
    )


def de_los_meses(meses_anses: int, otras: tuple[OtraCaja, ...]) -> Reciprocidad:
    """El reparto con los meses declarados de cada caja, sin simultáneos: el retiro por invalidez
    y la pensión no reciben servicios. Con una caja profesional rige la Res. 363/81, que alcanza a
    la invalidez y a la pensión (art. 1); si no, el Decreto-Ley 9316/46."""
    tiempos: Tiempos = {("anses", ""): (None, meses_anses * 30)}
    for otra in otras:
        clave = (otra.caja, " ".join((otra.nombre or "").casefold().split()))
        nombre, dias = tiempos.get(clave, (otra.nombre, 0))
        tiempos[clave] = (nombre or otra.nombre, dias + otra.meses * 30)
    if all(otra.caja != "profesional" for otra in otras):
        return _por_anios(tiempos)
    criterios.aplicar(criterios.PRORRATA_EN_INVALIDEZ_Y_PENSION)
    total = sum(dias for _, dias in tiempos.values())
    return _proporcion(tiempos, total, AVISOS_DE_LA_CONTINGENCIA)


def repartir_entre_cajas(
    s: SolicitudHaberInicial, cumple: Callable[[SolicitudHaberInicial], bool]
) -> tuple[SolicitudHaberInicial, Reciprocidad | None]:
    """La solicitud con los servicios que cuentan para los requisitos, y cómo se reparte el
    beneficio. Sin servicios con aportes en otra caja, la misma solicitud y None.

    `cumple` dice si una solicitud reúne los requisitos de la ley de ANSES: con una caja
    profesional, si se reúnen sin ella no hace falta el convenio."""
    con_aportes = [x for x in s.servicios if x.con_aportes]
    if all(x.caja == "anses" for x in con_aportes):
        return s, None
    verificar_fechas(s.servicios)
    if not any(x.caja == "anses" for x in con_aportes):
        raise ErrorDeSolicitud(
            "Ningún servicio con aportes es de ANSES: el beneficio lo otorga la otra caja, con su "
            "propia ley.",
            "servicios",
        )
    if not any(x.caja == "profesional" for x in con_aportes):
        return s, _la_de_mas_anios(s.servicios)
    sin = replace(s, servicios=sin_aportes(s.servicios, lambda x: x.caja != "profesional"))
    por_anios = _la_de_mas_anios(sin.servicios)
    if s.prestacion not in CON_EL_CONVENIO or s.regimen != "general":
        return sin, _sin_la_profesional(
            s.servicios,
            por_anios,
            "Los servicios en la caja profesional no se cuentan: el convenio de la Res. SSS 363/81 "
            "es para la jubilación ordinaria (art. 1), también la de la Ley 27.675 (Res. SSS "
            "42/2022 art. 2), y no para la edad avanzada ni un régimen especial.",
        )
    if (por_anios is None or por_anios.otorga != "otra_caja") and cumple(sin):
        return sin, _sin_la_profesional(
            s.servicios,
            por_anios,
            "Los requisitos se cumplen sin la caja profesional: ANSES paga el haber completo por "
            "su cuenta y no computa esos servicios. La otra caja paga aparte si también se cumplen "
            "los suyos (Res. SSS 363/81 art. 13).",
        )
    return s, _en_proporcion(s.servicios)


def solo_de_anses(servicios: tuple[Servicio, ...]) -> tuple[Servicio, ...]:
    return sin_aportes(servicios, lambda s: s.caja == "anses")


def con_la_caja(
    requisitos: list[Requisito] | tuple[Requisito, ...], reciprocidad: Reciprocidad | None
) -> list[Requisito]:
    """Los requisitos de la prestación y, con una caja provincial, si otorga ANSES."""
    propio = reciprocidad.requisito if reciprocidad is not None else None
    return [*requisitos, *([propio] if propio is not None else [])]
