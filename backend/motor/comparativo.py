"""Comparativo de escenarios: qué paga cada criterio y cada fallo para el mismo caso (T-70).

Cada escenario combina tres opciones que el motor ya calcula por separado:

- el criterio de actualización de las remuneraciones (oficial o ISBIC hasta 02/2009);
- el tope del haber máximo (Ley 24.463 art. 9 inc. 3): aplicado o invalidado por la sentencia;
- los tramos de sentencia que reemplazan la movilidad legal (Badaro, Ley 27.426 recalculada);
- en un régimen especial, la movilidad propia del régimen, que sigue la remuneración del cargo en
  lugar de la movilidad general (T-125). Va con la serie `remuneraciones_cargo`.

Para cada uno se calcula el haber inicial y se liquida la sentencia contra lo que pagó ANSES, con
las mismas reglas de /v1/liquidacion: piso legal, tope, prescripción bienal, aguinaldo e
intereses a tasa pasiva. El comparativo no agrega criterios propios: solo compone esos cálculos.

Compara el haber ordinario. El bono previsional se informa aparte, con lo cobrado y con el haber de
cada escenario, y no entra en la diferencia ni en el retroactivo (motor/bono_comparado.py).

Sin `cobrado`, lo que pagó ANSES se estima con el primer escenario (el cálculo legal en la
propuesta): su haber inicial con los topes y la movilidad legal de cada mes. Así el escenario
legal da diferencia cero y los demás muestran cuánto se reclamaría.
"""

from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from motor import criterios, formato
from motor.actualizacion import DatosFaltantes
from motor.bono_comparado import (
    BonoDelEscenario,
    BonoDeUnaParte,
    GarantiasDelMes,
    aviso_sin_cargar,
    bono_de_una_parte,
    motivo_sin_bono,
)
from motor.liquidacion import ResultadoLiquidacion, SolicitudLiquidacion
from motor.movilidad import FIN_BADARO, ResultadoMovilidad, Tramo
from motor.movilidad_especial import NORMAS, MovilidadRegimenEspecial
from motor.regimenes_especiales import DEFINICIONES
from motor.tipos import (
    ErrorDeSolicitud,
    Paso,
    ResultadoHaberInicial,
    SolicitudHaberInicial,
    dentro_de,
    texto_decimal,
    texto_monto,
    ubicar,
)
from motor.topes import TopeEnLaLiquidacion
from motor.topes_del_haber import TopeMedido
from tablas.periodos import sumar_meses

MAX_ESCENARIOS = 8
INICIO_BADARO = "2002-01"
INICIO_2020 = "2020-01"
FIN_2020 = "2020-12"
FIN_GALLETA = "2024-06"
CORTE_ISBIC = "2009-03"
"""Las remuneraciones desde marzo 2009 se actualizan igual con los dos criterios (Ley 26.417)."""

NORMA_TOPE_MAXIMO = "Ley 24.463 art. 9 inc. 3"
MOVILIDAD_DEL_REGIMEN = "Movilidad del régimen especial"
SIN_MOVILIDAD_DEL_REGIMEN = (
    "El haber sale de la simultaneidad de la Ley 26.508: el adicional depende de los años y no hay "
    "una regla leída para moverlo con la remuneración del cargo."
)
SIN_MOVILIDAD_CON_PRORRATA = (
    "El haber sale de la prorrata tempore de la Ley 24.018 art. 10 bis: con más años en el régimen "
    "general, rige una sola movilidad, la general (Res. SSS 10/2020 anexo I pt. 4 g)."
)
PAGO_DE_ANSES = {
    "docente": (
        "ANSES mueve el haber docente con el RIPDOC, un índice promedio del sector (Res. SSS "
        "30/2011 art. 5)"
    ),
    "docente_universitario": (
        "ANSES mueve el haber universitario con el aumento salarial acordado para el sector (Res. "
        "SSS 33/2009 art. 2)"
    ),
}
"""Cómo mueve ANSES el haber de los docentes, que no es la movilidad general."""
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
    movilidad_regimen_especial: bool = False
    """El haber sigue la remuneración del cargo, con la movilidad propia del régimen especial."""


