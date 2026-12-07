"""Comparativo de escenarios: qué paga cada criterio y cada fallo para el mismo caso (T-70).

Cada escenario combina tres opciones que el motor ya calcula por separado:

- el criterio de actualización de las remuneraciones (oficial o ISBIC hasta 02/2009);
- el tope del haber máximo (Ley 24.463 art. 9 inc. 3): aplicado o invalidado por la sentencia;
- los tramos de sentencia que reemplazan la movilidad legal (Badaro, Ley 27.426 recalculada).

Para cada uno se calcula el haber inicial y se liquida la sentencia contra lo que pagó ANSES, con
las mismas reglas de /v1/liquidacion: piso legal, tope, prescripción bienal, aguinaldo e
intereses a tasa pasiva. El comparativo no agrega criterios propios: solo compone esos cálculos.

Sin `cobrado`, lo que pagó ANSES se estima con el primer escenario (el cálculo legal en la
propuesta): su haber inicial con los topes y la movilidad legal de cada mes. Así el escenario
legal da diferencia cero y los demás muestran cuánto se reclamaría.
"""

from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from motor import formato
from motor.actualizacion import DatosFaltantes
from motor.liquidacion import ResultadoLiquidacion, SolicitudLiquidacion
from motor.movilidad import FIN_BADARO, ResultadoMovilidad, Tramo
from motor.tipos import (
    ErrorDeSolicitud,
    Paso,
    ResultadoHaberInicial,
    SolicitudHaberInicial,
    texto_decimal,
    texto_monto,
)
from tablas.periodos import sumar_meses

MAX_ESCENARIOS = 8
INICIO_BADARO = "2002-01"
INICIO_2020 = "2020-01"
FIN_2020 = "2020-12"
FIN_GALLETA = "2024-06"
CORTE_ISBIC = "2009-03"
"""Las remuneraciones desde marzo 2009 se actualizan igual con los dos criterios (Ley 26.417)."""

NORMA_TOPE_MAXIMO = "Ley 24.463 art. 9 inc. 3"
CRITERIOS = {
    "oficial": "índice oficial de la SSSS (Ley 24.241 art. 24)",
    "judicial_isbic": "ISBIC hasta 02/2009 (CSJN, Elliff y Blanco)",
}
FORMULAS = {
    "badaro": "Badaro",
    "ley_27426": "Ley 27.426",
    "dnu_274_2024": "IPC mensual",
    "titulo": "regla del título",
}


@dataclass(frozen=True)
class Escenario:
    nombre: str
    criterio_actualizacion: str = "oficial"
    tope_haber_maximo: bool = True
    """False: la sentencia invalidó el tope del haber máximo (en el alta y en cada mes)."""
    tramos_sentencia: tuple[Tramo, ...] = ()
    descripcion: str = ""


@dataclass(frozen=True)
class SolicitudComparativo:
    haber_inicial: SolicitudHaberInicial
    fecha_reclamo: date | None = None
    fecha_liquidacion: date | None = None
    cobrado: tuple[tuple[str, Decimal], ...] = ()
    escenarios: tuple[Escenario, ...] = ()
    incluir_aguinaldo: bool = True


@dataclass(frozen=True)
class Calculadora:
    """Los cálculos del motor ya compuestos con las tablas (lo arma la capa HTTP)."""

    haber_inicial: Callable[[SolicitudHaberInicial], ResultadoHaberInicial]
    movilidad_legal: Callable[[Decimal, str, str], ResultadoMovilidad]
    liquidar: Callable[[SolicitudLiquidacion], ResultadoLiquidacion]
    ultimo_periodo: str
    """Último mes con movilidad cargada."""
    ultima_fecha_tasa: date
    """Último día con tasa pasiva del BCRA cargada."""
    version_datos: str


@dataclass(frozen=True)
class NoAplica:
    nombre: str
    motivo: str

    def a_contrato(self) -> dict:
        return {"nombre": self.nombre, "motivo": self.motivo}


