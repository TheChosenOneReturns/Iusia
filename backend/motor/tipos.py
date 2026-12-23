"""Entradas y salidas del motor. Reflejan los esquemas de contracts/openapi.yaml."""

from collections.abc import Callable, Iterator
from contextlib import AbstractContextManager, contextmanager
from dataclasses import dataclass, field, replace
from datetime import date
from decimal import ROUND_HALF_UP, Context, Decimal, localcontext
from typing import TYPE_CHECKING, Literal

from motor.insumos import Insumo

if TYPE_CHECKING:
    from motor.actualizacion import DetallePromedio
    from motor.analisis_haber import Alternativa, CriterioJudicial, NetoEstimado
    from motor.garantias import BonoPrevisional, SuplementoSmvm
    from motor.reciprocidad import Reciprocidad
    from motor.topes_del_haber import TopesDelHaber
    from motor.zona_austral import BonificacionZonaAustral

Sexo = Literal["mujer", "varon"]
TipoServicio = Literal["dependencia", "autonomo"]
Prestacion = Literal["jubilacion_ordinaria", "edad_avanzada", "jubilacion_ley_27675"]
CriterioActualizacion = Literal["oficial", "judicial_isbic"]
ModoPromedio = Literal["ultimas_120_remuneraciones", "ultimos_10_anios_calendario"]
Unidad = Literal["pesos", "anios", "coeficiente", "porcentaje", "texto"]
TopeAplicado = Literal["ninguno", "minimo", "maximo"]
Regimen = Literal[
    "general", "docente", "docente_universitario", "investigador", "magistrado", "servicio_exterior"
]
RegimenEspecial = Literal[
    "docente", "docente_universitario", "investigador", "magistrado", "servicio_exterior"
]
Caja = Literal["anses", "provincial", "profesional"]
"""`provincial` es una caja provincial o municipal de la reciprocidad; `profesional`, la de una
profesión (abogados, médicos)."""


@dataclass(frozen=True)
class OtraCaja:
    """Meses con aportes en otra caja, para el retiro y la pensión, que no reciben servicios."""

    caja: Literal["provincial", "profesional"]
    meses: int
    nombre: str | None = None


RegimenDiferencial = Literal["tareas_penosas", "construccion", "rural", "discapacidad", "ceguera"]
MetodoDiferencial = Literal["prorrateo", "requisitos_propios", "prorrateo_subsidiario"]
ModalidadDiferencial = Literal["dependencia", "autonomo", "cualquiera"]
ActividadDiferencial = Literal[
    "ley_26494",
    "ley_26727",
    "decreto_4257_art1_a",
    "decreto_4257_art1_b",
    "decreto_4257_art1_c",
    "decreto_4257_art1_d",
    "decreto_4257_art1_e",
    "decreto_4257_art1_f",
    "decreto_4257_art2_a",
    "decreto_4257_art2_b",
    "decreto_4257_art3",
    "decreto_4257_art4",
    "decreto_937_74",
    "decreto_3176_71",
    "decreto_3555_72",
    "decreto_8746_72",
    "decreto_4645_72",
    "decreto_710_73",
    "decreto_1851_73",
    "decreto_2371_73",
    "decreto_1967_73",
    "decreto_6730_68",
    "decreto_182_74",
    "decreto_2135_74",
    "decreto_2136_74",
    "decreto_2137_74",
    "decreto_992_75",
    "decreto_1852_75",
    "ley_20740_dependencia",
    "ley_20740_autonomo",
    "decreto_14_87",
    "ley_20475_dependencia",
    "ley_20475_autonomo",
    "ley_20888",
]
"""Actividades del catálogo de regímenes diferenciales (motor/regimenes_diferenciales.py)."""
CategoriaHorasVuelo = Literal[
    "trabajo_aereo", "instructor_inspector", "piloto_solo", "pilotos_alternados", "auxiliar"
]
"""Funciones del Decreto 4257/68 art. 3 (motor/computo_diferencial.py)."""
RequisitosAplicados = Literal["regimen_diferencial", "regimen_general"]
AlcanceTitulo = Literal["sin_deduccion", "sin_tope_maximo"]
"""Efectos de un título de ejecución sobre el haber de un régimen especial (#88)."""
EscalaDeduccion = Literal["res_sss_6_2009", "ley_25239"]
MetodoEspecial = Literal["suplemento", "simultaneidad", "prorrata_tempore"]