@dataclass(frozen=True)
class SolicitudComparativo:
    haber_inicial: SolicitudHaberInicial
    fecha_reclamo: date | None = None
    fecha_liquidacion: date | None = None
    cobrado: tuple[tuple[str, Decimal], ...] = ()
    escenarios: tuple[Escenario, ...] = ()
    incluir_aguinaldo: bool = True
    remuneraciones_cargo: tuple[tuple[str, Decimal], ...] = ()
    """(período, remuneración del cargo) de cada mes en que cambia, para el régimen especial."""


@dataclass(frozen=True)
class Calculadora:
    """Los cálculos del motor ya compuestos con las tablas (lo arma la capa HTTP)."""

    haber_inicial: Callable[[SolicitudHaberInicial], ResultadoHaberInicial]
    movilidad_legal: Callable[[Decimal, str, str], ResultadoMovilidad]
    liquidar: Callable[[SolicitudLiquidacion], ResultadoLiquidacion]
    garantias: GarantiasDelMes
    ultimo_bono: str
    """Último mes con el decreto del bono cargado."""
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
    tope: TopeEnLaLiquidacion | None = None
    topes_del_haber: tuple[TopeMedido, ...] | None = None
    """Los cinco topes del haber inicial. None si no sale de esa cuenta."""
    trazabilidad: tuple[Paso, ...] = ()
    advertencias: tuple[str, ...] = ()
    criterios_aplicados: frozenset[str] = frozenset()
    """Los criterios de interpretación de su haber inicial, de su liquidación y de su bono."""
    reclamados: tuple[tuple[str, Decimal], ...] = ()
    """(período, haber a pagar) de cada mes que se reclama, para el bono."""
    bono: BonoDelEscenario | None = None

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
        if e.movilidad_regimen_especial:
            datos["movilidad_regimen_especial"] = True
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
            "tope": self.tope.a_contrato(),
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
            "criterios_aplicados": sorted(self.criterios_aplicados),
        }
        if self.diferencia_porcentual is not None:
            datos["diferencia_porcentual"] = texto_decimal(self.diferencia_porcentual)
        if self.topes_del_haber is not None:
            datos["topes_del_haber"] = [t.a_contrato() for t in self.topes_del_haber]
        if self.bono is not None:
            datos["bono"] = self.bono.a_contrato()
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
    bono_cobrado: BonoDeUnaParte | None = None
    """El bono que corresponde con lo que pagó ANSES en los meses que se reclaman."""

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
        if self.bono_cobrado is not None:
            datos["bono"] = self.bono_cobrado.a_contrato()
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


def _del_regimen(s: SolicitudHaberInicial) -> Escenario:
    norma, _ = NORMAS[s.regimen]
    return Escenario(
        MOVILIDAD_DEL_REGIMEN,
        descripcion=(
            f"El haber sigue la remuneración del cargo en actividad ({norma}), en lugar de la "
            "movilidad general. Cada mes se recalcula el suplemento contra el haber general."
        ),
        movilidad_regimen_especial=True,
    )


def _es_simultaneidad(s: SolicitudHaberInicial) -> bool:
    return s.regimen_especial is not None and s.regimen_especial.simultaneidad is not None


def _sin_movilidad_del_regimen(
    s: SolicitudHaberInicial, resultado: ResultadoHaberInicial
) -> str | None:
    """Por qué el haber de ese cálculo no se mueve con el cargo; None si se mueve."""
    if _es_simultaneidad(s):
        return SIN_MOVILIDAD_DEL_REGIMEN
    especial = resultado.regimen_especial
    if especial is not None and especial.prorrata_tempore is not None:
        return SIN_MOVILIDAD_CON_PRORRATA
    return None


def proponer_escenarios(
    s: SolicitudHaberInicial, con_remuneraciones_cargo: bool = False
) -> tuple[list[Escenario], list[NoAplica]]:
    """Los escenarios que aplican al caso, con el cálculo legal primero.

    `con_remuneraciones_cargo`: la solicitud trae la serie del cargo del régimen especial.
    """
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
    if con_remuneraciones_cargo and _es_simultaneidad(s):
        no_aplican.append(NoAplica(MOVILIDAD_DEL_REGIMEN, SIN_MOVILIDAD_DEL_REGIMEN))
    elif con_remuneraciones_cargo:
        escenarios.append(_del_regimen(s))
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
    elif e.movilidad_regimen_especial:
        partes.append("Movilidad propia del régimen especial, con la remuneración del cargo.")
    else:
        partes.append("Movilidad legal de cada período.")
    if not e.tope_haber_maximo:
        partes.append(f"Sin el tope del haber máximo ({NORMA_TOPE_MAXIMO}).")
    return " ".join(partes)