@dataclass(frozen=True)
class EscenarioComparado:
    escenario: Escenario
    disponible: bool
    motivo: str | None = None
    haber_inicial: Decimal | None = None
    haber_final: Decimal | None = None
    diferencia_mensual: Decimal | None = None
    diferencia_porcentual: Decimal | None = None
    capital: Decimal | None = None
    intereses: Decimal | None = None
    total: Decimal | None = None
    quita_maxima: Decimal | None = None
    supera_umbral: bool | None = None
    tope_aplicado: bool | None = None
    trazabilidad: tuple[Paso, ...] = ()
    advertencias: tuple[str, ...] = ()

    def a_contrato(self) -> dict:
        e = self.escenario
        datos: dict = {
            "nombre": e.nombre,
            "descripcion": e.descripcion,
            "criterio_actualizacion": e.criterio_actualizacion,
            "tope_haber_maximo": e.tope_haber_maximo,
            "tramos_sentencia": [_tramo_a_contrato(t) for t in e.tramos_sentencia],
            "disponible": self.disponible,
        }
        if not self.disponible:
            datos["motivo"] = self.motivo
            return datos
        datos |= {
            "haber_inicial": texto_monto(self.haber_inicial),
            "haber_final": texto_monto(self.haber_final),
            "diferencia_mensual": texto_monto(self.diferencia_mensual),
            "totales": {
                "capital": texto_monto(self.capital),
                "intereses": texto_monto(self.intereses),
                "total": texto_monto(self.total),
            },
            "tope": {
                "quita_maxima": texto_decimal(self.quita_maxima),
                "supera_umbral": self.supera_umbral,
                "aplicado": self.tope_aplicado,
            },
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
        }
        if self.diferencia_porcentual is not None:
            datos["diferencia_porcentual"] = texto_decimal(self.diferencia_porcentual)
        return datos


@dataclass(frozen=True)
class ResultadoComparativo:
    periodo_alta: str
    periodo_hasta: str
    fecha_reclamo: date
    fecha_liquidacion: date
    cobrado_estimado: bool
    cobrado_final: Decimal
    escenarios: tuple[EscenarioComparado, ...]
    no_aplican: tuple[NoAplica, ...]
    mayor_total: str | None
    trazabilidad: tuple[Paso, ...]
    advertencias: tuple[str, ...]
    version_datos: str

    def a_contrato(self) -> dict:
        datos = {
            "periodo_alta": self.periodo_alta,
            "periodo_hasta": self.periodo_hasta,
            "fecha_reclamo": self.fecha_reclamo.isoformat(),
            "fecha_liquidacion": self.fecha_liquidacion.isoformat(),
            "cobrado": "estimado" if self.cobrado_estimado else "informado",
            "cobrado_final": texto_monto(self.cobrado_final),
            "escenarios": [e.a_contrato() for e in self.escenarios],
            "no_aplican": [n.a_contrato() for n in self.no_aplican],
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
        }
        if self.mayor_total is not None:
            datos["mayor_total"] = self.mayor_total
        return datos


def _tramo_a_contrato(t: Tramo) -> dict:
    datos = {"desde": t.desde, "hasta": t.hasta, "formula": t.formula}
    if t.indice_badaro:
        datos["indice_badaro"] = t.indice_badaro
    if t.formula == "titulo":
        datos["ajustes"] = [{"periodo": p, "porcentaje": texto_decimal(v)} for p, v in t.ajustes]
        datos["norma"] = t.norma
        datos["fuente"] = t.fuente
    return datos


def _mm_aaaa(periodo: str) -> str:
    return f"{periodo[5:]}/{periodo[:4]}"


def _isbic_cambia_algo(s: SolicitudHaberInicial) -> str | None:
    """None si el ISBIC cambia el promedio; si no, el motivo."""
    if s.promedio_actualizado is not None:
        return (
            "El caso usa el promedio ya actualizado (modo simulación): el criterio de "
            "actualización no cambia nada."
        )
    if not any(r.tipo == "dependencia" and r.periodo < CORTE_ISBIC for r in s.remuneraciones):
        return (
            "No hay remuneraciones en relación de dependencia anteriores a marzo 2009: desde ahí "
            "los dos criterios actualizan igual."
        )
    return None


