"""Retiro por invalidez (Ley 24.241, arts. 48, 49 y 97).

El haber es el 70 % del ingreso base (IB) para el aportante regular y el 50 % para el irregular con
derecho. El IB es el promedio mensual de las remuneraciones de los 60 meses previos a la invalidez
(el mes de la invalidez y los 59 anteriores), con el tope de la base imponible máxima de cada mes y
actualizadas con el mismo índice que el haber inicial, tomando la fecha de invalidez como cese.

Con un régimen especial y la persona en funciones, a ese haber se le suma el suplemento hasta el
82 % u 85 % de la base del régimen (`motor/especial_en_contingencia.py`, T-137).

Garantías del alta (T-45, #110): el suplemento del art. 125 bis cubre el retiro con aportes
regulares (Res. SSS 25-E/2017 art. 2 inc. b) y el bono suma las otras prestaciones del titular.

Ver docs/informe-tecnico-haber-jubilatorio.md, "Ingreso base para invalidez y pensión de afiliado
activo (art. 97)". Contrato: POST /v1/retiro-invalidez (T-16, #65).
"""

from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import date
from decimal import Decimal
from typing import Literal

from motor import criterios, formato
from motor.actualizacion import (
    INICIO_TOPE_REMUNERACIONES,
    PRIMER_MES_EN_PESOS,
    FuenteDeActualizacion,
    MesDelPromedio,
    SinCoeficientesCargados,
    aviso_de_moneda_anterior,
    base_al_cese,
    con_norma_del_tope,
    insumos_del_promedio,
    marcar_tope_al_cese,
    norma_servicios_simultaneos,
    norma_tope_al_cese,
    texto_sin_sac,
)
from motor.analisis_haber import (
    CriterioJudicial,
    sin_tope_a_la_suma,
    sin_tope_al_cese,
    sin_tope_maximo,
)
from motor.especial_en_contingencia import (
    aviso_condicion,
    aviso_en_funciones,
    aviso_sin_funciones,
    condicion_en_funciones,
    requisito_edad,
    requisito_en_funciones,
    retiro_especial,
    validar_en_actividad,
)
from motor.garantias import Garantias, garantias_del_alta
from motor.haber_inicial import EDAD_JUBILACION
from motor.moneda_original import ConversionDelPromedio, originales_por_mes
from motor.reciprocidad import Reciprocidad, con_la_caja, de_los_meses
from motor.servicios import edad_cumplida
from motor.tipos import (
    Afiliado,
    CriterioActualizacion,
    DatosContingencia,
    ErrorDeSolicitud,
    OtraCaja,
    Paso,
    Regimen,
    Remuneracion,
    Requisito,
    ResultadoRegimenEspecial,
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
    regimen: Regimen = "general"
    regimen_especial: DatosContingencia | None = None
    meses_anses: int | None = None
    """Con `otras_cajas`: los meses con aportes en ANSES (T-176)."""
    otras_cajas: tuple[OtraCaja, ...] = ()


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
    regimen_especial: ResultadoRegimenEspecial | None = None
    criterios_judiciales: tuple[CriterioJudicial, ...] = ()
    reciprocidad: Reciprocidad | None = None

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
            **(
                {"regimen_especial": self.regimen_especial.a_contrato()}
                if self.regimen_especial is not None
                else {}
            ),
            **(
                {"reciprocidad": self.reciprocidad.a_contrato()}
                if self.reciprocidad is not None
                else {}
            ),
            "requisitos": [
                {"requisito": r.requisito, "cumple": r.cumple, "detalle": r.detalle}
                for r in self.requisitos
            ],
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
        }
        if self.criterios_judiciales:
            datos["criterios_judiciales"] = [c.a_contrato() for c in self.criterios_judiciales]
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
    meses_con_tope_al_cese: int = 0
    tope_al_cese: Decimal | None = None
    sin_tope_al_cese: Decimal | None = None
    """El IB sin ningún tope a lo ya actualizado, si rigió en algún mes."""
    reclamos: tuple["IngresoBaseReclamado", ...] = ()
    actualizados: tuple[str, ...] = ()
    """Los meses en dependencia: llevan el índice."""
    topeados: tuple[str, ...] = ()
    """Los que limitó la base imponible máxima de su mes."""
    conversion: ConversionDelPromedio = ConversionDelPromedio()
    """Las remuneraciones que llegaron en una moneda anterior (T-238)."""
    aviso_de_moneda: str | None = None
    """Si alguna parece estar en la moneda de su época y se cargó sin decirla."""