CENTAVO = Decimal("0.01")
PRECISION = Context(prec=120)
"""El mayor importe admitido, con las trece cifras que baja la moneda más antigua, entra."""


class ErrorDeSolicitud(ValueError):
    """La solicitud no permite calcular (datos incoherentes o faltantes).

    `campo` es el dato que hay que corregir, con su ruta en la solicitud del contrato: puntos y la
    posición desde 0 (`servicios.2.hasta`). La API lo informa en `detalles` para que la pantalla
    lleve a ese campo. No tiene valor por defecto a propósito: si el rechazo depende de varios datos
    y no hay uno solo para señalar, va `None`.

    El mensaje lo lee el usuario: nombra los datos como lo diría un abogado, no con su clave."""

    def __init__(self, mensaje: str, campo: str | None) -> None:
        super().__init__(mensaje)
        self.campo = campo


@contextmanager
def ubicar(ruta: Callable[[str], str | None]) -> Iterator[None]:
    """Pasa el campo de un rechazo a la solicitud que se procesa, cuando el cálculo que lo da
    trabaja con una parte de ella o con datos tomados de otro lado."""
    try:
        yield
    except ErrorDeSolicitud as error:
        if error.campo is not None:
            error.campo = ruta(error.campo)
        raise


def dentro_de(grupo: str, salvo: tuple[str, ...] = ()) -> AbstractContextManager[None]:
    """Los campos de los rechazos son de `grupo` (`causante.haber`), menos los de `salvo`."""
    return ubicar(lambda campo: campo if campo in salvo else f"{grupo}.{campo}")


@dataclass(frozen=True)
class Hijos:
    """Cómputo de años por hijos (Decreto 475/2021). Solo aplica a mujeres."""

    nacidos: int = 0
    adoptados: int = 0
    con_discapacidad: int = 0
    con_auh: int = 0


@dataclass(frozen=True)
class Afiliado:
    sexo: Sexo
    fecha_nacimiento: date
    hijos: Hijos = field(default_factory=Hijos)


@dataclass(frozen=True)
class DeclaracionInsalubridad:
    """Acto de la administración del trabajo que declaró insalubre el lugar del servicio (esquema
    DeclaracionInsalubridad)."""

    fecha: date
    norma: str


@dataclass(frozen=True)
class HorasVuelo:
    """Horas de vuelo efectivo de un servicio, en una función (esquema HorasVuelo)."""

    categoria: CategoriaHorasVuelo
    horas: int


@dataclass(frozen=True)
class Servicio:
    desde: date
    hasta: date
    tipo: TipoServicio
    con_aportes: bool = True
    regimen_diferencial: RegimenDiferencial | None = None
    """Sin régimen diferencial, el servicio es común."""
    moratoria: bool = False
    """Regularizado por moratoria: no es aporte efectivo para el art. 125 bis."""
    regimen_moratoria: Literal["ley_24476", "ley_27705"] | None = None
    """Con régimen, los meses cuentan solo para el requisito de servicios, no para PC ni PAP
    (Ley 27.705 arts. 7 y 17). Para la Ley 24.476 es un criterio provisorio, hasta cargar la renta
    de la categoría mínima de autónomos."""
    declaracion_insalubridad: DeclaracionInsalubridad | None = None
    """Solo en tareas penosas: los meses anteriores a la declaración se computan igual en el
    régimen, con un aviso (criterio INSALUBRIDAD_ANTERIOR_A_LA_DECLARACION, issue #94)."""
    actividad_diferencial: ActividadDiferencial | None = None
    """La actividad de este servicio, en un caso con más de una. Sin ella vale la de la solicitud,
    si es del mismo régimen (T-140)."""
    horas_vuelo: tuple[HorasVuelo, ...] = ()
    """Solo en aeronavegantes (`decreto_4257_art3`): suman años para los requisitos."""
    regimen_especial: RegimenEspecial | None = None
    """El régimen especial en el que se prestó (T-169): de acá salen sus años."""
    frente_a_alumnos: bool = False
    escuela_desfavorable: bool = False
    """Muy desfavorable o de educación especial: 4 años por cada 3, solo en el docente."""
    caja: Caja = "anses"
    """Dónde se hicieron los aportes (T-172): decide qué caja otorga o qué parte paga ANSES."""
    caja_nombre: str | None = None
    """Distingue dos cajas del mismo tipo."""