def _validar(s: SolicitudComparativo, calc: Calculadora) -> None:
    if len(s.escenarios) > MAX_ESCENARIOS:
        raise ErrorDeSolicitud(
            f"Se comparan hasta {MAX_ESCENARIOS} escenarios por solicitud.", "escenarios"
        )
    nombres = [e.nombre for e in s.escenarios]
    repetidos = sorted({n for n in nombres if nombres.count(n) > 1})
    if repetidos:
        segundo = next(i for i, n in enumerate(nombres) if n in nombres[:i])
        raise ErrorDeSolicitud(
            f"Hay escenarios con el mismo nombre: {', '.join(repetidos)}.",
            f"escenarios.{segundo}.nombre",
        )
    for i, e in enumerate(s.escenarios):
        if e.criterio_actualizacion not in CRITERIOS:
            raise ErrorDeSolicitud(
                f"Criterio de actualización desconocido en «{e.nombre}»: "
                f"{e.criterio_actualizacion}.",
                f"escenarios.{i}.criterio_actualizacion",
            )
    cobrados: set[str] = set()
    for i, (periodo, _) in enumerate(s.cobrado):
        # Va acá porque la liquidación de cada escenario ya recibe un solo importe por mes.
        if periodo in cobrados:
            raise ErrorDeSolicitud(
                f"Los haberes cobrados repiten el período {periodo}.", f"cobrado.{i}.periodo"
            )
        cobrados.add(periodo)
    _validar_regimen_especial(s)


def _validar_regimen_especial(s: SolicitudComparativo) -> None:
    especial = s.haber_inicial.regimen in DEFINICIONES
    if s.remuneraciones_cargo and not especial:
        raise ErrorDeSolicitud(
            "Las remuneraciones del cargo van solo con un régimen especial: el régimen general se "
            "mueve con la movilidad de la ley.",
            "remuneraciones_cargo",
        )
    for i, e in enumerate(s.escenarios):
        if not e.movilidad_regimen_especial:
            continue
        if not especial:
            raise ErrorDeSolicitud(
                f"«{e.nombre}» pide la movilidad de un régimen especial y el caso es del régimen "
                "general.",
                f"escenarios.{i}.movilidad_regimen_especial",
            )
        if not s.remuneraciones_cargo:
            raise ErrorDeSolicitud(
                f"«{e.nombre}» necesita las remuneraciones del cargo: la movilidad del régimen "
                "sigue la remuneración del cargo en actividad.",
                "remuneraciones_cargo",
            )
        if e.tramos_sentencia:
            raise ErrorDeSolicitud(
                f"«{e.nombre}» combina la movilidad del régimen especial con tramos de la "
                "sentencia: el haber del régimen sigue la remuneración del cargo, no la movilidad "
                "que reemplazan los tramos.",
                f"escenarios.{i}.tramos_sentencia",
            )
        if not e.tope_haber_maximo:
            raise ErrorDeSolicitud(
                f"«{e.nombre}» quita el tope del haber máximo y pide la movilidad del régimen "
                "especial: ese tope no se aplica al haber del régimen.",
                f"escenarios.{i}.tope_haber_maximo",
            )


