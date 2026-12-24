"""Modelos de entrada que reflejan las solicitudes de contracts/openapi.yaml.

Son estrictos (`extra="forbid"`, igual que `additionalProperties: false` en el contrato) y se
traducen a los tipos del motor.
"""

from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, model_validator

from api.problemas import (
    PATRON_COEFICIENTE,
    PATRON_MONTO,
    PATRON_MONTO_NO_NEGATIVO,
    PATRON_PERIODO,
    PATRON_PORCENTAJE,
    PATRON_PORCENTAJE_MENSUAL,
    de_esta_epoca,
    incoherente,
    que_entre,
)
from motor import (
    Afiliado,
    ErrorDeSolicitud,
    Hijos,
    Remuneracion,
    Servicio,
    SolicitudHaberInicial,
    nombres,
)
from motor.comparativo import Escenario, SolicitudComparativo
from motor.conciliacion import (
    MAXIMO_ANIOS,
    MAXIMO_MESES,
    DetalleBeneficio,
    MesDelBeneficio,
    SolicitudConciliacion,
)
from motor.conversion_moneda import ImporteAConvertir
from motor.criterios_interes import AdicionalDelTitulo
from motor.derecho import SolicitudDerecho
from motor.encuadre import Via, en_los_datos_del_regimen
from motor.fechas_de_cese import SolicitudFechasDeCese
from motor.haberes_cobrados import MAXIMO_RECIBOS, Recibo
from motor.herramientas import (
    MAXIMO_IMPORTES,
    ImporteFechado,
    ImporteMensual,
    SolicitudActualizacion,
    SolicitudIntereses,
)
from motor.liquidacion import PagoReconocido, SolicitudLiquidacion
from motor.moneda_original import VIGENTE, remuneracion_en_pesos, verificar_moneda
from motor.moratoria import SolicitudMoratoria
from motor.movilidad import Tramo
from motor.movilidad_especial import MAXIMO_REMUNERACIONES, MovilidadRegimenEspecial
from motor.pagos_a_cuenta import MAXIMO_PAGOS, PagoACuenta
from motor.pension import Beneficiario, Causante, SolicitudPension
from motor.recibo import MAXIMO_CONCEPTOS, ConceptoDelRecibo, SolicitudRecibo
from motor.regimenes_diferenciales import CATALOGO
from motor.regimenes_especiales import campo_base
from motor.retiro_invalidez import SolicitudRetiroInvalidez
from motor.tipos import (
    ActividadDiferencial,
    CargoEspecial,
    CategoriaHorasVuelo,
    DatosContingencia,
    DatosRegimenEspecial,
    DeclaracionInsalubridad,
    HorasVuelo,
    ModoPromedio,
    OtraCaja,
    RequisitosDiferenciales,
    Simultaneidad,
    TituloEjecucion,
    dentro_de,
    ubicar,
)
from motor.varias_actividades import agrupar

Monto = Annotated[str, Field(pattern=PATRON_MONTO), AfterValidator(que_entre)]
MontoNoNegativo = Annotated[str, Field(pattern=PATRON_MONTO_NO_NEGATIVO), AfterValidator(que_entre)]
"""Esquema MontoNoNegativo del contrato: cero o más."""
Fecha = Annotated[date, AfterValidator(de_esta_epoca)]
Periodo = Annotated[str, Field(pattern=PATRON_PERIODO), AfterValidator(de_esta_epoca)]
PeriodoHistorico = Annotated[str, Field(pattern=PATRON_PERIODO)]
"""El conversor de monedas llega hasta 1881: la tabla dice qué meses cubre."""
Coeficiente = Annotated[str, Field(pattern=PATRON_COEFICIENTE, max_length=40)]
ZonaAustral = Literal[
    "rio_negro",
    "neuquen",
    "chubut",
    "santa_cruz",
    "la_pampa",
    "tierra_del_fuego",
    "carmen_de_patagones",
]
Moneda = Literal["pesos_moneda_nacional", "pesos_ley", "pesos_argentinos", "australes", "pesos"]
"""Esquema Moneda del contrato (T-234)."""
TasaInteres = Literal["pasiva_bcra", "arca_resarcitorio", "arca_punitorio"]
"""Esquema TasaInteres del contrato (T-100)."""
Formula = Literal[
    "legal",
    "ley_24463",
    "badaro",
    "ley_26417",
    "ley_27426",
    "decretos_2020",
    "ley_27609",
    "dnu_274_2024",
    "titulo",
]


class _Estricto(BaseModel):
    model_config = ConfigDict(extra="forbid")


class HijosEntrada(_Estricto):
    nacidos: int = Field(default=0, ge=0)
    adoptados: int = Field(default=0, ge=0)
    con_discapacidad: int = Field(default=0, ge=0)
    con_auh: int = Field(default=0, ge=0)


class AfiliadoEntrada(_Estricto):
    sexo: Literal["mujer", "varon"]
    fecha_nacimiento: Fecha
    hijos: HijosEntrada | None = None


RegimenDiferencial = Literal["tareas_penosas", "construccion", "rural", "discapacidad", "ceguera"]
DIFERENCIALES_CON_REQUISITOS_FIJOS = {"construccion", "rural"}
EDAD_GENERAL = {"mujer": 60, "varon": 65}


class DeclaracionInsalubridadEntrada(_Estricto):
    fecha: Fecha
    norma: str = Field(min_length=1, max_length=200)

    def a_motor(self) -> DeclaracionInsalubridad:
        return DeclaracionInsalubridad(self.fecha, self.norma.strip())


class HorasVueloEntrada(_Estricto):
    categoria: CategoriaHorasVuelo
    horas: int = Field(ge=1, le=100_000)


Regimen = Literal[
    "general", "docente", "docente_universitario", "investigador", "magistrado", "servicio_exterior"
]
RegimenEspecial = Literal[
    "docente", "docente_universitario", "investigador", "magistrado", "servicio_exterior"
]
REGIMENES_CON_CARGO = {"docente", "docente_universitario", "investigador"}
REGIMENES_DOCENTES = {"docente", "docente_universitario"}