@dataclass(frozen=True)
class RequisitosDiferenciales:
    """Edad y años que exige el régimen diferencial, declarados por el usuario (esquema
    RequisitosDiferencialesSolicitud): tareas penosas, discapacidad y ceguera sin una actividad del
    catálogo."""

    edad: int
    anios_servicios: int


@dataclass(frozen=True)
class ImporteOriginal:
    """Una remuneración en la moneda en que se cargó (esquema ImporteOriginal, T-238)."""

    moneda: str
    remuneracion: Decimal
    sac: Decimal
    unidades_por_peso: Decimal

    def __add__(self, otra: "ImporteOriginal") -> "ImporteOriginal":
        """Dos empleos del mismo mes, en la misma moneda."""
        return replace(
            self, remuneracion=self.remuneracion + otra.remuneracion, sac=self.sac + otra.sac
        )

    def a_contrato(self) -> dict:
        datos = {"moneda": self.moneda, "remuneracion": texto_monto(self.remuneracion)}
        if self.sac:
            datos["sac"] = texto_monto(self.sac)
        return datos | {"unidades_por_peso": format(self.unidades_por_peso, "f")}


@dataclass(frozen=True)
class Remuneracion:
    """Dependencia: remuneración sujeta a aportes del mes. Autónomo: renta de referencia de la
    categoría vigente al cese (Res. SSS 3/2021, ap. 6).

    `sac` es la parte de `monto` que es SAC (T-37): no se computa en los promedios. Los dos van en
    pesos y sin redondear. Si se cargaron en una moneda anterior, `original` los tiene como llegaron
    (`motor.moneda_original`).
    """

    periodo: str
    monto: Decimal
    tipo: TipoServicio = "dependencia"
    sac: Decimal = Decimal(0)
    original: ImporteOriginal | None = None

    @property
    def computable(self) -> Decimal:
        """Lo que entra al promedio: el monto sin el SAC (Ley 24.241 art. 24 inc. a)."""
        return self.monto - self.sac


@dataclass(frozen=True)
class CargoEspecial:
    """Un cargo del régimen especial en un período (esquema CargoRegimenEspecial)."""

    cargo: str
    desde: date
    hasta: date
    remuneracion: Decimal
    """Remuneración del cargo sujeta a aportes, al valor vigente al cese."""


@dataclass(frozen=True)
class Simultaneidad:
    """Docente universitario con servicios simultáneos (esquema SimultaneidadUniversitaria)."""

    mejor_cargo: CargoEspecial
    horas_semanales: int
    periodos: tuple[tuple[date, date], ...]


@dataclass(frozen=True)
class TituloEjecucion:
    """Sentencia firme que gobierna el haber (esquema TituloEjecucionEspecial)."""

    tribunal: str
    autos: str
    fecha_sentencia: date
    fecha_firmeza: date
    alcance: tuple[AlcanceTitulo, ...]
    fuente: str


