"""Primer haber del régimen general (Ley 24.241): PBU + PC + PAP, acotado por los topes.

Con un régimen especial suma el suplemento hasta el 82 % u 85 % (motor/regimenes_especiales.py)
antes de los topes. Ver docs/informe-tecnico-haber-jubilatorio.md, secciones 3, 4 y 6.
"""

from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import date
from decimal import Decimal
from fractions import Fraction
from typing import Literal

from motor import criterios, formato, ley_27675
from motor.actualizacion import (
    DetallePromedio,
    FuenteDeActualizacion,
    MesDelPromedio,
    SinCoeficientesCargados,
    aviso_de_moneda_anterior,
    con_norma_del_tope,
    insumos_del_promedio,
    norma_servicios_simultaneos,
    norma_tope_al_cese,
    promedio_autonomo,
    promedio_dependencia,
    rentas_por_periodo,
    texto_excedente,
    texto_sin_sac,
    texto_tope_al_cese,
)
from motor.analisis_haber import (
    Alternativa,
    CriterioJudicial,
    alternativa_calculada,
    alternativa_puam,
    aviso_cumple_el_general,
    con_equivalencia_diferencial,
    neto_estimado,
    sin_tope_a_la_suma,
    sin_tope_al_cese,
    sin_tope_de_anios,
    sin_tope_de_la_pc,
    sin_tope_maximo,
    tasa_sustitucion,
)
from motor.clases_especiales import completar
from motor.equivalencia_diferencial import (
    LECTURAS,
    AniosEquivalentes,
    anios_equivalentes,
    paso_anios,
)
from motor.garantias import MOTIVO_VIA, ViaAcceso, garantias_del_alta, meses_aportes_efectivos
from motor.insumos import Insumo, cita_pbu, del_mes
from motor.reciprocidad import (
    NORMA_363,
    REQUISITO_CAJA,
    con_la_caja,
    repartir_entre_cajas,
    solo_de_anses,
)
from motor.regimenes_diferenciales import (
    DiferencialAplicado,
    con_regimen_general,
    tiene_diferenciales,
)
from motor.regimenes_especiales import aplicar_regimen_especial, requisitos_regimen_especial
from motor.servicios import (
    DIAS_POR_ANIO,
    FECHA_CORTE_PC,
    FUENTE_CORTE_PC,
    FUENTE_URL_CORTE_PC,
    NOMBRE_CLASE,
    NORMA_CORTE_PC,
    Computo,
    TiempoDelTramo,
    acreditar_servicios,
    anios_por_dias,
    computar,
    edad_cumplida,
    servicios_en_los_ultimos_anios,
    texto_meses,
)
from motor.tipos import (
    ErrorDeSolicitud,
    Hijos,
    Paso,
    Requisito,
    ResultadoHaberInicial,
    SolicitudHaberInicial,
    TipoServicio,
)
from motor.topes import FUENTE_BO, aplicar_topes
from motor.topes_del_haber import SIN_PC, Limitacion, NoRige, Tope, TopesDelHaber
from motor.varias_actividades import aplicar_diferenciales
from motor.zona_austral import AVISO_ZONA_AUSTRAL, bonificacion_zona_austral
from tablas import MontosMensuales
from tablas.garantias import BonoMes, SmvmMes
from tablas.montos_historicos import MontosHistoricos
from tablas.remuneraciones import periodo_de_cese

TASA_POR_ANIO = Decimal("0.015")
TOPE_ANIOS = 35
"""Años de la PC (Ley 24.241 art. 24); la PAP no tiene tope de años (Decreto 679/95 art. 30)."""
TOPE_PC_EN_HABERES_MINIMOS_POR_ANIO = Decimal("0.208")
"""Haber máximo de la PC por año de servicios con aportes (Res. SSS 3/2021, ap. 8)."""
PROPORCION_PBU_EDAD_AVANZADA = Decimal("0.70")
PASO_RENTAS = "Promedio de rentas de referencia (autónomos)"
NORMA_RENTAS = "Ley 24.241 art. 24 inc. b) · Res. SSS 3/2021 ap. 6"

EDAD_JUBILACION = {"mujer": 60, "varon": 65}
EDAD_AVANZADA = 70
ANIOS_SERVICIO = 30
ANIOS_SERVICIO_EDAD_AVANZADA = 10
ANIOS_RECIENTES_EDAD_AVANZADA = 5
VENTANA_EDAD_AVANZADA = 8
ANIOS_AFILIACION_AUTONOMO = 5

AVISO_SIMULACION = (
    "Modo simulación: el promedio de remuneraciones fue informado por el usuario "
    "y no se recalculó desde la historia laboral."
)
AVISO_SIMULACION_DOS = (
    "Modo simulación: los promedios en dependencia y como autónomo fueron informados por el "
    "usuario y no se recalcularon desde la historia laboral."
)
AVISO_SIMULACION_SIMULTANEA = (
    "Hay meses en dependencia y como autónomo a la vez. Los promedios informados tienen que traer "
    "ya descontado lo que la suma de esos meses pasa de la base imponible máxima (Res. SSS 3/2021 "
    "ap. 7): con dos promedios no se puede controlar mes por mes."
)
AVISO_TOPE_ANIOS = (
    "Hay más de 35 años con aportes antes del 01/07/1994: la PC computa los 35 más favorables, "
    "descartando primero los de menor promedio (Ley 24.241 art. 24 · Decreto 679/95 art. 24 "
    "ap. 5 d). La PAP computa todos los años desde esa fecha, sin tope (Decreto 679/95 art. 30)."
)
AVISO_CLASE_SIN_IMPORTE: dict[TipoServicio, str] = {
    "autonomo": (
        "Los servicios como autónomo no entran en el haber: son menos de siete meses y no hay "
        "ninguna renta de referencia cargada. Cargala para sumarlos."
    ),
    "dependencia": (
        "Los servicios en relación de dependencia no entran en el haber: son menos de siete meses "
        "y no hay ninguna remuneración cargada. Cargala para sumarlos."
    ),
}
"""Unos meses sueltos de una clase, sin importe (Ley 24.241 art. 24 y Decreto 679/95 ap. 5)."""
AVISO_DIFERENCIALES_COMUNES = (
    "Los servicios diferenciales cuentan como cualquier otro servicio con aportes. La edad y los "
    "años de su régimen son para la jubilación ordinaria del régimen general, no para esta."
)
AVISO_REQUISITOS = "No se cumplen todos los requisitos: el haber se informa solo como referencia."


@dataclass(frozen=True)
class _Promedios:
    por_tipo: dict[TipoServicio, Decimal]
    pasos: tuple[Paso, ...]
    advertencias: tuple[str, ...]
    detalle: DetallePromedio | None = None
    """El promedio de dependencia mes por mes, cuando sale de remuneraciones (T-85)."""
    sin_tope_al_cese: dict[TipoServicio, Decimal] | None = None
    """Los mismos sin el tope a la remuneración ya actualizada, si rigió (T-151)."""
    por_separado: dict[TipoServicio, Decimal] | None = None
    """Los mismos con cada empleo y cada renta por separado, sin el tope a la suma (T-154)."""

    @property
    def general(self) -> Decimal:
        """Promedio que se informa: el de dependencia si existe, si no el de autónomos."""
        return self.por_tipo.get("dependencia", self.por_tipo.get("autonomo", Decimal(0)))


