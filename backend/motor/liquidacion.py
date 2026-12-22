"""Liquidación de una sentencia de reajuste: retroactivo mes a mes e intereses.

Sigue el orden del informe técnico (sección "Retroactivos, intereses, topes, prescripción y
Ganancias"):

1. Haber reajustado: el haber inicial de la sentencia, movido con la movilidad de cada mes (la legal
   o la de los tramos que ordene la sentencia). Los aumentos generales que un tramo reemplaza (como
   el suplemento del Decreto 1199/2004 y el 11 % del Decreto 764/2006 en Badaro) no se suman: están
   en lo cobrado, así que la diferencia los descuenta una sola vez.
   Piso legal: desde el primer tramo recalculado (la Ley 27.426 por sentencia, como en Galleta),
   cada mes se paga el mayor entre la curva de la sentencia y la movilidad legal aplicada al haber
   de la sentencia del mes anterior al tramo.
2. Tope del haber máximo (Ley 24.463, art. 9 inc. 3), salvo que la sentencia lo haya invalidado. Se
   informa la mayor quita: si llega al 15 % (umbral de Rapisarda) se puede plantear su
   inconstitucionalidad.
3. Diferencia mensual: haber a pagar menos el haber ordinario cobrado (sin el suplemento ni los
   bonos), nunca negativa. En junio y diciembre se suma la diferencia de aguinaldo: 50 % de esa
   diferencia ordinaria, proporcional a los meses del semestre desde el alta. El suplemento del
   art. 125 bis cobrado se descuenta de la diferencia del mes, porque el haber reajustado lo
   absorbe (Res. SSS 25-E/2017, anexo, punto 4), pero no del aguinaldo: no integra su base. El
   bono no entra en la diferencia ni en el aguinaldo porque no se computa para ningún otro
   concepto (#110). Ejemplo: debido 120, cobrado 90 y suplemento 10 dan 20 en el mes y 15 de
   aguinaldo.
   Con zona austral (T-77), lo cobrado va sin la bonificación de la Ley 19.485 y la diferencia (la
   del mes, ya sin el suplemento, y la del aguinaldo) suma la bonificación: × (coeficiente del mes
   − 1). Así la diferencia es la del haber bonificado menos lo cobrado bonificado.
   Del resultado se restan, una sola vez y sin pasar de cero, los subsidios y bonos cobrados si el
   fallo los abarca (solo en los meses de sus tramos, el lapso que manda recalcular y conciliar) y
   los pagos que ANSES ya reconoció por ese mes.
4. Prescripción bienal (Ley 18.037, art. 82): se pagan los meses desde max(alta, reclamo − 24).
   Régimen especial (T-125): con `regimen_especial`, el haber de cada mes es el haber general con su
   movilidad más el suplemento hasta el haber del régimen, que sigue la remuneración del cargo
   (motor/movilidad_especial.py). No lleva el tope del haber máximo, como en el haber inicial: en
   docentes, universitarios e investigadores rige la deducción del art. 9 ap. 2.
5. Intereses a tasa pasiva del BCRA (Spitale): cada diferencia se multiplica por el índice a la
   fecha de liquidación dividido por el índice al último día de su mes. Con `tasa` de ARCA, el
   interés es simple, con la tasa de cada período (motor/criterios_interes.py).

El haber máximo de cada mes se encadena desde el de septiembre 2004 con la movilidad oficial,
igual que lo hace ANSES; desde julio 2024 se toma de montos_mensuales.csv. La cadena reproduce al
centavo los máximos que publicaron los decretos de 2006 a 2008, las resoluciones de 2009 a 2017 y el
de julio 2024. De abril 1995 a agosto 2004 no hubo movilidad: rige el mismo máximo de $ 3.100 (Ley
24.463 art. 9 inc. 3).
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from motor import criterios, formato
from motor.actualizacion import DatosFaltantes
from motor.criterios_interes import (
    AVISO_ADICIONAL,
    AVISO_ARCA,
    FUENTE_ARCA,
    FUENTE_URL_ARCA,
    NORMA_ARCA,
    PASIVA_BCRA,
    TASAS,
    AdicionalDelTitulo,
    Tasa,
    TasaDeArca,
    normas_aplicadas,
    paso_del_adicional,
    tasa_de_interes,
)
from motor.insumos import Insumo, MontosDe, Uso, de_los_meses, insumo, reunir
from motor.movilidad import (
    INICIO_DNU_274,
    LEYES,
    ResultadoMovilidad,
    Tramo,
    calcular_movilidad,
    formula_legal,
    haberes_maximos,
    insumos_de_badaro,
    movilidad_oficial,
    nombre_de_periodo,
)
from motor.movilidad_especial import (
    FUENTE_CARGO,
    NORMAS,
    MesRegimenEspecial,
    MovilidadRegimenEspecial,
    norma_deduccion,
)
from motor.pagos_a_cuenta import (
    FUENTE_INSSJP,
    FUENTE_PAGOS,
    FUENTE_URL_INSSJP,
    FUENTE_URL_PAGOS,
    MAXIMO_PAGOS,
    NORMA_INSSJP,
    NORMA_PAGOS,
    REGIMENES_APORTE,
    Imputacion,
    PagoACuenta,
    aporte_de_la_diferencia,
    imputar_pagos,
)
from motor.regimenes_especiales import DEFINICIONES
from motor.tipos import ErrorDeSolicitud, Paso, texto_decimal, texto_monto, ubicar
from motor.topes import UMBRAL_RAPISARDA, QuitaDelTope, TopeEnLaLiquidacion
from motor.zona_austral import AVISO_ZONA_LIQUIDACION
from tablas import SinDatos, TablaMontos
from tablas.badaro import FUENTE as FUENTE_PAUTA
from tablas.badaro import FUENTE_INDEC, TablaBadaro, cargar_badaro
from tablas.badaro import FUENTE_URL as FUENTE_URL_BADARO
from tablas.indices import Serie
from tablas.movilidad import TablaMovilidadHistorica
from tablas.periodos import sumar_meses
from tablas.tasa_pasiva import FUENTE, FUENTE_URL, VARIABLE_BCRA, TasaPasiva, ultimo_dia
from tablas.tasas_arca import TablaTasasArca
from tablas.zona_austral import ZONAS, ZonaAustralDesde, tabla_zona_austral

MESES_PRESCRIPCION = 24
DIGITOS_COEFICIENTE = Decimal("0.000001")
MESES_AGUINALDO = {"06", "12"}
AVISO_REGIMEN_ESPECIAL = (
    "El haber del régimen especial no lleva el tope del haber máximo (Ley 24.463 art. 9 inc. 3): "
    "el tope va sobre el haber general, antes de sumar el suplemento, como en el haber inicial."
)


@dataclass(frozen=True)
class PagoReconocido:
    """Importe que ANSES ya pagó o reconoció a cuenta de la diferencia de un mes."""

    periodo: str
    monto: Decimal
    concepto: str


@dataclass(frozen=True)
class SolicitudLiquidacion:
    periodo_alta: str
    fecha_reclamo: date
    fecha_liquidacion: date
    haber_inicial_judicial: Decimal
    cobrado: tuple[tuple[str, Decimal], ...]
    """(período, haber ordinario percibido, sin el suplemento del art. 125 bis ni bonos)."""
    tramos_sentencia: tuple[Tramo, ...] = ()
    incluir_aguinaldo: bool = True
    tope_declarado_inconstitucional: bool = False
    subsidios: tuple[tuple[str, Decimal], ...] = ()
    """(período, subsidios y bonos cobrados aparte del haber)."""
    fallo_abarca_subsidios: bool = False
    """La sentencia computa los subsidios cobrados como pago a cuenta."""
    pagos_reconocidos: tuple[PagoReconocido, ...] = ()
    suplementos: tuple[tuple[str, Decimal], ...] = ()
    """(período, suplemento del art. 125 bis cobrado aparte del haber)."""
    aporte_inssjp: str | None = None
    """«general» o «ex_autonomo»: descuenta el aporte al INSSJP de las diferencias."""
    pagos_a_cuenta: tuple[PagoACuenta, ...] = ()
    """Pagos por fecha, imputados primero a intereses y después al capital."""
    zona_austral: str | None = None
    """Zona de residencia: la diferencia de cada mes suma la bonificación de la Ley 19.485."""
    tasa: str = PASIVA_BCRA
    """Tasa de los intereses: la pasiva del BCRA (Spitale) o una de ARCA (criterios_interes)."""
    adicional_titulo: AdicionalDelTitulo | None = None
    """El adicional mensual que ordena la sentencia, sobre la tasa pasiva (issue #290)."""
    minimo_garantizado: bool = False
    """El beneficio tiene derecho al haber mínimo (Ley 24.241 art. 125): el haber de la sentencia
    de cada mes no baja del mínimo del mes (criterio del issue #105)."""
    regimen_especial: MovilidadRegimenEspecial | None = None
    """El haber de la sentencia sigue la movilidad propia de un régimen especial (T-124)."""

    def en_la_sentencia(self, periodo: str) -> bool:
        """El mes está en un tramo de la sentencia; sin tramos, todos los meses lo están."""
        return not self.tramos_sentencia or any(
            t.desde <= periodo <= t.hasta for t in self.tramos_sentencia
        )


@dataclass(frozen=True)
class MesLiquidacion:
    periodo: str
    haber_reajustado: Decimal
    """Haber a pagar según la sentencia, después del tope si corresponde."""
    haber_cobrado: Decimal
    diferencia: Decimal
    aguinaldo: Decimal
    """Parte de la diferencia que corresponde al aguinaldo (junio y diciembre)."""
    prescripto: bool
    tope_aplicado: bool
    quita_tope: QuitaDelTope | None
    """Lo que el haber máximo le saca, se aplique o no. None si el haber no lleva ese tope."""
    coeficiente_interes: Decimal
    interes: Decimal
    total: Decimal
    haber_judicial: Decimal | None = None
    """Curva de la sentencia, antes del piso legal y del tope; solo si hay tramos."""
    piso_legal: Decimal | None = None
    """Movilidad legal sobre el haber de la sentencia; desde el primer tramo recalculado."""
    suplemento: Decimal | None = None
    """Suplemento del art. 125 bis cobrado en el mes, si se informó."""
    descuento_suplemento: Decimal | None = None
    """Parte del suplemento que se descuenta de la diferencia del mes (no del aguinaldo)."""
    subsidios: Decimal | None = None
    """Subsidios y bonos cobrados en el mes, si se informaron."""
    descuento_subsidios: Decimal | None = None
    """Parte de los subsidios que se descuenta; solo si el fallo los abarca (cero fuera de sus
    tramos)."""
    pago_reconocido: Decimal | None = None
    """Parte del pago reconocido que se descuenta en el mes."""
    aporte_inssjp: Decimal | None = None
    """Aporte al INSSJP de la diferencia del mes; solo si se pidió descontarlo."""
    bonificacion_zona_austral: Decimal | None = None
    """Bonificación de la diferencia del mes (y del aguinaldo); solo con zona austral."""
    coeficiente_zona: Decimal | None = None
    fila_zona: ZonaAustralDesde | None = None
    haber_minimo: Decimal | None = None
    """Con `minimo_garantizado`: el haber mínimo del mes, piso del haber de la sentencia."""
    regimen_especial: MesRegimenEspecial | None = None
    """Con `regimen_especial`: el detalle del haber del régimen. Falta en el mes del alta."""

    def a_contrato(self) -> dict:
        """Esquema MesLiquidacion del contrato."""
        mes: dict = {"periodo": self.periodo}
        if self.haber_judicial is not None:
            mes["haber_judicial"] = texto_monto(self.haber_judicial)
        if self.piso_legal is not None:
            mes["piso_legal"] = texto_monto(self.piso_legal)
        if self.haber_minimo is not None:
            mes["haber_minimo"] = texto_monto(self.haber_minimo)
        mes |= {
            "haber_reajustado": texto_monto(self.haber_reajustado),
            "haber_cobrado": texto_monto(self.haber_cobrado),
        }
        for campo in (
            "suplemento",
            "descuento_suplemento",
            "subsidios",
            "descuento_subsidios",
            "pago_reconocido",
            "bonificacion_zona_austral",
        ):
            valor = getattr(self, campo)
            if valor is not None:
                mes[campo] = texto_monto(valor)
        return (
            mes
            | {
                "diferencia": texto_monto(self.diferencia),
                "prescripto": self.prescripto,
                "tope_aplicado": self.tope_aplicado,
            }
            | (
                {"quita_tope": self.quita_tope.a_contrato()}
                if self.quita_tope is not None and self.quita_tope.perdida
                else {}
            )
            | {
                "coeficiente_interes": format(self.coeficiente_interes, "f"),
                "interes": texto_monto(self.interes),
                "total": texto_monto(self.total),
            }
            | (
                {"aporte_inssjp": texto_monto(self.aporte_inssjp)}
                if self.aporte_inssjp is not None
                else {}
            )
            | (
                {"regimen_especial": self.regimen_especial.a_contrato()}
                if self.regimen_especial is not None
                else {}
            )
        )


@dataclass(frozen=True)
class ResultadoLiquidacion:
    meses: tuple[MesLiquidacion, ...]
    capital: Decimal
    intereses: Decimal
    total: Decimal
    periodo_desde: str
    criterio_prescripcion: str
    tope: TopeEnLaLiquidacion
    trazabilidad: tuple[Paso, ...]
    advertencias: tuple[str, ...]
    version_datos: str
    aporte_inssjp: Decimal | None = None
    imputacion: Imputacion | None = None
    zona_austral: Decimal | None = None
    """Suma de las bonificaciones por zona austral de los meses que se pagan."""

    @property
    def neto(self) -> Decimal | None:
        """Lo que se cobra después de los pagos a cuenta y del aporte al INSSJP."""
        if self.aporte_inssjp is None:
            return None
        base = self.imputacion.saldo if self.imputacion else self.total
        return max(Decimal(0), base - self.aporte_inssjp)

    def a_contrato(self) -> dict:
        """Esquema LiquidacionResultado de contracts/openapi.yaml."""
        totales = {
            "capital": texto_monto(self.capital),
            "intereses": texto_monto(self.intereses),
            "total": texto_monto(self.total),
        }
        if self.zona_austral is not None:
            totales["bonificacion_zona_austral"] = texto_monto(self.zona_austral)
        if self.imputacion:
            totales["pagos_a_cuenta"] = texto_monto(self.imputacion.total_pagado)
            totales["saldo"] = texto_monto(self.imputacion.saldo)
        if self.aporte_inssjp is not None:
            totales["aporte_inssjp"] = texto_monto(self.aporte_inssjp)
            totales["neto"] = texto_monto(self.neto)
        resultado = {
            "meses": [m.a_contrato() for m in self.meses],
            "totales": totales,
            "prescripcion": {
                "periodo_desde": self.periodo_desde,
                "criterio": self.criterio_prescripcion,
            },
            "tope": self.tope.a_contrato(),
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
        }
        if self.imputacion:
            resultado["imputacion_pagos"] = self.imputacion.a_contrato()
        return resultado


def _periodo(fecha: date) -> str:
    return f"{fecha:%Y-%m}"


def _validar(s: SolicitudLiquidacion) -> dict[str, Decimal]:
    if s.haber_inicial_judicial <= 0:
        raise ErrorDeSolicitud(
            "El haber inicial de la sentencia tiene que ser mayor que cero.",
            "haber_inicial_judicial",
        )
    if s.fecha_reclamo > s.fecha_liquidacion:
        raise ErrorDeSolicitud(
            f"La fecha del reclamo ({formato.fecha(s.fecha_reclamo)}) es posterior a la de la "
            f"liquidación ({formato.fecha(s.fecha_liquidacion)}).",
            "fecha_reclamo",
        )
    cobrado: dict[str, Decimal] = {}
    posicion: dict[str, int] = {}
    for i, (periodo, monto) in sorted(enumerate(s.cobrado), key=lambda fila: fila[1]):
        if periodo in cobrado:
            raise ErrorDeSolicitud(
                f"Los haberes cobrados repiten el período {periodo}.", f"cobrado.{i}.periodo"
            )
        if monto < 0:
            raise ErrorDeSolicitud(
                f"El haber cobrado de {periodo} no puede ser negativo.", f"cobrado.{i}.monto"
            )
        cobrado[periodo] = monto
        posicion[periodo] = i
    periodos = list(cobrado)
    if periodos[0] < s.periodo_alta:
        raise ErrorDeSolicitud(
            f"Los haberes cobrados incluyen {periodos[0]}, anterior al alta ({s.periodo_alta}).",
            f"cobrado.{posicion[periodos[0]]}.periodo",
        )
    if periodos[-1] > _periodo(s.fecha_liquidacion):
        raise ErrorDeSolicitud(
            f"Los haberes cobrados incluyen {periodos[-1]}, posterior a la fecha de liquidación.",
            f"cobrado.{posicion[periodos[-1]]}.periodo",
        )
    for indice, periodo in enumerate(periodos):
        if periodo != sumar_meses(periodos[0], indice):
            raise ErrorDeSolicitud(
                "Los meses de los haberes cobrados tienen que ser consecutivos: falta "
                f"{sumar_meses(periodos[0], indice)}.",
                "cobrado",
            )
    # En el contrato, los subsidios y el suplemento son datos de cada mes cobrado.
    for periodo, monto in s.subsidios:
        if periodo not in cobrado:
            raise ErrorDeSolicitud(
                f"Hay subsidios en {periodo}, fuera de los meses cobrados.", "cobrado"
            )
        if monto < 0:
            raise ErrorDeSolicitud(
                f"Los subsidios de {periodo} no pueden ser negativos.",
                f"cobrado.{posicion[periodo]}.subsidios",
            )
    if len({p for p, _ in s.subsidios}) != len(s.subsidios):
        raise ErrorDeSolicitud("Los subsidios repiten un período.", "cobrado")
    for periodo, monto in s.suplementos:
        if periodo not in cobrado:
            raise ErrorDeSolicitud(
                f"Hay suplemento cobrado en {periodo}, fuera de los meses cobrados.", "cobrado"
            )
        if monto < 0:
            raise ErrorDeSolicitud(
                f"El suplemento cobrado de {periodo} no puede ser negativo.",
                f"cobrado.{posicion[periodo]}.suplemento",
            )
    if len({p for p, _ in s.suplementos}) != len(s.suplementos):
        raise ErrorDeSolicitud("Los suplementos cobrados repiten un período.", "cobrado")
    vistos = set()
    for i, pago in enumerate(s.pagos_reconocidos):
        if pago.periodo not in cobrado:
            raise ErrorDeSolicitud(
                f"El pago reconocido de {pago.periodo} está fuera de los meses cobrados.",
                f"pagos_reconocidos.{i}.periodo",
            )
        if pago.periodo in vistos:
            raise ErrorDeSolicitud(
                f"Los pagos reconocidos repiten {pago.periodo}: sumá los importes del mes en uno "
                "solo, para descontarlo una sola vez.",
                f"pagos_reconocidos.{i}.periodo",
            )
        if pago.monto <= 0:
            raise ErrorDeSolicitud(
                f"El pago reconocido de {pago.periodo} tiene que ser mayor que cero.",
                f"pagos_reconocidos.{i}.monto",
            )
        if not pago.concepto.strip():
            raise ErrorDeSolicitud(
                f"El pago reconocido de {pago.periodo} necesita su concepto.",
                f"pagos_reconocidos.{i}.concepto",
            )
        vistos.add(pago.periodo)
    if s.regimen_especial is not None and s.tope_declarado_inconstitucional:
        raise ErrorDeSolicitud(
            "La inconstitucionalidad del tope no va con un régimen especial: el haber máximo no se "
            "aplica a ese haber. Si el título excluye la deducción del art. 9 ap. 2, indicalo en "
            "los datos del régimen.",
            "tope_declarado_inconstitucional",
        )
    if s.aporte_inssjp is not None and s.aporte_inssjp not in REGIMENES_APORTE:
        raise ErrorDeSolicitud(
            "El aporte al INSSJP tiene que ser el general o el de ex autónomo.", "aporte_inssjp"
        )
    if len(s.pagos_a_cuenta) > MAXIMO_PAGOS:
        raise ErrorDeSolicitud(f"Se admiten hasta {MAXIMO_PAGOS} pagos a cuenta.", "pagos_a_cuenta")
    for i, pago in enumerate(s.pagos_a_cuenta):
        if pago.monto <= 0:
            raise ErrorDeSolicitud(
                f"El pago a cuenta del {formato.fecha(pago.fecha)} tiene que ser mayor que cero.",
                f"pagos_a_cuenta.{i}.monto",
            )
        if pago.fecha > s.fecha_liquidacion:
            raise ErrorDeSolicitud(
                f"El pago a cuenta del {formato.fecha(pago.fecha)} es posterior a la fecha de "
                f"liquidación ({formato.fecha(s.fecha_liquidacion)}).",
                f"pagos_a_cuenta.{i}.fecha",
            )
        if pago.fecha < ultimo_dia(s.periodo_alta).replace(day=1):
            raise ErrorDeSolicitud(
                f"El pago a cuenta del {formato.fecha(pago.fecha)} es anterior al alta "
                f"({s.periodo_alta}).",
                f"pagos_a_cuenta.{i}.fecha",
            )
    return cobrado


def _de_la_movilidad(campo: str) -> str:
    """La movilidad del haber de la sentencia empieza en el mes del alta."""
    return "periodo_alta" if campo == "periodo_base" else campo


def _meses_del_semestre(periodo: str, periodo_alta: str) -> int:
    """Meses con beneficio en el semestre que cierra en `periodo` (junio o diciembre)."""
    inicio = sumar_meses(periodo, -5)
    desde = max(inicio, periodo_alta)
    return 0 if desde > periodo else int(periodo[5:]) - int(desde[5:]) + 1


@dataclass(frozen=True)
class PisoLegal:
    """Movilidad legal desde el mes anterior al primer tramo recalculado (como Galleta)."""

    inicio: str
    """Primer mes del primer tramo recalculado."""
    periodo_base: str
    haber_base: Decimal
    haberes: dict[str, Decimal]
    insumos: tuple[Insumo, ...] = ()
    """La movilidad legal de cada mes."""


def _piso_legal(
    s: SolicitudLiquidacion,
    reajustado: dict[str, Decimal],
    ultimo: str,
    montos: TablaMontos,
    historica: TablaMovilidadHistorica,
    series: dict[str, Serie],
) -> PisoLegal | None:
    recalculados = [t for t in s.tramos_sentencia if t.recalculado]
    if not recalculados:
        return None
    inicio = max(min(t.desde for t in recalculados), sumar_meses(s.periodo_alta, 1))
    base = sumar_meses(inicio, -1)
    if base >= ultimo:
        return None
    legal = calcular_movilidad(reajustado[base], base, ultimo, montos, historica, (), series)
    return PisoLegal(
        inicio,
        base,
        reajustado[base],
        {m.periodo: m.haber for m in legal.meses},
        _de_la_cadena(legal),
    )


def _de_la_cadena(movilidad: ResultadoMovilidad) -> tuple[Insumo, ...]:
    """Los valores oficiales de todos los ajustes de la movilidad."""
    return reunir(i for m in movilidad.meses for i in m.insumos)


def _aumentos_reemplazados(
    movilidad: ResultadoMovilidad, montos: TablaMontos, historica: TablaMovilidadHistorica
) -> list[tuple[str, str, str]]:
    """(período, fórmula legal, norma) de los ajustes oficiales que reemplaza un tramo."""
    aumentos = []
    for mes in movilidad.meses:
        try:
            legal = formula_legal(mes.periodo)
        except DatosFaltantes:
            continue
        if mes.formula == legal:
            continue
        if mes.periodo >= INICIO_DNU_274:
            fila = montos.de(mes.periodo)
            if fila.movilidad:
                aumentos.append((mes.periodo, legal, fila.norma))
        elif (ajuste := historica.de(mes.periodo)) is not None:
            aumentos.append((mes.periodo, legal, ajuste.norma))
    return aumentos


def _norma_movilidad(movilidad: ResultadoMovilidad) -> str:
    leyes = []
    for mes in movilidad.meses:
        etiqueta = LEYES.get(mes.formula, mes.formula)
        if "por sentencia" in mes.norma:
            etiqueta += " (por sentencia)"
        if etiqueta not in leyes:
            leyes.append(etiqueta)
    return ", ".join(leyes) if leyes else "Sin meses de movilidad"


def liquidar_sentencia(
    s: SolicitudLiquidacion,
    montos: TablaMontos,
    tasa: TasaPasiva,
    historica: TablaMovilidadHistorica,
    series: dict[str, Serie],
    badaro: TablaBadaro | None = None,
    *,
    haber_minimo: Callable[[str], Decimal] | None = None,
    version_datos: str | None = None,
    tasas_arca: TablaTasasArca | None = None,
    montos_de: MontosDe | None = None,
) -> ResultadoLiquidacion:
    """`haber_minimo` da el haber mínimo de cada mes: lo usa el aporte general al INSSJP.

    `montos_de` da los montos oficiales de un mes: con ellos, los pasos citan la norma del haber
    mínimo y del máximo de cada mes que usaron.

    `tasas_arca` hace falta solo si `s.tasa` es una tasa de ARCA.

    `version_datos` es la que informa la respuesta; sin ella, el último mes de `montos`.
    """
    cobrado = _validar(s)
    if s.aporte_inssjp == "general" and haber_minimo is None:
        raise DatosFaltantes("Falta el haber mínimo de cada mes para el aporte al INSSJP.")
    if s.minimo_garantizado and haber_minimo is None:
        raise DatosFaltantes("Falta el haber mínimo de cada mes para el mínimo garantizado.")
    if s.minimo_garantizado:
        criterios.aplicar(criterios.MINIMO_GARANTIZADO)
    primero, ultimo = next(iter(cobrado)), next(reversed(cobrado))
    if badaro is None:
        badaro = cargar_badaro()

    with ubicar(_de_la_movilidad):
        movilidad = calcular_movilidad(
            s.haber_inicial_judicial,
            s.periodo_alta,
            ultimo,
            montos,
            historica,
            s.tramos_sentencia,
            series,
            badaro,
            regimen_especial=s.regimen_especial,
        )
    del_regimen = {m.periodo: m.regimen_especial for m in movilidad.meses}
    reajustado = {s.periodo_alta: s.haber_inicial_judicial} | {
        m.periodo: m.haber for m in movilidad.meses
    }
    piso = _piso_legal(s, reajustado, ultimo, montos, historica, series)
    if piso is not None:
        criterios.aplicar(criterios.PISO_LEGAL_DE_LA_SENTENCIA)
    pisos = piso.haberes if piso is not None else {}
    subsidios = dict(s.subsidios)
    suplementos = dict(s.suplementos)
    pagos = {p.periodo: p for p in s.pagos_reconocidos}
    maximos = haberes_maximos(primero, ultimo, montos, historica)
    desde = max(s.periodo_alta, sumar_meses(_periodo(s.fecha_reclamo), -MESES_PRESCRIPCION))
    if desde > s.periodo_alta:
        criterios.aplicar(criterios.PRESCRIPCION_POR_MES)
    if s.tasa not in TASAS:
        raise ErrorDeSolicitud(f"Tasa desconocida: {s.tasa}.", "tasa")
    if s.adicional_titulo is not None and s.tasa != PASIVA_BCRA:
        raise ErrorDeSolicitud(
            "El adicional de la sentencia va solo con la tasa pasiva del BCRA.", "adicional_titulo"
        )
    try:
        criterio_interes = tasa_de_interes(s.tasa, tasa, tasas_arca, s.adicional_titulo)
        criterio_interes.verificar(
            min(ultimo_dia(primero), s.fecha_liquidacion), s.fecha_liquidacion
        )
        indice_final = tasa.indice(s.fecha_liquidacion) if s.tasa == PASIVA_BCRA else None
    except SinDatos as falta:
        raise DatosFaltantes(str(falta)) from None

    zonas = tabla_zona_austral() if s.zona_austral is not None else None
    meses = []
    al_minimo: dict[str, Decimal] = {}
    for periodo, haber_cobrado in cobrado.items():
        judicial, maximo = reajustado[periodo], maximos[periodo]
        sentencia = max(judicial, pisos[periodo]) if periodo in pisos else judicial
        # Mínimo garantizado (Ley 24.241 art. 125): antes del tope del haber máximo.
        minimo_mes = haber_minimo(periodo) if s.minimo_garantizado else None
        if minimo_mes is not None and minimo_mes > sentencia:
            sentencia = minimo_mes
            al_minimo[periodo] = minimo_mes
        # El haber máximo no recorta el haber de un régimen especial.
        quita = QuitaDelTope(periodo, sentencia, maximo) if s.regimen_especial is None else None
        tope = bool(quita and quita.perdida) and not s.tope_declarado_inconstitucional
        a_pagar = maximo if tope else sentencia
        ordinaria = max(Decimal(0), a_pagar - haber_cobrado)
        aguinaldo = Decimal(0)
        if s.incluir_aguinaldo and periodo[5:] in MESES_AGUINALDO:
            criterios.aplicar(criterios.AGUINALDO_PROPORCIONAL)
            proporcion = Decimal(_meses_del_semestre(periodo, s.periodo_alta)) / 6
            aguinaldo = formato.redondear(ordinaria / 2 * proporcion)
        # El suplemento cobrado lo absorbe el haber del mes, no el aguinaldo (no integra su base).
        mensual, descuento_suplemento = ordinaria, None
        if periodo in suplementos:
            descuento_suplemento = min(suplementos[periodo], ordinaria)
            mensual -= descuento_suplemento
        diferencia = mensual + aguinaldo
        # Zona austral: la diferencia del haber bonificado, del mes y del aguinaldo.
        bonificacion, coeficiente_zona, fila_zona = None, Decimal(1), None
        haber_aporte, mensual_aporte = haber_cobrado, mensual
        if zonas is not None:
            coeficiente_zona, fila_zona = zonas.coeficiente(s.zona_austral, periodo)
            adicional = coeficiente_zona - 1
            bonificacion_mensual = formato.redondear(mensual * adicional)
            bonificacion = bonificacion_mensual + formato.redondear(aguinaldo * adicional)
            diferencia += bonificacion
            haber_aporte = formato.redondear(haber_cobrado * coeficiente_zona)
            mensual_aporte = mensual + bonificacion_mensual
        # Subsidios (si el fallo los abarca, en los meses de sus tramos) y pagos reconocidos: una
        # sola vez, sin pasar de cero.
        descuento_subsidios = None
        if s.fallo_abarca_subsidios and periodo in subsidios:
            descuento_subsidios = (
                min(subsidios[periodo], diferencia) if s.en_la_sentencia(periodo) else Decimal(0)
            )
            diferencia -= descuento_subsidios
        pago_reconocido = None
        if periodo in pagos:
            pago_reconocido = min(pagos[periodo].monto, diferencia)
            diferencia -= pago_reconocido
        prescripto = periodo < desde
        aporte_inssjp = None
        if s.aporte_inssjp is not None:
            aporte_inssjp = (
                Decimal("0.00")
                if prescripto or diferencia == 0
                else aporte_de_la_diferencia(
                    s.aporte_inssjp,
                    haber_aporte,
                    diferencia,
                    mensual_aporte,
                    haber_minimo(periodo) if haber_minimo else Decimal(0),
                    Decimal(_meses_del_semestre(periodo, s.periodo_alta)) / 6,
                )
            )
        fecha_mes = min(ultimo_dia(periodo), s.fecha_liquidacion)
        try:
            coeficiente = criterio_interes.coeficiente(fecha_mes, s.fecha_liquidacion)
            interes = (
                Decimal(0)
                if prescripto
                else criterio_interes.interes(diferencia, fecha_mes, s.fecha_liquidacion)
            )
        except SinDatos as falta:
            raise DatosFaltantes(str(falta)) from None
        meses.append(
            MesLiquidacion(
                periodo=periodo,
                haber_reajustado=a_pagar,
                haber_cobrado=haber_cobrado,
                diferencia=diferencia,
                aguinaldo=aguinaldo,
                prescripto=prescripto,
                tope_aplicado=tope,
                quita_tope=quita,
                coeficiente_interes=coeficiente,
                interes=interes,
                total=Decimal(0) if prescripto else diferencia + interes,
                haber_judicial=judicial if s.tramos_sentencia else None,
                piso_legal=pisos.get(periodo),
                haber_minimo=minimo_mes,
                suplemento=suplementos.get(periodo),
                descuento_suplemento=descuento_suplemento,
                subsidios=subsidios.get(periodo),
                descuento_subsidios=descuento_subsidios,
                pago_reconocido=pago_reconocido,
                aporte_inssjp=aporte_inssjp,
                bonificacion_zona_austral=bonificacion,
                coeficiente_zona=coeficiente_zona if zonas is not None else None,
                fila_zona=fila_zona,
                regimen_especial=del_regimen.get(periodo),
            )
        )

    vigentes = [m for m in meses if not m.prescripto]
    capital = sum((m.diferencia for m in vigentes), Decimal(0))
    intereses = sum((m.interes for m in vigentes), Decimal(0))
    del_maximo = TopeEnLaLiquidacion(
        tuple(m.quita_tope for m in vigentes if m.quita_tope is not None),
        aplicado=any(m.tope_aplicado for m in vigentes),
    )
    if del_maximo.quita_maxima > 0:
        criterios.aplicar(criterios.TOPE_MAXIMO_RAPISARDA)
    if vigentes:
        criterios.aplicar(criterios.INTERES_DESDE_FIN_DE_MES)
    if any(m.pago_reconocido for m in vigentes):
        criterios.aplicar(criterios.PAGOS_RECONOCIDOS_SIN_INTERESES)
    criterio = (
        "Art. 82 Ley 18.037: se pagan los 2 años anteriores al reclamo administrativo "
        f"({formato.fecha(s.fecha_reclamo)}), desde {nombre_de_periodo(desde)}."
    )

    pasos = _trazabilidad(
        s,
        movilidad,
        reajustado,
        historica,
        meses,
        vigentes,
        desde,
        criterio,
        indice_final,
        capital,
        intereses,
        del_maximo,
        criterio_interes,
        montos_de,
    )
    pasos[2:2] = (
        _pasos_del_regimen(s, movilidad, montos_de)
        + _pasos_de_la_sentencia(s, movilidad, piso, montos, historica, vigentes, badaro)
        + _pasos_del_minimo(s, al_minimo, len(meses), montos_de)
    )
    indice_capital = next(i for i, p in enumerate(pasos) if p.paso == "Capital")
    pasos[indice_capital:indice_capital] = _pasos_de_zona(s, vigentes) + _pasos_de_lo_pagado(
        s, vigentes
    )
    if s.adicional_titulo is not None:
        indice_capital = next(i for i, p in enumerate(pasos) if p.paso == "Capital")
        pasos.insert(
            indice_capital, paso_del_adicional(s.adicional_titulo, "el último día de cada mes")
        )
    advertencias = _advertencias(s, meses, vigentes, del_maximo, subsidios, pagos, suplementos)
    imputacion = None
    if s.pagos_a_cuenta:
        criterios.aplicar(criterios.IMPUTACION_DE_PAGOS_A_CUENTA)
        try:
            imputacion = imputar_pagos(
                [(min(ultimo_dia(m.periodo), s.fecha_liquidacion), m.diferencia) for m in vigentes],
                s.pagos_a_cuenta,
                s.fecha_liquidacion,
                criterio_interes.interes,
            )
        except SinDatos as falta:
            raise DatosFaltantes(str(falta)) from None
    aporte_inssjp = (
        sum((m.aporte_inssjp for m in vigentes), Decimal(0)) if s.aporte_inssjp else None
    )
    con_aporte = {
        m.periodo: haber_minimo(m.periodo)
        for m in vigentes
        if s.aporte_inssjp == "general" and m.aporte_inssjp
    }
    pasos += _pasos_de_pagos_y_aportes(
        s,
        capital + intereses,
        imputacion,
        aporte_inssjp,
        criterio_interes.insumos([p.fecha for p in s.pagos_a_cuenta], s.fecha_liquidacion),
        de_los_meses(montos_de, "haber_minimo", con_aporte),
    )
    advertencias = _advertencias_de_pagos_y_aportes(s, advertencias, imputacion)
    zona_austral = None
    if s.zona_austral is not None:
        advertencias.append(AVISO_ZONA_LIQUIDACION)
        if s.aporte_inssjp:
            criterios.aplicar(criterios.INSSJP_CON_ZONA_AUSTRAL)
        zona_austral = sum(
            (m.bonificacion_zona_austral or Decimal(0) for m in vigentes), Decimal(0)
        )
    if s.regimen_especial is not None:
        advertencias.append(AVISO_REGIMEN_ESPECIAL)
    if s.tasa != PASIVA_BCRA:
        advertencias.append(AVISO_ARCA)
    if s.adicional_titulo is not None:
        advertencias.append(AVISO_ADICIONAL.format(sentencia=s.adicional_titulo.sentencia))

    return ResultadoLiquidacion(
        meses=tuple(meses),
        capital=capital,
        intereses=intereses,
        total=capital + intereses,
        periodo_desde=desde,
        criterio_prescripcion=criterio,
        tope=del_maximo,
        trazabilidad=tuple(pasos),
        advertencias=tuple(advertencias),
        version_datos=version_datos or montos.ultimo_periodo,
        aporte_inssjp=aporte_inssjp,
        imputacion=imputacion,
        zona_austral=zona_austral,
    )


def _pasos_de_pagos_y_aportes(
    s: SolicitudLiquidacion,
    total: Decimal,
    imputacion: Imputacion | None,
    aporte_inssjp: Decimal | None,
    de_los_pagos: tuple[Insumo, ...] = (),
    minimos: tuple[Insumo, ...] = (),
) -> list[Paso]:
    """Después del total: pagos a cuenta, saldo, aporte al INSSJP y neto, si corresponden."""
    pasos = []
    base = total
    if imputacion:
        a_intereses = sum((p.a_intereses for p in imputacion.pagos), Decimal(0))
        a_capital = sum((p.a_capital for p in imputacion.pagos), Decimal(0))
        pasos.append(
            Paso(
                paso="Pagos a cuenta",
                valor=texto_monto(imputacion.total_pagado),
                unidad="pesos",
                formula=(
                    f"{len(imputacion.pagos)} {'pago' if len(imputacion.pagos) == 1 else 'pagos'}: "
                    "cada uno va primero a los intereses devengados hasta su fecha y después al "
                    "capital vencido, a prorrata. El capital que queda sigue devengando desde el "
                    "pago; los intereses pendientes no generan intereses. "
                    f"A intereses {formato.pesos(a_intereses)}, "
                    f"a capital {formato.pesos(a_capital)}"
                ),
                norma=NORMA_PAGOS,
                fuente=FUENTE_PAGOS,
                fuente_url=FUENTE_URL_PAGOS,
                insumos=de_los_pagos,
            )
        )
        base = imputacion.saldo
        pasos.append(
            Paso(
                paso="Saldo a cobrar",
                valor=texto_monto(base),
                unidad="pesos",
                formula=(
                    f"Capital pendiente {formato.pesos(imputacion.capital_pendiente)} + intereses "
                    f"pendientes al {formato.fecha(s.fecha_liquidacion)} "
                    f"{formato.pesos(imputacion.intereses_pendientes)}; intereses devengados en "
                    f"total {formato.pesos(imputacion.intereses_devengados)}"
                ),
                norma=NORMA_PAGOS,
            )
        )
    if aporte_inssjp is not None:
        if s.aporte_inssjp == "general":
            formula = (
                "Por mes, aporte del haber con la diferencia menos el del haber cobrado: 3 % hasta "
                "el haber mínimo del mes y 6 % sobre lo que lo excede. En el aguinaldo, con la "
                "mitad del haber mínimo, en proporción al semestre"
            )
        else:
            formula = "6 % de la diferencia de cada mes, incluido el aguinaldo"
        pasos.append(
            Paso(
                paso="Aporte al INSSJP",
                valor=texto_monto(aporte_inssjp),
                unidad="pesos",
                formula=formula + "; no se aplica a los intereses",
                norma=NORMA_INSSJP[s.aporte_inssjp],
                fuente=FUENTE_INSSJP,
                fuente_url=FUENTE_URL_INSSJP,
                insumos=minimos,
            )
        )
        pasos.append(
            Paso(
                paso="Neto a cobrar",
                valor=texto_monto(max(Decimal(0), base - aporte_inssjp)),
                unidad="pesos",
                formula=f"{formato.pesos(base)} − {formato.pesos(aporte_inssjp)}",
                norma="Ley 19.032 art. 9: ANSES descuenta el aporte de los haberes que paga",
            )
        )
    return pasos


def _advertencias_de_pagos_y_aportes(
    s: SolicitudLiquidacion, advertencias: list[str], imputacion: Imputacion | None
) -> list[str]:
    if s.pagos_a_cuenta:
        # Los pagos a cuenta ya se descuentan: el aviso general queda solo para Ganancias.
        advertencias = [a for a in advertencias if not a.startswith("No descuenta retenciones")]
        advertencias.append("No descuenta retenciones de Ganancias.")
    if imputacion:
        anticipados = [p for p in imputacion.pagos if p.excedente > 0]
        if anticipados:
            advertencias.append(
                f"{len(anticipados)} {'pago supera' if len(anticipados) == 1 else 'pagos superan'} "
                "la deuda vencida a su fecha: el excedente se aplica a las diferencias que vencen "
                "después, sin intereses."
            )
        if imputacion.excedente > 0:
            advertencias.append(
                "Los pagos a cuenta superan toda la deuda en "
                f"{formato.pesos(imputacion.excedente)}: el saldo es cero."
            )
    if s.aporte_inssjp == "general":
        advertencias.append(
            "El aporte al INSSJP usa el haber mínimo de cada mes. Si el jubilado está en otra obra "
            "social con un aporte mayor (Ley 19.032 art. 16), ANSES descuenta ese porcentaje."
        )
    if s.aporte_inssjp and s.pagos_a_cuenta:
        advertencias.append(
            "El aporte se calcula sobre todo el capital: informá cada pago a cuenta por su importe "
            "bruto, antes de la retención del INSSJP, para no descontarlo dos veces."
        )
    return advertencias


def _lista(aumentos: list[tuple[str, str, str]]) -> str:
    """Los ajustes uno por uno si son pocos; si no, agrupados por régimen."""
    if len(aumentos) <= 4:
        return "; ".join(f"{norma} en {periodo}" for periodo, _, norma in aumentos)
    grupos: dict[str, list[str]] = {}
    for periodo, legal, _ in aumentos:
        grupos.setdefault(legal, []).append(periodo)
    return "; ".join(
        f"{len(periodos)} ajustes de {LEYES[legal]} ({periodos[0]} a {periodos[-1]})"
        for legal, periodos in grupos.items()
    )


URL_LEY_24241 = "https://www.argentina.gob.ar/normativa/nacional/ley-24241-639/actualizacion"


def _pasos_del_regimen(
    s: SolicitudLiquidacion, movilidad: ResultadoMovilidad, montos_de: MontosDe | None
) -> list[Paso]:
    """Cómo sale el haber del último mes con la movilidad propia del régimen especial."""
    if s.regimen_especial is None or not movilidad.meses:
        return []
    regimen, inicial = s.regimen_especial.regimen, s.regimen_especial.haber_general_inicial
    periodo, mes = movilidad.meses[-1].periodo, movilidad.meses[-1].regimen_especial
    cuando = nombre_de_periodo(periodo)
    norma, enlace = NORMAS[regimen]
    variacion = formato.decimal_coma(formato.redondear((mes.haber_general / inicial - 1) * 100))
    pasos = [
        Paso(
            f"Haber del régimen en {cuando}",
            texto_monto(mes.haber_regimen),
            "pesos",
            mes.formula_regimen,
            norma,
            FUENTE_CARGO,
            enlace,
        ),
        Paso(
            f"Haber general en {cuando}",
            texto_monto(mes.haber_general),
            "pesos",
            f"{formato.pesos(inicial)} × movilidad de {sumar_meses(s.periodo_alta, 1)} a {periodo} "
            f"(+{variacion} %)",
            _norma_movilidad(movilidad),
            "Resoluciones de movilidad de ANSES y SSS (Boletín Oficial)",
            insumos=_de_la_cadena(movilidad),
        ),
        Paso(
            f"Suplemento del régimen en {cuando}",
            texto_monto(mes.suplemento),
            "pesos",
            f"máx(0; {formato.pesos(mes.haber_regimen)} − {formato.pesos(mes.haber_general)})",
            DEFINICIONES[regimen].norma_suplemento,
        ),
    ]
    if mes.deduccion is not None:
        norma, enlace = norma_deduccion(regimen, periodo)
        pasos.append(
            Paso(
                f"Deducción del art. 9 ap. 2 en {cuando}",
                texto_monto(mes.deduccion),
                "pesos",
                mes.formula_deduccion,
                norma,
                "Boletín Oficial",
                enlace,
                de_los_meses(montos_de, "haber_maximo", {periodo: mes.haber_maximo})
                if mes.usa_el_maximo
                else (),
            )
        )
    return pasos


def _pasos_del_minimo(
    s: SolicitudLiquidacion,
    al_minimo: dict[str, Decimal],
    total: int,
    montos_de: MontosDe | None,
) -> list[Paso]:
    """El paso del mínimo garantizado, solo si se pidió (criterio del issue #105)."""
    if not s.minimo_garantizado:
        return []
    antes_del_tope = ", antes del tope" if s.regimen_especial is None else ""
    return [
        Paso(
            "Haber mínimo garantizado",
            f"{len(al_minimo)} de {total} meses",
            "texto",
            "Haber de la sentencia = máx(haber de la sentencia; haber mínimo del mes)"
            f"{antes_del_tope}; llega al mínimo en {len(al_minimo)} de {total} meses",
            "Ley 24.241 art. 125",
            fuente_url=URL_LEY_24241,
            insumos=de_los_meses(montos_de, "haber_minimo", al_minimo),
        )
    ]


def _pasos_de_la_sentencia(
    s: SolicitudLiquidacion,
    movilidad: ResultadoMovilidad,
    piso: PisoLegal | None,
    montos: TablaMontos,
    historica: TablaMovilidadHistorica,
    vigentes: list[MesLiquidacion],
    badaro: TablaBadaro,
) -> list[Paso]:
    """Variación de Badaro, aumentos que reemplazan los tramos y piso legal."""
    pasos = _pasos_badaro(s, movilidad, badaro)
    aumentos = _aumentos_reemplazados(movilidad, montos, historica)
    if aumentos:
        badaro = all(movilidad_de(movilidad, p) == "badaro" for p, _, _ in aumentos)
        pasos.append(
            Paso(
                paso="Aumentos generales que reemplaza la sentencia",
                valor=str(len(aumentos)),
                unidad="texto",
                formula=(
                    "La curva de la sentencia no los suma y lo cobrado sí los incluye: la "
                    f"diferencia los descuenta una sola vez. {_lista(aumentos)}"
                ),
                norma=(
                    "CSJN, Badaro (2007): autoriza a deducir el aumento del Decreto 764/2006; el "
                    "suplemento del Decreto 1199/2004 se descuenta igual"
                    if badaro
                    else "La movilidad de la sentencia reemplaza la legal en sus tramos"
                ),
                fuente="Boletín Oficial",
                insumos=reunir(
                    i for p, _, _ in aumentos for i in movilidad_oficial(p, montos, historica)
                ),
            )
        )
    if piso is not None:
        debajo = [m for m in vigentes if m.piso_legal and m.piso_legal > m.haber_judicial]
        ejemplo = debajo[0] if debajo else (vigentes[-1] if vigentes else None)
        formula = (
            "Haber a pagar = máx(curva de la sentencia; piso legal). Piso: "
            f"{formato.pesos(piso.haber_base)} de {nombre_de_periodo(piso.periodo_base)} con la "
            f"movilidad legal de cada mes desde {piso.inicio}"
        )
        if ejemplo is not None and ejemplo.piso_legal is not None:
            formula += (
                f". En {ejemplo.periodo}: máx({formato.pesos(ejemplo.haber_judicial)}; "
                f"{formato.pesos(ejemplo.piso_legal)})"
            )
        pasos.append(
            Paso(
                paso="Meses en que rige el piso legal",
                valor=", ".join(m.periodo for m in debajo) or "Ninguno",
                unidad="texto",
                formula=formula,
                norma=(
                    "La sentencia que ordena otra movilidad no deja el haber por debajo del que da "
                    "la movilidad legal de cada período"
                ),
                fuente="Resoluciones de movilidad de ANSES y SSS (Boletín Oficial)",
                insumos=piso.insumos,
            )
        )
    return pasos


def _pasos_badaro(
    s: SolicitudLiquidacion, movilidad: ResultadoMovilidad, badaro: TablaBadaro
) -> list[Paso]:
    """Variación del índice de salarios que aplica cada tramo Badaro (la de cada enero aplicado)."""
    aplicados = {m.periodo for m in movilidad.meses}
    pasos = []
    for tramo in (t for t in s.tramos_sentencia if t.formula == "badaro"):
        variaciones = [
            v
            for v in badaro
            if v.periodo in aplicados and tramo.desde <= sumar_meses(v.periodo, -1) <= tramo.hasta
        ]
        if not variaciones:
            continue
        indice = tramo.indice
        inicial, final = variaciones[0].indices(indice)[0], variaciones[-1].indices(indice)[1]
        factor = Decimal(1)
        for variacion in variaciones:
            factor *= variacion.factor_de(indice)
        exacto = indice == "indec"
        pasos.append(
            Paso(
                paso="Variación de Badaro",
                valor=texto_decimal((factor - 1) * 100),
                unidad="porcentaje",
                formula=(
                    f"Índice de diciembre {variaciones[-1].anio} / "
                    f"{variaciones[0].desde_de(indice)} = {formato.decimal_coma(final)} / "
                    f"{formato.decimal_coma(inicial)}, en "
                    f"{len(variaciones)} variaciones anuales aplicadas cada enero "
                    f"({variaciones[0].periodo} a {variaciones[-1].periodo})"
                ),
                norma=(
                    "CSJN, Badaro (2007): índice de salarios, nivel general, del 1/1/2002 al "
                    "31/12/2006; "
                    + (
                        "índice exacto, el 88,57 % del considerando 17"
                        if exacto
                        else "pauta de ANSES Prev-24-25/10 (un decimal, desde la base 100)"
                    )
                ),
                fuente=FUENTE_INDEC if exacto else FUENTE_PAUTA,
                fuente_url=FUENTE_URL_BADARO,
                insumos=insumos_de_badaro(variaciones, indice),
            )
        )
    return pasos


def movilidad_de(movilidad: ResultadoMovilidad, periodo: str) -> str:
    return next(m.formula for m in movilidad.meses if m.periodo == periodo)


def _pasos_de_zona(s: SolicitudLiquidacion, vigentes: list[MesLiquidacion]) -> list[Paso]:
    """La bonificación por zona austral de las diferencias, con el coeficiente de cada tramo."""
    if s.zona_austral is None or not vigentes:
        return []
    tramos: list[list] = []
    for m in vigentes:
        if tramos and tramos[-1][0] == m.coeficiente_zona:
            tramos[-1][2] = m.periodo
        else:
            tramos.append([m.coeficiente_zona, m.periodo, m.periodo, m.fila_zona])
    partes = []
    for coeficiente, desde, hasta, _ in tramos:
        lapso = (
            nombre_de_periodo(desde)
            if desde == hasta
            else (f"{nombre_de_periodo(desde)} a {nombre_de_periodo(hasta)}")
        )
        partes.append(f"× {formato.decimal_coma(coeficiente - 1)} de {lapso}")
    filas = [f for *_, f in tramos if f is not None]
    normas = list(dict.fromkeys(f.norma for f in filas))
    total = sum((m.bonificacion_zona_austral or Decimal(0) for m in vigentes), Decimal(0))
    return [
        Paso(
            paso="Bonificación por zona austral",
            valor=texto_monto(total),
            unidad="pesos",
            formula=(
                f"{ZONAS[s.zona_austral]}: la diferencia de cada mes, ya sin el suplemento "
                f"cobrado, y la del aguinaldo, {'; '.join(partes)}. Va incluida en la diferencia."
            ),
            norma=" · ".join(normas) or "Ley 19.485 art. 1",
            fuente="Tabla de coeficientes por zona austral",
            fuente_url=filas[-1].fuente_url if filas else None,
            insumos=insumo(
                "zona_austral",
                [Uso(d, c, f.norma, f.fuente_url, h) for c, d, h, f in tramos if f is not None],
            ),
        )
    ]


def _pasos_de_lo_pagado(s: SolicitudLiquidacion, vigentes: list[MesLiquidacion]) -> list[Paso]:
    """Subsidios cobrados y pagos ya reconocidos de los meses que se pagan."""
    pasos = []
    if s.suplementos:
        cobrados = sum((m.suplemento or Decimal(0) for m in vigentes), Decimal(0))
        descontados = sum((m.descuento_suplemento or Decimal(0) for m in vigentes), Decimal(0))
        pasos.append(
            Paso(
                paso="Suplemento del art. 125 bis cobrado",
                valor=texto_monto(cobrados),
                unidad="pesos",
                formula=(
                    "Se descuenta de la diferencia del mes, sin pasar de cero, y no de la del "
                    "aguinaldo, que se calcula sobre el haber ordinario: "
                    f"{formato.pesos(descontados)} de {formato.pesos(cobrados)}"
                ),
                norma=(
                    "Ley 24.241 art. 125 bis · Res. SSS 25-E/2017, anexo, punto 4: el aumento del "
                    "haber absorbe el suplemento"
                ),
                fuente="Dato de entrada",
            )
        )
    if s.subsidios:
        cobrados = sum((m.subsidios or Decimal(0) for m in vigentes), Decimal(0))
        descontados = sum((m.descuento_subsidios or Decimal(0) for m in vigentes), Decimal(0))
        if s.fallo_abarca_subsidios:
            donde = (
                "de cada mes de los tramos de la sentencia" if s.tramos_sentencia else "de cada mes"
            )
            formula = (
                f"Se descuentan de la diferencia {donde}, sin pasar de cero: "
                f"{formato.pesos(descontados)} de {formato.pesos(cobrados)}"
            )
            if any(not s.en_la_sentencia(m.periodo) and m.subsidios for m in vigentes):
                formula += "; fuera de los tramos no se descuentan"
            norma = "La sentencia computa los subsidios cobrados como pago a cuenta"
        else:
            formula = "Se informan y no se descuentan de la diferencia"
            norma = (
                "Cada decreto de bono: no integra el haber ni se computa para ningún otro concepto"
            )
        pasos.append(
            Paso(
                paso="Subsidios y bonos cobrados",
                valor=texto_monto(cobrados),
                unidad="pesos",
                formula=formula,
                norma=norma,
                fuente="Dato de entrada",
            )
        )
    if s.pagos_reconocidos:
        descontados = sum((m.pago_reconocido or Decimal(0) for m in vigentes), Decimal(0))
        detalle = "; ".join(
            f"{p.concepto} ({p.periodo}): {formato.pesos(p.monto)}" for p in s.pagos_reconocidos
        )
        pasos.append(
            Paso(
                paso="Pagos ya reconocidos",
                valor=texto_monto(descontados),
                unidad="pesos",
                formula=(
                    "Se descuentan una sola vez, de la diferencia de su mes y sin pasar de cero: "
                    f"{detalle}"
                ),
                norma="Importes que ANSES ya pagó o reconoció por los mismos meses",
                fuente="Dato de entrada",
            )
        )
    return pasos


def _paso_del_regimen_reajustado(
    s: SolicitudLiquidacion, movilidad: ResultadoMovilidad, ultimo: str
) -> Paso:
    """El haber del último mes: haber general + suplemento − deducción."""
    mes = movilidad.meses[-1].regimen_especial
    norma, enlace = NORMAS[s.regimen_especial.regimen]
    formula = (
        f"{formato.pesos(mes.haber_general)} del haber general + "
        f"{formato.pesos(mes.suplemento)} de suplemento"
    )
    if mes.deduccion is not None:
        formula += f" − {formato.pesos(mes.deduccion)} de deducción"
    return Paso(
        paso=f"Haber reajustado a {nombre_de_periodo(ultimo)}",
        valor=texto_monto(mes.haber),
        unidad="pesos",
        formula=formula,
        norma=f"{norma} · {DEFINICIONES[s.regimen_especial.regimen].norma_suplemento}",
        fuente=FUENTE_CARGO,
        fuente_url=enlace,
    )


def _paso_del_tope(
    s: SolicitudLiquidacion,
    del_maximo: TopeEnLaLiquidacion,
    historica: TablaMovilidadHistorica,
    montos_de: MontosDe | None,
) -> Paso:
    ancla = next(a for a in historica if a.haber_maximo)
    if (mayor := del_maximo.maxima) is not None:
        formula = (
            "(haber de la sentencia − haber máximo) / haber de la sentencia; en "
            f"{mayor.periodo}: ({formato.pesos(mayor.base)} − {formato.pesos(mayor.limite)}) / "
            f"{formato.pesos(mayor.base)}"
        )
    else:
        formula = "El haber de la sentencia no supera el haber máximo en los meses que se pagan"
    norma = "Ley 24.463 art. 9 inc. 3; umbral del 15 % (CSJN, Rapisarda)"
    if s.tope_declarado_inconstitucional:
        norma += "; la sentencia lo declaró inconstitucional y no se aplica"
    return Paso(
        paso="Mayor quita del tope del haber máximo",
        valor=texto_decimal(del_maximo.quita_maxima),
        unidad="porcentaje",
        formula=formula,
        norma=norma,
        fuente=f"Haber máximo encadenado desde {ancla.norma} con la movilidad oficial",
        fuente_url=ancla.fuente_url,
        insumos=de_los_meses(
            montos_de,
            "haber_maximo",
            {q.periodo: q.limite for q in del_maximo.con_quita or del_maximo.quitas[-1:]},
        ),
    )


def _trazabilidad(
    s,
    movilidad,
    reajustado,
    historica,
    meses,
    vigentes,
    desde,
    criterio,
    indice_final,
    capital,
    intereses,
    del_maximo: TopeEnLaLiquidacion,
    criterio_interes: Tasa,
    montos_de: MontosDe | None = None,
) -> list[Paso]:
    ultimo = meses[-1].periodo
    piso_legal = any(m.piso_legal is not None for m in meses)
    pasos = [
        Paso(
            paso="Haber inicial de la sentencia",
            valor=texto_monto(s.haber_inicial_judicial),
            unidad="pesos",
            formula=f"Fijado por la sentencia para {nombre_de_periodo(s.periodo_alta)}",
            norma="Sentencia de reajuste",
            fuente="Dato de entrada",
        ),
        _paso_del_regimen_reajustado(s, movilidad, ultimo)
        if s.regimen_especial is not None and movilidad.meses
        else Paso(
            paso=f"Haber reajustado a {nombre_de_periodo(ultimo)}",
            valor=texto_monto(reajustado[ultimo]),
            unidad="pesos",
            formula=(
                f"{formato.pesos(s.haber_inicial_judicial)} × movilidad de "
                f"{sumar_meses(s.periodo_alta, 1)} a {ultimo} "
                f"(+{formato.decimal_coma(movilidad.variacion_acumulada)} %), "
                f"{'antes del piso legal y del tope' if piso_legal else 'antes del tope'}"
                if movilidad.meses
                else "Sin meses de movilidad: el alta es el último mes liquidado"
            ),
            norma=_norma_movilidad(movilidad),
            fuente="Resoluciones de movilidad de ANSES y SSS (Boletín Oficial)",
            insumos=_de_la_cadena(movilidad),
        ),
    ]
    if s.regimen_especial is None:
        pasos.append(_paso_del_tope(s, del_maximo, historica, montos_de))
    pasos += [
        Paso(
            paso="Primer período no prescripto",
            valor=desde,
            unidad="texto",
            formula=(
                f"max(alta {s.periodo_alta}; reclamo {formato.fecha(s.fecha_reclamo)} − 24 meses "
                f"= {sumar_meses(_periodo(s.fecha_reclamo), -MESES_PRESCRIPCION)})"
            ),
            norma=criterio,
        ),
    ]
    aguinaldos = sum((m.aguinaldo for m in vigentes), Decimal(0))
    if s.incluir_aguinaldo and any(m.periodo[5:] in MESES_AGUINALDO for m in vigentes):
        pasos.append(
            Paso(
                paso="Diferencias de aguinaldo",
                valor=texto_monto(aguinaldos),
                unidad="pesos",
                formula=(
                    "50 % de la diferencia de junio y de diciembre, proporcional a los meses del "
                    "semestre desde el alta"
                    + (
                        ", sobre el haber ordinario: el suplemento cobrado no la reduce"
                        if s.suplementos
                        else ""
                    )
                ),
                norma="Sueldo anual complementario: 50 % del mayor haber del semestre",
            )
        )
    pasos += [
        Paso(
            paso="Capital",
            valor=texto_monto(capital),
            unidad="pesos",
            formula=f"Suma de las diferencias de {desde} a {ultimo}" + _descontado(vigentes),
            norma="Sentencia de reajuste",
        ),
        _paso_de_intereses(s, intereses, indice_final, criterio_interes, vigentes),
        Paso(
            paso="Total a cobrar",
            valor=texto_monto(capital + intereses),
            unidad="pesos",
            formula=f"{formato.pesos(capital)} + {formato.pesos(intereses)}",
            norma="Ley 24.463 art. 22: pago dentro de los 120 días hábiles de firme la sentencia",
        ),
    ]
    return pasos


def _paso_de_intereses(
    s: SolicitudLiquidacion,
    intereses: Decimal,
    indice_final: Decimal | None,
    criterio_interes: Tasa,
    vigentes: list[MesLiquidacion],
) -> Paso:
    usados = criterio_interes.insumos(
        [min(ultimo_dia(m.periodo), s.fecha_liquidacion) for m in vigentes], s.fecha_liquidacion
    )
    if not isinstance(criterio_interes, TasaDeArca):
        return Paso(
            paso="Intereses a tasa pasiva",
            valor=texto_monto(intereses),
            unidad="pesos",
            formula=(
                "Suma de diferencia × (coeficiente − 1). Coeficiente = índice al "
                f"{formato.fecha(s.fecha_liquidacion)} ({formato.decimal_coma(indice_final)}) / "
                "índice al último día de cada mes"
                + (
                    ", más el adicional que ordena la sentencia"
                    if s.adicional_titulo is not None
                    else ""
                )
            ),
            norma="CSJN, Spitale (2004): tasa pasiva promedio del BCRA",
            fuente=f"{FUENTE}, API de estadísticas, variable {VARIABLE_BCRA}",
            fuente_url=FUENTE_URL,
            insumos=usados,
        )
    desde = min(
        (min(ultimo_dia(m.periodo), s.fecha_liquidacion) for m in vigentes),
        default=s.fecha_liquidacion,
    )
    return Paso(
        paso=criterio_interes.nombre_intereses,
        valor=texto_monto(intereses),
        unidad="pesos",
        formula=(
            "Interés simple. Por mes y por período de tasa: (meses + días / 30) × tasa mensual × "
            "diferencia / 100, al centavo, desde el último día del mes hasta el "
            f"{formato.fecha(s.fecha_liquidacion)}. Coeficiente = 1 + Σ (meses + días / 30) × "
            "tasa / 100"
        ),
        norma=(
            f"{NORMA_ARCA[s.tasa]}; Res. MH 598/2019 arts. 7 y 8 y Res. ME 3/2024 art. 7 · "
            f"Períodos: {normas_aplicadas(criterio_interes, desde, s.fecha_liquidacion)}"
        ),
        fuente=FUENTE_ARCA,
        fuente_url=FUENTE_URL_ARCA,
        insumos=usados,
    )


def _descontado(vigentes: list[MesLiquidacion]) -> str:
    partes = []
    if any(m.descuento_suplemento for m in vigentes):
        partes.append("el suplemento cobrado")
    if any(m.descuento_subsidios for m in vigentes):
        partes.append("los subsidios")
    if any(m.pago_reconocido for m in vigentes):
        partes.append("los pagos reconocidos")
    return f", con {' y '.join(partes)} ya descontados" if partes else ""


def _en_meses(periodos: list[str]) -> str:
    """«En 2024-02» o «En 3 meses (el primero, 2024-02)»."""
    if len(periodos) == 1:
        return f"En {periodos[0]}"
    return f"En {len(periodos)} meses (el primero, {periodos[0]})"


def _advertencias(
    s, meses, vigentes, del_maximo: TopeEnLaLiquidacion, subsidios, pagos, suplementos
) -> list[str]:
    advertencias = []
    quita_maxima = del_maximo.quita_maxima
    if not vigentes:
        advertencias.append(
            "Todos los meses cargados están prescriptos: no hay diferencias para cobrar."
        )
    if del_maximo.supera_umbral and not s.tope_declarado_inconstitucional:
        advertencias.append(
            f"El tope del haber máximo quita {formato.decimal_coma(quita_maxima)} % en "
            f"{del_maximo.maxima.periodo}: llega al umbral del 15 % de Rapisarda y se puede "
            "plantear su inconstitucionalidad. La liquidación lo aplica porque la sentencia no lo "
            "invalidó."
        )
    if s.tope_declarado_inconstitucional and 0 < quita_maxima < UMBRAL_RAPISARDA:
        advertencias.append(
            f"La sentencia invalidó el tope, aunque la quita máxima "
            f"({formato.decimal_coma(quita_maxima)} %) no llega al 15 % de Rapisarda."
        )
    negativos = [m.periodo for m in vigentes if m.haber_cobrado > m.haber_reajustado]
    if negativos:
        advertencias.append(
            f"{_en_meses(negativos)} lo cobrado supera el haber de la sentencia; esas diferencias "
            "se toman como cero."
        )
    sin_descontar = [
        m.periodo
        for m in meses
        if m.periodo in pagos and m.pago_reconocido < pagos[m.periodo].monto
    ]
    if sin_descontar:
        advertencias.append(
            f"{_en_meses(sin_descontar)} el pago reconocido supera la diferencia: el excedente no "
            "se traslada a otros meses."
        )
    excedidos = [
        m.periodo
        for m in meses
        if m.periodo in suplementos and m.descuento_suplemento < suplementos[m.periodo]
    ]
    if excedidos:
        advertencias.append(
            f"{_en_meses(excedidos)} el suplemento cobrado supera la diferencia del mes: el "
            "excedente no se traslada a otros meses ni al aguinaldo."
        )
    if s.fallo_abarca_subsidios:
        excedidos = [
            m.periodo
            for m in meses
            if m.periodo in subsidios
            and s.en_la_sentencia(m.periodo)
            and m.descuento_subsidios < subsidios[m.periodo]
        ]
        if excedidos:
            advertencias.append(
                f"{_en_meses(excedidos)} los subsidios superan la diferencia: el excedente no se "
                "traslada a otros meses."
            )
        fuera = [
            m.periodo
            for m in meses
            if subsidios.get(m.periodo) and not s.en_la_sentencia(m.periodo)
        ]
        if fuera:
            advertencias.append(
                f"{_en_meses(fuera)}, fuera de los tramos de la sentencia, los subsidios se "
                "informan y no se descuentan: el fallo concilia los pagos del lapso que manda "
                "recalcular."
            )
    if any(m.pago_reconocido for m in vigentes):
        advertencias.append(
            "Los pagos reconocidos se descuentan del capital de su mes: los intereses no se "
            "recalculan a la fecha en que se pagaron."
        )
    advertencias.append(
        "No descuenta retenciones de Ganancias ni pagos a cuenta que no se hayan cargado como "
        "pagos reconocidos (Reparación Histórica u otros acuerdos por los mismos períodos)."
    )
    return advertencias