@dataclass(frozen=True)
class DatosRegimenEspecial:
    """Datos propios de un régimen especial (esquema RegimenEspecialSolicitud).

    La base llega como `base` (la remuneración del cargo al cese en docentes e investigador, o el
    promedio de las últimas 120 remuneraciones, ya actualizado, en magistrado y servicio exterior),
    como `cargos` o, en el docente universitario con servicios simultáneos, en `simultaneidad`.
    """

    base: Decimal | None = None
    anios_servicios_regimen: int | None = None
    anios_frente_a_alumnos: int | None = None
    anios_escuelas_desfavorables: int | None = None
    """Docente: años en escuelas muy desfavorables o de educación especial (4 por 3)."""
    ultimo_cese_en_regimen: bool | None = None
    remuneracion_cargo_cese: Decimal | None = None
    """Magistrado y servicio exterior con `base`: la remuneración del cargo al cese (límite)."""
    cargos: tuple[CargoEspecial, ...] = ()
    anios_continuos_regimen: int | None = None
    ultimos_cinco_anios_en_el_pais: bool | None = None
    simultaneidad: Simultaneidad | None = None
    titulo: TituloEjecucion | None = None


@dataclass(frozen=True)
class DatosContingencia:
    """El régimen especial en la invalidez y la pensión (esquema RegimenEspecialContingencia).

    En actividad, la base llega como `base` (remuneración del cargo o promedio, según el régimen) o
    como `cargos`. De un causante jubilado solo llegan el suplemento que cobraba y el título.
    """

    en_funciones: bool | None = None
    base: Decimal | None = None
    cargos: tuple[CargoEspecial, ...] = ()
    fecha_cese: date | None = None
    """Retiro con `cargos`: último día con sueldo; sin ella, la fecha de la invalidez."""
    suplemento: Decimal | None = None
    titulo: TituloEjecucion | None = None


@dataclass(frozen=True)
class SolicitudHaberInicial:
    periodo_alta: str
    fecha_cese: date
    prestacion: Prestacion
    afiliado: Afiliado
    servicios: tuple[Servicio, ...]
    remuneraciones: tuple[Remuneracion, ...] = ()
    promedio_actualizado: Decimal | None = None
    """Modo simulación: el promedio de las dos clases de servicios o, con `promedio_autonomo`, el de
    dependencia."""
    promedio_autonomo: Decimal | None = None
    """Modo simulación: el promedio de las rentas de referencia de autónomo (T-218)."""
    criterio_actualizacion: CriterioActualizacion = "oficial"
    regimen: Regimen = "general"
    regimen_especial: DatosRegimenEspecial | None = None
    requisitos_diferenciales: RequisitosDiferenciales | None = None
    actividad_diferencial: ActividadDiferencial | None = None
    """Actividad del catálogo: fija la edad y los años del régimen diferencial (#94)."""
    fecha_solicitud: date | None = None
    """La usan la ventana de la construcción (Res. SSS 18/2009: cese o solicitud), la edad de la
    PUAM y los requisitos de la Ley 27.675, que se miden ese día."""
    fecha_diagnostico: date | None = None
    """Solo con la jubilación de la Ley 27.675 (art. 25 inc. c). Nunca qué enfermedad es."""
    otras_prestaciones: Decimal | None = None
    """Lo que declara cobrar de otras prestaciones: entra en el H del bono (T-45) y en el control de
    la PUAM, que distingue un cero de un dato que falta (`None`)."""
    zona_austral: str | None = None
    """Zona de residencia para la bonificación de la Ley 19.485 (T-67)."""
    detalle_promedio: bool = False
    """Pide el promedio de dependencia mes por mes en el resultado (T-85). No cambia importes."""
    modo_promedio: ModoPromedio = "ultimas_120_remuneraciones"
    """Cómo se eligen los 120 meses de dependencia: últimas 120 o últimos 10 años calendario."""


