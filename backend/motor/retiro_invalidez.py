"""Retiro por invalidez (Ley 24.241, arts. 48, 49 y 97).

El haber es el 70 % del ingreso base (IB) para el aportante regular y el 50 % para el irregular con
derecho. El IB es el promedio mensual de las remuneraciones de los 60 meses previos a la invalidez
(el mes de la invalidez y los 59 anteriores), con el tope de la base imponible máxima de cada mes y
actualizadas con el mismo índice que el haber inicial, tomando la fecha de invalidez como cese.

Garantías del alta (T-45, #110): el suplemento del art. 125 bis cubre el retiro con aportes
regulares (Res. SSS 25-E/2017 art. 2 inc. b) y el bono suma las otras prestaciones del titular.

Ver docs/informe-tecnico-haber-jubilatorio.md, "Ingreso base para invalidez y pensión de afiliado
activo (art. 97)". Contrato: POST /v1/retiro-invalidez (T-16, #65).
"""

from dataclasses import dataclass, replace
from datetime import date
from decimal import Decimal

from motor import criterios, formato
from motor.actualizacion import (
    INICIO_TOPE_REMUNERACIONES,
    FuenteDeActualizacion,
    SinCoeficientesCargados,
    texto_sin_sac,
)
from motor.garantias import Garantias, garantias_del_alta
from motor.haber_inicial import EDAD_JUBILACION
from motor.servicios import edad_cumplida
from motor.tipos import (
    Afiliado,
    CriterioActualizacion,
    ErrorDeSolicitud,
    Paso,
    Remuneracion,
    Requisito,
    TopeAplicado,
    texto_monto,
)
from motor.topes import aplicar_topes
from motor.zona_austral import (
    AVISO_ZONA_AUSTRAL,
    AVISO_ZONA_RETIRO,
    bonificacion_zona_austral,
)
from tablas import MontosMensuales
from tablas.garantias import BonoMes, SmvmMes
from tablas.montos_historicos import MontosHistoricos
from tablas.periodos import sumar_meses

MESES_INGRESO_BASE = 60
INCAPACIDAD_MINIMA = Decimal(66)
PORCENTAJE_DEL_IB = {"regular": Decimal(70), "irregular_con_derecho": Decimal(50)}
NOMBRE_CONDICION = {"regular": "regular", "irregular_con_derecho": "irregular con derecho"}

AVISO_CONDICION = (
    "La condición de aportante {condicion} fue declarada por el usuario; la API no la verifica "
    "con los servicios."
)
AVISO_SIMULACION = (
    "Modo simulación: el ingreso base fue informado por el usuario y no se recalculó desde las "
    "remuneraciones."
)
AVISO_REQUISITOS = "No se cumplen todos los requisitos: el haber se informa solo como referencia."
SIN_SUPLEMENTO_IRREGULAR = (
    "Aportante irregular con derecho: la Res. SSS 25-E/2017 art. 2 inc. b) cubre el retiro con "
    "aportes regulares"
)


@dataclass(frozen=True)
class SolicitudRetiroInvalidez:
    periodo_alta: str
    fecha_invalidez: date
    condicion_aportante: str
    porcentaje_incapacidad: Decimal
    afiliado: Afiliado
    remuneraciones: tuple[Remuneracion, ...] = ()
    ingreso_base: Decimal | None = None
    criterio_actualizacion: CriterioActualizacion = "oficial"
    otras_prestaciones: Decimal = Decimal(0)
    """Concurrencia de haberes: solo entra en el H del bono."""
    zona_austral: str | None = None
    """Zona de residencia: suma la bonificación de la Ley 19.485 (criterio: AVISO_ZONA_RETIRO)."""