class ServicioEntrada(_Estricto):
    desde: Fecha
    hasta: Fecha
    tipo: Literal["dependencia", "autonomo"]
    con_aportes: bool = True
    regimen_diferencial: RegimenDiferencial | None = None
    moratoria: bool = False
    """No es aporte efectivo para el suplemento del art. 125 bis."""
    regimen_moratoria: Literal["ley_24476", "ley_27705"] | None = None
    declaracion_insalubridad: DeclaracionInsalubridadEntrada | None = None
    actividad_diferencial: ActividadDiferencial | None = None
    """La actividad de este servicio, en un caso con más de una (T-139)."""
    horas_vuelo: list[HorasVueloEntrada] | None = Field(default=None, min_length=1)
    """Solo en aeronavegantes: suman años para los requisitos (T-139)."""
    regimen_especial: RegimenEspecial | None = None
    """El régimen especial en el que se prestó: de acá salen sus años (T-169)."""
    frente_a_alumnos: bool = False
    escuela_desfavorable: bool = False
    caja: Literal["anses", "provincial", "profesional"] = "anses"
    """Dónde se hicieron los aportes (T-172)."""
    caja_nombre: str | None = Field(default=None, min_length=1, max_length=80)

    @model_validator(mode="after")
    def _otra_caja(self):
        if self.caja == "anses":
            if self.caja_nombre is not None:
                raise incoherente("caja_nombre", "El nombre de la caja va solo si no es ANSES.")
            return self
        if self.moratoria:
            raise incoherente(
                "caja", "Un período por moratoria de ANSES no es un servicio en otra caja."
            )
        if self.caja == "profesional":
            if self.tipo != "autonomo":
                raise incoherente("caja", "Los servicios en una caja profesional son autónomos.")
            if self.regimen_diferencial:
                raise incoherente(
                    "caja",
                    "Los servicios en una caja profesional no son de un régimen diferencial.",
                )
        return self

    @model_validator(mode="after")
    def _regimen_con_moratoria(self):
        if self.regimen_moratoria and not self.moratoria:
            raise incoherente(
                "regimen_moratoria",
                "El régimen de la moratoria solo va en un servicio por moratoria.",
            )
        if self.declaracion_insalubridad and self.regimen_diferencial != "tareas_penosas":
            raise incoherente(
                "declaracion_insalubridad",
                "La declaración de insalubridad solo va en servicios de tareas penosas.",
            )
        if self.actividad_diferencial and not self.regimen_diferencial:
            raise incoherente(
                "actividad_diferencial",
                "La actividad solo va en servicios de un régimen diferencial.",
            )
        if self.horas_vuelo and self.regimen_diferencial != "tareas_penosas":
            raise incoherente(
                "horas_vuelo", "Las horas de vuelo solo van en servicios de tareas penosas."
            )
        if self.regimen_especial and self.regimen_diferencial:
            raise incoherente(
                "regimen_especial",
                "Un servicio es de un régimen especial o de uno diferencial, no de los dos.",
            )
        if self.regimen_especial and self.moratoria:
            raise incoherente(
                "regimen_especial",
                "Un período por moratoria no acredita servicios en un régimen especial.",
            )
        if self.regimen_especial and self.tipo != "dependencia":
            raise incoherente(
                "regimen_especial",
                "Los servicios de un régimen especial son en relación de dependencia.",
            )
        if self.frente_a_alumnos and self.regimen_especial not in REGIMENES_DOCENTES:
            raise incoherente(
                "frente_a_alumnos", "Los años frente a alumnos solo van en servicios docentes."
            )
        if self.escuela_desfavorable and self.regimen_especial != "docente":
            raise incoherente(
                "escuela_desfavorable",
                "La escuela muy desfavorable o de educación especial solo va en servicios docentes "
                "no universitarios.",
            )
        return self

    def a_motor(self) -> Servicio:
        return Servicio(
            self.desde,
            self.hasta,
            self.tipo,
            self.con_aportes,
            self.regimen_diferencial,
            self.moratoria,
            self.regimen_moratoria,
            self.declaracion_insalubridad.a_motor() if self.declaracion_insalubridad else None,
            self.actividad_diferencial,
            tuple(HorasVuelo(h.categoria, h.horas) for h in self.horas_vuelo or ()),
            self.regimen_especial,
            self.frente_a_alumnos,
            self.escuela_desfavorable,
            self.caja,
            " ".join(self.caja_nombre.split()) if self.caja_nombre else None,
        )


class RequisitosDiferencialesEntrada(_Estricto):
    edad: int = Field(ge=1)
    anios_servicios: int = Field(ge=1, le=30)


class RemuneracionEntrada(_Estricto):
    periodo: Periodo
    monto: Monto
    tipo: Literal["dependencia", "autonomo"] = "dependencia"
    sac: Monto | None = None
    moneda: Moneda | None = None

    @model_validator(mode="after")
    def _sac_dentro_del_monto(self):
        """T-37: el SAC es parte del monto de una remuneración en relación de dependencia."""
        if self.sac is not None:
            if self.tipo != "dependencia":
                raise incoherente(
                    "sac", "El SAC solo va en remuneraciones en relación de dependencia."
                )
            if not Decimal(0) <= Decimal(self.sac) <= Decimal(self.monto):
                raise incoherente(
                    "sac", "El SAC tiene que estar entre cero y el monto de la remuneración."
                )
        return self

    @model_validator(mode="after")
    def _moneda_del_mes(self):
        """T-238: la moneda tiene que haber regido en el mes y va solo en dependencia."""
        try:
            verificar_moneda(self.periodo, self.tipo, self.moneda or VIGENTE)
        except ErrorDeSolicitud as error:
            raise incoherente("moneda", str(error)) from None
        return self

    def a_motor(self) -> Remuneracion:
        return remuneracion_en_pesos(
            self.periodo,
            Decimal(self.monto),
            self.tipo,
            Decimal(self.sac or 0),
            self.moneda or VIGENTE,
        )


class CargoEntrada(_Estricto):
    cargo: str = Field(min_length=1)
    desde: Fecha
    hasta: Fecha
    remuneracion: Monto

    def a_motor(self) -> CargoEspecial:
        return CargoEspecial(self.cargo, self.desde, self.hasta, Decimal(self.remuneracion))


class PeriodoEntrada(_Estricto):
    desde: Fecha
    hasta: Fecha


class SimultaneidadEntrada(_Estricto):
    mejor_cargo: CargoEntrada
    horas_semanales: int = Field(ge=1)
    periodos: list[PeriodoEntrada] = Field(min_length=1)


class TituloEjecucionEntrada(_Estricto):
    tribunal: str = Field(min_length=1)
    autos: str = Field(min_length=1)
    fecha_sentencia: Fecha
    fecha_firmeza: Fecha
    alcance: list[Literal["sin_deduccion", "sin_tope_maximo"]] = Field(min_length=1)
    fuente: str = Field(min_length=1)

    def a_motor(self) -> TituloEjecucion:
        return TituloEjecucion(
            tribunal=self.tribunal,
            autos=self.autos,
            fecha_sentencia=self.fecha_sentencia,
            fecha_firmeza=self.fecha_firmeza,
            alcance=tuple(self.alcance),
            fuente=self.fuente,
        )


NOMBRE_BASE = {
    "remuneracion_cargo": "la remuneración del cargo",
    "promedio_remuneraciones": "el promedio de remuneraciones",
}


def _declarado(monto: str | None) -> Decimal | None:
    """Un importe opcional, sin confundir el cero que se declaró con el dato que falta."""
    return None if monto is None else Decimal(monto)


def _base_de_otro_regimen(regimen: str) -> str:
    propia = campo_base(regimen)
    ajena = next(base for base in NOMBRE_BASE if base != propia)
    return (
        f"El régimen {nombres.regimen(regimen)} se calcula con {NOMBRE_BASE[propia]} o con los "
        f"cargos y sus períodos, no con {NOMBRE_BASE[ajena]}."
    )


class RegimenEspecialContingenciaEntrada(_Estricto):
    """Régimen especial en el retiro por invalidez y en la pensión (T-137)."""

    en_funciones: bool | None = None
    remuneracion_cargo: Monto | None = None
    promedio_remuneraciones: Monto | None = None
    cargos: list[CargoEntrada] | None = Field(default=None, min_length=1)
    fecha_cese: Fecha | None = None
    suplemento: Monto | None = None
    titulo_ejecucion: TituloEjecucionEntrada | None = None

    def a_motor(self, regimen: str) -> DatosContingencia:
        """Los datos para el motor. El campo de su rechazo es de estos datos."""
        con_cargo = regimen in REGIMENES_CON_CARGO
        sobrante = "promedio_remuneraciones" if con_cargo else "remuneracion_cargo"
        if regimen != "general" and getattr(self, sobrante) is not None:
            raise ErrorDeSolicitud(_base_de_otro_regimen(regimen), sobrante)
        base = self.remuneracion_cargo if con_cargo else self.promedio_remuneraciones
        return DatosContingencia(
            en_funciones=self.en_funciones,
            base=Decimal(base) if base is not None else None,
            cargos=tuple(c.a_motor() for c in self.cargos or ()),
            fecha_cese=self.fecha_cese,
            suplemento=Decimal(self.suplemento) if self.suplemento is not None else None,
            titulo=self.titulo_ejecucion.a_motor() if self.titulo_ejecucion is not None else None,
        )