@dataclass(frozen=True)
class Paso:
    paso: str
    valor: str
    unidad: Unidad
    formula: str
    norma: str
    fuente: str | None = None
    fuente_url: str | None = None
    insumos: tuple[Insumo, ...] = ()
    """Los valores de tablas oficiales que usó (B-12)."""

    def a_contrato(self) -> dict:
        datos = {
            "paso": self.paso,
            "valor": self.valor,
            "unidad": self.unidad,
            "formula": self.formula,
            "norma": self.norma,
        }
        if self.fuente:
            datos["fuente"] = self.fuente
        if self.fuente_url:
            datos["fuente_url"] = self.fuente_url
        if self.insumos:
            datos["insumos"] = [i.a_contrato() for i in self.insumos]
        return datos


@dataclass(frozen=True)
class Requisito:
    requisito: str
    cumple: bool
    detalle: str


@dataclass(frozen=True)
class RequisitosPropios:
    """Requisitos de un régimen especial, con los pasos y los avisos que los explican."""

    requisitos: tuple[Requisito, ...]
    pasos: tuple[Paso, ...] = ()
    advertencias: tuple[str, ...] = ()


def texto_decimal(valor: Decimal) -> str:
    """Texto con dos decimales y punto ("5.71"): montos, porcentajes y años del contrato.

    Redondea mitad hacia arriba, como ANSES, sin depender del contexto decimal del hilo: por
    defecto redondea al par, también en `f"{valor:.2f}"`. Nunca devuelve "-0.00", que no cumple
    `MontoNoNegativo`.
    """
    redondeado = valor.quantize(CENTAVO, rounding=ROUND_HALF_UP)
    return str(abs(redondeado) if redondeado.is_zero() else redondeado)


def texto_monto(valor: Decimal) -> str:
    """Monto del contrato: texto decimal con dos decimales ("1253182.22")."""
    return texto_decimal(valor)


def texto_exacto(valor: Decimal) -> str:
    """Sin redondear, sin ceros de más y con dos decimales por lo menos: "500.00", "0.0000125"."""
    with localcontext(PRECISION):
        entero, _, decimales = format(valor.normalize(), "f").partition(".")
    return f"{entero}.{decimales.ljust(2, '0')}"


@dataclass(frozen=True)
class ResultadoRegimenEspecial:
    """Desglose del régimen especial (esquema RegimenEspecialResultado)."""

    regimen: Regimen
    porcentaje: Decimal
    base: Decimal
    haber_regimen: Decimal
    haber_general: Decimal
    suplemento: Decimal
    haber_general_otorgado: Decimal | None = None
    """H_gen acotado por el mínimo y el máximo; solo sale si difiere de `haber_general`."""
    limite: Decimal | None = None
    deduccion: Decimal | None = None
    escala_deduccion: EscalaDeduccion | None = None
    metodo: MetodoEspecial = "suplemento"
    simultaneidad: "ResultadoSimultaneidad | None" = None
    titulo_ejecucion: tuple[AlcanceTitulo, ...] = ()
    prorrata_tempore: "ResultadoProrrataTempore | None" = None

    def a_contrato(self) -> dict:
        datos = {
            "regimen": self.regimen,
            "porcentaje": format(self.porcentaje, "f"),
            "base": texto_monto(self.base),
            "haber_regimen": texto_monto(self.haber_regimen),
            "haber_general": texto_monto(self.haber_general),
            "suplemento": texto_monto(self.suplemento),
        }
        if self.metodo != "suplemento":
            datos["metodo"] = self.metodo
        otorgado = self.haber_general_otorgado
        if otorgado is not None and otorgado != self.haber_general:
            datos["haber_general_otorgado"] = texto_monto(otorgado)
        if self.limite is not None:
            datos["limite"] = texto_monto(self.limite)
        if self.deduccion is not None:
            datos["deduccion"] = texto_monto(self.deduccion)
            datos["escala_deduccion"] = self.escala_deduccion
        if self.simultaneidad is not None:
            datos["simultaneidad"] = self.simultaneidad.a_contrato()
        if self.prorrata_tempore is not None:
            datos["prorrata_tempore"] = self.prorrata_tempore.a_contrato()
        if self.titulo_ejecucion:
            datos["titulo_ejecucion"] = list(self.titulo_ejecucion)
        return datos