@dataclass(frozen=True)
class ResultadoRetiroInvalidez:
    periodo_alta: str
    fecha_invalidez: date
    condicion_aportante: str
    ingreso_base: Decimal
    meses_computados: int | None
    porcentaje_aplicado: Decimal
    haber_inicial: Decimal
    haber_sin_topes: Decimal
    tope_aplicado: TopeAplicado
    haber_minimo: Decimal
    haber_maximo: Decimal
    requisitos: tuple[Requisito, ...]
    trazabilidad: tuple[Paso, ...]
    advertencias: tuple[str, ...]
    version_datos: str
    garantias: Garantias = Garantias(None, None)

    @property
    def total_mensual(self) -> Decimal:
        return self.garantias.total(self.haber_inicial)

    def a_contrato(self) -> dict:
        """Esquema RetiroInvalidezResultado de contracts/openapi.yaml."""
        datos = {
            "periodo_alta": self.periodo_alta,
            "fecha_invalidez": self.fecha_invalidez.isoformat(),
            "condicion_aportante": self.condicion_aportante,
            "ingreso_base": texto_monto(self.ingreso_base),
        }
        if self.meses_computados is not None:
            datos["meses_computados"] = self.meses_computados
        datos |= {
            "porcentaje_aplicado": _texto_porcentaje(self.porcentaje_aplicado),
            "haber_inicial": texto_monto(self.haber_inicial),
            "haber_sin_topes": texto_monto(self.haber_sin_topes),
            "tope_aplicado": self.tope_aplicado,
            "haber_minimo": texto_monto(self.haber_minimo),
            "haber_maximo": texto_monto(self.haber_maximo),
            **self.garantias.a_contrato(self.haber_inicial),
            "requisitos": [
                {"requisito": r.requisito, "cumple": r.cumple, "detalle": r.detalle}
                for r in self.requisitos
            ],
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
        }
        return datos


def _texto_porcentaje(valor: Decimal) -> str:
    """Porcentaje del contrato sin ceros de más: "70", "66.5"."""
    return format(valor.normalize(), "f")


@dataclass(frozen=True)
class IngresoBase:
    valor: Decimal
    meses: int
    desde: str
    hasta: str
    meses_con_tope: int
    meses_autonomos: int
    meses_con_sac: int = 0


def ingreso_base(
    remuneraciones: tuple[Remuneracion, ...],
    fecha_invalidez: date,
    fuente: FuenteDeActualizacion,
    criterio: CriterioActualizacion,
) -> IngresoBase:
    """Promedio de los 60 meses previos a la invalidez (art. 97).

    Dependencia: se suman los empleos del mismo mes, se topean con la base imponible máxima y se
    actualizan a la invalidez. Autónomos: la renta de referencia ya está a valores de la invalidez
    y no se actualiza (igual que en el haber inicial, Res. SSS 3/2021 ap. 6). Los meses sin
    remuneración no entran en el divisor.
    """
    hasta = fecha_invalidez.strftime("%Y-%m")
    desde = sumar_meses(hasta, -(MESES_INGRESO_BASE - 1))
    dependencia: dict[str, Decimal] = {}
    autonomo: dict[str, Decimal] = {}
    for r in remuneraciones:
        if desde <= r.periodo <= hasta:
            destino = dependencia if r.tipo == "dependencia" else autonomo
            destino[r.periodo] = destino.get(r.periodo, Decimal(0)) + r.computable
    meses = sorted(set(dependencia) | set(autonomo))
    if not meses:
        raise ErrorDeSolicitud(f"No hay remuneraciones entre {desde} y {hasta}.")

    suma = Decimal(0)
    con_tope = 0
    for periodo in meses:
        if periodo in dependencia:
            monto = dependencia[periodo]
            if periodo >= INICIO_TOPE_REMUNERACIONES:
                maxima = fuente.base_imponible_maxima(periodo)
                if monto > maxima:
                    monto, con_tope = maxima, con_tope + 1
            suma += monto * fuente.coeficiente(periodo, fecha_invalidez, criterio)
        suma += autonomo.get(periodo, Decimal(0))
    con_sac = len({r.periodo for r in remuneraciones if r.sac and desde <= r.periodo <= hasta})
    if con_sac:
        criterios.aplicar(criterios.SAC_FUERA_DEL_PROMEDIO)
    return IngresoBase(
        suma / len(meses), len(meses), desde, hasta, con_tope, len(autonomo), con_sac
    )


def _requisitos(s: SolicitudRetiroInvalidez) -> list[Requisito]:
    edad = edad_cumplida(s.afiliado.fecha_nacimiento, s.fecha_invalidez)
    exigida = EDAD_JUBILACION[s.afiliado.sexo]
    genero = "varón" if s.afiliado.sexo == "varon" else "mujer"
    alcanzo = "ya alcanzó" if edad >= exigida else "no alcanzó"
    incapacidad = formato.decimal_coma(s.porcentaje_incapacidad.normalize())
    return [
        Requisito(
            "Incapacidad",
            s.porcentaje_incapacidad >= INCAPACIDAD_MINIMA,
            f"{incapacidad} % de incapacidad; se exige {INCAPACIDAD_MINIMA} % o más.",
        ),
        Requisito(
            "Edad",
            edad < exigida,
            f"{edad} años a la invalidez; {alcanzo} los {exigida} de la jubilación ordinaria "
            f"({genero}).",
        ),
    ]


