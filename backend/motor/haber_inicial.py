"""Primer haber del régimen general (Ley 24.241): PBU + PC + PAP, acotado por los topes.

Con un régimen especial suma el suplemento hasta el 82 % u 85 % (motor/regimenes_especiales.py)
antes de los topes. Ver docs/informe-tecnico-haber-jubilatorio.md, secciones 3, 4 y 6.
"""

from dataclasses import dataclass, replace
from decimal import Decimal

from motor import criterios, formato, ley_27675
from motor.actualizacion import (
    DetallePromedio,
    FuenteDeActualizacion,
    SinCoeficientesCargados,
    con_norma_del_tope,
    norma_tope_al_cese,
    promedio_autonomo,
    promedio_dependencia,
    texto_sin_sac,
    texto_tope_al_cese,
)
from motor.analisis_haber import (
    Alternativa,
    CriterioJudicial,
    alternativa_calculada,
    alternativa_puam,
    con_equivalencia_diferencial,
    neto_estimado,
    sin_tope_al_cese,
    sin_tope_de_anios,
    sin_tope_de_la_pc,
    sin_tope_maximo,
    tasa_sustitucion,
)
from motor.equivalencia_diferencial import (
    LECTURAS,
    AniosEquivalentes,
    anios_equivalentes,
    paso_anios,
)
from motor.garantias import MOTIVO_VIA, ViaAcceso, garantias_del_alta, meses_aportes_efectivos
from motor.regimenes_diferenciales import (
    DiferencialAplicado,
    con_regimen_general,
    tiene_diferenciales,
)
from motor.regimenes_especiales import aplicar_regimen_especial, requisitos_regimen_especial
from motor.servicios import (
    FECHA_CORTE_PC,
    FUENTE_CORTE_PC,
    FUENTE_URL_CORTE_PC,
    NORMA_CORTE_PC,
    Computo,
    acreditar_servicios,
    computar,
    edad_cumplida,
    servicios_en_los_ultimos_anios,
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
from motor.varias_actividades import aplicar_diferenciales
from motor.zona_austral import AVISO_ZONA_AUSTRAL, bonificacion_zona_austral
from tablas import MontosMensuales
from tablas.garantias import BonoMes, SmvmMes
from tablas.montos_historicos import MontosHistoricos

TASA_POR_ANIO = Decimal("0.015")
TOPE_ANIOS = 35
"""Años de la PC (Ley 24.241 art. 24); la PAP no tiene tope de años (Decreto 679/95 art. 30)."""
TOPE_PC_EN_HABERES_MINIMOS_POR_ANIO = Decimal("0.208")
"""Haber máximo de la PC por año de servicios con aportes (Res. SSS 3/2021, ap. 8)."""
PROPORCION_PBU_EDAD_AVANZADA = Decimal("0.70")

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
AVISO_TOPE_ANIOS = (
    "Hay más de 35 años con aportes antes del 01/07/1994: la PC computa los 35 más favorables, "
    "descartando primero los de menor promedio (Ley 24.241 art. 24 · Decreto 679/95 art. 24 "
    "ap. 5 d). La PAP computa todos los años desde esa fecha, sin tope (Decreto 679/95 art. 30)."
)
AVISO_REQUISITOS = "No se cumplen todos los requisitos: el haber se informa solo como referencia."


@dataclass(frozen=True)
class _Promedios:
    por_tipo: dict[TipoServicio, Decimal]
    pasos: tuple[Paso, ...]
    advertencias: tuple[str, ...]
    detalle: DetallePromedio | None = None
    """El promedio de dependencia mes por mes, cuando sale de remuneraciones (T-85)."""
    sin_tope_al_cese: Decimal | None = None
    """El de dependencia sin el tope a la remuneración actualizada, si rigió (T-151)."""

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


def _promedios(
    s: SolicitudHaberInicial, computo: Computo, fuente: FuenteDeActualizacion
) -> _Promedios:
    tipos = {t for t, a in computo.pc.items() if a} | {t for t, a in computo.pap.items() if a}
    if s.promedio_actualizado is not None:
        paso = Paso(
            paso="Promedio de remuneraciones actualizado",
            valor=str(formato.redondear(s.promedio_actualizado)),
            unidad="pesos",
            formula="Informado por el usuario (modo simulación)",
            norma="Ley 24.241 art. 24 inc. a)",
            fuente="Dato de entrada",
        )
        por_tipo = {t: s.promedio_actualizado for t in tipos or {"dependencia"}}
        return _Promedios(por_tipo, (paso,), (AVISO_SIMULACION,))

    por_tipo: dict[TipoServicio, Decimal] = {}
    pasos = []
    detalle = None
    sin_tope = None
    if "dependencia" in tipos:
        dep = promedio_dependencia(
            s.remuneraciones, s.fecha_cese, fuente, s.criterio_actualizacion, s.modo_promedio
        )
        por_tipo["dependencia"] = dep.valor
        detalle = dep.detalle
        sin_tope = dep.sin_tope_al_cese
        topeados = (
            "1 mes topeado" if dep.meses_con_tope == 1 else f"{dep.meses_con_tope} meses topeados"
        )
        formula = (
            f"Promedio de {dep.meses} remuneraciones de {dep.desde} a {dep.hasta}, con tope "
            f"mensual ({topeados} por la base imponible máxima) y actualizadas al cese"
            f"{texto_sin_sac(dep.meses_con_sac)}"
            f"{texto_tope_al_cese(dep.meses_con_tope_al_cese, detalle and detalle.tope_al_cese)}"
        )
        if describir := getattr(fuente, "descripcion_coeficientes", None):
            formula += f"; {describir(s.fecha_cese, s.criterio_actualizacion)}"
        norma_indice = getattr(fuente, "norma_indice", None)
        indice = norma_indice(s.fecha_cese) if norma_indice else "Res. SSS 3/2021"
        norma = f"Ley 24.241 art. 24 inc. a) y art. 9 · {indice}"
        if s.criterio_actualizacion == "judicial_isbic" and "ISBIC" not in indice:
            norma += " · ISBIC hasta 02/2009 (CSJN, Elliff y Blanco)"
        if dep.meses_con_tope_al_cese:
            norma = con_norma_del_tope(norma, s.fecha_cese)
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
                valor=str(formato.redondear(dep.valor)),
                unidad="pesos",
                formula=formula,
                norma=norma,
                fuente=texto_fuente,
                fuente_url=fuente_url,
            )
        )
    if "autonomo" in tipos:
        aut = promedio_autonomo(s.remuneraciones)
        por_tipo["autonomo"] = aut.valor
        pasos.append(
            Paso(
                paso="Promedio de rentas de referencia (autónomos)",
                valor=str(formato.redondear(aut.valor)),
                unidad="pesos",
                formula=(
                    f"Promedio de {aut.meses} meses de {aut.desde} a {aut.hasta}, "
                    "con las categorías a valores del cese"
                ),
                norma="Ley 24.241 art. 24 inc. b) · Res. SSS 3/2021 ap. 6",
                fuente="Dato de entrada",
            )
        )
    if not por_tipo:
        raise ErrorDeSolicitud("No hay servicios con aportes para calcular el haber.", "servicios")
    return _Promedios(por_tipo, tuple(pasos), (), detalle, sin_tope)


