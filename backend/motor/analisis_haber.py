"""Lo que acompaña al primer haber (T-82): vías de acceso, neto estimado, tasa de sustitución y
reclamos.

- Vías de acceso (`alternativas`): si no se cumplen los requisitos de la prestación pedida, las
  otras con los mismos datos: la prestación por edad avanzada (Ley 24.241 art. 34 bis) y la PUAM
  (Ley 27.260 arts. 13 a 16, texto según la Ley 27.467). Con la edad avanzada pedida, también la
  jubilación ordinaria. Sin los de un régimen especial, la ordinaria del régimen general (T-163).
- Neto estimado: el total del mes menos el aporte al INSSJP (Ley 19.032 art. 8 inc. a: 3 % hasta
  el haber mínimo y 6 % sobre lo que lo excede), sobre el haber y la bonificación por zona
  austral, la misma base que la liquidación (T-74 y T-77). Un beneficio del SIPA paga el inc. a;
  el inc. b es del régimen de autónomos anterior. El bono no es remunerativo y no aporta. La API
  no encontró una regla sobre el suplemento del art. 125 bis y no lo suma a la base (criterio).
- Tasa de sustitución: el haber sobre el promedio actualizado, en porcentaje.
- Reclamos (`criterios_judiciales`): el haber sin cada tope que se aplicó y que la Corte Suprema
  declaró inconstitucional en un caso concreto: los 35 años de la PC (Barrios, 21/08/2013), el
  tope de la PC del art. 26 (Argento, 26/03/2013) y el haber máximo (umbral del 15 % de
  Rapisarda). Con tareas penosas, también el haber con los años diferenciales equivalentes en la
  PC y la PAP (T-127, `motor/equivalencia_diferencial.py`), que ordenaron salas de la Cámara
  Federal de la Seguridad Social. No son el haber que paga ANSES.
"""

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from motor import criterios, formato, puam
from motor.equivalencia_diferencial import (
    NORMA_EQUIVALENCIA,
    AniosEquivalentes,
    aplicar_criterio,
    texto_anios,
)
from motor.pagos_a_cuenta import (
    APORTE_GENERAL,
    FUENTE_URL_INSSJP,
    NORMA_INSSJP,
    TASA_EXCEDENTE,
    TASA_HASTA_MINIMO,
    aporte,
)
from motor.tipos import (
    Paso,
    Regimen,
    Requisito,
    ResultadoHaberInicial,
    SolicitudHaberInicial,
    texto_decimal,
    texto_monto,
)
from motor.topes import UMBRAL_RAPISARDA

PORCENTAJE = Decimal("0.01")
HABERES_MINIMOS_GANANCIAS = 8