def proponer_escenarios(s: SolicitudHaberInicial) -> tuple[list[Escenario], list[NoAplica]]:
    """Los escenarios que aplican al caso, con el cálculo legal primero."""
    alta = s.periodo_alta
    sin_isbic = _isbic_cambia_algo(s)
    judicial = "oficial" if sin_isbic else "judicial_isbic"
    prefijo = "" if sin_isbic else "ISBIC y "
    escenarios = [
        Escenario(
            "Cálculo legal",
            descripcion=(
                "Remuneraciones con el índice oficial de la SSSS (Ley 24.241 art. 24), tope del "
                "haber máximo y movilidad legal de cada período: lo que liquida ANSES."
            ),
        )
    ]
    no_aplican = []
    if sin_isbic:
        no_aplican.append(NoAplica("ISBIC hasta 02/2009", sin_isbic))
    else:
        escenarios.append(
            Escenario(
                "ISBIC hasta 02/2009",
                "judicial_isbic",
                descripcion=(
                    "Remuneraciones hasta febrero 2009 actualizadas con el ISBIC hasta el cese "
                    "(CSJN, Elliff y Blanco); desde marzo 2009, con el índice oficial. Movilidad "
                    "legal."
                ),
            )
        )

    if alta < FIN_BADARO:
        desde = max(INICIO_BADARO, sumar_meses(alta, 1))
        escenarios.append(
            Escenario(
                f"{prefijo}Badaro",
                judicial,
                tramos_sentencia=(Tramo(desde, FIN_BADARO, "badaro"),),
                descripcion=(
                    f"Movilidad de Badaro (CSJN, 2007) de {_mm_aaaa(desde)} a 12/2006: variación "
                    "anual del índice de salarios del INDEC (pauta de ANSES), en lugar de los "
                    "aumentos de la Ley 24.463."
                ),
            )
        )
    else:
        no_aplican.append(
            NoAplica(
                "Badaro",
                f"El alta ({_mm_aaaa(alta)}) es posterior al tramo de Badaro (01/2002 a 12/2006).",
            )
        )

    if alta < FIN_2020:
        desde = max(INICIO_2020, sumar_meses(alta, 1))
        escenarios.append(
            Escenario(
                f"{prefijo}Ley 27.426 en 2020",
                judicial,
                tramos_sentencia=(Tramo(desde, FIN_2020, "ley_27426"),),
                descripcion=(
                    f"Ley 27.426 de {_mm_aaaa(desde)} a 12/2020, recalculada con IPC y RIPTE, en "
                    "lugar de los aumentos por decreto (Ley 27.541 art. 55). Desde ese tramo rige "
                    "el piso legal: ningún mes paga menos que la movilidad legal."
                ),
            )
        )
    else:
        no_aplican.append(
            NoAplica(
                "Ley 27.426 en 2020",
                f"El alta ({_mm_aaaa(alta)}) es posterior a los aumentos por decreto de 2020.",
            )
        )

    if alta < FIN_GALLETA:
        desde = max(INICIO_2020, sumar_meses(alta, 1))
        escenarios.append(
            Escenario(
                f"{prefijo}Ley 27.426 hasta 06/2024",
                judicial,
                tramos_sentencia=(Tramo(desde, FIN_GALLETA, "ley_27426"),),
                descripcion=(
                    f"Ley 27.426 de {_mm_aaaa(desde)} a 06/2024, recalculada con IPC y RIPTE, en "
                    "lugar de los decretos de 2020 y la Ley 27.609, como en Galleta. Rige el piso "
                    "legal: ningún mes paga menos que la movilidad legal."
                ),
            )
        )
    else:
        no_aplican.append(
            NoAplica(
                "Ley 27.426 hasta 06/2024",
                f"El alta ({_mm_aaaa(alta)}) es posterior a la Ley 27.609 (hasta 03/2024).",
            )
        )
    return escenarios, no_aplican


