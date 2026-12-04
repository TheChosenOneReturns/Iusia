"""Liquidación de una sentencia de reajuste: retroactivo mes a mes e intereses.

Sigue el orden del informe técnico (sección "Retroactivos, intereses, topes, prescripción y
Ganancias"):

1. Haber reajustado: el haber inicial de la sentencia, movido con la movilidad de cada mes (la legal
   o la de los tramos que ordene la sentencia).
2. Tope del haber máximo (Ley 24.463, art. 9 inc. 3), salvo que la sentencia lo haya invalidado. Se
   informa la mayor quita: si llega al 15 % (umbral de Rapisarda) se puede plantear su
   inconstitucionalidad.
3. Diferencia mensual: haber a pagar menos lo cobrado sin bonos, nunca negativa. En junio y
   diciembre se suma la diferencia de aguinaldo: 50 % de la diferencia del mes, proporcional a los
   meses del semestre desde el alta. Lo cobrado lleva el suplemento del art. 125 bis si se cobró:
   el haber reajustado lo absorbe (Res. SSS 25-E/2017, anexo, punto 4). El bono no entra en la
   diferencia ni en el aguinaldo porque no se computa para ningún otro concepto (#110).
4. Prescripción bienal (Ley 18.037, art. 82): se pagan los meses desde max(alta, reclamo − 24).
5. Intereses a tasa pasiva del BCRA (Spitale): cada diferencia se multiplica por el índice a la
   fecha de liquidación dividido por el índice al último día de su mes.

El haber máximo de cada mes se encadena desde el de marzo 2009 (Res. ANSES 135/2009) con la
movilidad oficial, igual que lo hace ANSES; desde julio 2024 se toma de montos_mensuales.csv. La
cadena reproduce al centavo los máximos que publicaron las resoluciones de 2009 a 2017 y el de
julio 2024.
"""

from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from motor import formato
from motor.actualizacion import DatosFaltantes
from motor.movilidad import (
    INICIO_DNU_274,
    LEYES,
    ResultadoMovilidad,
    Tramo,
    calcular_movilidad,
    nombre_de_periodo,
)
from motor.tipos import ErrorDeSolicitud, Paso, texto_monto
from tablas import SinDatos, TablaMontos
from tablas.badaro import TablaBadaro
from tablas.indices import Serie
from tablas.movilidad import TablaMovilidadHistorica
from tablas.periodos import sumar_meses
from tablas.tasa_pasiva import FUENTE, FUENTE_URL, VARIABLE_BCRA, TasaPasiva, ultimo_dia

UMBRAL_RAPISARDA = Decimal(15)
MESES_PRESCRIPCION = 24
DIGITOS_COEFICIENTE = Decimal("0.000001")
MESES_AGUINALDO = {"06", "12"}


@dataclass(frozen=True)
class SolicitudLiquidacion:
    periodo_alta: str
    fecha_reclamo: date
    fecha_liquidacion: date
    haber_inicial_judicial: Decimal
    cobrado: tuple[tuple[str, Decimal], ...]
    """(período, haber percibido sin bonos)."""
    tramos_sentencia: tuple[Tramo, ...] = ()
    incluir_aguinaldo: bool = True
    tope_declarado_inconstitucional: bool = False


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
    quita_tope: Decimal
    """Porcentaje que el haber máximo le quita al haber reajustado (0 si no lo supera)."""
    coeficiente_interes: Decimal
    interes: Decimal
    total: Decimal


@dataclass(frozen=True)
class ResultadoLiquidacion:
    meses: tuple[MesLiquidacion, ...]
    capital: Decimal
    intereses: Decimal
    total: Decimal
    periodo_desde: str
    criterio_prescripcion: str
    quita_maxima: Decimal
    supera_umbral: bool
    tope_aplicado: bool
    trazabilidad: tuple[Paso, ...]
    advertencias: tuple[str, ...]
    version_datos: str

    def a_contrato(self) -> dict:
        """Esquema LiquidacionResultado de contracts/openapi.yaml."""
        return {
            "meses": [
                {
                    "periodo": m.periodo,
                    "haber_reajustado": texto_monto(m.haber_reajustado),
                    "haber_cobrado": texto_monto(m.haber_cobrado),
                    "diferencia": texto_monto(m.diferencia),
                    "prescripto": m.prescripto,
                    "tope_aplicado": m.tope_aplicado,
                    "coeficiente_interes": format(m.coeficiente_interes, "f"),
                    "interes": texto_monto(m.interes),
                    "total": texto_monto(m.total),
                }
                for m in self.meses
            ],
            "totales": {
                "capital": texto_monto(self.capital),
                "intereses": texto_monto(self.intereses),
                "total": texto_monto(self.total),
            },
            "prescripcion": {
                "periodo_desde": self.periodo_desde,
                "criterio": self.criterio_prescripcion,
            },
            "tope": {
                "quita_maxima": f"{self.quita_maxima:.2f}",
                "supera_umbral": self.supera_umbral,
                "aplicado": self.tope_aplicado,
            },
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
        }