@dataclass(frozen=True)
class IngresoBaseReclamado:
    """El IB sin uno de los topes del promedio, para los reclamos posibles (T-161)."""

    criterio: Literal["sin_tope_remuneracion_actualizada", "sin_tope_servicios_simultaneos"]
    valor: Decimal
    meses: int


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
    empleos: dict[str, list[Decimal]] = defaultdict(list)
    for r in remuneraciones:
        if desde <= r.periodo <= hasta:
            destino = dependencia if r.tipo == "dependencia" else autonomo
            destino[r.periodo] = destino.get(r.periodo, Decimal(0)) + r.computable
            if r.tipo == "dependencia":
                empleos[r.periodo].append(r.computable)
    meses = sorted(set(dependencia) | set(autonomo))
    if not meses:
        raise ErrorDeSolicitud(f"No hay remuneraciones entre {desde} y {hasta}.", "remuneraciones")

    con_tope = []
    en_pesos = []
    totales: dict[str, Decimal] = {}
    for periodo in meses:
        if periodo in dependencia:
            monto = dependencia[periodo]
            if periodo >= INICIO_TOPE_REMUNERACIONES:
                maxima = fuente.base_imponible_maxima(periodo)
                if monto > maxima:
                    monto = maxima
                    con_tope.append(periodo)
            coeficiente = fuente.coeficiente(periodo, fecha_invalidez, criterio)
            actualizado = monto * coeficiente
            if periodo < PRIMER_MES_EN_PESOS:
                en_pesos.append(MesDelPromedio(periodo, monto, coeficiente=coeficiente))
        else:
            actualizado = Decimal(0)
        totales[periodo] = actualizado + autonomo.get(periodo, Decimal(0))

    # La suma del mes ya actualizada tampoco pasa la base máxima de la fecha de la invalidez
    # (Res. SSS 3/2021 art. 4 ap. 9, que lleva estas pautas al ingreso base).
    topeables = [p for p in meses if p >= INICIO_TOPE_REMUNERACIONES]
    al_cese = base_al_cese(fuente, fecha_invalidez) if topeables else None
    limitados = [p for p in topeables if al_cese is not None and totales[p] > al_cese]
    sin_tope = sum(totales.values(), Decimal(0))
    suma = sin_tope - sum(
        (totales[p] - al_cese for p in limitados if al_cese is not None), Decimal(0)
    )
    reclamos = ()
    if al_cese is not None:
        # Cada reclamo quita un tope y deja los demás. Sin el de la remuneración ya actualizada,
        # sigue el de la suma con la renta de autónomo; sin el de la suma, cada trabajo tiene el de
        # su mes y el de la invalidez.
        computados = {p: al_cese if p in limitados else totales[p] for p in meses}
        separados = dict(computados)
        for p in topeables:
            if len(empleos[p]) + (p in autonomo) > 1:
                coeficiente = fuente.coeficiente(p, fecha_invalidez, criterio)
                maxima = fuente.base_imponible_maxima(p)
                separados[p] = autonomo.get(p, Decimal(0)) + sum(
                    (min(min(e, maxima) * coeficiente, al_cese) for e in empleos[p]), Decimal(0)
                )
        reclamos = tuple(
            _reclamado(nombre, computados, alternativos)
            for nombre, alternativos in (
                (
                    "sin_tope_remuneracion_actualizada",
                    computados | {p: totales[p] for p in limitados if p not in autonomo},
                ),
                ("sin_tope_servicios_simultaneos", separados),
            )
            if any(alternativos[p] > computados[p] for p in meses)
        )
    con_sac = len({r.periodo for r in remuneraciones if r.sac and desde <= r.periodo <= hasta})
    if con_sac:
        criterios.aplicar(criterios.SAC_FUERA_DEL_PROMEDIO)
    if limitados:
        marcar_tope_al_cese(fecha_invalidez)
    originales = originales_por_mes(remuneraciones)
    return IngresoBase(
        suma / len(meses),
        len(meses),
        desde,
        hasta,
        len(con_tope),
        len(autonomo),
        con_sac,
        len(limitados),
        al_cese,
        sin_tope / len(meses) if limitados else None,
        reclamos,
        tuple(sorted(dependencia)),
        tuple(con_tope),
        ConversionDelPromedio.de(originales.get(p, ()) for p in dependencia),
        aviso_de_moneda_anterior(en_pesos, base_al_cese(fuente, fecha_invalidez))
        if en_pesos
        else None,
    )