class RegimenEspecialEntrada(_Estricto):
    remuneracion_cargo: Monto | None = None
    promedio_remuneraciones: Monto | None = None
    cargos: list[CargoEntrada] | None = Field(default=None, min_length=1)
    anios_servicios_regimen: int | None = Field(default=None, ge=0)
    anios_continuos_regimen: int | None = Field(default=None, ge=0)
    anios_frente_a_alumnos: int | None = Field(default=None, ge=0)
    anios_escuelas_desfavorables: int | None = Field(default=None, ge=0)
    ultimo_cese_en_regimen: bool | None = None
    ultimos_cinco_anios_en_el_pais: bool | None = None
    simultaneidad: SimultaneidadEntrada | None = None
    titulo_ejecucion: TituloEjecucionEntrada | None = None


def _verificar_servicios_diferenciales(
    *,
    servicios: list[ServicioEntrada],
    requisitos: RequisitosDiferencialesEntrada | None,
    actividad: ActividadDiferencial | None,
    sexo: Literal["mujer", "varon"],
    solicitud_motor,
) -> None:
    """Coherencia de los servicios diferenciales (ver RegimenDiferencial en el contrato)."""
    regimenes = {s.regimen_diferencial for s in servicios if s.regimen_diferencial}
    if not regimenes:
        if requisitos is not None:
            raise ErrorDeSolicitud(
                "La edad y los años declarados solo van con servicios en un régimen diferencial.",
                "requisitos_diferenciales",
            )
        if actividad is not None:
            raise ErrorDeSolicitud(
                "La actividad solo va con servicios en un régimen diferencial.",
                "actividad_diferencial",
            )
        return
    if len(regimenes) > 1 or any(s.actividad_diferencial for s in servicios):
        agrupar(solicitud_motor())  # la actividad de cada servicio la resuelve el motor
        return
    diferencial = regimenes.pop()
    if actividad is not None:
        if CATALOGO[actividad].regimen != diferencial:
            raise ErrorDeSolicitud(
                f"La actividad elegida ({CATALOGO[actividad].norma}) es del régimen "
                f"{nombres.regimen(CATALOGO[actividad].regimen)} y los servicios son del régimen "
                f"{nombres.regimen(diferencial)}.",
                "actividad_diferencial",
            )
        if requisitos is not None:
            raise ErrorDeSolicitud(
                "Con una actividad del catálogo, la edad y los años salen de su norma: no se "
                "declaran.",
                "requisitos_diferenciales",
            )
        return
    if diferencial in DIFERENCIALES_CON_REQUISITOS_FIJOS:
        if requisitos is not None:
            raise ErrorDeSolicitud(
                f"El régimen {nombres.regimen(diferencial)} tiene la edad y los años fijos: no se "
                "declaran.",
                "requisitos_diferenciales",
            )
        return
    if requisitos is None:
        raise ErrorDeSolicitud(
            f"El régimen {nombres.regimen(diferencial)} exige elegir la actividad o declarar la "
            "edad y los años que pide.",
            "actividad_diferencial",
        )
    if requisitos.edad > EDAD_GENERAL[sexo]:
        raise ErrorDeSolicitud(
            "La edad del régimen diferencial no puede superar la del régimen general "
            f"({EDAD_GENERAL[sexo]}).",
            "requisitos_diferenciales.edad",
        )


def _verificar_dos_promedios(solicitud: "HaberInicialEntrada | EncuadreEntrada") -> None:
    """El promedio de autónomo acompaña al de dependencia, en un caso con las dos clases."""
    if solicitud.promedio_autonomo is None:
        return
    if solicitud.promedio_actualizado is None:
        raise incoherente(
            "promedio_actualizado",
            "Falta el promedio en dependencia, que va junto con el de autónomo.",
        )
    clases = {s.tipo for s in solicitud.servicios if s.con_aportes}
    if clases != {"dependencia", "autonomo"}:
        raise incoherente(
            "promedio_autonomo",
            "El promedio de autónomo va aparte solo si hay servicios con aportes en dependencia y "
            "como autónomo. Con una sola clase va un solo promedio.",
        )