def haberes_maximos(
    desde: str, hasta: str, montos: TablaMontos, historica: TablaMovilidadHistorica
) -> dict[str, Decimal]:
    """Haber máximo de cada mes entre `desde` y `hasta` (Ley 26.417, art. 9)."""
    anclas = [a for a in historica if a.haber_maximo]
    if not anclas or desde < anclas[0].periodo:
        inicio = anclas[0].periodo if anclas else INICIO_DNU_274
        raise DatosFaltantes(
            f"El haber máximo está cargado desde {inicio}; {desde} queda fuera de las tablas."
        )
    ancla = anclas[0]
    maximos: dict[str, Decimal] = {}
    if desde < INICIO_DNU_274:
        fin = min(hasta, sumar_meses(INICIO_DNU_274, -1))
        cadena = calcular_movilidad(ancla.haber_maximo, ancla.periodo, fin, montos, historica)
        valores = {ancla.periodo: ancla.haber_maximo} | {m.periodo: m.haber for m in cadena.meses}
        maximos.update({p: v for p, v in valores.items() if p >= desde})
    periodo = max(desde, INICIO_DNU_274)
    while periodo <= hasta:
        try:
            maximos[periodo] = montos.de(periodo).haber_maximo
        except SinDatos as falta:
            raise DatosFaltantes(str(falta)) from None
        periodo = sumar_meses(periodo, 1)
    return maximos


def _periodo(fecha: date) -> str:
    return f"{fecha:%Y-%m}"


def _validar(s: SolicitudLiquidacion) -> dict[str, Decimal]:
    if s.haber_inicial_judicial <= 0:
        raise ErrorDeSolicitud("haber_inicial_judicial debe ser mayor que cero.")
    if s.fecha_reclamo > s.fecha_liquidacion:
        raise ErrorDeSolicitud(
            f"fecha_reclamo ({formato.fecha(s.fecha_reclamo)}) es posterior a fecha_liquidacion "
            f"({formato.fecha(s.fecha_liquidacion)})."
        )
    cobrado: dict[str, Decimal] = {}
    for periodo, monto in sorted(s.cobrado):
        if periodo in cobrado:
            raise ErrorDeSolicitud(f"cobrado repite el período {periodo}.")
        if monto < 0:
            raise ErrorDeSolicitud(f"El haber cobrado de {periodo} no puede ser negativo.")
        cobrado[periodo] = monto
    periodos = list(cobrado)
    if periodos[0] < s.periodo_alta:
        raise ErrorDeSolicitud(
            f"cobrado incluye {periodos[0]}, anterior al alta ({s.periodo_alta})."
        )
    if periodos[-1] > _periodo(s.fecha_liquidacion):
        raise ErrorDeSolicitud(
            f"cobrado incluye {periodos[-1]}, posterior a la fecha de liquidación."
        )
    for indice, periodo in enumerate(periodos):
        if periodo != sumar_meses(periodos[0], indice):
            raise ErrorDeSolicitud(
                f"Los meses de cobrado deben ser consecutivos: falta "
                f"{sumar_meses(periodos[0], indice)}."
            )
    return cobrado