NORMA_EDAD_AVANZADA = "Ley 24.241 art. 34 bis"
NORMA_ORDINARIA = "Ley 24.241 arts. 17, 19 y 20"
NORMA_PASE_AL_GENERAL: dict[Regimen, str] = {
    "docente": "Decreto 473/92 art. 2 inc. 3",
    "docente_universitario": "Res. SSS 33/2009 anexo art. 1 inc. a ap. 1",
}
"""La norma que manda al régimen general a quien no reúne los requisitos del especial. Los otros
regímenes no tienen una propia: rige la Ley 24.241, que pide 30 años en uno o más regímenes."""
NOTA_SIN_SUPLEMENTO = (
    "Los servicios del régimen especial cuentan como comunes y no hay suplemento{norma}."
)
NOTA_LIMITES_DIFERENCIALES = (
    "La edad y los años son los del régimen diferencial de los servicios cargados."
)
NOTA_DIFERENCIALES_COMUNES = (
    "Los servicios diferenciales cuentan como comunes: no se cumplen los requisitos de su régimen."
)
NOTA_ART_10_BIS = (
    "A quien no reúne los años en el cargo, la Ley 24.018 art. 10 bis le reconoce la diferencia "
    "con el haber del régimen, en proporción a ese tiempo. Iusia la calcula si se cumplen los "
    "demás requisitos del régimen; este importe no la incluye."
)
NOTA_REMUNERACIONES_SIMULTANEAS = (
    "El promedio sale de las remuneraciones o del importe cargados. Si no incluyen las del cargo "
    "simultáneo, hay que sumarlas: se excluyen solo para pagar la prestación por simultaneidad "
    "(Res. SSS 33/2009 anexo art. 1 inc. b)."
)
FUENTE_URL_LEY_24241 = "https://www.argentina.gob.ar/normativa/nacional/ley-24241-639/actualizacion"
FUENTE_URL_GANANCIAS = (
    "https://www.arca.gob.ar/gananciasYBienes/ganancias/personas-humanas-sucesiones-indivisas/"
    "deducciones/deducciones-especificas.asp"
)
FUENTE_URL_BARRIOS = (
    "https://www.csjn.gov.ar/archivo-cij/nota-12034-La-Corte-declara-la-inconstitucionalidad-de-la-"
    ""
    "norma-que-establece-un-tope-de-35-a-os-de-aportes-para-el-c-lculo-de-la-Prestaci-n-Compensatoria.html"
)
FUENTE_URL_ARGENTO = (
    ""
    "https://aldiaargentina.microjuris.com/2013/06/18/el-art-26-de-la-ley-24241-es-inconstitucional-"
    "dado-que-produce-una-merma-en-el-haber-previsional-que-resulta-confiscatoria/"
)
FUENTE_URL_LOHLE = (
    "https://repositorio.mpd.gov.ar/documentos/"
    "Lohle%2C%20Mar%C3%ADa%20Teresa%20In%C3%A9s%20c.%20ANSES.pdf"
)
FUENTE_URL_SCATAGLINI = "https://ar.vlex.com/vid/scataglini-pedro-antonio-c-931709968"
FUENTE_URL_LOPEZ = "https://ar.vlex.com/vid/lopez-lorenzo-c-anses-904579967"
FUENTE_URL_VON_DIEZELSKI = "https://portaldeabogados.com/foros/viewtopic.php?p=724493"
EN_CONTRA_DE_LA_EQUIVALENCIA = (
    "CFSS, Sala I, «Von Diezelski» (28/04/2011): por mayoría rechazó la equivalencia, porque el "
    "actor no necesitó servicios comunes para jubilarse. CFSS, Sala II, «Gómez» (01/09/2022): "
    "consideró correctos los años que computó ANSES; la copia que leímos no llega a la parte "
    "resolutiva."
)
EN_CONTRA_ES_EL_CASO = (
    " Esta solicitud está en la situación de «Von Diezelski»: los servicios diferenciales alcanzan "
    "solos los {regimen} años del régimen."
)

Respaldo = Literal["camara_federal", "voto_en_disidencia"]
"""Quién sostiene un reclamo que no es de la Corte Suprema."""


def porcentaje(parte: Decimal, total: Decimal) -> Decimal:
    """parte / total × 100, sin redondear (el contrato lo informa con dos decimales)."""
    return parte / total * 100


def tasa_sustitucion(haber: Decimal, promedio: Decimal) -> Decimal | None:
    """Haber / promedio × 100, a dos decimales. Sin promedio, no hay tasa."""
    if promedio <= 0:
        return None
    return porcentaje(haber, promedio).quantize(PORCENTAJE, rounding=ROUND_HALF_UP)


# --- Neto estimado ----------------------------------------------------------------------------


@dataclass(frozen=True)
class NetoEstimado:
    total_mensual: Decimal
    base_aporte: Decimal
    aporte_inssjp: Decimal
    formula: str
    advertencias: tuple[str, ...]

    @property
    def neto(self) -> Decimal:
        return self.total_mensual - self.aporte_inssjp

    def a_contrato(self) -> dict:
        """Esquema NetoEstimado de contracts/openapi.yaml."""
        return {
            "total_mensual": texto_monto(self.total_mensual),
            "base_aporte": texto_monto(self.base_aporte),
            "aporte_inssjp": texto_monto(self.aporte_inssjp),
            "neto": texto_monto(self.neto),
            "formula": self.formula,
            "norma": NORMA_INSSJP[APORTE_GENERAL],
            "fuente_url": FUENTE_URL_INSSJP,
            "advertencias": list(self.advertencias),
        }