def _afiliacion_autonomo(s: SolicitudHaberInicial) -> list[Requisito]:
    """Edad avanzada de autónomos: 5 años de antigüedad en la afiliación (art. 34 bis ap. 2 c).

    La afiliación se acredita ante ARCA, "en las condiciones que establezcan las normas
    reglamentarias"; la API la cuenta desde el primer servicio como autónomo cargado (criterio).
    """
    inicios = [sv.desde for sv in s.servicios if sv.tipo == "autonomo" and sv.con_aportes]
    if not inicios:
        return []
    criterios.aplicar(criterios.AFILIACION_AUTONOMO)
    desde = min(inicios)
    antiguedad = edad_cumplida(desde, s.fecha_cese) if desde <= s.fecha_cese else 0
    return [
        Requisito(
            "Afiliación como autónomo",
            antiguedad >= ANIOS_AFILIACION_AUTONOMO,
            f"{antiguedad} años desde el primer servicio como autónomo ({formato.fecha(desde)}); "
            f"se exigen {ANIOS_AFILIACION_AUTONOMO} (art. 34 bis ap. 2 c). La afiliación se "
            "acredita "
            "ante ARCA.",
        )
    ]


def _requisitos(s: SolicitudHaberInicial, computo: Computo) -> list[Requisito]:
    if s.prestacion == ley_27675.PRESTACION:
        return ley_27675.requisitos(s, computo)
    edad = edad_cumplida(s.afiliado.fecha_nacimiento, s.fecha_cese)
    genero = "varón" if s.afiliado.sexo == "varon" else "mujer"
    anios = computo.anios_con_aportes

    if s.prestacion == "edad_avanzada":
        recientes = servicios_en_los_ultimos_anios(s.servicios, s.fecha_cese, VENTANA_EDAD_AVANZADA)
        return [
            Requisito(
                "Edad",
                edad >= EDAD_AVANZADA,
                f"{edad} años al cese; se exigen {EDAD_AVANZADA} (edad avanzada).",
            ),
            Requisito(
                "Servicios con aportes",
                anios >= ANIOS_SERVICIO_EDAD_AVANZADA,
                f"{anios} años; se exigen {ANIOS_SERVICIO_EDAD_AVANZADA}.",
            ),
            Requisito(
                "Aportes recientes",
                recientes >= ANIOS_RECIENTES_EDAD_AVANZADA,
                f"{recientes} años con aportes en los {VENTANA_EDAD_AVANZADA} años previos al "
                f"cese; se exigen {ANIOS_RECIENTES_EDAD_AVANZADA}.",
            ),
            *_afiliacion_autonomo(s),
        ]

    edad_exigida = EDAD_JUBILACION[s.afiliado.sexo]
    acreditados = acreditar_servicios(anios, ANIOS_SERVICIO, s.afiliado, edad, edad_exigida)
    return [
        Requisito(
            "Edad",
            edad >= edad_exigida,
            f"{edad} años al cese; se exigen {edad_exigida} ({genero}).",
        ),
        Requisito(
            "Servicios con aportes",
            acreditados.faltan == 0,
            f"{acreditados.detalle}; se exigen {ANIOS_SERVICIO}.",
        ),
    ]


def _promedio_informado(tipo: TipoServicio, valor: Decimal) -> Paso:
    nombre, norma = {
        "dependencia": (
            "Promedio de remuneraciones actualizado",
            "Ley 24.241 art. 24 inc. a)",
        ),
        "autonomo": (PASO_RENTAS, NORMA_RENTAS),
    }[tipo]
    return Paso(
        paso=nombre,
        valor=str(formato.redondear(valor)),
        unidad="pesos",
        formula="Informado por el usuario (modo simulación)",
        norma=norma,
        fuente="Dato de entrada",
    )


def _dos_promedios_informados(
    s: SolicitudHaberInicial, computo: Computo, tipos: set[TipoServicio]
) -> _Promedios:
    """Modo simulación con un promedio de cada clase de servicios (T-218).

    Una clase que no entra ni en la PC ni en la PAP (por ejemplo, solo meses de moratoria de la Ley
    27.705) no usa su promedio, y el resultado lo avisa.
    """
    informados: dict[TipoServicio, Decimal] = {
        "dependencia": s.promedio_actualizado,
        "autonomo": s.promedio_autonomo,
    }
    por_tipo = {t: v for t, v in informados.items() if t in (tipos or {"dependencia"})}
    advertencias = [AVISO_SIMULACION_DOS]
    if computo.pc.simultaneo or computo.pap.simultaneo:
        advertencias.append(AVISO_SIMULACION_SIMULTANEA)
    advertencias += [
        f"El promedio {NOMBRE_CLASE[t]} no se usó: esos servicios no entran en la PC ni en la PAP."
        for t in informados
        if t not in por_tipo
    ]
    pasos = tuple(_promedio_informado(t, v) for t, v in por_tipo.items())
    return _Promedios(por_tipo, pasos, tuple(advertencias))


def _promedios(
    s: SolicitudHaberInicial, computo: Computo, fuente: FuenteDeActualizacion
) -> _Promedios:
    tipos = {*computo.pc.clases, *computo.pap.clases}
    if s.promedio_actualizado is not None:
        if s.promedio_autonomo is not None:
            return _dos_promedios_informados(s, computo, tipos)
        paso = _promedio_informado("dependencia", s.promedio_actualizado)
        por_tipo = {t: s.promedio_actualizado for t in tipos or {"dependencia"}}
        return _Promedios(por_tipo, (paso,), (AVISO_SIMULACION,))

    if not computo.total:
        raise ErrorDeSolicitud("No hay servicios con aportes para calcular el haber.", "servicios")
    advertencias = []
    for tipo in sorted(tipos):
        if _sin_importe_y_sin_peso(tipo, s, computo):
            tipos.remove(tipo)
            advertencias.append(AVISO_CLASE_SIN_IMPORTE[tipo])
    por_tipo: dict[TipoServicio, Decimal] = {}
    pasos = []
    detalle = None
    rentas = rentas_por_periodo(s.remuneraciones) if "autonomo" in tipos else {}
    if "dependencia" in tipos:
        dep = promedio_dependencia(
            s.remuneraciones, s.fecha_cese, fuente, s.criterio_actualizacion, s.modo_promedio
        )
        detalle = dep.detalle.con_rentas(rentas)
        por_tipo["dependencia"] = detalle.promedio
        topeados = (
            "1 mes topeado" if dep.meses_con_tope == 1 else f"{dep.meses_con_tope} meses topeados"
        )
        formula = (
            f"Promedio de {dep.meses} remuneraciones de {dep.desde} a {dep.hasta}, con tope "
            f"mensual ({topeados} por la base imponible máxima) y actualizadas al cese"
            f"{texto_sin_sac(dep.meses_con_sac)}"
            f"{detalle.conversion.texto}"
            f"{texto_tope_al_cese(dep.meses_con_tope_al_cese, detalle.tope_al_cese)}"
            f"{texto_excedente(detalle.meses_con_excedente, detalle.tope_al_cese)}"
        )
        if describir := getattr(fuente, "descripcion_coeficientes", None):
            formula += f"; {describir(s.fecha_cese, s.criterio_actualizacion)}"
        norma_indice = getattr(fuente, "norma_indice", None)
        indice = norma_indice(s.fecha_cese) if norma_indice else "Res. SSS 3/2021"
        norma = f"Ley 24.241 art. 24 inc. a) y art. 9 · {indice}"
        if s.criterio_actualizacion == "judicial_isbic" and "ISBIC" not in indice:
            norma += " · ISBIC hasta 02/2009 (CSJN, Elliff y Blanco)"
        norma = con_norma_del_tope(
            norma, s.fecha_cese, bool(dep.meses_con_tope_al_cese), bool(detalle.meses_con_excedente)
        )
        norma += detalle.conversion.norma
        cita = getattr(fuente, "cita_indice", None)
        texto_fuente, fuente_url = (
            cita(s.fecha_cese)
            if cita
            else (
                getattr(fuente, "fuente", "Coeficientes de la Subsecretaría de Seguridad Social"),
                getattr(fuente, "fuente_url", None),
            )
        )
        pasos.append(
            Paso(
                paso="Promedio de remuneraciones actualizado",
                valor=str(formato.redondear(detalle.promedio)),
                unidad="pesos",
                formula=formula,
                norma=norma,
                fuente=texto_fuente,
                fuente_url=fuente_url,
                insumos=insumos_del_promedio(
                    fuente,
                    s.fecha_cese,
                    s.criterio_actualizacion,
                    [m.periodo for m in detalle.computados],
                    [m.periodo for m in detalle.computados if m.topeada],
                    con_base_del_cese=bool(
                        detalle.meses_con_tope_al_cese or detalle.meses_con_excedente
                    ),
                )
                + detalle.conversion.insumos,
            )
        )
    if "autonomo" in tipos:
        aut = promedio_autonomo(rentas, _rentas(detalle, lambda m: m.renta_computada))
        por_tipo["autonomo"] = aut.valor
        con_excedente = detalle.meses_con_excedente if detalle else 0
        pasos.append(
            Paso(
                paso=PASO_RENTAS,
                valor=str(formato.redondear(aut.valor)),
                unidad="pesos",
                formula=(
                    f"Promedio de {aut.meses} meses de {aut.desde} a {aut.hasta}, "
                    "con las categorías a valores del cese"
                    + (
                        "; sin su parte del excedente en los meses simultáneos"
                        * bool(con_excedente)
                    )
                ),
                norma=NORMA_RENTAS
                + (f" · {norma_servicios_simultaneos(s.fecha_cese)}" if con_excedente else ""),
                fuente="Dato de entrada",
            )
        )
    return _Promedios(
        por_tipo,
        tuple(pasos),
        tuple(advertencias),
        detalle,
        *_promedios_alternativos(detalle, rentas),
    )