def _meses_del_semestre(periodo: str, periodo_alta: str) -> int:
    """Meses con beneficio en el semestre que cierra en `periodo` (junio o diciembre)."""
    inicio = sumar_meses(periodo, -5)
    desde = max(inicio, periodo_alta)
    return 0 if desde > periodo else int(periodo[5:]) - int(desde[5:]) + 1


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
) -> ResultadoLiquidacion:
    cobrado = _validar(s)
    primero, ultimo = next(iter(cobrado)), next(reversed(cobrado))

    movilidad = calcular_movilidad(
        s.haber_inicial_judicial,
        s.periodo_alta,
        ultimo,
        montos,
        historica,
        s.tramos_sentencia,
        series,
        badaro,
    )
    reajustado = {s.periodo_alta: s.haber_inicial_judicial} | {
        m.periodo: m.haber for m in movilidad.meses
    }
    maximos = haberes_maximos(primero, ultimo, montos, historica)
    desde = max(s.periodo_alta, sumar_meses(_periodo(s.fecha_reclamo), -MESES_PRESCRIPCION))
    try:
        indice_final = tasa.indice(s.fecha_liquidacion)
    except SinDatos as falta:
        raise DatosFaltantes(str(falta)) from None

    meses = []
    for periodo, haber_cobrado in cobrado.items():
        sentencia, maximo = reajustado[periodo], maximos[periodo]
        quita = (sentencia - maximo) / sentencia * 100 if sentencia > maximo else Decimal(0)
        tope = sentencia > maximo and not s.tope_declarado_inconstitucional
        a_pagar = maximo if tope else sentencia
        mensual = max(Decimal(0), a_pagar - haber_cobrado)
        aguinaldo = Decimal(0)
        if s.incluir_aguinaldo and periodo[5:] in MESES_AGUINALDO:
            proporcion = Decimal(_meses_del_semestre(periodo, s.periodo_alta)) / 6
            aguinaldo = formato.redondear(mensual / 2 * proporcion)
        diferencia = mensual + aguinaldo
        prescripto = periodo < desde
        fecha_mes = min(ultimo_dia(periodo), s.fecha_liquidacion)
        coeficiente = (indice_final / tasa.indice(fecha_mes)).quantize(
            DIGITOS_COEFICIENTE, rounding=ROUND_HALF_UP
        )
        interes = Decimal(0) if prescripto else formato.redondear(diferencia * (coeficiente - 1))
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
            )
        )

    vigentes = [m for m in meses if not m.prescripto]
    capital = sum((m.diferencia for m in vigentes), Decimal(0))
    intereses = sum((m.interes for m in vigentes), Decimal(0))
    mayor_quita = max(vigentes, key=lambda m: m.quita_tope, default=None)
    quita_maxima = (
        mayor_quita.quita_tope.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        if mayor_quita
        else Decimal("0.00")
    )
    supera_umbral = quita_maxima >= UMBRAL_RAPISARDA
    criterio = (
        "Art. 82 Ley 18.037: se pagan los 2 años anteriores al reclamo administrativo "
        f"({formato.fecha(s.fecha_reclamo)}), desde {nombre_de_periodo(desde)}."
    )

    pasos = _trazabilidad(
        s,
        movilidad,
        reajustado,
        maximos,
        historica,
        meses,
        vigentes,
        desde,
        criterio,
        indice_final,
        capital,
        intereses,
        mayor_quita,
        quita_maxima,
    )
    advertencias = _advertencias(s, meses, vigentes, mayor_quita, quita_maxima, supera_umbral)

    return ResultadoLiquidacion(
        meses=tuple(meses),
        capital=capital,
        intereses=intereses,
        total=capital + intereses,
        periodo_desde=desde,
        criterio_prescripcion=criterio,
        quita_maxima=quita_maxima,
        supera_umbral=supera_umbral,
        tope_aplicado=any(m.tope_aplicado for m in vigentes),
        trazabilidad=tuple(pasos),
        advertencias=tuple(advertencias),
        version_datos=montos.ultimo_periodo,
    )