def _aplicar_tope_de_anios(
    computo: Computo, promedios: dict[TipoServicio, Decimal]
) -> tuple[dict[TipoServicio, int], dict[TipoServicio, int], bool]:
    """Limita la PC a sus 35 años más favorables; la PAP conserva todos los suyos.

    La PC llega hasta 35 años (Ley 24.241 art. 24) y, si hay más, se eliminan los meses menos
    favorables para el cálculo (Decreto 679/95, reglamentación del art. 24, ap. 5 d): primero
    los del tipo de servicio de menor promedio. La PAP computa el total de meses con aportes desde
    julio de 1994, "sin limitación en cuanto al tiempo" (Decreto 679/95, considerandos y
    reglamentación del art. 30).
    """
    pc, pap = dict(computo.pc), dict(computo.pap)
    exceso = sum(pc.values()) - TOPE_ANIOS
    if exceso <= 0:
        return pc, pap, False
    for tipo in sorted(pc, key=lambda t: promedios.get(t, Decimal(0))):
        quita = min(exceso, pc[tipo])
        pc[tipo] -= quita
        exceso -= quita
        if exceso == 0:
            break
    return pc, pap, True


def _componente(
    anios: dict[TipoServicio, int], promedios: dict[TipoServicio, Decimal]
) -> tuple[Decimal, str]:
    terminos = [(a, promedios[t]) for t, a in sorted(anios.items()) if a]
    valor = formato.redondear(TASA_POR_ANIO * sum(a * p for a, p in terminos))
    tasa = formato.decimal_coma(TASA_POR_ANIO)
    if len(terminos) == 1:
        a, p = terminos[0]
        formula = f"{tasa} × {a} años × {formato.pesos(p)}"
    elif terminos:
        suma = " + ".join(f"{a} años × {formato.pesos(p)}" for a, p in terminos)
        formula = f"{tasa} × ({suma})"
    else:
        formula = "Sin años computables en este tramo"
    return valor, formula