@dataclass(frozen=True)
class ResultadoProrrataTempore:
    """El magistrado sin los años en el cargo (esquema ProrrataTempore, T-182)."""

    anios_regimen: Decimal
    anios_general: Decimal
    porcentaje: Decimal
    suplemento_pleno: Decimal
    edad_exigida: Decimal

    def a_contrato(self) -> dict:
        return {
            "anios_regimen": format(self.anios_regimen, "f"),
            "anios_general": format(self.anios_general, "f"),
            "porcentaje": format(self.porcentaje, "f"),
            "suplemento_pleno": texto_monto(self.suplemento_pleno),
            "edad_exigida": format(self.edad_exigida, "f"),
        }


@dataclass(frozen=True)
class ResultadoRegimenEspecialPension:
    """Desglose de la pensión del grupo (esquema RegimenEspecialPensionResultado)."""

    regimen: Regimen
    haber_regimen: Decimal
    porcentaje_grupo: Decimal
    pension_regimen: Decimal
    porcentaje: Decimal | None = None
    """Con `base`, solo si el causante estaba en actividad."""
    base: Decimal | None = None
    pension_general: Decimal | None = None
    suplemento: Decimal | None = None
    deduccion: Decimal | None = None
    escala_deduccion: EscalaDeduccion | None = None
    titulo_ejecucion: tuple[AlcanceTitulo, ...] = ()

    def a_contrato(self) -> dict:
        datos: dict = {"regimen": self.regimen}
        if self.porcentaje is not None:
            datos["porcentaje"] = format(self.porcentaje, "f")
        if self.base is not None:
            datos["base"] = texto_monto(self.base)
        datos |= {
            "haber_regimen": texto_monto(self.haber_regimen),
            "porcentaje_grupo": format(self.porcentaje_grupo.normalize(), "f"),
            "pension_regimen": texto_monto(self.pension_regimen),
        }
        for campo in ("pension_general", "suplemento", "deduccion"):
            valor = getattr(self, campo)
            if valor is not None:
                datos[campo] = texto_monto(valor)
        if self.escala_deduccion is not None:
            datos["escala_deduccion"] = self.escala_deduccion
        if self.titulo_ejecucion:
            datos["titulo_ejecucion"] = list(self.titulo_ejecucion)
        return datos


@dataclass(frozen=True)
class ResultadoSimultaneidad:
    """Adicional por servicios universitarios simultáneos (esquema SimultaneidadResultado)."""

    anios: int
    porcentaje: Decimal
    remuneracion_mejor_cargo: Decimal
    adicional: Decimal

    def a_contrato(self) -> dict:
        return {
            "anios": self.anios,
            "porcentaje": format(self.porcentaje, "f"),
            "remuneracion_mejor_cargo": texto_monto(self.remuneracion_mejor_cargo),
            "adicional": texto_monto(self.adicional),
        }


@dataclass(frozen=True)
class ActividadComputada:
    """Una actividad diferencial y el tiempo que se le computó (esquema
    ActividadDiferencialComputada)."""

    regimen: RegimenDiferencial
    actividad: ActividadDiferencial | None
    """None si la edad y los años salen de `requisitos_diferenciales`."""
    edad: int
    anios_servicios: int
    meses: int
    meses_bonificados: int | None
    """Solo en aeronavegantes y en la Antártida."""
    meses_computados: int
    anios_equivalentes: Decimal

    def a_contrato(self) -> dict:
        datos: dict = {"regimen": self.regimen}
        if self.actividad is not None:
            datos["actividad"] = self.actividad
        datos |= {
            "edad": self.edad,
            "anios_servicios": self.anios_servicios,
            "meses": self.meses,
        }
        if self.meses_bonificados is not None:
            datos["meses_bonificados"] = self.meses_bonificados
        datos["meses_computados"] = self.meses_computados
        datos["anios_equivalentes"] = texto_decimal(self.anios_equivalentes)
        return datos