def _trazabilidad(
    s,
    movilidad,
    reajustado,
    maximos,
    historica,
    meses,
    vigentes,
    desde,
    criterio,
    indice_final,
    capital,
    intereses,
    mayor_quita,
    quita_maxima,
) -> list[Paso]:
    ultimo = meses[-1].periodo
    ancla = next(a for a in historica if a.haber_maximo)
    pasos = [
        Paso(
            paso="Haber inicial de la sentencia",
            valor=texto_monto(s.haber_inicial_judicial),
            unidad="pesos",
            formula=f"Fijado por la sentencia para {nombre_de_periodo(s.periodo_alta)}",
            norma="Sentencia de reajuste",
            fuente="Dato de entrada",
        ),
        Paso(
            paso=f"Haber reajustado a {nombre_de_periodo(ultimo)}",
            valor=texto_monto(reajustado[ultimo]),
            unidad="pesos",
            formula=(
                f"{formato.pesos(s.haber_inicial_judicial)} × movilidad de "
                f"{sumar_meses(s.periodo_alta, 1)} a {ultimo} "
                f"(+{formato.decimal_coma(movilidad.variacion_acumulada)} %), antes del tope"
                if movilidad.meses
                else "Sin meses de movilidad: el alta es el último mes liquidado"
            ),
            norma=_norma_movilidad(movilidad),
            fuente="Resoluciones de movilidad de ANSES y SSS (Boletín Oficial)",
        ),
    ]
    if mayor_quita and mayor_quita.quita_tope > 0:
        p = mayor_quita.periodo
        formula_tope = (
            f"(haber de la sentencia − haber máximo) / haber de la sentencia; en {p}: "
            f"({formato.pesos(reajustado[p])} − {formato.pesos(maximos[p])}) / "
            f"{formato.pesos(reajustado[p])}"
        )
    else:
        formula_tope = (
            "El haber de la sentencia no supera el haber máximo en los meses que se pagan"
        )
    norma_tope = "Ley 24.463 art. 9 inc. 3; umbral del 15 % (CSJN, Rapisarda)"
    if s.tope_declarado_inconstitucional:
        norma_tope += "; la sentencia lo declaró inconstitucional y no se aplica"
    pasos += [
        Paso(
            paso="Mayor quita del tope del haber máximo",
            valor=f"{quita_maxima:.2f}",
            unidad="porcentaje",
            formula=formula_tope,
            norma=norma_tope,
            fuente=f"Haber máximo encadenado desde {ancla.norma} con la movilidad oficial",
            fuente_url=ancla.fuente_url,
        ),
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
                ),
                norma="Sueldo anual complementario: 50 % del mayor haber del semestre",
            )
        )
    pasos += [
        Paso(
            paso="Capital",
            valor=texto_monto(capital),
            unidad="pesos",
            formula=f"Suma de las diferencias de {desde} a {ultimo}",
            norma="Sentencia de reajuste",
        ),
        Paso(
            paso="Intereses a tasa pasiva",
            valor=texto_monto(intereses),
            unidad="pesos",
            formula=(
                "Suma de diferencia × (coeficiente − 1). Coeficiente = índice al "
                f"{formato.fecha(s.fecha_liquidacion)} ({formato.decimal_coma(indice_final)}) / "
                "índice al último día de cada mes"
            ),
            norma="CSJN, Spitale (2004): tasa pasiva promedio del BCRA",
            fuente=f"{FUENTE}, API de estadísticas, variable {VARIABLE_BCRA}",
            fuente_url=FUENTE_URL,
        ),
        Paso(
            paso="Total a cobrar",
            valor=texto_monto(capital + intereses),
            unidad="pesos",
            formula=f"{formato.pesos(capital)} + {formato.pesos(intereses)}",
            norma="Ley 24.463 art. 22: pago dentro de los 120 días hábiles de firme la sentencia",
        ),
    ]
    return pasos


def _advertencias(s, meses, vigentes, mayor_quita, quita_maxima, supera_umbral) -> list[str]:
    advertencias = []
    if not vigentes:
        advertencias.append(
            "Todos los meses cargados están prescriptos: no hay diferencias para cobrar."
        )
    if supera_umbral and not s.tope_declarado_inconstitucional:
        advertencias.append(
            f"El tope del haber máximo quita {formato.decimal_coma(quita_maxima)} % en "
            f"{mayor_quita.periodo}: llega al umbral del 15 % de Rapisarda y se puede plantear su "
            "inconstitucionalidad. La liquidación lo aplica porque la sentencia no lo invalidó."
        )
    if s.tope_declarado_inconstitucional and 0 < quita_maxima < UMBRAL_RAPISARDA:
        advertencias.append(
            f"La sentencia invalidó el tope, aunque la quita máxima "
            f"({formato.decimal_coma(quita_maxima)} %) no llega al 15 % de Rapisarda."
        )
    negativos = [m.periodo for m in vigentes if m.haber_cobrado > m.haber_reajustado]
    if negativos:
        advertencias.append(
            f"En {len(negativos)} meses lo cobrado supera el haber de la sentencia (el primero, "
            f"{negativos[0]}); esas diferencias se toman como cero."
        )
    advertencias.append(
        "No descuenta pagos a cuenta (Reparación Histórica u otros acuerdos por los mismos "
        "períodos) ni retenciones de Ganancias."
    )
    return advertencias