class HaberInicialEntrada(_Estricto):
    periodo_alta: Periodo
    fecha_cese: Fecha
    prestacion: Literal["jubilacion_ordinaria", "edad_avanzada", "jubilacion_ley_27675"]
    criterio_actualizacion: Literal["oficial", "judicial_isbic"] = "oficial"
    afiliado: AfiliadoEntrada
    servicios: list[ServicioEntrada] = Field(min_length=1)
    remuneraciones: list[RemuneracionEntrada] = []
    promedio_actualizado: Monto | None = None
    promedio_autonomo: MontoNoNegativo | None = None
    """Modo simulación con un promedio de cada clase de servicios (T-218)."""
    regimen: Regimen = "general"
    regimen_especial: RegimenEspecialEntrada | None = None
    requisitos_diferenciales: RequisitosDiferencialesEntrada | None = None
    actividad_diferencial: ActividadDiferencial | None = None
    otras_prestaciones: MontoNoNegativo | None = None
    """Concurrencia de haberes: solo entra en el H del bono."""
    zona_austral: ZonaAustral | None = None
    """Zona de residencia: suma la bonificación de la Ley 19.485."""
    fecha_solicitud: Fecha | None = None
    """Ventana de la construcción (cese o solicitud, la que da más meses), edad de la PUAM y
    requisitos de la Ley 27.675, que la exige."""
    fecha_diagnostico: Fecha | None = None
    """Solo con la jubilación de la Ley 27.675: los 10 años desde el diagnóstico."""
    detalle_promedio: bool = False
    """Pide el promedio de dependencia mes por mes en el resultado (T-85)."""
    modo_promedio: ModoPromedio = "ultimas_120_remuneraciones"
    """Últimas 120 remuneraciones efectivas o últimos 10 años calendario previos al cese."""

    @model_validator(mode="after")
    def _dos_promedios(self):
        _verificar_dos_promedios(self)
        return self

    def verificar_diferencial(self) -> None:
        _verificar_servicios_diferenciales(
            servicios=self.servicios,
            requisitos=self.requisitos_diferenciales,
            actividad=self.actividad_diferencial,
            sexo=self.afiliado.sexo,
            solicitud_motor=self.al_motor,
        )

    def verificar_regimen(self) -> None:
        """Coherencia entre `regimen` y `regimen_especial` (ver RegimenEspecialSolicitud)."""
        especial = self.regimen_especial
        if self.regimen == "general":
            if especial is not None:
                raise ErrorDeSolicitud(
                    "Los datos del régimen especial no van con el régimen general.",
                    "regimen_especial",
                )
            return
        nombre = nombres.regimen(self.regimen)
        if especial is None:
            raise ErrorDeSolicitud(f"Faltan los datos del régimen {nombre}.", "regimen_especial")
        if self.prestacion not in ("jubilacion_ordinaria", "jubilacion_ley_27675"):
            raise ErrorDeSolicitud(
                "Un régimen especial va con la jubilación ordinaria o la de la Ley 27.675.",
                "prestacion",
            )
        cargos, simultaneidad = especial.cargos is not None, especial.simultaneidad is not None
        if self.regimen in REGIMENES_CON_CARGO:
            if especial.promedio_remuneraciones is not None:
                raise ErrorDeSolicitud(
                    _base_de_otro_regimen(self.regimen), "regimen_especial.promedio_remuneraciones"
                )
            bases = (especial.remuneracion_cargo is not None) + cargos + simultaneidad
            if bases != 1:
                raise ErrorDeSolicitud(
                    f"El régimen {nombre} lleva una sola base: la remuneración del cargo, los "
                    "cargos con sus períodos o la simultaneidad (docente universitario).",
                    None if bases else "regimen_especial.remuneracion_cargo",
                )
        elif (especial.promedio_remuneraciones is not None) + cargos != 1 or (
            cargos and especial.remuneracion_cargo is not None
        ):
            hay_base = cargos or especial.promedio_remuneraciones is not None
            raise ErrorDeSolicitud(
                f"El régimen {nombre} lleva el promedio de remuneraciones (y, si se quiere, la "
                "remuneración del cargo al cese) o los cargos con sus períodos.",
                None if hay_base else "regimen_especial.promedio_remuneraciones",
            )
        # Los años que no se declaran salen de los servicios marcados en el régimen (T-169).
        marcados = any(s.regimen_especial == self.regimen and s.con_aportes for s in self.servicios)
        if (
            not marcados
            and self.regimen in REGIMENES_DOCENTES
            and (
                especial.anios_servicios_regimen is None or especial.anios_frente_a_alumnos is None
            )
        ):
            raise ErrorDeSolicitud(
                "Los regímenes docentes exigen los años de servicios en el régimen y los años "
                "frente a alumnos.",
                "regimen_especial.anios_servicios_regimen"
                if especial.anios_servicios_regimen is None
                else "regimen_especial.anios_frente_a_alumnos",
            )
        if (
            especial.anios_servicios_regimen is not None
            and especial.anios_frente_a_alumnos is not None
            and especial.anios_frente_a_alumnos > especial.anios_servicios_regimen
        ):
            raise ErrorDeSolicitud(
                "Los años frente a alumnos no pueden superar los años de servicios en el régimen.",
                "regimen_especial.anios_frente_a_alumnos",
            )
        if (
            self.regimen == "docente_universitario"
            and not marcados
            and especial.simultaneidad is None
            and especial.ultimo_cese_en_regimen is None
        ):
            raise ErrorDeSolicitud(
                "El régimen docente universitario exige indicar si el último cese fue en el "
                "régimen.",
                "regimen_especial.ultimo_cese_en_regimen",
            )

    def al_motor(self) -> SolicitudHaberInicial:
        hijos = self.afiliado.hijos or HijosEntrada()
        return SolicitudHaberInicial(
            periodo_alta=self.periodo_alta,
            fecha_cese=self.fecha_cese,
            prestacion=self.prestacion,
            criterio_actualizacion=self.criterio_actualizacion,
            afiliado=Afiliado(
                sexo=self.afiliado.sexo,
                fecha_nacimiento=self.afiliado.fecha_nacimiento,
                hijos=Hijos(**hijos.model_dump()),
            ),
            servicios=tuple(s.a_motor() for s in self.servicios),
            remuneraciones=tuple(r.a_motor() for r in self.remuneraciones),
            promedio_actualizado=(
                Decimal(self.promedio_actualizado) if self.promedio_actualizado else None
            ),
            promedio_autonomo=Decimal(self.promedio_autonomo) if self.promedio_autonomo else None,
            regimen=self.regimen,
            regimen_especial=self._regimen_al_motor(),
            requisitos_diferenciales=(
                RequisitosDiferenciales(**self.requisitos_diferenciales.model_dump())
                if self.requisitos_diferenciales
                else None
            ),
            actividad_diferencial=self.actividad_diferencial,
            otras_prestaciones=_declarado(self.otras_prestaciones),
            fecha_solicitud=self.fecha_solicitud,
            fecha_diagnostico=self.fecha_diagnostico,
            zona_austral=self.zona_austral,
            detalle_promedio=self.detalle_promedio,
            modo_promedio=self.modo_promedio,
        )

    def _regimen_al_motor(self) -> DatosRegimenEspecial | None:
        especial = self.regimen_especial
        if self.regimen == "general" or especial is None:
            return None
        con_promedio = self.regimen not in REGIMENES_CON_CARGO
        base = especial.promedio_remuneraciones if con_promedio else especial.remuneracion_cargo
        cese = especial.remuneracion_cargo if con_promedio else None
        simultaneidad = especial.simultaneidad
        titulo = especial.titulo_ejecucion
        return DatosRegimenEspecial(
            base=Decimal(base) if base is not None else None,
            anios_servicios_regimen=especial.anios_servicios_regimen,
            anios_frente_a_alumnos=especial.anios_frente_a_alumnos,
            anios_escuelas_desfavorables=especial.anios_escuelas_desfavorables,
            ultimo_cese_en_regimen=especial.ultimo_cese_en_regimen,
            remuneracion_cargo_cese=Decimal(cese) if cese is not None else None,
            cargos=tuple(c.a_motor() for c in especial.cargos or ()),
            anios_continuos_regimen=especial.anios_continuos_regimen,
            ultimos_cinco_anios_en_el_pais=especial.ultimos_cinco_anios_en_el_pais,
            simultaneidad=(
                Simultaneidad(
                    mejor_cargo=simultaneidad.mejor_cargo.a_motor(),
                    horas_semanales=simultaneidad.horas_semanales,
                    periodos=tuple((p.desde, p.hasta) for p in simultaneidad.periodos),
                )
                if simultaneidad is not None
                else None
            ),
            titulo=titulo.a_motor() if titulo is not None else None,
        )


class EncuadreRegimenEntrada(_Estricto):
    regimen: RegimenEspecial
    datos: RegimenEspecialEntrada


class EncuadreEntrada(_Estricto):
    """El caso sin elegir la prestación ni el régimen: las vías las arma el motor (T-169)."""

    periodo_alta: Periodo
    fecha_cese: Fecha
    criterio_actualizacion: Literal["oficial", "judicial_isbic"] = "oficial"
    afiliado: AfiliadoEntrada
    servicios: list[ServicioEntrada] = Field(min_length=1)
    remuneraciones: list[RemuneracionEntrada] = []
    promedio_actualizado: Monto | None = None
    promedio_autonomo: MontoNoNegativo | None = None
    regimenes: list[EncuadreRegimenEntrada] = Field(default=[], max_length=5)
    requisitos_diferenciales: RequisitosDiferencialesEntrada | None = None
    actividad_diferencial: ActividadDiferencial | None = None
    otras_prestaciones: MontoNoNegativo | None = None
    zona_austral: ZonaAustral | None = None
    fecha_solicitud: Fecha | None = None
    fecha_diagnostico: Fecha | None = None
    modo_promedio: ModoPromedio = "ultimas_120_remuneraciones"

    @model_validator(mode="after")
    def _un_dato_por_regimen(self):
        vistos = set()
        for i, pedido in enumerate(self.regimenes):
            if pedido.regimen in vistos:
                raise incoherente(
                    f"regimenes.{i}.regimen", "Cada régimen especial va una sola vez."
                )
            vistos.add(pedido.regimen)
        return self

    @model_validator(mode="after")
    def _dos_promedios(self):
        _verificar_dos_promedios(self)
        return self

    def _comun(self) -> dict:
        """Lo que todas las vías toman igual, con los nombres de HaberInicialSolicitud."""
        datos = self.model_dump(mode="json", exclude_unset=True, exclude={"regimenes"})
        return {"criterio_actualizacion": "oficial"} | datos

    def solicitud_de(self, via: Via) -> dict | None:
        """La solicitud que reproduce una vía en `/v1/haber-inicial`."""
        if via.solicitud is None:
            return None
        datos = self._comun() | {"prestacion": via.prestacion}
        if via.prestacion != "jubilacion_ley_27675":
            datos.pop("fecha_diagnostico", None)
        if via.regimen != "general":
            propios = next((r.datos for r in self.regimenes if r.regimen == via.regimen), None)
            declarados = propios.model_dump(mode="json", exclude_unset=True) if propios else {}
            contados = {
                campo: getattr(via.solicitud.regimen_especial, campo)
                for campo in ANIOS_DEL_REGIMEN
                if getattr(via.solicitud.regimen_especial, campo) is not None
            }
            datos |= {"regimen": via.regimen, "regimen_especial": contados | declarados}
        return datos

    def _haber_inicial(self, cambios: dict) -> "HaberInicialEntrada":
        return HaberInicialEntrada.model_validate(
            self._comun() | {"prestacion": "jubilacion_ordinaria"} | cambios
        )

    def al_motor(self) -> tuple[SolicitudHaberInicial, dict[str, DatosRegimenEspecial]]:
        """El caso como jubilación ordinaria del régimen general y lo cargado de cada régimen."""
        general = self._haber_inicial({})
        general.verificar_diferencial()
        datos = {}
        for i, pedido in enumerate(self.regimenes):
            especial = pedido.datos
            propia = self._haber_inicial(
                {
                    "regimen": pedido.regimen,
                    "regimen_especial": especial.model_dump(mode="json", exclude_unset=True),
                    "fecha_diagnostico": None,
                }
            )
            sin_base = not (
                especial.remuneracion_cargo
                or especial.promedio_remuneraciones
                or especial.cargos
                or especial.simultaneidad
            )
            if not sin_base:
                with ubicar(en_los_datos_del_regimen(i)):
                    propia.verificar_regimen()
            datos[pedido.regimen] = propia.al_motor().regimen_especial
        return general.al_motor(), datos