@dataclass(frozen=True)
class ResultadoRegimenDiferencial:
    """Límites usados para los requisitos diferenciales (esquema RegimenDiferencialResultado)."""

    regimen: RegimenDiferencial | None
    """None con dos o más actividades prorrateadas, como `edad_regimen` y `anios_regimen`."""
    metodo: MetodoDiferencial
    edad_general: int
    anios_generales: int
    edad_regimen: int | None
    anios_regimen: int | None
    meses_comunes: int
    meses_en_regimen: int
    edad_exigida: Decimal
    anios_equivalentes: Decimal | None = None
    actividad: ActividadDiferencial | None = None
    """Solo si llegó en la solicitud (`actividad_diferencial`)."""
    requisitos_aplicados: RequisitosAplicados = "regimen_diferencial"
    meses_ventana: int | None = None
    """Meses calendario que se revisan: 180 (construcción) o 120 (Ley 20.475)."""
    meses_en_ventana: int | None = None
    fin_ventana: date | None = None
    """Último día de la ventana: el cese o, en construcción, la solicitud si da más meses."""
    anios_compensados: int | None = None
    """Años de servicios que compensa el exceso de edad en el prorrateo rural (2 × 1)."""
    actividades: tuple[ActividadComputada, ...] = ()
    """Con dos o más actividades, o con tiempo bonificado."""

    def a_contrato(self) -> dict:
        datos: dict = {}
        if self.regimen is not None:
            datos["regimen"] = self.regimen
        if self.actividad is not None:
            datos["actividad"] = self.actividad
        datos["metodo"] = self.metodo
        if self.requisitos_aplicados != "regimen_diferencial":
            datos["requisitos_aplicados"] = self.requisitos_aplicados
        datos |= {
            "edad_general": self.edad_general,
            "anios_generales": self.anios_generales,
        }
        if self.regimen is not None:
            datos |= {"edad_regimen": self.edad_regimen, "anios_regimen": self.anios_regimen}
        datos |= {
            "meses_comunes": self.meses_comunes,
            "meses_en_regimen": self.meses_en_regimen,
        }
        if self.actividades:
            datos["actividades"] = [a.a_contrato() for a in self.actividades]
        if self.meses_ventana is not None:
            datos["meses_ventana"] = self.meses_ventana
            datos["meses_en_ventana"] = self.meses_en_ventana
            if self.fin_ventana is not None:
                datos["fin_ventana"] = self.fin_ventana.isoformat()
        if self.anios_equivalentes is not None:
            datos["anios_equivalentes"] = texto_decimal(self.anios_equivalentes)
        if self.anios_compensados is not None:
            datos["anios_compensados"] = self.anios_compensados
        datos["edad_exigida"] = texto_decimal(self.edad_exigida)
        return datos