def neto_estimado(
    haber: Decimal,
    zona: Decimal | None,
    suplemento: Decimal,
    total_mensual: Decimal,
    haber_minimo: Decimal,
    con_moratoria: bool,
) -> NetoEstimado:
    """Total del mes menos el aporte al INSSJP sobre el haber (y la bonificación por zona austral).

    Ejemplo con el haber mínimo de $ 444.158,46 y un haber de $ 1.253.182,22: 3 % × 444.158,46 +
    6 % × 809.023,76 = $ 61.866,18 de aporte.
    """
    base = haber + (zona or Decimal(0))
    if suplemento:
        criterios.aplicar(criterios.INSSJP_SIN_SUPLEMENTO)
    descuento = formato.redondear(aporte(base, haber_minimo, APORTE_GENERAL))
    hasta, excedente = min(base, haber_minimo), max(Decimal(0), base - haber_minimo)
    sobre = "el haber inicial y la bonificación por zona austral" if zona else "el haber inicial"
    formula = (
        f"{formato.pesos(total_mensual)} − aporte al INSSJP sobre {sobre}: "
        f"{formato.decimal_coma(TASA_HASTA_MINIMO * 100).rstrip('0').rstrip(',')} % × "
        f"{formato.pesos(hasta)}"
    )
    if excedente:
        formula += (
            f" + {formato.decimal_coma(TASA_EXCEDENTE * 100).rstrip('0').rstrip(',')} % × "
            f"{formato.pesos(excedente)}"
        )
    formula += f" = {formato.pesos(descuento)}"
    advertencias = []
    tope_ganancias = HABERES_MINIMOS_GANANCIAS * haber_minimo
    if base + suplemento > tope_ganancias:
        advertencias.append(
            f"El haber supera 8 haberes mínimos ({formato.pesos(tope_ganancias)}), la deducción "
            "específica de los jubilados en el impuesto a las Ganancias: puede tener retención, "
            "que "
            "este neto no descuenta."
        )
    if con_moratoria:
        advertencias.append(
            "No descuenta la cuota del plan de moratoria, que se paga con descuentos del haber: la "
            "calcula la pantalla de moratoria."
        )
    return NetoEstimado(total_mensual, base, descuento, formula, tuple(advertencias))


# --- Vías de acceso ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Alternativa:
    prestacion: str
    requisitos: tuple[Requisito, ...]
    haber: Decimal | None
    a_confirmar: tuple[str, ...]
    notas: tuple[str, ...]
    norma: str
    fuente_url: str
    regimen: Regimen | None = None
    """`general` si se pidió un régimen especial y esta vía va por el general (T-163)."""

    @property
    def disponible(self) -> bool:
        return all(r.cumple for r in self.requisitos)

    def a_contrato(self) -> dict:
        """Esquema AlternativaPrestacion de contracts/openapi.yaml."""
        datos: dict = {"prestacion": self.prestacion}
        if self.regimen is not None:
            datos["regimen"] = self.regimen
        datos["disponible"] = self.disponible
        if self.haber is not None:
            datos["haber"] = texto_monto(self.haber)
        return datos | {
            "requisitos": [
                {"requisito": r.requisito, "cumple": r.cumple, "detalle": r.detalle}
                for r in self.requisitos
            ],
            "a_confirmar": list(self.a_confirmar),
            "notas": list(self.notas),
            "norma": self.norma,
            "fuente_url": self.fuente_url,
        }


def alternativa_puam(s: SolicitudHaberInicial, haber_minimo: Decimal) -> Alternativa:
    """PUAM: 80 % del haber mínimo del alta (Ley 27.260 art. 14), con los controles de `puam`.

    Con el haber mínimo de $ 444.158,46, la PUAM es de $ 355.326,77.
    """
    vigente = s.periodo_alta >= puam.INICIO_PUAM
    control = puam.controlar(
        s.afiliado.fecha_nacimiento,
        s.fecha_solicitud or s.fecha_cese,
        s.otras_prestaciones,
        vigente=vigente,
        que="el alta",
    )
    return Alternativa(
        prestacion="puam",
        requisitos=control.requisitos,
        haber=formato.redondear(puam.PROPORCION_PUAM * haber_minimo) if vigente else None,
        a_confirmar=control.a_confirmar,
        notas=(
            f"Es el 80 % del haber mínimo ({formato.pesos(haber_minimo)}) y se actualiza con la "
            "movilidad (art. 14): menos que cualquier jubilación, que garantiza el haber mínimo.",
            "No genera derecho a pensión: es personalísima (art. 15 inc. a).",
        ),
        norma=puam.NORMA_PUAM,
        fuente_url=puam.FUENTE_URL_PUAM,
    )