def _haberes(
    s: SolicitudHaberInicial, calc: Calculadora, actualizaciones: set[str]
) -> tuple[dict, dict[str, frozenset[str]]]:
    """Haber inicial con cada criterio de actualización, o el motivo por el que no se puede
    calcular, y los criterios de interpretación que usó cada uno."""
    haberes: dict[str, ResultadoHaberInicial | str] = {}
    aplicados: dict[str, frozenset[str]] = {}
    for actualizacion in sorted(actualizaciones):
        with criterios.registrar() as usados:
            try:
                with dentro_de("haber_inicial"):
                    haberes[actualizacion] = calc.haber_inicial(
                        replace(s, criterio_actualizacion=actualizacion)
                    )
            except DatosFaltantes as falta:
                haberes[actualizacion] = str(falta)
        aplicados[actualizacion] = frozenset(usados)
    return haberes, aplicados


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
            "Sin los haberes cobrados, lo que pagó ANSES se estima con el escenario "
            f"«{base.nombre}», que no se puede calcular: {resultado} Cargá los haberes cobrados."
        )
    inicial = resultado.haber_inicial
    cobrado = {alta: inicial}
    if hasta > alta:
        movilidad = calc.movilidad_legal(inicial, alta, hasta)
        cobrado |= {m.periodo: m.haber for m in movilidad.meses}
    return cobrado


def _movilidad_del_regimen(
    e: Escenario, resultado: ResultadoHaberInicial, s: SolicitudComparativo
) -> MovilidadRegimenEspecial | None:
    """Los datos de la movilidad propia, tomados del haber inicial del régimen especial."""
    if not e.movilidad_regimen_especial:
        return None
    r = resultado.regimen_especial
    datos = MovilidadRegimenEspecial(
        regimen=r.regimen,
        haber_general_inicial=r.haber_general_otorgado,
        remuneraciones_cargo=s.remuneraciones_cargo,
        deduccion="sin_deduccion" not in r.titulo_ejecucion,
    )
    if datos.proporcional:
        datos = replace(datos, haber_regimen_inicial=r.haber_regimen)
    return datos


def _en_el_comparativo(
    s: SolicitudComparativo, posicion: int | None
) -> Callable[[str], str | None]:
    """De dónde sale cada dato de la liquidación de un escenario. `posicion` es la del escenario en
    la solicitud; None si lo propone la API. Un dato que calcula el comparativo no tiene campo."""

    def ruta(campo: str) -> str | None:
        raiz, _, resto = campo.partition(".")
        if raiz == "periodo_alta":
            return "haber_inicial.periodo_alta"
        if raiz in ("fecha_reclamo", "fecha_liquidacion"):
            return raiz
        if raiz == "tramos_sentencia" and posicion is not None:
            return f"escenarios.{posicion}.{campo}"
        if raiz == "regimen_especial" and resto.startswith("remuneraciones_cargo"):
            return resto
        if raiz == "cobrado" and s.cobrado:
            if not resto:
                return raiz
            # La liquidación recibe los meses ordenados.
            posiciones = sorted(range(len(s.cobrado)), key=lambda i: s.cobrado[i])
            mes, _, dato = resto.partition(".")
            return f"cobrado.{posiciones[int(mes)]}.{dato}"
        return None

    return ruta


def _comparar(
    e: Escenario,
    haberes: dict,
    aplicados: dict[str, frozenset[str]],
    s: SolicitudComparativo,
    cobrado: dict[str, Decimal],
    fechas: tuple[date, date],
    calc: Calculadora,
    posicion: int | None = None,
) -> EscenarioComparado:
    resultado = haberes[e.criterio_actualizacion]
    if isinstance(resultado, str):
        return EscenarioComparado(e, disponible=False, motivo=resultado)
    if e.movilidad_regimen_especial:
        motivo = _sin_movilidad_del_regimen(s.haber_inicial, resultado)
        if motivo is not None:
            return EscenarioComparado(e, disponible=False, motivo=motivo)
    inicial = _inicial(resultado, e.tope_haber_maximo)
    fecha_reclamo, fecha_liquidacion = fechas
    solicitud = SolicitudLiquidacion(
        periodo_alta=s.haber_inicial.periodo_alta,
        fecha_reclamo=fecha_reclamo,
        fecha_liquidacion=fecha_liquidacion,
        haber_inicial_judicial=inicial,
        cobrado=tuple(cobrado.items()),
        tramos_sentencia=e.tramos_sentencia,
        incluir_aguinaldo=s.incluir_aguinaldo,
        tope_declarado_inconstitucional=not e.tope_haber_maximo,
        regimen_especial=_movilidad_del_regimen(e, resultado, s),
    )
    try:
        with ubicar(_en_el_comparativo(s, posicion)), criterios.registrar() as usados:
            liquidacion = calc.liquidar(solicitud)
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
        tope=liquidacion.tope,
        topes_del_haber=(
            resultado.topes.medir(con_maximo=e.tope_haber_maximo)
            if resultado.topes is not None
            else None
        ),
        # Sin los valores oficiales: con ocho escenarios, el resultado no entraría en el caso.
        trazabilidad=tuple(
            replace(p, insumos=())
            for p in (*_pasos_del_haber(resultado, e), *liquidacion.trazabilidad)
        ),
        advertencias=liquidacion.advertencias,
        criterios_aplicados=aplicados[e.criterio_actualizacion] | usados,
        reclamados=tuple(
            (m.periodo, m.haber_reajustado) for m in liquidacion.meses if not m.prescripto
        ),
    )