def _sin_importe_y_sin_peso(tipo: TipoServicio, s: SolicitudHaberInicial, computo: Computo) -> bool:
    """Una clase sin ningún importe cargado que, sola, no llega a una fracción computable.

    Para unos meses sueltos como autónomo no hace falta cargar las rentas: no entran en el haber, y
    el resultado lo avisa. Con más tiempo, el importe es obligatorio.
    """
    if any(r.tipo == tipo for r in s.remuneraciones):
        return False
    return not any(anios_por_dias(t.por_clase.get(tipo, 0)) for t in (computo.pc, computo.pap))


def _rentas(
    detalle: DetallePromedio | None, de_cada_mes: Callable[[MesDelPromedio], Decimal]
) -> dict[str, Decimal]:
    """La renta de autónomo de los meses del promedio, según cómo se reparta el tope."""
    meses = detalle.computados if detalle else ()
    return {m.periodo: de_cada_mes(m) for m in meses if m.renta_autonoma is not None}


def _promedios_alternativos(
    detalle: DetallePromedio | None, rentas: dict[str, Decimal]
) -> tuple[dict[TipoServicio, Decimal] | None, dict[TipoServicio, Decimal] | None]:
    """Los promedios de los dos reclamos sobre los topes del promedio, si alguno rigió."""
    if detalle is None:
        return None, None
    sin_tope = por_separado = None
    if detalle.meses_con_tope_al_cese:
        sin_tope = {"dependencia": detalle.promedio_sin_tope_al_cese}
    if detalle.meses_con_tope_a_la_suma:
        por_separado = {"dependencia": detalle.promedio_por_separado}
    if rentas:
        if sin_tope is not None:
            sin_tope["autonomo"] = promedio_autonomo(
                rentas, _rentas(detalle, lambda m: m.sin_tope_al_cese[1])
            ).valor
        if por_separado is not None:
            por_separado["autonomo"] = promedio_autonomo(rentas).valor
    return sin_tope, por_separado


def _aplicar_tope_de_anios(
    computo: Computo, promedios: dict[TipoServicio, Decimal]
) -> tuple[TiempoDelTramo, bool]:
    """Limita el tiempo de la PC a sus 35 años más favorables, y dice si hubo que recortarlos.

    La PC llega hasta 35 años (Ley 24.241 art. 24) y, si hay más, se eliminan los meses menos
    favorables para el cálculo (Decreto 679/95, reglamentación del art. 24, ap. 5 d). La PAP computa
    el total de meses con aportes desde julio de 1994, "sin limitación en cuanto al tiempo" (Decreto
    679/95, considerandos y reglamentación del art. 30).
    """
    pc = computo.pc.hasta(TOPE_ANIOS * DIAS_POR_ANIO, promedios)
    return pc, computo.pc.anios > TOPE_ANIOS


def _componente(
    tiempo: TiempoDelTramo,
    promedios: dict[TipoServicio, Decimal],
    declarados: int | None = None,
) -> tuple[Decimal, str]:
    """1,5 % por cada año del tramo sobre el promedio de cada clase, según su tiempo.

    Con una sola clase, los años por su promedio. Con las dos, la fórmula del anexo III de la Res.
    SSS 3/2021 (anexo I del Decreto 679/95): 0,015 × N × [(n + p) × W + (m + p) × R] / (n + m + p).
    La PAP va "en igual forma y metodología" (Ley 24.241 art. 30).

    Con `declarados`, la cuenta usa esos años en lugar de los del tramo: es la de otra liquidación
    que se compara con esta (motor/conciliacion.py).
    """
    anios, clases = tiempo.anios if declarados is None else declarados, tiempo.clases
    if anios and not clases:
        # El tramo no tiene tiempo en el caso, pero la otra liquidación le computa años.
        clases = tuple(t for t in NOMBRE_CLASE if t in promedios)[:1]
    tasa = formato.decimal_coma(TASA_POR_ANIO)
    if not anios:
        return formato.redondear(Decimal(0)), "Sin años computables en este tramo"
    if len(clases) == 1:
        promedio = promedios[clases[0]]
        valor = formato.redondear(TASA_POR_ANIO * anios * promedio)
        return valor, f"{tasa} × {anios} años × {formato.pesos(promedio)}"
    ponderada = sum(Fraction(promedios[t]) * Fraction(tiempo.por_clase[t]) for t in clases)
    exacto = Fraction(TASA_POR_ANIO) * anios * ponderada / Fraction(tiempo.total)
    terminos = " + ".join(
        f"{texto_meses(tiempo.por_clase[t])} {NOMBRE_CLASE[t]} × {formato.pesos(promedios[t])}"
        for t in clases
    )
    return (
        formato.redondear(Decimal(exacto.numerator) / Decimal(exacto.denominator)),
        f"{tasa} × {anios} años × ({terminos}) / {texto_meses(tiempo.total)}",
    )