def _notas_del_pase(s: SolicitudHaberInicial) -> tuple[str, ...]:
    """Qué cambia al pasar de un régimen especial al general."""
    norma = NORMA_PASE_AL_GENERAL.get(s.regimen)
    notas = [NOTA_SIN_SUPLEMENTO.format(norma=f" ({norma})" if norma else "")]
    if s.regimen == "magistrado":
        notas.append(NOTA_ART_10_BIS)
    if s.regimen_especial is not None and s.regimen_especial.simultaneidad is not None:
        notas.append(NOTA_REMUNERACIONES_SIMULTANEAS)
    return tuple(notas)


def aviso_cumple_el_general(haber: Decimal) -> str:
    return (
        "Con los mismos servicios se cumplen los requisitos del régimen general: el haber de esa "
        f"vía es de {formato.pesos(haber)}, sin el suplemento del régimen especial."
    )


def alternativa_calculada(
    prestacion: str,
    resultado: ResultadoHaberInicial,
    desde_especial: SolicitudHaberInicial | None = None,
) -> Alternativa:
    """Edad avanzada o jubilación ordinaria: el `resultado` de la misma solicitud con esa vía.

    `desde_especial` es la solicitud de un régimen especial que no se cumple: la vía va por el
    régimen general y lo dice.
    """
    if prestacion == "edad_avanzada":
        notas = (
            "La PBU entra al 70 % (art. 34 bis ap. 3); la PC y la PAP, completas.",
            "Es incompatible con cualquier jubilación, pensión o retiro, salvo que opte por esta "
            "(art. "
            "34 bis ap. 4).",
        )
        norma = NORMA_EDAD_AVANZADA
    else:
        notas = ("La PBU entra completa y el haber genera derecho a pensión.",)
        norma = NORMA_ORDINARIA
    if (diferencial := resultado.regimen_diferencial) is not None:
        propio = diferencial.requisitos_aplicados == "regimen_diferencial"
        notas = (NOTA_LIMITES_DIFERENCIALES if propio else NOTA_DIFERENCIALES_COMUNES, *notas)
    if desde_especial is not None:
        notas = (*_notas_del_pase(desde_especial), *notas)
        if pase := NORMA_PASE_AL_GENERAL.get(desde_especial.regimen):
            norma = f"{norma} · {pase}"
    return Alternativa(
        prestacion=prestacion,
        requisitos=resultado.requisitos,
        haber=resultado.haber_inicial,
        a_confirmar=(),
        notas=notas,
        norma=norma,
        fuente_url=FUENTE_URL_LEY_24241,
        regimen="general" if desde_especial is not None else None,
    )


# --- Reclamos judiciales ----------------------------------------------------------------------


@dataclass(frozen=True)
class CriterioJudicial:
    criterio: str
    precedente: str
    norma: str
    haber: Decimal
    diferencia: Decimal
    quita: Decimal
    descripcion: str
    fuente_url: str | None = None
    alcanza_umbral: bool | None = None
    respaldo: Respaldo | None = None
    """Solo si no es de la Corte Suprema, como los tres topes."""
    en_contra: str | None = None
    trazabilidad: tuple[Paso, ...] = ()

    def a_contrato(self) -> dict:
        """Esquema CriterioJudicialHaber de contracts/openapi.yaml."""
        datos = {
            "criterio": self.criterio,
            "precedente": self.precedente,
            "norma": self.norma,
            "haber": texto_monto(self.haber),
            "diferencia": texto_monto(self.diferencia),
            "quita": texto_decimal(self.quita),
            "descripcion": self.descripcion,
        }
        if self.alcanza_umbral is not None:
            datos["alcanza_umbral"] = self.alcanza_umbral
        if self.respaldo is not None:
            datos["respaldo"] = self.respaldo
        if self.en_contra is not None:
            datos["en_contra"] = self.en_contra
        if self.fuente_url:
            datos["fuente_url"] = self.fuente_url
        if self.trazabilidad:
            datos["trazabilidad"] = [p.a_contrato() for p in self.trazabilidad]
        return datos


def _coma(valor: Decimal) -> str:
    return texto_decimal(valor).replace(".", ",")


def sin_tope_de_anios(
    anios: int, pc: Decimal, pc_sin_tope: Decimal, haber: Decimal, haber_actual: Decimal
) -> CriterioJudicial:
    """Barrios: la PC con todos los años anteriores al 01/07/1994, no solo 35."""
    quita = porcentaje(pc_sin_tope - pc, pc_sin_tope)
    return CriterioJudicial(
        criterio="sin_tope_anios_pc",
        precedente="CSJN, «Barrios, Idilio Anelio c/ ANSES» (21/08/2013)",
        norma="Ley 24.241 art. 24 (tope de 35 años de la PC)",
        haber=haber,
        diferencia=haber - haber_actual,
        quita=quita,
        descripcion=(
            f"La PC computa 35 de los {anios} años con aportes anteriores al 01/07/1994, y el "
            "tope le "
            f"quita el {_coma(quita)} %. La Corte declaró inconstitucional ese tope para quien "
            "tenía "
            "casi 45 años de servicios, porque castiga a quien más aportó. Se plantea caso por "
            "caso."
        ),
        fuente_url=FUENTE_URL_BARRIOS,
    )