def _reclamado(
    criterio: str, computados: dict[str, Decimal], alternativos: dict[str, Decimal]
) -> IngresoBaseReclamado:
    return IngresoBaseReclamado(
        criterio,
        sum(alternativos.values(), Decimal(0)) / len(alternativos),
        sum(alternativos[p] > computados[p] for p in computados),
    )


def reclamos_posibles(
    ib: IngresoBase | None,
    con_ingreso_base: Callable[[Decimal], Decimal],
    haber: Decimal,
    sin_topes: Decimal,
    tope: TopeAplicado,
    haber_maximo: Decimal,
    fecha: date,
    momento: str = "la invalidez",
) -> tuple[CriterioJudicial, ...]:
    """El haber del retiro, o la pensión del grupo, sin cada tope cuestionado que rigió.

    `con_ingreso_base` rehace el haber, con sus topes, desde otro IB ya redondeado. `ib` falta en
    el modo simulación y en la pensión de un jubilado: ahí solo se mira el haber máximo.
    """
    reclamos = []
    for r in ib.reclamos if ib is not None else ():
        alternativo = con_ingreso_base(formato.redondear(r.valor))
        if alternativo <= haber:
            continue
        if r.criterio == "sin_tope_servicios_simultaneos":
            norma = f"Ley 24.241 arts. 9, 25 y 97 · {norma_servicios_simultaneos(fecha)}"
            reclamos.append(sin_tope_a_la_suma(alternativo, haber, r.meses, norma))
        else:
            norma = norma_tope_al_cese(fecha)
            base = ib.tope_al_cese or Decimal(0)
            reclamos.append(
                sin_tope_al_cese(alternativo, haber, r.meses, base, norma, _con("de", momento))
            )
    if tope == "maximo":
        reclamos.append(sin_tope_maximo(sin_topes, haber_maximo))
    return tuple(reclamos)