@dataclass(frozen=True)
class ResultadoHaberInicial:
    periodo_alta: str
    haber_inicial: Decimal
    haber_sin_topes: Decimal
    tope_aplicado: TopeAplicado
    pbu: Decimal
    pc: Decimal
    pap: Decimal
    anios_pc: int
    anios_pap: int
    promedio_actualizado: Decimal
    haber_minimo: Decimal
    haber_maximo: Decimal
    requisitos: tuple[Requisito, ...]
    trazabilidad: tuple[Paso, ...]
    advertencias: tuple[str, ...]
    version_datos: str
    regimen_especial: ResultadoRegimenEspecial | None = None
    regimen_diferencial: ResultadoRegimenDiferencial | None = None
    suplemento_smvm: "SuplementoSmvm | None" = None
    bono_previsional: "BonoPrevisional | None" = None
    bonificacion_zona_austral: "BonificacionZonaAustral | None" = None
    tasa_sustitucion: Decimal | None = None
    neto_estimado: "NetoEstimado | None" = None
    alternativas: tuple["Alternativa", ...] = ()
    criterios_judiciales: tuple["CriterioJudicial", ...] = ()
    detalle_promedio: "DetallePromedio | None" = None
    reciprocidad: "Reciprocidad | None" = None
    """Solo con servicios con aportes en otra caja."""
    topes: "TopesDelHaber | None" = None
    """Para medir cada tope en el comparativo (T-196). La respuesta del haber no los trae. Falta en
    un régimen especial y en un haber en proporción."""
    con_suplemento: bool = False
    """Tiene derecho al suplemento del art. 125 bis, aunque el alta sea anterior a 2018: para los
    meses que siguen, en el comparativo (T-222). La respuesta del haber no lo trae."""

    @property
    def cumple_requisitos(self) -> bool:
        return all(r.cumple for r in self.requisitos)

    @property
    def total_mensual(self) -> Decimal:
        """Haber inicial + suplemento del art. 125 bis + bonificación por zona austral + bono."""
        total = self.haber_inicial
        if self.suplemento_smvm is not None:
            total += self.suplemento_smvm.monto
        if self.bonificacion_zona_austral is not None:
            total += self.bonificacion_zona_austral.monto
        if self.bono_previsional is not None:
            total += self.bono_previsional.monto
        return total

    def a_contrato(self) -> dict:
        """Esquema HaberInicialResultado de contracts/openapi.yaml."""
        especial = {}
        if self.regimen_especial is not None:
            especial["regimen_especial"] = self.regimen_especial.a_contrato()
        if self.regimen_diferencial is not None:
            especial["regimen_diferencial"] = self.regimen_diferencial.a_contrato()
        if self.reciprocidad is not None:
            especial["reciprocidad"] = self.reciprocidad.a_contrato()
        garantias = {}
        if self.suplemento_smvm is not None:
            garantias["suplemento_smvm"] = self.suplemento_smvm.a_contrato()
        if self.bono_previsional is not None:
            garantias["bono_previsional"] = self.bono_previsional.a_contrato()
        if self.bonificacion_zona_austral is not None:
            garantias["bonificacion_zona_austral"] = self.bonificacion_zona_austral.a_contrato()
        detalle = {}
        if self.detalle_promedio is not None:
            detalle["detalle_promedio"] = self.detalle_promedio.a_contrato()
        analisis: dict = {}
        if self.tasa_sustitucion is not None:
            analisis["tasa_sustitucion"] = texto_decimal(self.tasa_sustitucion)
        if self.neto_estimado is not None:
            analisis["neto_estimado"] = self.neto_estimado.a_contrato()
        if self.alternativas:
            analisis["alternativas"] = [a.a_contrato() for a in self.alternativas]
        if self.criterios_judiciales:
            analisis["criterios_judiciales"] = [c.a_contrato() for c in self.criterios_judiciales]
        return {
            "periodo_alta": self.periodo_alta,
            "haber_inicial": texto_monto(self.haber_inicial),
            "haber_sin_topes": texto_monto(self.haber_sin_topes),
            "tope_aplicado": self.tope_aplicado,
            **especial,
            "componentes": {
                "pbu": texto_monto(self.pbu),
                "pc": texto_monto(self.pc),
                "pap": texto_monto(self.pap),
            },
            "anios_computados": {
                "pc": self.anios_pc,
                "pap": self.anios_pap,
                "total": self.anios_pc + self.anios_pap,
            },
            "promedio_actualizado": texto_monto(self.promedio_actualizado),
            **detalle,
            "haber_minimo": texto_monto(self.haber_minimo),
            "haber_maximo": texto_monto(self.haber_maximo),
            **garantias,
            "total_mensual": texto_monto(self.total_mensual),
            **analisis,
            "requisitos": [
                {"requisito": r.requisito, "cumple": r.cumple, "detalle": r.detalle}
                for r in self.requisitos
            ],
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
        }