def _con(preposicion: str, momento: str) -> str:
    """'a' + 'el fallecimiento' = 'al fallecimiento'; 'de' + 'la invalidez' = 'de la invalidez'."""
    if momento.startswith("el "):
        return {"a": "al", "de": "del"}[preposicion] + momento[2:]
    return f"{preposicion} {momento}"


def paso_ingreso_base(
    remuneraciones: tuple[Remuneracion, ...],
    informado: Decimal | None,
    fecha: date,
    criterio: CriterioActualizacion,
    fuente: FuenteDeActualizacion,
    momento: str = "la invalidez",
) -> tuple[Decimal, int | None, Paso]:
    """IB redondeado, meses computados (None en modo simulación) y su paso de trazabilidad.

    También lo usa la pensión de un afiliado en actividad, con la fecha de fallecimiento.
    """
    if informado is not None:
        valor = formato.redondear(informado)
        return (
            valor,
            None,
            Paso(
                paso="Ingreso base (IB)",
                valor=str(valor),
                unidad="pesos",
                formula="Informado por el usuario (modo simulación)",
                norma="Ley 24.241 art. 97",
                fuente="Dato de entrada",
            ),
        )

    ib = ingreso_base(remuneraciones, fecha, fuente, criterio)
    topeados = "1 mes topeado" if ib.meses_con_tope == 1 else f"{ib.meses_con_tope} meses topeados"
    formula = (
        f"Promedio de {ib.meses} remuneraciones de {ib.desde} a {ib.hasta}, con tope mensual "
        f"({topeados} por la base imponible máxima) y actualizadas {_con('a', momento)}"
        f"{texto_sin_sac(ib.meses_con_sac)}"
    )
    if ib.meses_autonomos:
        formula += (
            f" ({ib.meses_autonomos} con rentas de referencia de autónomos, a valores "
            f"{_con('de', momento)} y sin actualizar)"
        )
    if describir := getattr(fuente, "descripcion_coeficientes", None):
        formula += f"; {describir(fecha, criterio)}"
    norma_indice = getattr(fuente, "norma_indice", None)
    indice = norma_indice(fecha) if norma_indice else "Res. SSS 3/2021"
    norma = f"Ley 24.241 arts. 97 y 9 · {indice}"
    if criterio == "judicial_isbic" and "ISBIC" not in indice:
        norma += " · ISBIC hasta 02/2009 (CSJN, Elliff y Blanco)"
    valor = formato.redondear(ib.valor)
    cita = getattr(fuente, "cita_indice", None)
    texto_fuente, fuente_url = (
        cita(fecha)
        if cita
        else (
            getattr(fuente, "fuente", "Coeficientes de la Subsecretaría de Seguridad Social"),
            getattr(fuente, "fuente_url", None),
        )
    )
    insumos_del_cese = getattr(fuente, "insumos_del_cese", None)
    return (
        valor,
        ib.meses,
        Paso(
            paso="Ingreso base (IB)",
            valor=str(valor),
            unidad="pesos",
            formula=formula,
            norma=norma,
            fuente=texto_fuente,
            fuente_url=fuente_url,
            insumos=(
                insumos_del_cese(fecha, "Índice del mes siguiente a la fecha")
                if insumos_del_cese
                else ()
            ),
        ),
    )