ANIOS_DEL_REGIMEN = (
    "anios_servicios_regimen",
    "anios_frente_a_alumnos",
    "anios_escuelas_desfavorables",
    "anios_continuos_regimen",
    "ultimo_cese_en_regimen",
)


Porcentaje = Annotated[str, Field(pattern=PATRON_PORCENTAJE)]


class OtraCajaEntrada(_Estricto):
    caja: Literal["provincial", "profesional"]
    nombre: str | None = Field(default=None, min_length=1, max_length=80)
    meses: int = Field(ge=1, le=900)

    def a_motor(self) -> OtraCaja:
        return OtraCaja(
            self.caja, self.meses, " ".join(self.nombre.split()) if self.nombre else None
        )


class _ConOtrasCajas(_Estricto):
    """Los meses con aportes en ANSES y en cada otra caja (T-175): van juntos."""

    meses_anses: int | None = Field(default=None, ge=1, le=900)
    otras_cajas: list[OtraCajaEntrada] = Field(default=[], max_length=5)

    @model_validator(mode="after")
    def _meses_con_cajas(self):
        if self.otras_cajas and self.meses_anses is None:
            raise incoherente("meses_anses", "Con otras cajas van los meses con aportes en ANSES.")
        if self.meses_anses is not None and not self.otras_cajas:
            raise incoherente("otras_cajas", "Los meses en ANSES van solo con otras cajas.")
        return self


class RetiroInvalidezEntrada(_ConOtrasCajas):
    """Retiro por invalidez (Ley 24.241 arts. 48, 49 y 97)."""

    periodo_alta: Periodo
    fecha_invalidez: Fecha
    condicion_aportante: Literal["regular", "irregular_con_derecho"]
    porcentaje_incapacidad: Porcentaje
    criterio_actualizacion: Literal["oficial", "judicial_isbic"] = "oficial"
    afiliado: AfiliadoEntrada
    remuneraciones: list[RemuneracionEntrada] = []
    ingreso_base: Monto | None = None
    otras_prestaciones: MontoNoNegativo | None = None
    """Concurrencia de haberes: solo entra en el H del bono."""
    zona_austral: ZonaAustral | None = None
    """Zona de residencia: el resultado suma la bonificación de la Ley 19.485."""
    regimen: Regimen = "general"
    regimen_especial: RegimenEspecialContingenciaEntrada | None = None

    def al_motor(self) -> SolicitudRetiroInvalidez:
        with dentro_de("regimen_especial"):
            especial = self.regimen_especial and self.regimen_especial.a_motor(self.regimen)
        return SolicitudRetiroInvalidez(
            periodo_alta=self.periodo_alta,
            fecha_invalidez=self.fecha_invalidez,
            condicion_aportante=self.condicion_aportante,
            porcentaje_incapacidad=Decimal(self.porcentaje_incapacidad),
            afiliado=Afiliado(
                sexo=self.afiliado.sexo, fecha_nacimiento=self.afiliado.fecha_nacimiento
            ),
            remuneraciones=tuple(r.a_motor() for r in self.remuneraciones),
            ingreso_base=Decimal(self.ingreso_base) if self.ingreso_base else None,
            criterio_actualizacion=self.criterio_actualizacion,
            otras_prestaciones=Decimal(self.otras_prestaciones or 0),
            zona_austral=self.zona_austral,
            regimen=self.regimen,
            regimen_especial=especial,
            meses_anses=self.meses_anses,
            otras_cajas=tuple(o.a_motor() for o in self.otras_cajas),
        )


class CausantePensionEntrada(_ConOtrasCajas):
    situacion: Literal["jubilado", "en_actividad"]
    haber: Monto | None = None
    condicion_aportante: Literal["regular", "irregular_con_derecho"] | None = None
    criterio_actualizacion: Literal["oficial", "judicial_isbic"] = "oficial"
    remuneraciones: list[RemuneracionEntrada] = []
    ingreso_base: Monto | None = None
    accedio_sin_moratoria: bool = False
    """Jubilado: derecho al suplemento del art. 125 bis."""
    regimen: Regimen = "general"
    regimen_especial: RegimenEspecialContingenciaEntrada | None = None
    porcentaje_anses: Porcentaje | None = None
    """Jubilado que cobraba en proporción: la parte de ANSES (T-175)."""

    @model_validator(mode="after")
    def _cajas_segun_la_situacion(self):
        if self.otras_cajas and self.situacion == "jubilado":
            raise incoherente(
                "otras_cajas",
                "Las otras cajas van con un causante en actividad. De un jubilado que cobraba en "
                "proporción se informa el porcentaje que pagaba ANSES.",
            )
        if self.porcentaje_anses is not None:
            if self.situacion != "jubilado":
                raise incoherente(
                    "porcentaje_anses", "El porcentaje de ANSES va solo con un causante jubilado."
                )
            if not Decimal(0) < Decimal(self.porcentaje_anses) < Decimal(100):
                raise incoherente(
                    "porcentaje_anses", "El porcentaje de ANSES tiene que estar entre 0 y 100."
                )
        if (self.otras_cajas or self.porcentaje_anses is not None) and self.regimen != "general":
            raise incoherente(
                "otras_cajas" if self.otras_cajas else "porcentaje_anses",
                "Las otras cajas no se combinan con un régimen especial: Iusia no sabe cómo se "
                "reparte el suplemento del régimen.",
            )
        return self

    @model_validator(mode="after")
    def _sin_moratoria_solo_jubilado(self):
        if self.accedio_sin_moratoria and self.situacion != "jubilado":
            raise incoherente(
                "accedio_sin_moratoria",
                "Si accedió sin moratoria se informa solo de un causante jubilado; en actividad "
                "decide la condición de aportante.",
            )
        return self


class BeneficiarioPensionEntrada(_Estricto):
    tipo: Literal["conyuge", "conviviente", "hijo"]
    etiqueta: str | None = Field(default=None, max_length=60)
    fecha_nacimiento: Fecha | None = None
    incapacitado: bool = False
    anios_convivencia: int | None = Field(default=None, ge=0)
    hijos_en_comun: bool = False
    zona_austral: ZonaAustral | None = None
    """Zona de residencia del beneficiario: su parte suma la bonificación de la Ley 19.485."""