def sin_tope_de_la_pc(
    pc_tope: Decimal, pc_sin_tope: Decimal, haber: Decimal, haber_actual: Decimal
) -> CriterioJudicial:
    """Argento: la PC sin el tope del art. 26."""
    quita = porcentaje(pc_sin_tope - pc_tope, pc_sin_tope)
    return CriterioJudicial(
        criterio="sin_tope_pc",
        precedente="CSJN, «Argento, Federico Ernesto c/ ANSeS s/ reajustes varios» (26/03/2013)",
        norma="Ley 24.241 art. 26 (haber máximo de la PC) · Res. SSS 3/2021 ap. 8",
        haber=haber,
        diferencia=haber - haber_actual,
        quita=quita,
        descripcion=(
            "El tope del art. 26 (0,208 haberes mínimos por año) le quita a la PC el "
            f"{_coma(quita)} %. "
            "La Corte lo declaró inconstitucional cuando la quita es confiscatoria: en «Argento» "
            "superaba el 70 %. Se plantea caso por caso."
        ),
        fuente_url=FUENTE_URL_ARGENTO,
    )


def sin_tope_al_cese(
    haber: Decimal,
    haber_actual: Decimal,
    meses: int,
    base: Decimal,
    norma: str,
    del_momento: str = "del cese",
) -> CriterioJudicial:
    """El haber sin el tope a la remuneración ya actualizada; queda el de cada mes (art. 25)."""
    quita = porcentaje(haber - haber_actual, haber)
    supera = quita > UMBRAL_RAPISARDA
    cuantos = "1 mes" if meses == 1 else f"{meses} meses"
    return CriterioJudicial(
        criterio="sin_tope_remuneracion_actualizada",
        precedente="CF La Plata, Sala I, «Scataglini, Pedro Antonio c/ ANSES» (16/05/2023)",
        norma=norma,
        haber=haber,
        diferencia=haber - haber_actual,
        quita=quita,
        descripcion=(
            f"En {cuantos}, la remuneración actualizada se limitó a la base imponible máxima "
            f"{del_momento} ({formato.pesos(base)}), y eso le quita el {_coma(quita)} % al haber. "
            "La Cámara Federal de La Plata declaró inconstitucional ese tope porque lo agrega una "
            "resolución y no está en la ley. Se plantea caso por caso."
        ),
        fuente_url=FUENTE_URL_SCATAGLINI,
        alcanza_umbral=supera,
        respaldo="camara_federal",
        en_contra=(
            "CFSS, Sala II, «Torre, Félix c/ ANSES» (23/06/2021): solo es inconstitucional si la "
            f"quita sobre el haber supera el 15 %. Esta {'lo supera' if supera else 'no lo supera'}"
            ". El tope de cada mes (Ley 24.241 art. 25) es otro, y la Corte lo sostuvo en "
            "«Gualtieri» (Fallos 340:411)."
        ),
    )


def sin_tope_a_la_suma(
    haber: Decimal, haber_actual: Decimal, meses: int, norma: str
) -> CriterioJudicial:
    """«Lohle»: cada empleo y cada renta de autónomo con su propio tope, sin el de la suma."""
    quita = porcentaje(haber - haber_actual, haber)
    cuantos = "1 mes" if meses == 1 else f"{meses} meses"
    return CriterioJudicial(
        criterio="sin_tope_servicios_simultaneos",
        precedente="CSJN, «Lohle, María Teresa Inés c/ ANSES» (15/10/2015)",
        norma=norma,
        haber=haber,
        diferencia=haber - haber_actual,
        quita=quita,
        descripcion=(
            f"En {cuantos} hubo más de un trabajo a la vez y la suma se limitó a la base imponible "
            f"máxima, lo que le quita el {_coma(quita)} % al haber. La Corte confirmó que ese "
            "límite no vale si se aportó por cada trabajo por separado: esos aportes quedarían sin "
            "ninguna contraprestación. Acá cada remuneración y cada renta tiene su propio tope. "
            "Hay que acreditar los aportes de cada una, y se plantea caso por caso."
        ),
        fuente_url=FUENTE_URL_LOHLE,
    )