def calcular_retiro_invalidez(
    s: SolicitudRetiroInvalidez,
    montos: MontosMensuales | MontosHistoricos,
    fuente: FuenteDeActualizacion | None = None,
    version_datos: str | None = None,
    smvm: SmvmMes | None = None,
    bono: BonoMes | None = None,
) -> ResultadoRetiroInvalidez:
    """Calcula el haber del retiro por invalidez con su trazabilidad.

    `montos` son los valores oficiales del período de alta. El haber se acota con su haber mínimo
    (Ley 24.241 art. 125) y su haber máximo (Ley 24.463 art. 9 inc. 3), como la jubilación (#83).
    Con el `smvm` y el `bono` del alta suma el suplemento del art. 125 bis y el bono (#110).
    """
    if montos.periodo != s.periodo_alta:
        raise ErrorDeSolicitud(
            f"Los montos son de {montos.periodo} y el alta es en {s.periodo_alta}."
        )
    if not Decimal(0) <= s.porcentaje_incapacidad <= Decimal(100):
        raise ErrorDeSolicitud("porcentaje_incapacidad tiene que estar entre 0 y 100.")
    if s.ingreso_base is None and not s.remuneraciones:
        raise ErrorDeSolicitud("Falta ingreso_base o remuneraciones.")
    if s.condicion_aportante not in PORCENTAJE_DEL_IB:
        raise ErrorDeSolicitud(f"Condición de aportante desconocida: {s.condicion_aportante}.")
    if s.otras_prestaciones < 0:
        raise ErrorDeSolicitud("otras_prestaciones no puede ser negativo.")

    ib, meses, paso_ib = paso_ingreso_base(
        s.remuneraciones,
        s.ingreso_base,
        s.fecha_invalidez,
        s.criterio_actualizacion,
        fuente or SinCoeficientesCargados(),
    )
    porcentaje = PORCENTAJE_DEL_IB[s.condicion_aportante]
    proporcion = porcentaje / 100
    haber = formato.redondear(proporcion * ib)
    topes = aplicar_topes(haber, montos, "Haber inicial")
    if topes.tope != "ninguno":
        criterios.aplicar(criterios.TOPES_EN_RETIRO_Y_PENSION)

    if s.condicion_aportante == "regular":
        formula_porcentaje = "Aportante regular: 70 % (irregular con derecho: 50 %)"
    else:
        formula_porcentaje = "Aportante irregular con derecho: 50 % (regular: 70 %)"
    trazabilidad = (
        paso_ib,
        Paso(
            paso="Porcentaje del ingreso base",
            valor=_texto_porcentaje(porcentaje),
            unidad="porcentaje",
            formula=formula_porcentaje,
            norma="Ley 24.241 art. 97",
            fuente="Dato de entrada",
        ),
        Paso(
            paso="Haber del retiro por invalidez",
            valor=str(haber),
            unidad="pesos",
            formula=f"{formato.decimal_coma(formato.redondear(proporcion))} × {formato.pesos(ib)}",
            norma="Ley 24.241 arts. 48 y 97",
        ),
        topes.paso,
    )

    requisitos = _requisitos(s)
    advertencias = [AVISO_CONDICION.format(condicion=NOMBRE_CONDICION[s.condicion_aportante])]
    if s.ingreso_base is not None:
        advertencias.append(AVISO_SIMULACION)
    if aviso := getattr(montos, "advertencia", ""):
        criterios.aplicar(criterios.MONTOS_DEL_ALTA_ANSES_1995_2009)
        advertencias.append(aviso)
    if not all(r.cumple for r in requisitos):
        advertencias.append(AVISO_REQUISITOS)

    garantias = garantias_del_alta(
        topes.haber,
        s.periodo_alta,
        montos.haber_minimo,
        smvm,
        bono,
        aplica=s.condicion_aportante == "regular",
        motivo=SIN_SUPLEMENTO_IRREGULAR,
        otras_prestaciones=s.otras_prestaciones,
    )
    if s.zona_austral is not None:
        suplemento = garantias.suplemento.monto if garantias.suplemento else Decimal(0)
        garantias = replace(
            garantias,
            zona=bonificacion_zona_austral(s.zona_austral, s.periodo_alta, topes.haber, suplemento),
        )
        advertencias += [AVISO_ZONA_AUSTRAL, AVISO_ZONA_RETIRO]
        criterios.aplicar(criterios.ZONA_AUSTRAL_EN_RETIRO)
        if garantias.bono is not None:
            criterios.aplicar(criterios.BONO_SIN_ZONA_AUSTRAL)

    return ResultadoRetiroInvalidez(
        periodo_alta=s.periodo_alta,
        fecha_invalidez=s.fecha_invalidez,
        condicion_aportante=s.condicion_aportante,
        ingreso_base=ib,
        meses_computados=meses,
        porcentaje_aplicado=porcentaje,
        haber_inicial=topes.haber,
        haber_sin_topes=haber,
        tope_aplicado=topes.tope,
        haber_minimo=montos.haber_minimo,
        haber_maximo=montos.haber_maximo,
        requisitos=tuple(requisitos),
        trazabilidad=trazabilidad,
        advertencias=tuple(advertencias),
        version_datos=version_datos or montos.periodo,
        garantias=garantias,
    )