@dataclass(frozen=True)
class _PrestacionCompensatoria:
    valor: Decimal
    sin_tope: Decimal
    """Sin el tope del art. 26."""
    formula: str
    norma: str


def _prestacion_compensatoria(
    anios: dict[TipoServicio, int], promedios: dict[TipoServicio, Decimal], haber_minimo: Decimal
) -> _PrestacionCompensatoria:
    """La PC de los años ya recortados a 35, con el tope del art. 26."""
    valor, formula = _componente(anios, promedios)
    norma = "Ley 24.241 art. 24 inc. a)"
    total = sum(anios.values())
    tope = _tope_pc(haber_minimo, total)
    if valor <= tope:
        return _PrestacionCompensatoria(valor, valor, formula, norma)
    return _PrestacionCompensatoria(
        tope,
        valor,
        f"mín({formula}; 0,208 × {formato.pesos(haber_minimo)} × {total} años)",
        f"{norma} · Ley 24.241 art. 26 · Res. SSS 3/2021 ap. 8",
    )


def _con_generales(
    s: SolicitudHaberInicial, computo: Computo, propios: tuple[Requisito, ...] | list[Requisito]
) -> list[Requisito]:
    """Con simultaneidad universitaria, el adicional va con la jubilación ordinaria del régimen
    general (Res. SSS 33/2009 anexo art. 1 inc. b): primero sus requisitos (art. 19), después los
    propios."""
    datos = s.regimen_especial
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
    if tiene_diferenciales(servicios):
        return tuple(_requisitos_diferenciales(sin_moratoria, computo)[0])
    return tuple(_requisitos(sin_moratoria, computo))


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


def _criterios_judiciales(
    computo: Computo,
    promedios: dict[TipoServicio, Decimal],
    recortado: bool,
    pc: Decimal,
    pc_sin_tope_26: Decimal,
    pbu: Decimal,
    pap: Decimal,
    haber: Decimal,
    sin_topes: Decimal,
    tope: str,
    montos: MontosMensuales | MontosHistoricos,
) -> tuple[CriterioJudicial, ...]:
    """El haber sin cada tope que se aplicó (motor/analisis_haber.py), si eso lo cambia.

    Cada criterio quita un solo tope y deja los demás: sin los 35 años, la PC sigue con el tope del
    art. 26 calculado con todos los años, y el haber, con el mínimo y el máximo.
    """
    criterios = []

    def con_topes(pc_alternativa: Decimal) -> Decimal:
        return aplicar_topes(pbu + pc_alternativa + pap, montos, "").haber

    if recortado:
        anios = sum(computo.pc.values())
        todos, _ = _componente(computo.pc, promedios)
        pc_todos = min(todos, _tope_pc(montos.haber_minimo, anios))
        alternativo = con_topes(pc_todos)
        if alternativo != haber:
            criterios.append(sin_tope_de_anios(anios, pc, pc_todos, alternativo, haber))
    if pc_sin_tope_26 > pc:
        alternativo = con_topes(pc_sin_tope_26)
        if alternativo != haber:
            criterios.append(sin_tope_de_la_pc(pc, pc_sin_tope_26, alternativo, haber))
    if tope == "maximo":
        criterios.append(sin_tope_maximo(sin_topes, montos.haber_maximo))
    return tuple(criterios)


def _reclamo_por_el_tope_al_cese(
    s: SolicitudHaberInicial,
    promedios: _Promedios,
    anios_pc: dict[TipoServicio, int],
    anios_pap: dict[TipoServicio, int],
    pbu: Decimal,
    haber: Decimal,
    montos: MontosMensuales | MontosHistoricos,
) -> tuple[CriterioJudicial, ...]:
    """El haber con el promedio sin el tope a la remuneración actualizada, si eso lo cambia.

    Los demás topes siguen: el de cada mes, el de la PC y los del haber.
    """
    detalle = promedios.detalle
    if promedios.sin_tope_al_cese is None or detalle is None or detalle.tope_al_cese is None:
        return ()
    otros = promedios.por_tipo | {"dependencia": promedios.sin_tope_al_cese}
    pc = _prestacion_compensatoria(anios_pc, otros, montos.haber_minimo).valor
    pap, _ = _componente(anios_pap, otros)
    alternativo = aplicar_topes(pbu + pc + pap, montos, "").haber
    if alternativo <= haber:
        return ()
    return (
        sin_tope_al_cese(
            alternativo,
            haber,
            detalle.meses_con_tope_al_cese,
            detalle.tope_al_cese,
            norma_tope_al_cese(s.fecha_cese),
        ),
    )