def _norma_del_tramo(tiempo: TiempoDelTramo, articulo: str, fecha_cese: date) -> str:
    """La norma de la PC o la PAP, con la de los servicios en las dos clases si las hay."""
    if len(tiempo.clases) < 2:
        return f"Ley 24.241 {articulo}"
    return f"Ley 24.241 {articulo} · {norma_servicios_simultaneos(fecha_cese)}"


def _norma_pc(tiempo: TiempoDelTramo, fecha_cese: date) -> str:
    """El inciso del art. 24 según la clase: a) dependencia, b) autónomo y c) las dos."""
    inciso = "c" if len(tiempo.clases) > 1 else "b" if tiempo.clases == ("autonomo",) else "a"
    return _norma_del_tramo(tiempo, f"art. 24 inc. {inciso})", fecha_cese)


@dataclass(frozen=True)
class _PrestacionCompensatoria:
    valor: Decimal
    sin_tope: Decimal
    """Sin el tope del art. 26."""
    formula: str
    norma: str

    def insumos(self, montos: MontosMensuales | MontosHistoricos) -> tuple[Insumo, ...]:
        """El haber mínimo, si rigió el tope del art. 26."""
        return del_mes(montos, "haber_minimo") if self.valor != self.sin_tope else ()


def _prestacion_compensatoria(
    tiempo: TiempoDelTramo,
    promedios: dict[TipoServicio, Decimal],
    haber_minimo: Decimal,
    fecha_cese: date,
    declarados: int | None = None,
) -> _PrestacionCompensatoria:
    """La PC del tiempo ya recortado a 35 años, con el tope del art. 26."""
    anios = tiempo.anios if declarados is None else declarados
    valor, formula = _componente(tiempo, promedios, declarados)
    norma = _norma_pc(tiempo, fecha_cese)
    tope = _tope_pc(haber_minimo, anios)
    if valor <= tope:
        return _PrestacionCompensatoria(valor, valor, formula, norma)
    return _PrestacionCompensatoria(
        tope,
        valor,
        f"mín({formula}; 0,208 × {formato.pesos(haber_minimo)} × {anios} años)",
        f"{norma} · Ley 24.241 art. 26 · Res. SSS 3/2021 ap. 8",
    )


def _con_generales(
    s: SolicitudHaberInicial, computo: Computo, propios: tuple[Requisito, ...] | list[Requisito]
) -> list[Requisito]:
    """Con simultaneidad universitaria, el adicional va con la jubilación ordinaria del régimen
    general (Res. SSS 33/2009 anexo art. 1 inc. b): primero sus requisitos (art. 19), después los
    propios. Con la Ley 27.675, los de la ley y los del régimen salvo la edad (T-179)."""
    datos = s.regimen_especial
    if s.prestacion == ley_27675.PRESTACION:
        return ley_27675.con_regimen_especial(s, computo, propios)
    if datos is not None and datos.simultaneidad is not None:
        return [*_requisitos(s, computo), *propios]
    return list(propios)


def _requisitos_diferenciales(
    s: SolicitudHaberInicial, computo: Computo
) -> tuple[list[Requisito], DiferencialAplicado]:
    """Los del régimen diferencial o, si no se cumplen, los del régimen general (art. 19)."""
    aplicado = aplicar_diferenciales(s)
    requisitos, aplicado = con_regimen_general(aplicado, _requisitos(s, computo))
    return list(requisitos), aplicado


def con_limites_diferenciales(s: SolicitudHaberInicial) -> bool:
    """Los límites de edad y de años de un régimen diferencial son de la jubilación ordinaria del
    régimen general. En las demás prestaciones sus servicios cuentan como cualquier otro: la edad
    avanzada (Ley 24.241 art. 34 bis) y los regímenes especiales (Ley 24.018 art. 9, Ley 22.929
    art. 4) los admiten «en uno o más regímenes» de la reciprocidad. El docente los prorratea por su
    cuenta (motor/prorrateo_docente.py)."""
    return (
        s.prestacion == "jubilacion_ordinaria"
        and s.regimen == "general"
        and tiene_diferenciales(s.servicios)
    )


def requisitos_del_general(
    s: SolicitudHaberInicial, computo: Computo
) -> tuple[list[Requisito], DiferencialAplicado | None]:
    """Los de una prestación del régimen general y, si corresponde, los límites diferenciales."""
    if con_limites_diferenciales(s):
        return _requisitos_diferenciales(s, computo)
    return _requisitos(s, computo), None


def reune_los_de_anses(s: SolicitudHaberInicial) -> bool:
    """Si se cumplen los requisitos del régimen general. Es una prueba: no deja sus criterios."""
    with criterios.registrar(aislado=True):
        return all(r.cumple for r in requisitos_del_general(s, computar(s.servicios))[0])


def _requisitos_sin_moratoria(
    s: SolicitudHaberInicial, haber_general: Decimal, con_hijos: bool = True
) -> tuple[Requisito, ...]:
    """Los requisitos de la prestación sin los meses de moratoria (incluida la Ley 27.705) y, con
    `con_hijos` en falso, también sin los años por hijos."""
    servicios = tuple(sv for sv in s.servicios if not sv.moratoria)
    sin_moratoria = replace(s, servicios=servicios)
    if not con_hijos:
        sin_moratoria = replace(sin_moratoria, afiliado=replace(s.afiliado, hijos=Hijos()))
    computo = computar(servicios)
    if s.regimen != "general":
        propios = requisitos_regimen_especial(sin_moratoria, computo).requisitos
        return tuple(_con_generales(sin_moratoria, computo, propios))
    return tuple(requisitos_del_general(sin_moratoria, computo)[0])


def _via_acceso(
    s: SolicitudHaberInicial, requisitos: list[Requisito], haber_general: Decimal
) -> ViaAcceso:
    """Vía de acceso al beneficio, que decide el suplemento del art. 125 bis.

    Res. SSS 25-E/2017 art. 2: tiene derecho quien cumple los requisitos de edad y servicios de su
    prestación sin moratoria, aunque exija menos de 30 años; el anexo (punto 1) admite la
    compensación por exceso de edad del art. 19. Criterio propio: los años por hijos (Decreto
    475/2021) no son moratoria, pero tampoco aportes efectivos (la Res. SSS 17/2021 los trata como
    un cómputo ficto). Orden: `aportes` (sin moratoria ni años por hijos), `computo_por_hijos` (sin
    moratoria, solo con los años por hijos), `moratoria` y `sin_requisitos`.
    """
    if not all(r.cumple for r in requisitos):
        return "sin_requisitos"
    if not any(sv.moratoria for sv in s.servicios) and s.afiliado.hijos == Hijos():
        return "aportes"
    for con_hijos, via in ((False, "aportes"), (True, "computo_por_hijos")):
        try:
            sin_moratoria = _requisitos_sin_moratoria(s, haber_general, con_hijos)
        except ErrorDeSolicitud:
            return "moratoria"
        if all(r.cumple for r in sin_moratoria):
            return via
    return "moratoria"


def _tope_pc(haber_minimo: Decimal, anios: int) -> Decimal:
    """Tope de la PC del art. 26: 0,208 haberes mínimos por año (Res. SSS 3/2021 ap. 8)."""
    return formato.redondear(TOPE_PC_EN_HABERES_MINIMOS_POR_ANIO * haber_minimo * anios)