def _requisitos(s: SolicitudRetiroInvalidez, regimen: str | None) -> list[Requisito]:
    """`regimen` es el especial que se aplica; None en el general."""
    edad = edad_cumplida(s.afiliado.fecha_nacimiento, s.fecha_invalidez)
    exigida = EDAD_JUBILACION[s.afiliado.sexo]
    genero = "varón" if s.afiliado.sexo == "varon" else "mujer"
    alcanzo = "ya alcanzó" if edad >= exigida else "no alcanzó"
    incapacidad = formato.decimal_coma(s.porcentaje_incapacidad.normalize())
    requisitos = [
        Requisito(
            "Incapacidad",
            s.porcentaje_incapacidad >= INCAPACIDAD_MINIMA,
            f"{incapacidad} % de incapacidad; se exige {INCAPACIDAD_MINIMA} % o más.",
        ),
        (requisito_edad(regimen, edad) if regimen is not None else None)
        or Requisito(
            "Edad",
            edad < exigida,
            f"{edad} años a la invalidez; {alcanzo} los {exigida} de la jubilación ordinaria "
            f"({genero}).",
        ),
    ]
    if regimen is not None:
        requisitos.append(requisito_en_funciones(regimen))
    return requisitos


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
) -> tuple[Decimal, IngresoBase | None, Paso]:
    """IB redondeado, su detalle (None en modo simulación) y su paso de trazabilidad.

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
        f"{ib.conversion.texto}"
    )
    if ib.meses_autonomos:
        formula += (
            f" ({ib.meses_autonomos} con rentas de referencia de autónomos, a valores "
            f"{_con('de', momento)} y sin actualizar)"
        )
    if ib.sin_tope_al_cese is not None and ib.tope_al_cese is not None:
        cuantos = ib.meses_con_tope_al_cese
        formula += (
            f"; en {'1 mes' if cuantos == 1 else f'{cuantos} meses'} lo actualizado se limitó a la "
            f"base imponible máxima de la fecha {_con('de', momento)} "
            f"({formato.pesos(ib.tope_al_cese)}); sin ese tope, "
            f"{formato.pesos(ib.sin_tope_al_cese)}"
        )
    if describir := getattr(fuente, "descripcion_coeficientes", None):
        formula += f"; {describir(fecha, criterio)}"
    norma_indice = getattr(fuente, "norma_indice", None)
    indice = norma_indice(fecha) if norma_indice else "Res. SSS 3/2021"
    norma = f"Ley 24.241 arts. 97 y 9 · {indice}"
    if criterio == "judicial_isbic" and "ISBIC" not in indice:
        norma += " · ISBIC hasta 02/2009 (CSJN, Elliff y Blanco)"
    if ib.meses_con_tope_al_cese:
        norma = con_norma_del_tope(norma, fecha)
    norma += ib.conversion.norma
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
    return (
        valor,
        ib,
        Paso(
            paso="Ingreso base (IB)",
            valor=str(valor),
            unidad="pesos",
            formula=formula,
            norma=norma,
            fuente=texto_fuente,
            fuente_url=fuente_url,
            insumos=insumos_del_promedio(
                fuente,
                fecha,
                criterio,
                list(ib.actualizados),
                list(ib.topeados),
                con_base_del_cese=bool(ib.meses_con_tope_al_cese),
            )
            + ib.conversion.insumos,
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
            f"Los montos son de {montos.periodo} y el alta es en {s.periodo_alta}.", "periodo_alta"
        )
    if not Decimal(0) <= s.porcentaje_incapacidad <= Decimal(100):
        raise ErrorDeSolicitud(
            "El porcentaje de incapacidad tiene que estar entre 0 y 100.", "porcentaje_incapacidad"
        )
    if s.ingreso_base is None and not s.remuneraciones:
        raise ErrorDeSolicitud("Faltan las remuneraciones o el ingreso base.", "remuneraciones")
    if s.condicion_aportante not in PORCENTAJE_DEL_IB:
        raise ErrorDeSolicitud(
            f"Condición de aportante desconocida: {s.condicion_aportante}.", "condicion_aportante"
        )
    if s.otras_prestaciones < 0:
        raise ErrorDeSolicitud(
            "El importe de las otras prestaciones no puede ser negativo.", "otras_prestaciones"
        )
    datos_regimen = validar_en_actividad(
        s.regimen, s.regimen_especial, s.periodo_alta, s.fecha_invalidez, en_retiro=True
    )
    reciprocidad = None
    if s.otras_cajas:
        # Con otra caja, el reparto de la Res. SSS 363/81 o del Decreto-Ley 9316/46 (T-176).
        if s.regimen != "general":
            raise ErrorDeSolicitud(
                "Las otras cajas no se combinan con un régimen especial: Iusia no sabe cómo se "
                "reparte el suplemento del régimen.",
                "otras_cajas",
            )
        reciprocidad = de_los_meses(s.meses_anses or 0, s.otras_cajas)
    prorrata = reciprocidad.prorrata if reciprocidad is not None else None
    condicion_declarada = s.condicion_aportante
    if datos_regimen is not None:
        s = replace(s, condicion_aportante=condicion_en_funciones(s.regimen, s.condicion_aportante))

    ib, detalle, paso_ib = paso_ingreso_base(
        s.remuneraciones,
        s.ingreso_base,
        s.fecha_invalidez,
        s.criterio_actualizacion,
        fuente or SinCoeficientesCargados(),
    )
    porcentaje = PORCENTAJE_DEL_IB[s.condicion_aportante]
    proporcion = porcentaje / 100
    teorico = formato.redondear(proporcion * ib)
    haber = prorrata.de(teorico) if prorrata is not None else teorico
    topes = (
        prorrata.topes(haber, montos)
        if prorrata is not None
        else aplicar_topes(haber, montos, "Haber inicial")
    )
    especial = None
    if datos_regimen is not None:
        especial = retiro_especial(
            s.regimen, datos_regimen, s.periodo_alta, s.fecha_invalidez, haber, montos
        )
    elif topes.tope != "ninguno":
        criterios.aplicar(criterios.TOPES_EN_RETIRO_Y_PENSION)
    haber_inicial = especial.haber if especial is not None else topes.haber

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
            valor=str(teorico),
            unidad="pesos",
            formula=f"{formato.decimal_coma(formato.redondear(proporcion))} × {formato.pesos(ib)}",
            norma="Ley 24.241 arts. 48 y 97",
        ),
        *(_pasos_de_la_parte(reciprocidad, teorico, haber) if reciprocidad is not None else ()),
        *(especial.pasos if especial is not None else (topes.paso,)),
    )

    requisitos = con_la_caja(
        _requisitos(s, s.regimen if especial is not None else None), reciprocidad
    )
    if especial is not None:
        advertencias = [
            aviso_en_funciones(s.regimen, "incapacitarse"),
            aviso_condicion(s.regimen, condicion_declarada),
            *especial.advertencias,
        ]
    else:
        advertencias = [AVISO_CONDICION.format(condicion=NOMBRE_CONDICION[s.condicion_aportante])]
        if s.regimen != "general":
            advertencias.insert(0, aviso_sin_funciones(s.regimen))
    if s.ingreso_base is not None:
        advertencias.append(AVISO_SIMULACION)
    if detalle is not None and detalle.aviso_de_moneda:
        advertencias.append(detalle.aviso_de_moneda)
    if aviso := getattr(montos, "advertencia", ""):
        criterios.aplicar(criterios.MONTOS_DEL_ALTA_ANSES_1995_2009)
        advertencias.append(aviso)
    if reciprocidad is not None:
        advertencias.extend(reciprocidad.advertencias)
    if not all(r.cumple for r in requisitos):
        advertencias.append(AVISO_REQUISITOS)
    if prorrata is not None:
        # Ninguna norma leída dice cómo van el suplemento y el bono en un haber en proporción.
        smvm = bono = None

    garantias = garantias_del_alta(
        haber_inicial,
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
            zona=bonificacion_zona_austral(
                s.zona_austral, s.periodo_alta, haber_inicial, suplemento
            ),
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
        meses_computados=detalle.meses if detalle is not None else None,
        porcentaje_aplicado=porcentaje,
        haber_inicial=haber_inicial,
        haber_sin_topes=especial.haber_sin_topes if especial is not None else haber,
        tope_aplicado=especial.tope if especial is not None else topes.tope,
        haber_minimo=montos.haber_minimo,
        haber_maximo=montos.haber_maximo,
        requisitos=tuple(requisitos),
        trazabilidad=trazabilidad,
        advertencias=tuple(advertencias),
        version_datos=version_datos or montos.periodo,
        garantias=garantias,
        regimen_especial=especial.resultado if especial is not None else None,
        reciprocidad=reciprocidad,
        criterios_judiciales=reclamos_posibles(
            detalle,
            lambda otro: aplicar_topes(formato.redondear(proporcion * otro), montos, "").haber,
            haber_inicial,
            haber,
            topes.tope,
            montos.haber_maximo,
            s.fecha_invalidez,
        )
        if especial is None and prorrata is None
        else (),
    )


def _pasos_de_la_parte(reciprocidad: Reciprocidad, teorico: Decimal, haber: Decimal) -> list[Paso]:
    """Quién otorga y, con una caja profesional, la proporción y la parte de ANSES."""
    pasos = [reciprocidad.paso]
    if (prorrata := reciprocidad.prorrata) is not None:
        pasos += [
            prorrata.paso(),
            Paso(
                paso="Parte de ANSES",
                valor=str(haber),
                unidad="pesos",
                formula=f"{formato.pesos(teorico)} × {prorrata.cuenta}",
                norma=reciprocidad.norma,
                fuente_url=reciprocidad.fuente_url,
            ),
        ]
    return pasos