class PensionEntrada(_Estricto):
    """Pensión por fallecimiento (Ley 24.241 arts. 53 y 98)."""

    periodo_alta: Periodo
    fecha_fallecimiento: Fecha
    causante: CausantePensionEntrada
    beneficiarios: list[BeneficiarioPensionEntrada] = Field(min_length=1, max_length=20)
    otras_prestaciones: MontoNoNegativo | None = None
    """Concurrencia del único beneficiario con derecho: solo entra en el H del bono."""

    def al_motor(self) -> SolicitudPension:
        c = self.causante
        with dentro_de("causante.regimen_especial"):
            especial = c.regimen_especial and c.regimen_especial.a_motor(c.regimen)
        return SolicitudPension(
            periodo_alta=self.periodo_alta,
            fecha_fallecimiento=self.fecha_fallecimiento,
            causante=Causante(
                situacion=c.situacion,
                haber=Decimal(c.haber) if c.haber is not None else None,
                condicion_aportante=c.condicion_aportante,
                criterio_actualizacion=c.criterio_actualizacion,
                remuneraciones=tuple(r.a_motor() for r in c.remuneraciones),
                ingreso_base=Decimal(c.ingreso_base) if c.ingreso_base is not None else None,
                accedio_sin_moratoria=c.accedio_sin_moratoria,
                regimen=c.regimen,
                regimen_especial=especial,
                meses_anses=c.meses_anses,
                otras_cajas=tuple(o.a_motor() for o in c.otras_cajas),
                porcentaje_anses=(
                    Decimal(c.porcentaje_anses) if c.porcentaje_anses is not None else None
                ),
            ),
            beneficiarios=tuple(
                Beneficiario(
                    tipo=b.tipo,
                    etiqueta=b.etiqueta,
                    fecha_nacimiento=b.fecha_nacimiento,
                    incapacitado=b.incapacitado,
                    anios_convivencia=b.anios_convivencia,
                    hijos_en_comun=b.hijos_en_comun,
                    zona_austral=b.zona_austral,
                )
                for b in self.beneficiarios
            ),
            otras_prestaciones=_declarado(self.otras_prestaciones),
        )


class AjusteTituloEntrada(_Estricto):
    periodo: Periodo
    porcentaje: Porcentaje


class TramoEntrada(_Estricto):
    desde: Periodo
    hasta: Periodo
    formula: Formula
    indice_badaro: Literal["pauta_anses", "indec"] | None = None
    ajustes: list[AjusteTituloEntrada] | None = None
    norma: str | None = None
    fuente: str | None = None

    def al_motor(self) -> Tramo:
        return Tramo(
            self.desde,
            self.hasta,
            self.formula,
            indice_badaro=self.indice_badaro or "",
            ajustes=tuple((a.periodo, Decimal(a.porcentaje)) for a in self.ajustes or ()),
            norma=self.norma or "",
            fuente=self.fuente or "",
        )


class RemuneracionCargoEntrada(_Estricto):
    """La remuneración del cargo en actividad desde un mes, hasta la siguiente de la serie."""

    periodo: Periodo
    monto: Monto


def _serie_del_cargo(serie: list[RemuneracionCargoEntrada]) -> tuple[tuple[str, Decimal], ...]:
    return tuple((r.periodo, Decimal(r.monto)) for r in serie)


class MovilidadRegimenEspecialEntrada(_Estricto):
    """Movilidad propia de un régimen especial (T-124): el haber sigue la remuneración del cargo."""

    regimen: RegimenEspecial
    haber_general_inicial: Monto
    remuneraciones_cargo: list[RemuneracionCargoEntrada] = Field(
        min_length=1, max_length=MAXIMO_REMUNERACIONES
    )
    haber_regimen_inicial: Monto | None = None
    """Solo magistrado y servicio_exterior, que siguen la variación porcentual del cargo."""
    deduccion: bool = True
    """False: un título de ejecución excluye la deducción del art. 9 ap. 2 de la Ley 24.463."""

    def al_motor(self) -> MovilidadRegimenEspecial:
        return MovilidadRegimenEspecial(
            regimen=self.regimen,
            haber_general_inicial=Decimal(self.haber_general_inicial),
            remuneraciones_cargo=_serie_del_cargo(self.remuneraciones_cargo),
            haber_regimen_inicial=(
                Decimal(self.haber_regimen_inicial) if self.haber_regimen_inicial else None
            ),
            deduccion=self.deduccion,
        )


class MovilidadEntrada(_Estricto):
    haber: Monto
    periodo_base: Periodo
    periodo_hasta: Periodo
    tramos_sentencia: list[TramoEntrada] = []
    treinta_anios_efectivos: bool = False
    minimo_garantizado: bool = False
    """Con `true`, cada mes informa el suplemento del art. 125 bis."""
    zona_austral: ZonaAustral | None = None
    """Zona de residencia: cada mes informa la bonificación de la Ley 19.485."""
    regimen_especial: MovilidadRegimenEspecialEntrada | None = None
    """El haber sigue la movilidad propia de un régimen especial, no la general (T-124)."""


class HaberCobradoEntrada(_Estricto):
    periodo: Periodo
    monto: Monto
    """Haber ordinario percibido, sin el suplemento del art. 125 bis ni bonos."""
    suplemento: MontoNoNegativo | None = None
    """Suplemento del art. 125 bis cobrado: se descuenta del mes, no del aguinaldo."""
    subsidios: Monto | None = None


class PagoReconocidoEntrada(_Estricto):
    periodo: Periodo
    monto: Monto
    concepto: str = Field(min_length=1)


class PagoACuentaEntrada(_Estricto):
    fecha: Fecha
    monto: Monto
    concepto: str | None = Field(default=None, min_length=1, max_length=120)


class AdicionalTituloEntrada(_Estricto):
    """Adicional mensual que ordena la sentencia sobre la tasa pasiva (T-109, issue #290)."""

    porcentaje_mensual: Annotated[str, Field(pattern=PATRON_PORCENTAJE_MENSUAL)]
    sentencia: Annotated[str, Field(min_length=3, max_length=300)]
    desde: Fecha | None = None

    @model_validator(mode="after")
    def _porcentaje_razonable(self):
        porcentaje = Decimal(self.porcentaje_mensual)
        if not Decimal(0) < porcentaje <= Decimal(10):
            raise incoherente(
                "porcentaje_mensual", "El adicional mensual tiene que ser mayor que 0 y hasta 10."
            )
        if not self.sentencia.strip():
            raise incoherente("sentencia", "Falta citar el fallo que ordena el adicional.")
        return self

    def al_motor(self) -> AdicionalDelTitulo:
        return AdicionalDelTitulo(
            Decimal(self.porcentaje_mensual), self.sentencia.strip(), self.desde
        )


class LiquidacionEntrada(_Estricto):
    periodo_alta: Periodo
    fecha_reclamo: Fecha
    fecha_liquidacion: Fecha
    haber_inicial_judicial: Monto
    tramos_sentencia: list[TramoEntrada] = []
    cobrado: list[HaberCobradoEntrada] = Field(min_length=1)
    incluir_aguinaldo: bool = True
    tope_declarado_inconstitucional: bool = False
    fallo_abarca_subsidios: bool = False
    pagos_reconocidos: list[PagoReconocidoEntrada] = []
    aporte_inssjp: Literal["general", "ex_autonomo"] | None = None
    pagos_a_cuenta: list[PagoACuentaEntrada] = Field(default=[], max_length=MAXIMO_PAGOS)
    zona_austral: ZonaAustral | None = None
    """Zona de residencia: la diferencia de cada mes suma la bonificación de la Ley 19.485."""
    tasa: TasaInteres = "pasiva_bcra"
    minimo_garantizado: bool = False
    """Tasa de los intereses (T-100): sin el campo, la pasiva del BCRA, como siempre."""
    adicional_titulo: AdicionalTituloEntrada | None = None
    """Adicional mensual que ordena la sentencia, solo con la tasa pasiva (T-109)."""
    regimen_especial: MovilidadRegimenEspecialEntrada | None = None
    """El haber de la sentencia sigue la movilidad propia de un régimen especial (T-124)."""

    def al_motor(self) -> SolicitudLiquidacion:
        return SolicitudLiquidacion(
            periodo_alta=self.periodo_alta,
            fecha_reclamo=self.fecha_reclamo,
            fecha_liquidacion=self.fecha_liquidacion,
            haber_inicial_judicial=Decimal(self.haber_inicial_judicial),
            cobrado=tuple((c.periodo, Decimal(c.monto)) for c in self.cobrado),
            tramos_sentencia=tuple(t.al_motor() for t in self.tramos_sentencia),
            incluir_aguinaldo=self.incluir_aguinaldo,
            tope_declarado_inconstitucional=self.tope_declarado_inconstitucional,
            subsidios=tuple(
                (c.periodo, Decimal(c.subsidios)) for c in self.cobrado if c.subsidios is not None
            ),
            fallo_abarca_subsidios=self.fallo_abarca_subsidios,
            suplementos=tuple(
                (c.periodo, Decimal(c.suplemento)) for c in self.cobrado if c.suplemento is not None
            ),
            pagos_reconocidos=tuple(
                PagoReconocido(p.periodo, Decimal(p.monto), p.concepto)
                for p in self.pagos_reconocidos
            ),
            aporte_inssjp=self.aporte_inssjp,
            pagos_a_cuenta=tuple(
                PagoACuenta(p.fecha, Decimal(p.monto), p.concepto) for p in self.pagos_a_cuenta
            ),
            zona_austral=self.zona_austral,
            tasa=self.tasa,
            adicional_titulo=self.adicional_titulo.al_motor() if self.adicional_titulo else None,
            minimo_garantizado=self.minimo_garantizado,
            regimen_especial=self.regimen_especial.al_motor() if self.regimen_especial else None,
        )