def _con_bono(
    comparados: list[EscenarioComparado],
    s: SolicitudHaberInicial,
    haberes: dict,
    cobrado: dict[str, Decimal],
    calc: Calculadora,
) -> tuple[list[EscenarioComparado], BonoDeUnaParte | None, str | None]:
    """Suma a cada escenario el bono de los meses que se reclaman. También devuelve el de lo que
    pagó ANSES y, si no se puede comparar o falta cargar algún mes, el aviso."""
    primero = next((c for c in comparados if c.reclamados), None)
    if primero is None:
        return comparados, None, None
    # El derecho al suplemento sale de los servicios: es el mismo con los dos criterios.
    resultado = haberes[primero.escenario.criterio_actualizacion]
    motivo = motivo_sin_bono(s, resultado)
    if motivo is not None:
        return comparados, None, motivo

    def parte(de_cada_mes: dict[str, Decimal]) -> BonoDeUnaParte:
        return bono_de_una_parte(
            de_cada_mes, resultado.con_suplemento, calc.garantias, calc.ultimo_bono
        )

    de_anses = parte({p: cobrado[p] for p, _ in primero.reclamados})
    aviso = aviso_sin_cargar(calc.ultimo_bono) if max(cobrado) > calc.ultimo_bono else None
    if not de_anses.meses:
        return comparados, None, aviso
    con_bono = []
    for c in comparados:
        if c.disponible:
            with criterios.registrar() as usados:
                bono = BonoDelEscenario(parte(dict(c.reclamados)), de_anses)
            c = replace(c, bono=bono, criterios_aplicados=c.criterios_aplicados | usados)
        con_bono.append(c)
    return con_bono, de_anses, aviso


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


def _sin_los_que_no_se_mueven(
    s: SolicitudHaberInicial,
    escenarios: list[Escenario],
    no_aplican: list[NoAplica],
    haberes: dict,
) -> tuple[list[Escenario], list[NoAplica]]:
    """Saca de la propuesta la movilidad del régimen si el haber calculado no se mueve con el cargo:
    solo el cálculo dice si el magistrado va a prorrata (T-182)."""
    quedan, salen = [], []
    for e in escenarios:
        resultado = haberes[e.criterio_actualizacion]
        motivo = None
        if e.movilidad_regimen_especial and not isinstance(resultado, str):
            motivo = _sin_movilidad_del_regimen(s, resultado)
        if motivo is None:
            quedan.append(e)
        else:
            salen.append(NoAplica(e.nombre, motivo))
    return quedan, [*salen, *no_aplican]