def _reclamos_por_equivalencia(
    diferencial: DiferencialAplicado | None,
    promedios: dict[TipoServicio, Decimal],
    pbu: Decimal,
    pc: Decimal,
    pap: Decimal,
    anios: int,
    haber: Decimal,
    montos: MontosMensuales | MontosHistoricos,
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
            equivalentes, promedios, pbu, pc, pap, anios, haber, montos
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
) -> CriterioJudicial | None:
    # Un tipo de servicio sin años computables no tiene promedio, y acá tampoco suma.
    computo = Computo(
        pc={t: a for t, a in equivalentes.pc.items() if t in promedios},
        pap={t: a for t, a in equivalentes.pap.items() if t in promedios},
        anios_con_aportes=0,
    )
    anios_pc, anios_pap, _ = _aplicar_tope_de_anios(computo, promedios)
    total_pc, total_pap = sum(anios_pc.values()), sum(anios_pap.values())
    compensatoria = _prestacion_compensatoria(anios_pc, promedios, montos.haber_minimo)
    pap_equivalente, formula_pap = _componente(anios_pap, promedios)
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
        ),
        Paso(
            "PAP con los años equivalentes",
            str(pap_equivalente),
            "pesos",
            formula_pap,
            "Ley 24.241 art. 30",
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

    Sin los requisitos de la prestación pedida: la edad avanzada (si se pidió la ordinaria, en el
    régimen general y sin servicios diferenciales, que solo admiten la ordinaria) y la PUAM. Con la
    edad avanzada pedida, también la jubilación ordinaria, que no reduce la PBU. Sin los de la Ley
    27.675, la ordinaria, la edad avanzada y la PUAM; al revés no se sugiere, porque la API no sabe
    si hay un diagnóstico.
    """
    cumple = all(r.cumple for r in requisitos)
    alternativas = []
    otras = {
        "edad_avanzada": ("jubilacion_ordinaria",),
        ley_27675.PRESTACION: ("jubilacion_ordinaria", "edad_avanzada"),
    }.get(s.prestacion, ("edad_avanzada",))
    general = s.regimen == "general" and not tiene_diferenciales(s.servicios)
    if general and (s.prestacion == "edad_avanzada" or not cumple):
        for otra in otras:
            try:
                resultado = calcular(replace(s, prestacion=otra, fecha_diagnostico=None))
            except ErrorDeSolicitud:
                continue
            alternativas.append(
                alternativa_calculada(otra, resultado.requisitos, resultado.haber_inicial)
            )
    if not cumple:
        alternativas.append(alternativa_puam(s, montos.haber_minimo))
    return tuple(alternativas)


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
    `con_equivalencia` en falso no evalúa el reclamo por los años diferenciales equivalentes: los
    cálculos que componen este (fechas de cese y comparativo) no lo muestran, y su criterio
    pendiente no tiene que figurar ahí.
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

    computo = computar(s.servicios)
    requisitos_diferenciales, diferencial = (
        _requisitos_diferenciales(s, computo) if tiene_diferenciales(s.servicios) else ([], None)
    )
    promedios = _promedios(s, computo, fuente or SinCoeficientesCargados())
    anios_pc, anios_pap, recortado = _aplicar_tope_de_anios(computo, promedios.por_tipo)
    total_pc, total_pap = sum(anios_pc.values()), sum(anios_pap.values())

    compensatoria = _prestacion_compensatoria(anios_pc, promedios.por_tipo, montos.haber_minimo)
    pc = compensatoria.valor
    pap, formula_pap = _componente(anios_pap, promedios.por_tipo)

    norma_res = montos.norma.removeprefix("Res. ANSES ")
    cita_pbu = getattr(montos, "cita_pbu", None) or f"Res. ANSES {norma_res} art. 4"
    if s.prestacion == "edad_avanzada":
        pbu = formato.redondear(PROPORCION_PBU_EDAD_AVANZADA * montos.pbu)
        paso_pbu = Paso(
            paso="Prestación Básica Universal (PBU) al 70 %",
            valor=str(pbu),
            unidad="pesos",
            formula=f"0,70 × {formato.pesos(montos.pbu)} (edad avanzada, {montos.periodo})",
            norma=f"Ley 24.241 arts. 20 y 34 bis · {cita_pbu}",
            fuente=FUENTE_BO,
            fuente_url=montos.fuente_url,
        )
    else:
        pbu = montos.pbu
        paso_pbu = Paso(
            paso="Prestación Básica Universal (PBU)",
            valor=str(pbu),
            unidad="pesos",
            formula=f"Valor fijo mensual vigente en {montos.periodo}",
            norma=f"Ley 24.241 art. 20 · {cita_pbu}",
            fuente=FUENTE_BO,
            fuente_url=montos.fuente_url,
        )

    haber_general = pbu + pc + pap
    if s.regimen == "general":
        especial = None
        # Con servicios diferenciales cambian los requisitos; el haber sigue las reglas generales.
        requisitos = requisitos_diferenciales if diferencial else _requisitos(s, computo)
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
        topes = aplicar_topes(sin_topes, montos, "Haber inicial")
        haber, tope, paso_final = topes.haber, topes.tope, (topes.paso,)
        if s.prestacion == "edad_avanzada" and tope == "minimo":
            criterios.aplicar(criterios.MINIMO_EN_EDAD_AVANZADA)
    else:
        haber, tope, paso_final = especial.haber, especial.tope, ()

    corte = formato.fecha(FECHA_CORTE_PC)
    norma_anios = f"Ley 24.241 arts. 24 y 30 · {NORMA_CORTE_PC}"
    if recortado:
        pc_antes = f"{total_pc} de los {sum(computo.pc.values())} años antes del {corte}"
        formula_anios = f"{pc_antes} (PC, los más favorables)"
        norma_anios += " · Decreto 679/95 art. 24 ap. 5 d)"
    else:
        formula_anios = f"{total_pc} años antes del {corte} (PC, hasta {TOPE_ANIOS})"
    formula_anios += f" + {total_pap} años desde esa fecha (PAP, sin tope)"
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
        paso_pbu,
        Paso(
            "Prestación Compensatoria (PC)",
            str(pc),
            "pesos",
            compensatoria.formula,
            compensatoria.norma,
        ),
        Paso(
            "Prestación Adicional por Permanencia (PAP)",
            str(pap),
            "pesos",
            formula_pap,
            "Ley 24.241 art. 30",
        ),
        *pasos_haber,
        *paso_final,
    )

    advertencias = list(promedios.advertencias)
    if aviso := getattr(montos, "advertencia", ""):
        # Solo las altas de 04/1995 a 02/2009 traen el aviso de los montos de ANSES.
        criterios.aplicar(criterios.MONTOS_DEL_ALTA_ANSES_1995_2009)
        advertencias.append(aviso)
    if recortado:
        advertencias.append(AVISO_TOPE_ANIOS)
    if especial is not None:
        advertencias.extend(especial.advertencias)
    if diferencial is not None:
        advertencias.extend(diferencial.advertencias)
    if s.prestacion == ley_27675.PRESTACION:
        advertencias.extend(ley_27675.avisos(s, computo))
    if not all(r.cumple for r in requisitos):
        advertencias.append(AVISO_REQUISITOS)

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
    judiciales = (
        _criterios_judiciales(
            computo,
            promedios.por_tipo,
            recortado,
            pc,
            compensatoria.sin_tope,
            pbu,
            pap,
            haber,
            sin_topes,
            tope,
            montos,
        )
        + _reclamo_por_el_tope_al_cese(s, promedios, anios_pc, anios_pap, pbu, haber, montos)
        if especial is None
        else ()
    )
    if con_equivalencia:
        judiciales += _reclamos_por_equivalencia(
            diferencial,
            promedios.por_tipo,
            pbu,
            pc,
            pap,
            total_pc + total_pap,
            haber,
            montos,
        )
    alternativas = ()
    if con_alternativas:

        def calcular(otra: SolicitudHaberInicial) -> ResultadoHaberInicial:
            return calcular_haber_inicial(
                otra, montos, fuente, version_datos, smvm, bono, con_alternativas=False
            )

        alternativas = _alternativas(s, requisitos, montos, calcular)
    resultado = ResultadoHaberInicial(
        suplemento_smvm=garantias.suplemento,
        bono_previsional=garantias.bono,
        bonificacion_zona_austral=zona,
        tasa_sustitucion=tasa_sustitucion(haber, formato.redondear(promedios.general)),
        alternativas=alternativas,
        criterios_judiciales=judiciales,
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