class MoratoriaEntrada(_Estricto):
    fecha_solicitud: Fecha
    afiliado: AfiliadoEntrada
    servicios: list[ServicioEntrada]
    cuotas: int = Field(default=120, ge=1, le=120)
    haber_estimado: Monto | None = None

    def al_motor(self) -> SolicitudMoratoria:
        if self.afiliado.fecha_nacimiento >= self.fecha_solicitud:
            raise ErrorDeSolicitud(
                "La fecha de solicitud tiene que ser posterior al nacimiento.", "fecha_solicitud"
            )
        if self.haber_estimado is not None and Decimal(self.haber_estimado) <= 0:
            raise ErrorDeSolicitud(
                "El haber estimado tiene que ser mayor que cero.", "haber_estimado"
            )
        return SolicitudMoratoria(
            fecha_solicitud=self.fecha_solicitud,
            afiliado=Afiliado(
                sexo=self.afiliado.sexo, fecha_nacimiento=self.afiliado.fecha_nacimiento
            ),
            servicios=tuple(s.a_motor() for s in self.servicios),
            cuotas=self.cuotas,
            haber_estimado=Decimal(self.haber_estimado) if self.haber_estimado else None,
        )


class DerechoEntrada(_Estricto):
    fecha_evaluacion: Fecha
    prestacion: Literal["jubilacion_ordinaria", "edad_avanzada", "jubilacion_ley_27675"] = (
        "jubilacion_ordinaria"
    )
    afiliado: AfiliadoEntrada
    servicios: list[ServicioEntrada] = []
    requisitos_diferenciales: RequisitosDiferencialesEntrada | None = None
    actividad_diferencial: ActividadDiferencial | None = None
    otras_prestaciones: MontoNoNegativo | None = None
    fecha_diagnostico: Fecha | None = None

    def _solicitud_haber(self) -> SolicitudHaberInicial:
        hijos = self.afiliado.hijos or HijosEntrada()
        return SolicitudHaberInicial(
            periodo_alta=f"{self.fecha_evaluacion.year}-{self.fecha_evaluacion.month:02d}",
            fecha_cese=self.fecha_evaluacion,
            prestacion=self.prestacion,
            afiliado=Afiliado(
                sexo=self.afiliado.sexo,
                fecha_nacimiento=self.afiliado.fecha_nacimiento,
                hijos=Hijos(**hijos.model_dump()),
            ),
            servicios=tuple(s.a_motor() for s in self.servicios),
            requisitos_diferenciales=(
                RequisitosDiferenciales(**self.requisitos_diferenciales.model_dump())
                if self.requisitos_diferenciales
                else None
            ),
            actividad_diferencial=self.actividad_diferencial,
            otras_prestaciones=_declarado(self.otras_prestaciones),
            fecha_solicitud=self.fecha_evaluacion,
            fecha_diagnostico=self.fecha_diagnostico,
        )

    def verificar_diferencial(self) -> None:
        _verificar_servicios_diferenciales(
            servicios=self.servicios,
            requisitos=self.requisitos_diferenciales,
            actividad=self.actividad_diferencial,
            sexo=self.afiliado.sexo,
            solicitud_motor=self._solicitud_haber,
        )

    def al_motor(self) -> SolicitudDerecho:
        hijos = self.afiliado.hijos or HijosEntrada()
        return SolicitudDerecho(
            fecha_evaluacion=self.fecha_evaluacion,
            prestacion=self.prestacion,
            afiliado=Afiliado(
                sexo=self.afiliado.sexo,
                fecha_nacimiento=self.afiliado.fecha_nacimiento,
                hijos=Hijos(**hijos.model_dump()),
            ),
            servicios=tuple(s.a_motor() for s in self.servicios),
            requisitos_diferenciales=(
                RequisitosDiferenciales(**self.requisitos_diferenciales.model_dump())
                if self.requisitos_diferenciales
                else None
            ),
            actividad_diferencial=self.actividad_diferencial,
            otras_prestaciones=_declarado(self.otras_prestaciones),
            fecha_diagnostico=self.fecha_diagnostico,
        )


class EscenarioEntrada(_Estricto):
    nombre: str = Field(min_length=1, max_length=80)
    criterio_actualizacion: Literal["oficial", "judicial_isbic"] = "oficial"
    tope_haber_maximo: bool = True
    """False: la sentencia invalidó el tope del haber máximo."""
    tramos_sentencia: list[TramoEntrada] = []
    movilidad_regimen_especial: bool = False
    """True: el haber sigue la remuneración del cargo del régimen especial (T-124)."""

    def al_motor(self) -> Escenario:
        return Escenario(
            nombre=self.nombre.strip(),
            criterio_actualizacion=self.criterio_actualizacion,
            tope_haber_maximo=self.tope_haber_maximo,
            tramos_sentencia=tuple(t.al_motor() for t in self.tramos_sentencia),
            movilidad_regimen_especial=self.movilidad_regimen_especial,
        )


class HaberPercibidoEntrada(_Estricto):
    periodo: Periodo
    monto: Monto


class ComparativoEntrada(_Estricto):
    haber_inicial: HaberInicialEntrada
    fecha_reclamo: Fecha | None = None
    fecha_liquidacion: Fecha | None = None
    cobrado: list[HaberPercibidoEntrada] = []
    escenarios: list[EscenarioEntrada] = Field(default=[], max_length=8)
    incluir_aguinaldo: bool = True
    remuneraciones_cargo: list[RemuneracionCargoEntrada] = Field(
        default=[], max_length=MAXIMO_REMUNERACIONES
    )
    """Serie del cargo en actividad: suma el escenario con la movilidad del régimen (T-124)."""

    def al_motor(self) -> SolicitudComparativo:
        with dentro_de("haber_inicial"):
            self.haber_inicial.verificar_regimen()
            self.haber_inicial.verificar_diferencial()
        return SolicitudComparativo(
            haber_inicial=self.haber_inicial.al_motor(),
            fecha_reclamo=self.fecha_reclamo,
            fecha_liquidacion=self.fecha_liquidacion,
            cobrado=tuple((c.periodo, Decimal(c.monto)) for c in self.cobrado),
            escenarios=tuple(e.al_motor() for e in self.escenarios),
            incluir_aguinaldo=self.incluir_aguinaldo,
            remuneraciones_cargo=_serie_del_cargo(self.remuneraciones_cargo),
        )


class FechasDeCeseEntrada(_Estricto):
    haber_inicial: HaberInicialEntrada
    desde: Periodo | None = None
    """Primer mes de cese del rango (cese el último día)."""
    hasta: Periodo | None = None
    """Último mes de cese del rango: no posterior al del cese cargado."""

    def al_motor(self) -> SolicitudFechasDeCese:
        with dentro_de("haber_inicial"):
            self.haber_inicial.verificar_regimen()
            self.haber_inicial.verificar_diferencial()
        return SolicitudFechasDeCese(
            haber_inicial=self.haber_inicial.al_motor(), desde=self.desde, hasta=self.hasta
        )