def sin_tope_maximo(sin_topes: Decimal, haber_maximo: Decimal) -> CriterioJudicial:
    """Rapisarda: el haber sin el tope del haber máximo; se plantea si la quita llega al 15 %."""
    quita = porcentaje(sin_topes - haber_maximo, sin_topes)
    alcanza = quita >= UMBRAL_RAPISARDA
    criterios.aplicar(criterios.TOPE_MAXIMO_RAPISARDA)
    conclusion = (
        "llega a ese umbral y se puede plantear su inconstitucionalidad"
        if alcanza
        else "no llega a ese umbral"
    )
    return CriterioJudicial(
        criterio="sin_tope_maximo",
        precedente="CSJN, «Rapisarda, José León c/ ANSES»",
        norma="Ley 24.463 art. 9 inc. 3 (haber máximo)",
        haber=sin_topes,
        diferencia=sin_topes - haber_maximo,
        quita=quita,
        descripcion=(
            f"El haber máximo ({formato.pesos(haber_maximo)}) le quita el {_coma(quita)} % al "
            "haber. "
            "Con la doctrina de «Rapisarda», el tope es confiscatorio si la quita llega al 15 %: "
            "esta "
            f"{conclusion}."
        ),
        alcanza_umbral=alcanza,
    )


def con_equivalencia_diferencial(
    equivalentes: AniosEquivalentes,
    pasos: tuple[Paso, ...],
    anios: int,
    anios_con_equivalencia: int,
    prestaciones: Decimal,
    prestaciones_con_equivalencia: Decimal,
    haber: Decimal,
    haber_actual: Decimal,
) -> CriterioJudicial:
    """La PC y la PAP con los años diferenciales equivalentes, en cada una de las dos lecturas.

    `prestaciones` es PC + PAP. `fuente_url` es la copia del fallo que se leyó: ninguna es oficial.
    """
    aplicar_criterio()
    regimen = equivalentes.anios_regimen
    lleva = f"{anios_con_equivalencia} años para la PC y la PAP, en lugar de {anios}"
    if equivalentes.lectura == "equivalencia_diferencial":
        respaldo: Respaldo = "camara_federal"
        precedente = (
            "CFSS, Sala I, «López, Lorenzo c/ ANSES» (16/05/2022), y Sala II, «Nieva, José Rolando "
            "c/ ANSES» (29/11/2019)"
        )
        descripcion = (
            "ANSES cuenta cada año diferencial como uno. Con la proporción entre los 30 años del "
            f"régimen general y los {regimen} de este, cada uno vale {equivalentes.factor} años "
            f"comunes: {lleva}. Es jurisprudencia de cámara, no de la Corte Suprema, y hay fallos "
            "en contra: se plantea caso por caso."
        )
        fuente_url = FUENTE_URL_LOPEZ
    else:
        respaldo = "voto_en_disidencia"
        precedente = "CFSS, Sala I, «Von Diezelski, Alfredo c/ ANSeS» (28/04/2011), disidencia"
        descripcion = (
            f"La misma proporción, solo para los {texto_anios(equivalentes.dias_excedentes)} años "
            f"trabajados por encima de los {regimen} que pide el régimen: {lleva}. La votó la "
            "disidencia de «Von Diezelski» y la pidió la parte en «Cucurullo» (Cám. Fed. Paraná, "
            "30/07/2020). No encontramos un fallo que la aplique por mayoría. Se plantea caso por "
            "caso."
        )
        fuente_url = FUENTE_URL_VON_DIEZELSKI
    return CriterioJudicial(
        criterio=equivalentes.lectura,
        precedente=precedente,
        norma=NORMA_EQUIVALENCIA,
        haber=haber,
        diferencia=haber - haber_actual,
        quita=porcentaje(
            prestaciones_con_equivalencia - prestaciones, prestaciones_con_equivalencia
        ),
        descripcion=descripcion,
        fuente_url=fuente_url,
        respaldo=respaldo,
        en_contra=EN_CONTRA_DE_LA_EQUIVALENCIA
        + (EN_CONTRA_ES_EL_CASO.format(regimen=regimen) if equivalentes.alcanza_solo else ""),
        trazabilidad=pasos,
    )