def describir(e: Escenario) -> str:
    """Descripción de un escenario que trae la solicitud, armada con sus opciones."""
    partes = [f"Remuneraciones con el {CRITERIOS[e.criterio_actualizacion]}."]
    if e.tramos_sentencia:
        tramos = "; ".join(
            f"{FORMULAS.get(t.formula, t.formula)} de {_mm_aaaa(t.desde)} a {_mm_aaaa(t.hasta)}"
            for t in e.tramos_sentencia
        )
        partes.append(f"Tramos de sentencia: {tramos}. Movilidad legal en el resto.")
    else:
        partes.append("Movilidad legal de cada período.")
    if not e.tope_haber_maximo:
        partes.append(f"Sin el tope del haber máximo ({NORMA_TOPE_MAXIMO}).")
    return " ".join(partes)


def _validar(s: SolicitudComparativo, calc: Calculadora) -> None:
    if len(s.escenarios) > MAX_ESCENARIOS:
        raise ErrorDeSolicitud(f"Se comparan hasta {MAX_ESCENARIOS} escenarios por solicitud.")
    nombres = [e.nombre for e in s.escenarios]
    repetidos = sorted({n for n in nombres if nombres.count(n) > 1})
    if repetidos:
        raise ErrorDeSolicitud(f"Hay escenarios con el mismo nombre: {', '.join(repetidos)}.")
    for e in s.escenarios:
        if e.criterio_actualizacion not in CRITERIOS:
            raise ErrorDeSolicitud(
                f"criterio_actualizacion desconocido en «{e.nombre}»: {e.criterio_actualizacion}."
            )


def _haberes(s: SolicitudHaberInicial, calc: Calculadora, criterios: set[str]) -> dict:
    """Haber inicial de cada criterio, o el motivo por el que no se puede calcular."""
    haberes: dict[str, ResultadoHaberInicial | str] = {}
    for criterio in sorted(criterios):
        try:
            haberes[criterio] = calc.haber_inicial(replace(s, criterio_actualizacion=criterio))
        except DatosFaltantes as falta:
            haberes[criterio] = str(falta)
    return haberes


def _inicial(resultado: ResultadoHaberInicial, tope: bool) -> Decimal:
    if not tope and resultado.tope_aplicado == "maximo":
        return resultado.haber_sin_topes
    return resultado.haber_inicial


def _pasos_del_haber(resultado: ResultadoHaberInicial, e: Escenario) -> list[Paso]:
    pasos = [
        p
        for p in resultado.trazabilidad
        if p.paso.startswith("Promedio") or p.paso == "Haber inicial"
    ]
    if not e.tope_haber_maximo and resultado.tope_aplicado == "maximo":
        pasos.append(
            Paso(
                paso="Haber inicial sin el tope del haber máximo",
                valor=str(resultado.haber_sin_topes),
                unidad="pesos",
                formula=(
                    f"{formato.pesos(resultado.haber_sin_topes)}: la sentencia invalida el tope "
                    f"que lo llevaba a {formato.pesos(resultado.haber_inicial)}"
                ),
                norma=f"{NORMA_TOPE_MAXIMO} (inconstitucionalidad declarada)",
            )
        )
    return pasos


def _cobrado_estimado(
    base: Escenario, haberes: dict, alta: str, hasta: str, calc: Calculadora
) -> dict[str, Decimal]:
    resultado = haberes[base.criterio_actualizacion]
    if isinstance(resultado, str):
        raise DatosFaltantes(
            f"Sin cobrado, lo que pagó ANSES se estima con el escenario «{base.nombre}», que no se "
            f"puede calcular: {resultado} Informá lo que cobró en cobrado."
        )
    inicial = resultado.haber_inicial
    cobrado = {alta: inicial}
    if hasta > alta:
        movilidad = calc.movilidad_legal(inicial, alta, hasta)
        cobrado |= {m.periodo: m.haber for m in movilidad.meses}
    return cobrado