class ImporteFechadoEntrada(_Estricto):
    fecha: Fecha
    monto: Monto
    concepto: str | None = Field(default=None, min_length=1, max_length=120)


class InteresesEntrada(_Estricto):
    """Calculadora de intereses (B-25): tasa pasiva del BCRA o una de ARCA hasta la liquidación."""

    fecha_liquidacion: Fecha
    tasa: TasaInteres = "pasiva_bcra"
    importes: list[ImporteFechadoEntrada] = Field(min_length=1, max_length=MAXIMO_IMPORTES)
    adicional_titulo: AdicionalTituloEntrada | None = None
    """Adicional mensual que ordena la sentencia, solo con la tasa pasiva (T-109)."""

    def al_motor(self) -> SolicitudIntereses:
        return SolicitudIntereses(
            fecha_liquidacion=self.fecha_liquidacion,
            tasa=self.tasa,
            adicional=self.adicional_titulo.al_motor() if self.adicional_titulo else None,
            importes=tuple(
                ImporteFechado(i.fecha, Decimal(i.monto), i.concepto) for i in self.importes
            ),
        )


class ImporteMensualEntrada(_Estricto):
    periodo: Periodo
    monto: Monto
    concepto: str | None = Field(default=None, min_length=1, max_length=120)


class ActualizacionEntrada(_Estricto):
    """Actualizador de importes (B-25): cada uno hasta el destino, con la serie elegida."""

    serie: Literal[
        "ipc", "ripte", "isbic", "remuneraciones", "salarios_indec", "salarios_indec_2001"
    ]
    periodo_destino: Periodo
    importes: list[ImporteMensualEntrada] = Field(min_length=1, max_length=MAXIMO_IMPORTES)

    def al_motor(self) -> SolicitudActualizacion:
        return SolicitudActualizacion(
            serie=self.serie,
            periodo_destino=self.periodo_destino,
            importes=tuple(
                ImporteMensual(i.periodo, Decimal(i.monto), i.concepto) for i in self.importes
            ),
        )


class ImporteAConvertirEntrada(_Estricto):
    monto: Monto
    moneda: Moneda | None = None
    periodo: PeriodoHistorico | None = None
    concepto: str | None = Field(default=None, min_length=1, max_length=120)


class ConversionMonedaEntrada(_Estricto):
    """Conversor de monedas (B-25): cada importe con su moneda, su mes o los dos."""

    importes: list[ImporteAConvertirEntrada] = Field(min_length=1, max_length=MAXIMO_IMPORTES)

    def al_motor(self) -> tuple[ImporteAConvertir, ...]:
        return tuple(
            ImporteAConvertir(Decimal(i.monto), i.moneda, i.periodo, i.concepto)
            for i in self.importes
        )


class HaberDeReciboEntrada(_Estricto):
    periodo: Periodo
    haber: Monto
    """El haber ordinario, sin suplemento, bonos ni aguinaldo."""


class HaberesCobradosEntrada(_Estricto):
    """Lo cobrado mes por mes desde los recibos que se tienen (B-19)."""

    recibos: list[HaberDeReciboEntrada] = Field(min_length=1, max_length=MAXIMO_RECIBOS)
    desde: Periodo
    hasta: Periodo
    minimo_garantizado: bool = True
    treinta_anios_efectivos: bool = False

    def al_motor(self) -> tuple[Recibo, ...]:
        return tuple(Recibo(r.periodo, Decimal(r.haber)) for r in self.recibos)


class ConceptoReciboEntrada(_Estricto):
    codigo: str | None = Field(default=None, min_length=1, max_length=12)
    descripcion: str = Field(min_length=1, max_length=160)
    monto: MontoNoNegativo
    signo: Literal["suma", "resta"]
    destino: (
        Literal[
            "haber_ordinario",
            "suplemento",
            "subsidios",
            "aguinaldo",
            "zona_austral",
            "asignaciones",
            "retroactivos",
            "otros",
            "descuentos",
        ]
        | None
    ) = None
    """El que eligió la persona: vale sobre el que propone el motor."""


class ReciboEntrada(_Estricto):
    """Los renglones de un recibo de ANSES, tal como figuran (E2-02)."""

    periodo: Periodo
    conceptos: list[ConceptoReciboEntrada] = Field(min_length=1, max_length=MAXIMO_CONCEPTOS)
    neto: Monto | None = None

    def al_motor(self) -> SolicitudRecibo:
        return SolicitudRecibo(
            periodo=self.periodo,
            conceptos=tuple(
                ConceptoDelRecibo(c.descripcion, Decimal(c.monto), c.signo, c.codigo, c.destino)
                for c in self.conceptos
            ),
            neto=None if self.neto is None else Decimal(self.neto),
        )


class MesDelBeneficioEntrada(_Estricto):
    """Un renglón del detalle del beneficio, con lo que traiga."""

    periodo: Periodo
    tipo: Literal["dependencia", "autonomo"] = "dependencia"
    remuneracion: MontoNoNegativo | None = None
    coeficiente: Coeficiente | None = None
    actualizada: MontoNoNegativo | None = None

    @model_validator(mode="after")
    def _con_algun_importe(self):
        if self.remuneracion is None and self.actualizada is None:
            raise incoherente(
                "remuneracion", "Falta el importe del mes: la remuneración o la ya actualizada."
            )
        return self

    def al_motor(self) -> MesDelBeneficio:
        return MesDelBeneficio(
            periodo=self.periodo,
            tipo=self.tipo,
            remuneracion=_declarado(self.remuneracion),
            coeficiente=_declarado(self.coeficiente),
            actualizada=_declarado(self.actualizada),
        )


class DetalleBeneficioEntrada(_Estricto):
    """Lo que dice el detalle del beneficio de ANSES (E2-04). Se compara lo que traiga."""

    periodo_alta: Periodo | None = None
    fecha_cese: Fecha | None = None
    haber_inicial: MontoNoNegativo | None = None
    pbu: MontoNoNegativo | None = None
    pc: MontoNoNegativo | None = None
    pap: MontoNoNegativo | None = None
    anios_pc: int | None = Field(default=None, ge=0, le=MAXIMO_ANIOS)
    anios_pap: int | None = Field(default=None, ge=0, le=MAXIMO_ANIOS)
    promedio_dependencia: MontoNoNegativo | None = None
    promedio_autonomo: MontoNoNegativo | None = None
    meses: list[MesDelBeneficioEntrada] = Field(default=[], max_length=MAXIMO_MESES)

    def al_motor(self) -> DetalleBeneficio:
        return DetalleBeneficio(
            periodo_alta=self.periodo_alta,
            fecha_cese=self.fecha_cese,
            haber_inicial=_declarado(self.haber_inicial),
            pbu=_declarado(self.pbu),
            pc=_declarado(self.pc),
            pap=_declarado(self.pap),
            anios_pc=self.anios_pc,
            anios_pap=self.anios_pap,
            promedio_dependencia=_declarado(self.promedio_dependencia),
            promedio_autonomo=_declarado(self.promedio_autonomo),
            meses=tuple(m.al_motor() for m in self.meses),
        )


class ConciliacionEntrada(_Estricto):
    haber_inicial: HaberInicialEntrada
    detalle_beneficio: DetalleBeneficioEntrada

    def al_motor(self) -> SolicitudConciliacion:
        with dentro_de("haber_inicial"):
            self.haber_inicial.verificar_regimen()
            self.haber_inicial.verificar_diferencial()
        return SolicitudConciliacion(
            haber_inicial=self.haber_inicial.al_motor(),
            detalle=self.detalle_beneficio.al_motor(),
        )