def _topes_del_haber(
    s: SolicitudHaberInicial,
    promedios: _Promedios,
    computo: Computo,
    recortado: bool,
    compensatoria: _PrestacionCompensatoria,
    pbu: Decimal,
    pap: Decimal,
    montos: MontosMensuales | MontosHistoricos,
) -> TopesDelHaber:
    """El haber sin cada tope de la cuenta que rigió, dejando los demás (motor/topes_del_haber.py).

    Sin los 35 años, la PC sigue con el tope del art. 26 calculado con todos los años.
    """
    pc, anios = compensatoria.valor, computo.pc.anios

    def con_la_pc(pc_alternativa: Decimal) -> Decimal:
        return pbu + pc_alternativa + pap

    def con_los_promedios(otros: dict[TipoServicio, Decimal]) -> Decimal:
        por_tipo = promedios.por_tipo | otros
        tiempo_pc, _ = _aplicar_tope_de_anios(computo, por_tipo)
        otra_pc = _prestacion_compensatoria(
            tiempo_pc, por_tipo, montos.haber_minimo, s.fecha_cese
        ).valor
        return pbu + otra_pc + _componente(computo.pap, por_tipo)[0]

    if recortado:
        todos, _ = _componente(computo.pc, promedios.por_tipo)
        pc_todos = min(todos, _tope_pc(montos.haber_minimo, anios))
        de_anios = Limitacion("anios_pc", con_la_pc(pc_todos), pc_todos, pc)
    else:
        de_anios = NoRige(
            "anios_pc",
            f"La PC computa {anios} {'año' if anios == 1 else 'años'}: el tope es de {TOPE_ANIOS}."
            if anios
            else SIN_PC,
        )
    if compensatoria.sin_tope > pc:
        sin_26 = compensatoria.sin_tope
        del_26 = Limitacion("pc", con_la_pc(sin_26), sin_26, pc, periodo=s.periodo_alta)
    elif anios:
        tope_26 = _tope_pc(montos.haber_minimo, min(anios, TOPE_ANIOS))
        del_26 = NoRige(
            "pc",
            f"La PC ({formato.pesos(pc)}) no supera 0,208 haberes mínimos por año "
            f"({formato.pesos(tope_26)}).",
        )
    else:
        del_26 = NoRige("pc", SIN_PC)

    detalle = promedios.detalle
    if promedios.sin_tope_al_cese is not None:
        al_cese = Limitacion(
            "remuneracion_actualizada",
            con_los_promedios(promedios.sin_tope_al_cese),
            periodo=periodo_de_cese(s.fecha_cese),
            meses=detalle.meses_con_tope_al_cese,
        )
    else:
        al_cese = NoRige("remuneracion_actualizada", _por_que_no_rigio(detalle, s, "al_cese"))
    if promedios.por_separado is not None and detalle.tope_al_cese is not None:
        a_la_suma = Limitacion(
            "servicios_simultaneos",
            con_los_promedios(promedios.por_separado),
            meses=detalle.meses_con_tope_a_la_suma,
        )
    else:
        a_la_suma = NoRige("servicios_simultaneos", _por_que_no_rigio(detalle, s, "a_la_suma"))
    return TopesDelHaber(
        con_la_pc(pc), montos, s.periodo_alta, (de_anios, del_26, al_cese, a_la_suma)
    )


def _por_que_no_rigio(
    detalle: DetallePromedio | None,
    s: SolicitudHaberInicial,
    tope: Literal["al_cese", "a_la_suma"],
) -> str:
    """Por qué un tope del promedio no limitó ningún mes."""
    if s.promedio_actualizado is not None:
        return "El promedio se informó ya calculado: no se sabe si algún mes quedó limitado."
    if detalle is None or detalle.tope_al_cese is None:
        return "El promedio sale solo de rentas de autónomo, que no llevan este tope."
    if tope == "a_la_suma":
        return "En ningún mes la suma de los trabajos superó la base imponible máxima."
    return (
        "Ninguna remuneración actualizada supera la base imponible máxima del cese "
        f"({formato.pesos(detalle.tope_al_cese)})."
    )


def _criterios_judiciales(
    s: SolicitudHaberInicial, topes: TopesDelHaber, promedios: _Promedios, computo: Computo
) -> tuple[CriterioJudicial, ...]:
    """El haber sin cada tope que rigió (motor/analisis_haber.py), si eso lo cambia.

    Cada criterio quita un solo tope y deja los demás.
    """
    reclamos = []
    haber = topes.haber()

    def sin(tope: Tope) -> tuple[Limitacion | None, Decimal]:
        limitacion = topes.limitacion(tope)
        return limitacion, haber if limitacion is None else topes.haber(limitacion.haber_general)

    de_anios, alternativo = sin("anios_pc")
    if alternativo != haber:
        reclamos.append(
            sin_tope_de_anios(computo.pc.anios, de_anios.limite, de_anios.base, alternativo, haber)
        )
    del_26, alternativo = sin("pc")
    if alternativo != haber:
        reclamos.append(sin_tope_de_la_pc(del_26.limite, del_26.base, alternativo, haber))
    if topes.haber_general > topes.montos.haber_maximo:
        reclamos.append(sin_tope_maximo(topes.haber_general, topes.montos.haber_maximo))
    al_cese, alternativo = sin("remuneracion_actualizada")
    if alternativo > haber:
        reclamos.append(
            sin_tope_al_cese(
                alternativo,
                haber,
                al_cese.meses,
                promedios.detalle.tope_al_cese,
                norma_tope_al_cese(s.fecha_cese),
            )
        )
    a_la_suma, alternativo = sin("servicios_simultaneos")
    if alternativo > haber:
        reclamos.append(
            sin_tope_a_la_suma(alternativo, haber, a_la_suma.meses, _norma_de_la_suma(s))
        )
    return tuple(reclamos)


def _norma_de_la_suma(s: SolicitudHaberInicial) -> str:
    return f"Ley 24.241 arts. 9, 24 y 25 · {norma_servicios_simultaneos(s.fecha_cese)}"


def _reclamos_por_equivalencia(
    diferencial: DiferencialAplicado | None,
    promedios: dict[TipoServicio, Decimal],
    pbu: Decimal,
    pc: Decimal,
    pap: Decimal,
    anios: int,
    haber: Decimal,
    montos: MontosMensuales | MontosHistoricos,
    fecha_cese: date,
) -> tuple[CriterioJudicial, ...]:
    """El haber con los años diferenciales equivalentes en la PC y la PAP, en cada lectura.

    Solo con tareas penosas, que es de lo que tratan los fallos (motor/equivalencia_diferencial.py).
    Valen los mismos topes que en el cálculo: 35 años y art. 26 en la PC, mínimo y máximo en el
    haber. Si con eso no cambia, la lectura no viene.
    """
    if diferencial is None or diferencial.equivalencia is None:
        return ()
    reclamos = []
    for lectura in LECTURAS:
        equivalentes = anios_equivalentes(*diferencial.equivalencia, lectura)
        if equivalentes is None:
            continue
        reclamo = _reclamo_por_equivalencia(
            equivalentes, promedios, pbu, pc, pap, anios, haber, montos, fecha_cese
        )
        if reclamo is not None:
            reclamos.append(reclamo)
    return tuple(reclamos)