def _comparar(
    e: Escenario,
    haberes: dict,
    s: SolicitudComparativo,
    cobrado: dict[str, Decimal],
    fechas: tuple[date, date],
    calc: Calculadora,
) -> EscenarioComparado:
    resultado = haberes[e.criterio_actualizacion]
    if isinstance(resultado, str):
        return EscenarioComparado(e, disponible=False, motivo=resultado)
    inicial = _inicial(resultado, e.tope_haber_maximo)
    fecha_reclamo, fecha_liquidacion = fechas
    try:
        liquidacion = calc.liquidar(
            SolicitudLiquidacion(
                periodo_alta=s.haber_inicial.periodo_alta,
                fecha_reclamo=fecha_reclamo,
                fecha_liquidacion=fecha_liquidacion,
                haber_inicial_judicial=inicial,
                cobrado=tuple(cobrado.items()),
                tramos_sentencia=e.tramos_sentencia,
                incluir_aguinaldo=s.incluir_aguinaldo,
                tope_declarado_inconstitucional=not e.tope_haber_maximo,
            )
        )
    except DatosFaltantes as falta:
        return EscenarioComparado(e, disponible=False, motivo=str(falta))
    ultimo = liquidacion.meses[-1]
    diferencia = ultimo.haber_reajustado - ultimo.haber_cobrado
    porcentual = None
    if ultimo.haber_cobrado > 0:
        porcentual = (diferencia / ultimo.haber_cobrado * 100).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
    return EscenarioComparado(
        e,
        disponible=True,
        haber_inicial=inicial,
        haber_final=ultimo.haber_reajustado,
        diferencia_mensual=diferencia,
        diferencia_porcentual=porcentual,
        capital=liquidacion.capital,
        intereses=liquidacion.intereses,
        total=liquidacion.total,
        quita_maxima=liquidacion.quita_maxima,
        supera_umbral=liquidacion.supera_umbral,
        tope_aplicado=liquidacion.tope_aplicado,
        trazabilidad=tuple(_pasos_del_haber(resultado, e)) + liquidacion.trazabilidad,
        advertencias=liquidacion.advertencias,
    )


def _sin_tope(mejor: EscenarioComparado) -> Escenario:
    e = mejor.escenario
    nombre = "Sin tope del haber máximo" if e.nombre == "Cálculo legal" else f"{e.nombre}, sin tope"
    return Escenario(
        nombre,
        e.criterio_actualizacion,
        tope_haber_maximo=False,
        tramos_sentencia=e.tramos_sentencia,
        descripcion=(
            f"Igual que «{e.nombre}», pero la sentencia invalida el tope del haber máximo "
            f"({NORMA_TOPE_MAXIMO}), por ejemplo porque la quita llega al 15 % de Rapisarda."
        ),
    )


