"""Entradas y salidas del motor. Reflejan los esquemas de contracts/openapi.yaml."""

from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from typing import Literal

Sexo = Literal["mujer", "varon"]
TipoServicio = Literal["dependencia", "autonomo"]
Prestacion = Literal["jubilacion_ordinaria", "edad_avanzada"]
CriterioActualizacion = Literal["oficial", "judicial_isbic"]
Unidad = Literal["pesos", "anios", "coeficiente", "porcentaje", "texto"]
TopeAplicado = Literal["ninguno", "minimo", "maximo"]
Regimen = Literal[
    "general", "docente", "docente_universitario", "investigador", "magistrado", "servicio_exterior"
]

CENTAVO = Decimal("0.01")


class ErrorDeSolicitud(ValueError):
    """La solicitud no permite calcular (datos incoherentes o faltantes)."""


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
class Servicio:
    desde: date
    hasta: date
    tipo: TipoServicio
    con_aportes: bool = True


@dataclass(frozen=True)
class Remuneracion:
    """Dependencia: remuneración del mes sin SAC. Autónomo: renta de referencia de la categoría
    vigente al cese (Res. SSS 3/2021, ap. 6)."""

    periodo: str
    monto: Decimal
    tipo: TipoServicio = "dependencia"


@dataclass(frozen=True)
class DatosRegimenEspecial:
    """Datos propios de un régimen especial (esquema RegimenEspecialSolicitud).

    `base` es la remuneración del cargo al cese (docentes e investigador) o el promedio de las
    últimas 120 remuneraciones, ya actualizado (magistrado y servicio exterior).
    """

    base: Decimal
    anios_servicios_regimen: int | None = None
    anios_frente_a_alumnos: int | None = None
    ultimo_cese_en_regimen: bool | None = None


@dataclass(frozen=True)
class SolicitudHaberInicial:
    periodo_alta: str
    fecha_cese: date
    prestacion: Prestacion
    afiliado: Afiliado
    servicios: tuple[Servicio, ...]
    remuneraciones: tuple[Remuneracion, ...] = ()
    promedio_actualizado: Decimal | None = None
    criterio_actualizacion: CriterioActualizacion = "oficial"
    regimen: Regimen = "general"
    regimen_especial: DatosRegimenEspecial | None = None


@dataclass(frozen=True)
class Paso:
    paso: str
    valor: str
    unidad: Unidad
    formula: str
    norma: str
    fuente: str | None = None
    fuente_url: str | None = None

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
        return datos


@dataclass(frozen=True)
class Requisito:
    requisito: str
    cumple: bool
    detalle: str


def texto_monto(valor: Decimal) -> str:
    """Monto del contrato: texto decimal con dos decimales ("1253182.22")."""
    return str(valor.quantize(CENTAVO))


@dataclass(frozen=True)
class ResultadoRegimenEspecial:
    """Desglose del régimen especial (esquema RegimenEspecialResultado)."""

    regimen: Regimen
    porcentaje: Decimal
    base: Decimal
    haber_regimen: Decimal
    haber_general: Decimal
    suplemento: Decimal

    def a_contrato(self) -> dict:
        return {
            "regimen": self.regimen,
            "porcentaje": format(self.porcentaje, "f"),
            "base": texto_monto(self.base),
            "haber_regimen": texto_monto(self.haber_regimen),
            "haber_general": texto_monto(self.haber_general),
            "suplemento": texto_monto(self.suplemento),
        }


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

    @property
    def cumple_requisitos(self) -> bool:
        return all(r.cumple for r in self.requisitos)

    def a_contrato(self) -> dict:
        """Esquema HaberInicialResultado de contracts/openapi.yaml."""
        especial = {}
        if self.regimen_especial is not None:
            especial = {"regimen_especial": self.regimen_especial.a_contrato()}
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
            "haber_minimo": texto_monto(self.haber_minimo),
            "haber_maximo": texto_monto(self.haber_maximo),
            "requisitos": [
                {"requisito": r.requisito, "cumple": r.cumple, "detalle": r.detalle}
                for r in self.requisitos
            ],
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
        }