def _reclamo_por_equivalencia(
    equivalentes: AniosEquivalentes,
    promedios: dict[TipoServicio, Decimal],
    pbu: Decimal,
    pc: Decimal,
    pap: Decimal,
    anios: int,
    haber: Decimal,
    montos: MontosMensuales | MontosHistoricos,
    fecha_cese: date,
) -> CriterioJudicial | None:
    # Una clase de servicio sin promedio (unos meses sueltos sin importe) acá tampoco suma.
    computo = Computo(equivalentes.pc, equivalentes.pap, 0).solo_con(promedios)
    tiempo_pc, _ = _aplicar_tope_de_anios(computo, promedios)
    total_pc, total_pap = tiempo_pc.anios, computo.pap.anios
    compensatoria = _prestacion_compensatoria(tiempo_pc, promedios, montos.haber_minimo, fecha_cese)
    pap_equivalente, formula_pap = _componente(computo.pap, promedios)
    topes = aplicar_topes(
        pbu + compensatoria.valor + pap_equivalente, montos, "Haber con los años equivalentes"
    )
    if topes.haber == haber:
        return None
    pasos = (
        paso_anios(equivalentes, total_pc, total_pap),
        Paso(
            "PC con los años equivalentes",
            str(compensatoria.valor),
            "pesos",
            compensatoria.formula,
            compensatoria.norma,
            insumos=compensatoria.insumos(montos),
        ),
        Paso(
            "PAP con los años equivalentes",
            str(pap_equivalente),
            "pesos",
            formula_pap,
            _norma_del_tramo(computo.pap, "art. 30", fecha_cese),
        ),
        topes.paso,
    )
    return con_equivalencia_diferencial(
        equivalentes,
        pasos,
        anios,
        total_pc + total_pap,
        pc + pap,
        compensatoria.valor + pap_equivalente,
        topes.haber,
        haber,
    )


def _alternativas(
    s: SolicitudHaberInicial,
    requisitos: list[Requisito],
    montos: MontosMensuales | MontosHistoricos,
    calcular,
) -> tuple[Alternativa, ...]:
    """Otras vías con los mismos datos (motor/analisis_haber.py).

    Sin los requisitos de la prestación pedida: la edad avanzada (si se pidió la ordinaria en el
    régimen general) y la PUAM. Con la edad avanzada pedida, también la jubilación ordinaria, que no
    reduce la PBU; con servicios diferenciales, con los límites de su régimen. Sin los de la Ley
    27.675, la ordinaria, la edad avanzada y la PUAM; al revés no se sugiere, porque la API no sabe
    si hay un diagnóstico.

    Sin los de un régimen especial, primero la ordinaria del régimen general, con los mismos
    servicios como comunes (T-163). Ejemplo: 36 años con aportes y solo 5 docentes no alcanzan para
    la Ley 24.016, pero sí para la Ley 24.241. La edad avanzada va solo si esa tampoco se cumple.
    """
    cumple = all(r.cumple for r in requisitos)
    if s.regimen != "general":
        if cumple:
            return ()
        propia = ()
        if s.prestacion == ley_27675.PRESTACION:
            # Con la Ley 27.675 y un régimen especial, primero el mismo régimen por su vía (T-179).
            try:
                resultado = calcular(
                    replace(s, prestacion="jubilacion_ordinaria", fecha_diagnostico=None)
                )
            except ErrorDeSolicitud:
                resultado = None
            if resultado is not None:
                propia = (alternativa_calculada("jubilacion_ordinaria", resultado),)
                if propia[0].disponible:
                    return (*propia, alternativa_puam(s, montos.haber_minimo))
        return (*propia, *_alternativas_al_especial(s, montos, calcular))
    alternativas = []
    otras = {
        "edad_avanzada": ("jubilacion_ordinaria",),
        ley_27675.PRESTACION: ("jubilacion_ordinaria", "edad_avanzada"),
    }.get(s.prestacion, ("edad_avanzada",))
    if s.prestacion == "edad_avanzada" or not cumple:
        for otra in otras:
            try:
                resultado = calcular(replace(s, prestacion=otra, fecha_diagnostico=None))
            except ErrorDeSolicitud:
                continue
            alternativas.append(alternativa_calculada(otra, resultado))
    if not cumple:
        alternativas.append(alternativa_puam(s, montos.haber_minimo))
    return tuple(alternativas)


def _alternativas_al_especial(
    s: SolicitudHaberInicial, montos: MontosMensuales | MontosHistoricos, calcular
) -> tuple[Alternativa, ...]:
    alternativas = []
    for otra in ("jubilacion_ordinaria", "edad_avanzada"):
        try:
            resultado = calcular(
                replace(
                    s,
                    prestacion=otra,
                    regimen="general",
                    regimen_especial=None,
                    fecha_diagnostico=None,
                )
            )
        except ErrorDeSolicitud:
            # Los límites diferenciales pueden rechazar un dato que el régimen pedido no mira.
            continue
        alternativas.append(alternativa_calculada(otra, resultado, desde_especial=s))
        if alternativas[-1].disponible:
            break
    return (*alternativas, alternativa_puam(s, montos.haber_minimo))