def comparar_escenarios(s: SolicitudComparativo, calc: Calculadora) -> ResultadoComparativo:
    _validar(s, calc)
    alta = s.haber_inicial.periodo_alta
    fecha_liquidacion = s.fecha_liquidacion or calc.ultima_fecha_tasa
    fecha_reclamo = s.fecha_reclamo or fecha_liquidacion
    if fecha_reclamo > fecha_liquidacion:
        raise ErrorDeSolicitud(
            f"La fecha del reclamo ({formato.fecha(fecha_reclamo)}) es posterior a la de la "
            f"liquidación ({formato.fecha(fecha_liquidacion)}).",
            "fecha_reclamo",
        )
    if s.cobrado:
        hasta = max(p for p, _ in s.cobrado)
    else:
        hasta = min(f"{fecha_liquidacion:%Y-%m}", calc.ultimo_periodo)
    if hasta < alta:
        fin = "cobrado" if s.cobrado else "fecha_liquidacion"
        raise ErrorDeSolicitud(
            f"La liquidación ({_mm_aaaa(hasta)}) es anterior al alta ({_mm_aaaa(alta)}).",
            fin if s.cobrado or s.fecha_liquidacion else "haber_inicial.periodo_alta",
        )

    propuestos = not s.escenarios
    if propuestos:
        escenarios, no_aplican = proponer_escenarios(s.haber_inicial, bool(s.remuneraciones_cargo))
    else:
        escenarios = [
            e if e.descripcion else replace(e, descripcion=describir(e)) for e in s.escenarios
        ]
        no_aplican = []
    haberes, aplicados = _haberes(
        s.haber_inicial, calc, {e.criterio_actualizacion for e in escenarios}
    )

    if propuestos:
        escenarios, no_aplican = _sin_los_que_no_se_mueven(
            s.haber_inicial, escenarios, no_aplican, haberes
        )

    if s.cobrado:
        cobrado = dict(sorted(s.cobrado))
    else:
        cobrado = _cobrado_estimado(escenarios[0], haberes, alta, hasta, calc)

    fechas = (fecha_reclamo, fecha_liquidacion)
    comparados = [
        _comparar(
            e, haberes, aplicados, s, cobrado, fechas, calc, posicion=None if propuestos else i
        )
        for i, e in enumerate(escenarios)
    ]
    disponibles = [c for c in comparados if c.disponible]
    # La movilidad del régimen no lleva el tope: «sin tope» sale de los demás escenarios.
    con_tope = [c for c in disponibles if not c.escenario.movilidad_regimen_especial]
    if propuestos and con_tope and len(comparados) < MAX_ESCENARIOS:
        recorta = any(c.tope.aplicado for c in con_tope) or any(
            not isinstance(r, str) and r.tope_aplicado == "maximo" for r in haberes.values()
        )
        if recorta:
            mejor = max(con_tope, key=lambda c: c.total)
            comparados.append(
                _comparar(_sin_tope(mejor), haberes, aplicados, s, cobrado, fechas, calc)
            )
            disponibles = [c for c in comparados if c.disponible]
        else:
            no_aplican.append(
                NoAplica(
                    "Sin tope del haber máximo",
                    "El tope del haber máximo no recorta ningún mes en estos escenarios.",
                )
            )

    comparados, bono_cobrado, sin_bono = _con_bono(
        comparados, s.haber_inicial, haberes, cobrado, calc
    )
    mayor = max(disponibles, key=lambda c: c.total, default=None)
    mayor_total = mayor.escenario.nombre if mayor is not None and mayor.total > 0 else None

    cobrado_final = cobrado[hasta]
    base = escenarios[0]
    pasos = [_paso_cobrado(s, base, cobrado, alta, hasta)]
    del_regimen = next((e for e in escenarios if e.movilidad_regimen_especial), None)
    advertencias = _advertencias(s, base, haberes, fecha_liquidacion, del_regimen)
    if sin_bono is not None:
        advertencias.append(sin_bono)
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
        bono_cobrado=bono_cobrado,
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
    s: SolicitudComparativo,
    base: Escenario,
    haberes: dict,
    fecha_liquidacion: date,
    del_regimen: Escenario | None,
) -> list[str]:
    avisos = []
    if not s.cobrado:
        avisos.append(
            f"Lo que pagó ANSES se estimó con «{base.nombre}»: su haber inicial con los topes y la "
            "movilidad legal de cada mes. Si ANSES paga otro haber, informá lo cobrado para un "
            "retroactivo exacto."
        )
    if not s.cobrado and del_regimen is not None:
        pago = PAGO_DE_ANSES.get(
            s.haber_inicial.regimen, "ANSES puede mover este haber con la remuneración del cargo"
        )
        avisos.append(
            f"La diferencia de «{del_regimen.nombre}» es contra la movilidad general. {pago}: sin "
            "lo cobrado, el retroactivo no es el que se reclamaría."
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
        caja = [resultado.reciprocidad.explicacion] if resultado.reciprocidad else []
        for aviso in (*caja, *resultado.advertencias):
            if aviso not in vistos:
                vistos.add(aviso)
                avisos.append(aviso)
    return avisos