def comparar_escenarios(s: SolicitudComparativo, calc: Calculadora) -> ResultadoComparativo:
    _validar(s, calc)
    alta = s.haber_inicial.periodo_alta
    fecha_liquidacion = s.fecha_liquidacion or calc.ultima_fecha_tasa
    fecha_reclamo = s.fecha_reclamo or fecha_liquidacion
    if fecha_reclamo > fecha_liquidacion:
        raise ErrorDeSolicitud(
            f"fecha_reclamo ({formato.fecha(fecha_reclamo)}) es posterior a fecha_liquidacion "
            f"({formato.fecha(fecha_liquidacion)})."
        )
    if s.cobrado:
        hasta = max(p for p, _ in s.cobrado)
    else:
        hasta = min(f"{fecha_liquidacion:%Y-%m}", calc.ultimo_periodo)
    if hasta < alta:
        raise ErrorDeSolicitud(
            f"La liquidación ({_mm_aaaa(hasta)}) es anterior al alta ({_mm_aaaa(alta)})."
        )

    propuestos = not s.escenarios
    if propuestos:
        escenarios, no_aplican = proponer_escenarios(s.haber_inicial)
    else:
        escenarios = [
            e if e.descripcion else replace(e, descripcion=describir(e)) for e in s.escenarios
        ]
        no_aplican = []
    haberes = _haberes(s.haber_inicial, calc, {e.criterio_actualizacion for e in escenarios})

    if s.cobrado:
        cobrado = dict(sorted(s.cobrado))
    else:
        cobrado = _cobrado_estimado(escenarios[0], haberes, alta, hasta, calc)

    fechas = (fecha_reclamo, fecha_liquidacion)
    comparados = [_comparar(e, haberes, s, cobrado, fechas, calc) for e in escenarios]
    disponibles = [c for c in comparados if c.disponible]
    if propuestos and disponibles and len(comparados) < MAX_ESCENARIOS:
        recorta = any(c.tope_aplicado for c in disponibles) or any(
            not isinstance(r, str) and r.tope_aplicado == "maximo" for r in haberes.values()
        )
        if recorta:
            mejor = max(disponibles, key=lambda c: c.total)
            comparados.append(_comparar(_sin_tope(mejor), haberes, s, cobrado, fechas, calc))
            disponibles = [c for c in comparados if c.disponible]
        else:
            no_aplican.append(
                NoAplica(
                    "Sin tope del haber máximo",
                    "El tope del haber máximo no recorta ningún mes en estos escenarios.",
                )
            )

    mayor = max(disponibles, key=lambda c: c.total, default=None)
    mayor_total = mayor.escenario.nombre if mayor is not None and mayor.total > 0 else None

    cobrado_final = cobrado[hasta]
    base = escenarios[0]
    pasos = [_paso_cobrado(s, base, cobrado, alta, hasta)]
    advertencias = _advertencias(s, base, haberes, fecha_liquidacion)
    return ResultadoComparativo(
        periodo_alta=alta,
        periodo_hasta=hasta,
        fecha_reclamo=fecha_reclamo,
        fecha_liquidacion=fecha_liquidacion,
        cobrado_estimado=not s.cobrado,
        cobrado_final=cobrado_final,
        escenarios=tuple(comparados),
        no_aplican=tuple(no_aplican),
        mayor_total=mayor_total,
        trazabilidad=tuple(pasos),
        advertencias=tuple(advertencias),
        version_datos=calc.version_datos,
    )


def _paso_cobrado(
    s: SolicitudComparativo, base: Escenario, cobrado: dict, alta: str, hasta: str
) -> Paso:
    final = cobrado[hasta]
    if s.cobrado:
        return Paso(
            paso="Lo que pagó ANSES",
            valor=str(final),
            unidad="pesos",
            formula=(
                f"{len(cobrado)} meses informados, de {_mm_aaaa(min(cobrado))} a "
                f"{_mm_aaaa(hasta)}; en {_mm_aaaa(hasta)}, {formato.pesos(final)}"
            ),
            norma="Haberes percibidos que informa la solicitud",
        )
    return Paso(
        paso="Lo que pagó ANSES (estimado)",
        valor=str(final),
        unidad="pesos",
        formula=(
            f"{formato.pesos(cobrado[alta])} en {_mm_aaaa(alta)}, el haber inicial de "
            f"«{base.nombre}» con los topes, movido con la movilidad legal hasta "
            f"{_mm_aaaa(hasta)}: {formato.pesos(final)}"
        ),
        norma="Ley 24.241 art. 32 · movilidad legal de cada período",
    )


def _advertencias(
    s: SolicitudComparativo, base: Escenario, haberes: dict, fecha_liquidacion: date
) -> list[str]:
    avisos = []
    if not s.cobrado:
        avisos.append(
            f"Lo que pagó ANSES se estimó con «{base.nombre}»: su haber inicial con los topes y la "
            "movilidad legal de cada mes. Si ANSES paga otro haber, informá lo cobrado para un "
            "retroactivo exacto."
        )
    if s.fecha_reclamo is None:
        avisos.append(
            "Sin fecha de reclamo, se toma la de liquidación "
            f"({formato.fecha(fecha_liquidacion)}): es lo que se reclamaría ese día, con los dos "
            "años anteriores."
        )
    if s.fecha_liquidacion is None:
        avisos.append(
            f"Sin fecha de liquidación, los intereses corren hasta el "
            f"{formato.fecha(fecha_liquidacion)}, el último día con tasa pasiva cargada."
        )
    vistos = set(avisos)
    for resultado in haberes.values():
        if isinstance(resultado, str):
            continue
        for aviso in resultado.advertencias:
            if aviso not in vistos:
                vistos.add(aviso)
                avisos.append(aviso)
    return avisos