def calcular_haber_inicial(
    s: SolicitudHaberInicial,
    montos: MontosMensuales | MontosHistoricos,
    fuente: FuenteDeActualizacion | None = None,
    version_datos: str | None = None,
    smvm: SmvmMes | None = None,
    bono: BonoMes | None = None,
    con_alternativas: bool = True,
    con_equivalencia: bool = True,
) -> ResultadoHaberInicial:
    """Calcula el haber inicial con la trazabilidad de cada paso.

    `montos` son los valores oficiales del período de alta. `fuente` provee coeficientes y
    bases imponibles históricas; sin ella solo funciona el modo simulación. `version_datos`
    es el último período de datos cargado (por defecto, el del alta). Con el `smvm` y el
    `bono` del mes de alta, el resultado suma el suplemento del art. 125 bis (desde enero 2018,
    según la vía de acceso) y el bono, cuyo H suma `otras_prestaciones`. Con `con_alternativas`
    en falso no evalúa las otras vías (así se calculan ellas mismas, sin recursión). Con
    `con_equivalencia` en falso no evalúa el reclamo por los años diferenciales equivalentes. Los
    cálculos que componen este (fechas de cese y comparativo) no muestran ninguna de las dos cosas,
    y sus criterios pendientes no tienen que figurar ahí.
    """
    if montos.periodo != s.periodo_alta:
        raise ErrorDeSolicitud(
            f"Los montos son de {montos.periodo} y el alta es en {s.periodo_alta}.", "periodo_alta"
        )
    if not s.servicios:
        raise ErrorDeSolicitud("La solicitud no tiene servicios.", "servicios")
    if s.otras_prestaciones is not None and s.otras_prestaciones < 0:
        raise ErrorDeSolicitud(
            "El importe de las otras prestaciones no puede ser negativo.", "otras_prestaciones"
        )
    if s.fecha_solicitud is not None and s.fecha_solicitud <= s.afiliado.fecha_nacimiento:
        raise ErrorDeSolicitud(
            "La fecha de la solicitud tiene que ser posterior a la de nacimiento.",
            "fecha_solicitud",
        )
    ley_27675.verificar(s)
    cargada = completar(s)
    s, reciprocidad = repartir_entre_cajas(cargada, reune_los_de_anses)
    prorrata = reciprocidad.prorrata if reciprocidad is not None else None

    computo = computar(s.servicios)
    if prorrata is not None:
        # Los años de todas las cajas cuentan para el requisito; en el haber, solo los de ANSES.
        acreditados = computo.anios_con_aportes
        computo = replace(computar(solo_de_anses(s.servicios)), anios_con_aportes=acreditados)
    generales, diferencial = (
        requisitos_del_general(s, computo) if s.regimen == "general" else ([], None)
    )
    promedios = _promedios(s, computo, fuente or SinCoeficientesCargados())
    # El tiempo del haber: sin una clase que no entra por no tener importes (ver `_promedios`).
    del_haber = computo.solo_con(promedios.por_tipo)
    tiempo_pc, recortado = _aplicar_tope_de_anios(del_haber, promedios.por_tipo)
    total_pc, total_pap = tiempo_pc.anios, del_haber.pap.anios

    compensatoria = _prestacion_compensatoria(
        tiempo_pc, promedios.por_tipo, montos.haber_minimo, s.fecha_cese
    )
    pc = compensatoria.valor
    pap, formula_pap = _componente(del_haber.pap, promedios.por_tipo)

    cita = cita_pbu(montos)
    if s.prestacion == "edad_avanzada":
        pbu = formato.redondear(PROPORCION_PBU_EDAD_AVANZADA * montos.pbu)
        paso_pbu = Paso(
            paso="Prestación Básica Universal (PBU) al 70 %",
            valor=str(pbu),
            unidad="pesos",
            formula=f"0,70 × {formato.pesos(montos.pbu)} (edad avanzada, {montos.periodo})",
            norma=f"Ley 24.241 arts. 20 y 34 bis · {cita}",
            fuente=FUENTE_BO,
            fuente_url=montos.fuente_url,
            insumos=del_mes(montos, "pbu"),
        )
    else:
        pbu = montos.pbu
        paso_pbu = Paso(
            paso="Prestación Básica Universal (PBU)",
            valor=str(pbu),
            unidad="pesos",
            formula=f"Valor fijo mensual vigente en {montos.periodo}",
            norma=f"Ley 24.241 art. 20 · {cita}",
            fuente=FUENTE_BO,
            fuente_url=montos.fuente_url,
            insumos=del_mes(montos, "pbu"),
        )
    if prorrata is not None:
        pbu = prorrata.de(montos.pbu)
        paso_pbu = Paso(
            paso="Prestación Básica Universal (PBU) en proporción",
            valor=str(pbu),
            unidad="pesos",
            formula=f"{formato.pesos(montos.pbu)} × {prorrata.cuenta}",
            norma=f"Ley 24.241 art. 20 · {cita} · {NORMA_363}",
            fuente=FUENTE_BO,
            fuente_url=montos.fuente_url,
            insumos=del_mes(montos, "pbu"),
        )

    haber_general = pbu + pc + pap
    if s.regimen == "general":
        especial = None
        # Con servicios diferenciales cambian los requisitos; el haber sigue las reglas generales.
        requisitos = generales
        sin_topes = haber_general
        norma_haber = (
            ley_27675.NORMA_HABER if s.prestacion == ley_27675.PRESTACION else "Ley 24.241 art. 17"
        )
        pasos_haber = (
            Paso("Haber sin topes", str(sin_topes), "pesos", "PBU + PC + PAP", norma_haber),
        )
    else:
        # Regímenes especiales (#88): suplemento sobre el haber general otorgado y, según el
        # régimen, deducción del art. 9 ap. 2 de la Ley 24.463 o límite del cargo.
        especial = aplicar_regimen_especial(s, computo, haber_general, montos)
        requisitos = _con_generales(s, computo, especial.requisitos)
        sin_topes = especial.haber_sin_topes
        pasos_haber = (
            Paso(
                "Haber del régimen general",
                str(haber_general),
                "pesos",
                "PBU + PC + PAP",
                "Ley 24.241 art. 17",
            ),
            *especial.pasos,
        )
    if especial is None:
        topes = (
            prorrata.topes(sin_topes, montos)
            if prorrata is not None
            else aplicar_topes(sin_topes, montos, "Haber inicial")
        )
        haber, tope, paso_final = topes.haber, topes.tope, (topes.paso,)
        if s.prestacion == "edad_avanzada" and tope == "minimo":
            criterios.aplicar(criterios.MINIMO_EN_EDAD_AVANZADA)
    else:
        haber, tope, paso_final = especial.haber, especial.tope, ()
    requisitos = con_la_caja(requisitos, reciprocidad)

    corte = formato.fecha(FECHA_CORTE_PC)
    norma_anios = f"Ley 24.241 arts. 24 y 30 · {NORMA_CORTE_PC}"
    if recortado:
        pc_antes = f"{total_pc} de los {del_haber.pc.anios} años antes del {corte}"
        formula_anios = f"{pc_antes} (PC, los más favorables)"
        norma_anios += " · Decreto 679/95 art. 24 ap. 5 d)"
    else:
        formula_anios = f"{total_pc} años antes del {corte} (PC, hasta {TOPE_ANIOS})"
    formula_anios += f" + {total_pap} años desde esa fecha (PAP, sin tope)"
    if simultaneo := del_haber.pc.simultaneo + del_haber.pap.simultaneo:
        formula_anios += (
            f"; {texto_meses(simultaneo)} en dependencia y como autónomo a la vez, contados una "
            "sola vez"
        )
        norma_anios += f" · {norma_servicios_simultaneos(s.fecha_cese)}"
    trazabilidad = (
        *promedios.pasos,
        Paso(
            paso="Años computados",
            valor=str(total_pc + total_pap),
            unidad="anios",
            formula=formula_anios,
            norma=norma_anios,
            fuente=FUENTE_CORTE_PC,
            fuente_url=FUENTE_URL_CORTE_PC,
        ),
        *(diferencial.pasos if diferencial else ()),
        *([reciprocidad.paso] if reciprocidad is not None else []),
        *([prorrata.paso()] if prorrata is not None else []),
        paso_pbu,
        Paso(
            "Prestación Compensatoria (PC)",
            str(pc),
            "pesos",
            compensatoria.formula,
            compensatoria.norma,
            insumos=compensatoria.insumos(montos),
        ),
        Paso(
            "Prestación Adicional por Permanencia (PAP)",
            str(pap),
            "pesos",
            formula_pap,
            _norma_del_tramo(del_haber.pap, "art. 30", s.fecha_cese),
        ),
        *pasos_haber,
        *paso_final,
    )

    advertencias = list(promedios.advertencias)
    if aviso := getattr(montos, "advertencia", ""):
        # Solo las altas de 04/1995 a 02/2009 traen el aviso de los montos de ANSES.
        criterios.aplicar(criterios.MONTOS_DEL_ALTA_ANSES_1995_2009)
        advertencias.append(aviso)
    if promedios.detalle is not None and (
        aviso := aviso_de_moneda_anterior(promedios.detalle.meses, montos.base_imponible_maxima)
    ):
        advertencias.append(aviso)
    if recortado:
        advertencias.append(AVISO_TOPE_ANIOS)
    if especial is not None:
        advertencias.extend(especial.advertencias)
    if diferencial is not None:
        advertencias.extend(diferencial.advertencias)
    elif tiene_diferenciales(s.servicios) and s.regimen != "docente":
        advertencias.append(AVISO_DIFERENCIALES_COMUNES)
    if s.prestacion == ley_27675.PRESTACION:
        advertencias.extend(ley_27675.avisos(s, computo))
        if especial is not None:
            advertencias.append(ley_27675.AVISO_SUPLEMENTO)
    if reciprocidad is not None:
        advertencias.extend(reciprocidad.advertencias)
    if not all(r.cumple for r in requisitos):
        advertencias.append(AVISO_REQUISITOS)
    if prorrata is not None:
        # Ninguna norma leída dice cómo van el suplemento y el bono en un haber en proporción.
        smvm = bono = None

    via = _via_acceso(s, requisitos, haber_general)
    if via == "computo_por_hijos":
        criterios.aplicar(criterios.HIJOS_NO_SON_APORTES_EFECTIVOS)
    garantias = garantias_del_alta(
        haber,
        s.periodo_alta,
        montos.haber_minimo,
        smvm,
        bono,
        aplica=via == "aportes",
        motivo=MOTIVO_VIA.get(via, ""),
        otras_prestaciones=s.otras_prestaciones or Decimal(0),
        via_acceso=via,
        meses=meses_aportes_efectivos(s.servicios),
    )
    zona = None
    if s.zona_austral is not None:
        suplemento = garantias.suplemento.monto if garantias.suplemento is not None else Decimal(0)
        zona = bonificacion_zona_austral(s.zona_austral, s.periodo_alta, haber, suplemento)
        advertencias.append(AVISO_ZONA_AUSTRAL)
        if garantias.bono is not None:
            criterios.aplicar(criterios.BONO_SIN_ZONA_AUSTRAL)
    # El haber de un régimen especial o en proporción no se forma con estos topes.
    medidos = None
    judiciales: tuple[CriterioJudicial, ...] = ()
    if especial is None and prorrata is None:
        medidos = _topes_del_haber(
            s, promedios, del_haber, recortado, compensatoria, pbu, pap, montos
        )
        judiciales = _criterios_judiciales(s, medidos, promedios, del_haber)
    if con_equivalencia and prorrata is None:
        judiciales += _reclamos_por_equivalencia(
            diferencial,
            promedios.por_tipo,
            pbu,
            pc,
            pap,
            total_pc + total_pap,
            haber,
            montos,
            s.fecha_cese,
        )
    alternativas = ()
    otorga_otra = any(r.requisito == REQUISITO_CAJA and not r.cumple for r in requisitos)
    if con_alternativas and not otorga_otra:

        def calcular(otra: SolicitudHaberInicial) -> ResultadoHaberInicial:
            # Una vía muestra su haber y sus requisitos, no sus reclamos.
            return calcular_haber_inicial(
                otra,
                montos,
                fuente,
                version_datos,
                smvm,
                bono,
                con_alternativas=False,
                con_equivalencia=False,
            )

        # Con todos los servicios: cada vía decide qué hace con los de otra caja.
        alternativas = _alternativas(cargada, requisitos, montos, calcular)
        if alternativas and alternativas[0].regimen == "general" and alternativas[0].disponible:
            advertencias.append(aviso_cumple_el_general(alternativas[0].haber))
    resultado = ResultadoHaberInicial(
        suplemento_smvm=garantias.suplemento,
        bono_previsional=garantias.bono,
        bonificacion_zona_austral=zona,
        tasa_sustitucion=tasa_sustitucion(haber, formato.redondear(promedios.general)),
        alternativas=alternativas,
        criterios_judiciales=judiciales,
        topes=medidos,
        con_suplemento=via == "aportes",
        periodo_alta=s.periodo_alta,
        haber_inicial=haber,
        haber_sin_topes=sin_topes,
        tope_aplicado=tope,
        pbu=pbu,
        pc=pc,
        pap=pap,
        anios_pc=total_pc,
        anios_pap=total_pap,
        promedio_actualizado=formato.redondear(promedios.general),
        detalle_promedio=promedios.detalle if s.detalle_promedio else None,
        haber_minimo=montos.haber_minimo,
        haber_maximo=montos.haber_maximo,
        requisitos=tuple(requisitos),
        trazabilidad=trazabilidad,
        advertencias=tuple(advertencias),
        version_datos=version_datos or montos.periodo,
        regimen_especial=especial.resultado if especial is not None else None,
        regimen_diferencial=diferencial.resultado if diferencial is not None else None,
        reciprocidad=reciprocidad,
    )
    neto = neto_estimado(
        haber,
        zona.monto if zona is not None else None,
        garantias.suplemento.monto if garantias.suplemento is not None else Decimal(0),
        resultado.total_mensual,
        montos.haber_minimo,
        any(sv.moratoria for sv in s.servicios),
    )
    return replace(resultado, neto_estimado=neto)


@dataclass(frozen=True)
class PartesDelHaber:
    pc: Decimal
    pap: Decimal
    haber: Decimal


@dataclass(frozen=True)
class ModeloDelHaber:
    """La cuenta del haber de un caso, para rehacerla con otros datos (motor/conciliacion.py).

    Con los datos del caso, y si es `completo`, da el haber de `calcular_haber_inicial`.
    """

    solicitud: SolicitudHaberInicial
    montos: MontosMensuales | MontosHistoricos
    computo: Computo
    promedios: dict[TipoServicio, Decimal]
    detalle: DetallePromedio | None
    rentas: dict[str, Decimal]
    """La renta de autónomo de cada mes, tal como se cargó."""
    computadas: dict[str, Decimal]
    """La que entra en el promedio, sin su parte del excedente en los meses simultáneos."""
    completo: bool
    """Si el haber es PBU + PC + PAP con los topes. Con un régimen especial lo fija el cargo, y con
    una caja profesional ANSES paga solo su parte (Res. SSS 363/81)."""

    def con(
        self,
        promedios: dict[TipoServicio, Decimal],
        pbu: Decimal,
        anios_pc: int | None = None,
        anios_pap: int | None = None,
    ) -> PartesDelHaber:
        """El haber con otros promedios, otra PBU y, si se informan, otros años."""
        usados = self.promedios | promedios
        tiempo_pc, _ = _aplicar_tope_de_anios(self.computo, usados)
        pc = _prestacion_compensatoria(
            tiempo_pc, usados, self.montos.haber_minimo, self.solicitud.fecha_cese, anios_pc
        ).valor
        pap, _ = _componente(self.computo.pap, usados, anios_pap)
        return PartesDelHaber(pc, pap, aplicar_topes(pbu + pc + pap, self.montos, "").haber)


def modelo_del_haber(
    s: SolicitudHaberInicial,
    montos: MontosMensuales | MontosHistoricos,
    fuente: FuenteDeActualizacion | None = None,
) -> ModeloDelHaber:
    """Los datos con que se calcula el haber del caso: tiempos, promedios y meses."""
    s, reciprocidad = repartir_entre_cajas(completar(s), reune_los_de_anses)
    en_proporcion = reciprocidad is not None and reciprocidad.prorrata is not None
    computo = computar(solo_de_anses(s.servicios) if en_proporcion else s.servicios)
    promedios = _promedios(s, computo, fuente or SinCoeficientesCargados())
    con_rentas = "autonomo" in promedios.por_tipo and s.promedio_actualizado is None
    rentas = rentas_por_periodo(s.remuneraciones) if con_rentas else {}
    return ModeloDelHaber(
        solicitud=s,
        montos=montos,
        computo=computo.solo_con(promedios.por_tipo),
        promedios=promedios.por_tipo,
        detalle=promedios.detalle,
        rentas=rentas,
        computadas=rentas | _rentas(promedios.detalle, lambda m: m.renta_computada),
        completo=s.regimen == "general" and not en_proporcion,
    )
