"""Lo que ANSES pagó en un mes, a partir de los renglones de su recibo (E2-02).

El haber de un recibo casi nunca viene en un renglón: es la PBU, la PC, la PAP y el complemento al
mínimo, menos la quita por el haber máximo. Acá cada concepto recibe un destino y, si ninguno quedó
sin clasificar, sale lo cobrado del mes como lo pide la liquidación (esquema HaberCobrado).

La clasificación mira la descripción y el signo, no el código: ANSES define los conceptos en su
página del recibo, pero no publica una lista oficial de códigos. Lo que no se reconoce no se
adivina: queda sin clasificar y lo decide la persona.
"""

import re
import unicodedata
from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from motor import criterios, formato
from motor.movilidad import nombre_de_periodo
from motor.tipos import ErrorDeSolicitud, Paso, texto_monto

Signo = Literal["suma", "resta"]
Destino = Literal[
    "haber_ordinario",
    "suplemento",
    "subsidios",
    "aguinaldo",
    "zona_austral",
    "asignaciones",
    "retroactivos",
    "otros",
    "descuentos",
    "sin_clasificar",
]

MAXIMO_CONCEPTOS = 60
DESTINOS: tuple[Destino, ...] = (
    "haber_ordinario",
    "suplemento",
    "subsidios",
    "aguinaldo",
    "zona_austral",
    "asignaciones",
    "retroactivos",
    "otros",
    "descuentos",
    "sin_clasificar",
)
FUENTE = "ANSES, Consultar el recibo de jubilación o pensión"
FUENTE_URL = "https://www.argentina.gob.ar/node/38916"
SIN_NORMA = "Suma de los renglones del recibo; no aplica una norma propia"
AVISO_CLASIFICACION = (
    "El destino de cada concepto sale de su descripción: ANSES no publica una lista oficial de "
    "códigos. Comparalo con el recibo antes de usarlo."
)


# --- Solicitud --------------------------------------------------------------------------------


@dataclass(frozen=True)
class ConceptoDelRecibo:
    descripcion: str
    monto: Decimal
    signo: Signo
    codigo: str | None = None
    destino: Destino | None = None
    """El que eligió la persona: vale sobre el que propone el motor."""


@dataclass(frozen=True)
class SolicitudRecibo:
    periodo: str
    conceptos: tuple[ConceptoDelRecibo, ...]
    neto: Decimal | None = None
    """El neto que dice el recibo, para controlar la lectura."""


# --- Clasificación ----------------------------------------------------------------------------


@dataclass(frozen=True)
class Regla:
    patron: re.Pattern[str]
    destino: Destino
    signo: Signo | None
    """Con qué signo lo define ANSES; `None` si la regla solo pide que decida la persona."""
    motivo: str
    norma: str | None = None


def _regla(
    patron: str, destino: Destino, signo: Signo | None, motivo: str, norma: str | None = None
) -> Regla:
    return Regla(re.compile(patron), destino, signo, motivo, norma)


REGLAS: tuple[Regla, ...] = (
    _regla(
        r"^(sub ?)?total|^(importe |haber |saldo )?neto\b|^liquido\b|^haber bruto\b",
        "sin_clasificar",
        None,
        "Parece un total del recibo y no un concepto. Quitalo, así no se cuenta dos veces.",
    ),
    _regla(
        r"\bmoratoria\b|\bsicam\b|\b(cuota|plan)\b.*\b(24476|25994|26970|27705)\b",
        "descuentos",
        "resta",
        "Cuota de la moratoria: baja lo que se cobra, no el haber.",
    ),
    _regla(
        r"\b24463\b.*\bart\w*? ?9\b|\bart\w*? ?9\b.*\b24463\b|\btope\b|\b(haber|monto) maximo\b",
        "haber_ordinario",
        "resta",
        "Quita por el haber máximo: el haber cobrado es el que queda después de restarla.",
        "Ley 24.463 art. 9",
    ),
    # ANSES lo llama «Retro Suplemento dinerario», pero es el suplemento del mes: va antes que los
    # retroactivos.
    _regla(
        r"\bsupl\w* din\w*|\b125 bis\b|\b82\b.*\b(smvm|salario minimo|minimo vital)\b",
        "suplemento",
        "suma",
        "Diferencia hasta el 82 % del salario mínimo: va aparte del haber.",
        "Ley 24.241 art. 125 bis",
    ),
    _regla(
        r"\bobra social\b|\bob soc\b|\binssjp\b|\bpami\b|\b19032\b",
        "descuentos",
        "resta",
        "Aporte a la obra social: baja lo que se cobra, no el haber.",
        "Ley 19.032 art. 8",
    ),
    # «Descuento prestación anual complementaria» es la obra social sobre el aguinaldo: va antes
    # que el aguinaldo.
    _regla(
        r"^desc(uento)?\b|\bcreditos?\b|\bargenta\b|\bprestamos?\b|\bmutual\w*|\bcoop\w*"
        r"|\bcuota social\b|\bsindica\w*|\bgremi\w*|\bganancias\b|\bembargo\b|\bseguro\b"
        r"|\bsepelio\b",
        "descuentos",
        "resta",
        "Descuento sobre lo que se cobra: no baja el haber.",
    ),
    _regla(
        r"\bretro\w*",
        "retroactivos",
        "suma",
        "Pago de otros meses: no es el haber de este.",
    ),
    _regla(
        r"\bsentencia\b|\breajust\w*|\bajustes?\b|\breliquid\w*|\bintereses\b|\banticipad\w*",
        "sin_clasificar",
        None,
        "Puede ser el haber ya reajustado o una suma de otros meses. Elegí cuál es.",
    ),
    _regla(
        r"\basignaci\w*|\basig\b|\bsalario familiar\b|\bayuda escolar\b",
        "asignaciones",
        "suma",
        "Asignación familiar: no integra el haber.",
        "Ley 24.714",
    ),
    _regla(
        r"\bzona (austral|desfavorable|patagonica)\b|\b19485\b",
        "zona_austral",
        "suma",
        "Bonificación por zona austral: en la liquidación se elige la zona y va aparte.",
        "Ley 19.485",
    ),
    _regla(
        r"\baguinaldo\b|\banual compl\w*|\bcompl\w* anual\b|\bhaber anual\b|\bsac\b",
        "aguinaldo",
        "suma",
        "Aguinaldo: la liquidación calcula su diferencia sobre el haber ordinario.",
    ),
    _regla(
        r"\bbono\b|\bayuda economica\b|\brefuerzo\b|\bextraordinari[oa] previsional\b"
        r"|\bsubsidio extraordinario\b",
        "subsidios",
        "suma",
        "Bono o subsidio: va aparte del haber.",
    ),
    _regla(
        r"\breparacion historica\b|\b27260\b.*\bacuerdo\b",
        "sin_clasificar",
        None,
        "La Reparación Histórica ajusta el haber por un acuerdo. Elegí si integra el haber que "
        "comparás: depende de qué se reclama.",
        "Ley 27.260",
    ),
    _regla(
        r"\bpuam\b|\buniversal (para el |p )?adulto mayor\b",
        "haber_ordinario",
        "suma",
        "Pensión Universal para el Adulto Mayor: es el haber de la prestación.",
        "Ley 27.260 art. 13",
    ),
    _regla(
        r"\bpbu\b|\bbasica universal\b",
        "haber_ordinario",
        "suma",
        "Prestación Básica Universal: integra el haber.",
        "Ley 24.241 art. 19",
    ),
    _regla(
        r"\bpc\b|\bprest\w* compensatoria\b",
        "haber_ordinario",
        "suma",
        "Prestación Compensatoria: integra el haber.",
        "Ley 24.241 art. 23",
    ),
    _regla(
        r"\bpap\b|\badic\w* (p|por) perman\w*",
        "haber_ordinario",
        "suma",
        "Prestación Adicional por Permanencia: integra el haber.",
        "Ley 24.241 art. 30",
    ),
    _regla(
        r"\b(compl\w*|dif\w*)( al| a la| a| de la| de)?( haber)? min\w*",
        "haber_ordinario",
        "suma",
        "Complemento hasta el haber mínimo: integra el haber.",
        "Ley 24.241 art. 125",
    ),
    _regla(
        r"\bedad avanzada\b",
        "haber_ordinario",
        "suma",
        "Prestación por edad avanzada: es el haber.",
        "Ley 24.241 art. 34 bis",
    ),
    _regla(
        r"\bret\w*\b.*\binval\w*",
        "haber_ordinario",
        "suma",
        "Retiro por invalidez: es el haber.",
        "Ley 24.241 art. 97",
    ),
    _regla(
        r"\bpension\b",
        "haber_ordinario",
        "suma",
        "Pensión: es el haber.",
        "Ley 24.241 art. 98",
    ),
    _regla(
        r"^haber(es)?( mensual\b.*| jubilatorio| previsional)?$|^jubilacion( ordinaria)?$",
        "haber_ordinario",
        "suma",
        "El haber, en un solo renglón.",
    ),
)
"""En orden: vale la primera que coincide. Cada motivo lo lee el usuario."""

MOTIVO_DECLARADO = "Lo elegiste vos."
MOTIVO_DESCONOCIDO: dict[Signo, str] = {
    "suma": "No está entre los conceptos que define ANSES. Elegí adónde va.",
    "resta": (
        "Resta y no se reconoce: puede ser el descuento de una entidad o una quita del haber. "
        "Elegí cuál es."
    ),
}
MOTIVO_SIGNO_AL_REVES: dict[Signo, str] = {
    "suma": "Suma, y ANSES lo define como un descuento. Revisá el signo o elegí adónde va.",
    "resta": "Resta, y ANSES lo define como un cobro. Revisá el signo o elegí adónde va.",
}


def normalizar(descripcion: str) -> str:
    """Sin mayúsculas, tildes ni puntuación: «P.B.U. - Ley 24.241» queda «pbu ley 24241»."""
    plano = unicodedata.normalize("NFD", descripcion.lower())
    plano = "".join(c for c in plano if unicodedata.category(c) != "Mn")
    plano = re.sub(r"\b[a-z](?:\. ?[a-z])+\b\.?", _sigla, plano)
    plano = re.sub(r"(?<=\d)\.(?=\d)", "", plano)
    return re.sub(r"[^a-z0-9]+", " ", plano).strip()


def _sigla(encontrada: re.Match[str]) -> str:
    return encontrada.group().replace(".", "").replace(" ", "") + " "


def clasificar(descripcion: str, signo: Signo) -> tuple[Destino, str, str | None]:
    """Destino, motivo y norma de un concepto. Ejemplo: «P.A.P.» sumando va al haber ordinario."""
    plano = normalizar(descripcion)
    for regla in REGLAS:
        if regla.patron.search(plano):
            if regla.signo is not None and regla.signo != signo:
                return "sin_clasificar", MOTIVO_SIGNO_AL_REVES[signo], None
            return regla.destino, regla.motivo, regla.norma
    return "sin_clasificar", MOTIVO_DESCONOCIDO[signo], None


# --- Resultado --------------------------------------------------------------------------------


@dataclass(frozen=True)
class ConceptoClasificado:
    concepto: ConceptoDelRecibo
    destino: Destino
    motivo: str
    norma: str | None

    @property
    def importe(self) -> Decimal:
        """Con su signo."""
        return self.concepto.monto if self.concepto.signo == "suma" else -self.concepto.monto

    def a_contrato(self) -> dict:
        c = self.concepto
        datos = {"codigo": c.codigo} if c.codigo else {}
        datos |= {
            "descripcion": c.descripcion,
            "monto": texto_monto(c.monto),
            "signo": c.signo,
            "destino": self.destino,
            "propuesto": c.destino is None,
            "motivo": self.motivo,
        }
        return datos | ({"norma": self.norma} if self.norma else {})


@dataclass(frozen=True)
class ControlDelNeto:
    cobros: Decimal
    descuentos: Decimal
    informado: Decimal

    @property
    def calculado(self) -> Decimal:
        return self.cobros - self.descuentos

    @property
    def coincide(self) -> bool:
        return self.calculado == self.informado

    def a_contrato(self) -> dict:
        return {
            "cobros": texto_monto(self.cobros),
            "descuentos": texto_monto(self.descuentos),
            "calculado": texto_monto(self.calculado),
            "informado": texto_monto(self.informado),
            "diferencia": texto_monto(self.informado - self.calculado),
            "coincide": self.coincide,
        }


@dataclass(frozen=True)
class HaberDelMes:
    """Esquema HaberCobrado: lo que pide `cobrado` en la liquidación y el comparativo."""

    periodo: str
    monto: Decimal
    suplemento: Decimal | None
    subsidios: Decimal | None

    def a_contrato(self) -> dict:
        datos = {"periodo": self.periodo, "monto": texto_monto(self.monto)}
        if self.suplemento is not None:
            datos["suplemento"] = texto_monto(self.suplemento)
        if self.subsidios is not None:
            datos["subsidios"] = texto_monto(self.subsidios)
        return datos


@dataclass(frozen=True)
class ResultadoRecibo:
    periodo: str
    conceptos: tuple[ConceptoClasificado, ...]
    cobrado: HaberDelMes | None
    control_neto: ControlDelNeto | None
    a_confirmar: tuple[str, ...]
    trazabilidad: tuple[Paso, ...]
    advertencias: tuple[str, ...]
    version_datos: str

    def total(self, destino: Destino) -> Decimal:
        """La suma de un destino con su signo; los descuentos, en positivo."""
        suma = sum((c.importe for c in self.conceptos if c.destino == destino), Decimal(0))
        return -suma if destino == "descuentos" else suma

    def a_contrato(self) -> dict:
        """Esquema ReciboResultado de contracts/openapi.yaml."""
        datos = {
            "periodo": self.periodo,
            "conceptos": [c.a_contrato() for c in self.conceptos],
            "totales": {d: texto_monto(self.total(d)) for d in DESTINOS},
        }
        if self.cobrado is not None:
            datos["cobrado"] = self.cobrado.a_contrato()
        if self.control_neto is not None:
            datos["control_neto"] = self.control_neto.a_contrato()
        return datos | {
            "a_confirmar": list(self.a_confirmar),
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
        }


# --- Cálculo ----------------------------------------------------------------------------------


def leer_recibo(s: SolicitudRecibo, version_datos: str) -> ResultadoRecibo:
    """Adónde va cada concepto, lo cobrado del mes y qué falta confirmar.

    Ejemplo: PBU $ 200.000,00 + PAP $ 300.000,00, obra social $ 17.000,00 y neto $ 483.000,00 dan
    un haber cobrado de $ 500.000,00, y 500.000 − 17.000 = 483.000 coincide con el neto.
    """
    if not s.conceptos:
        raise ErrorDeSolicitud("Falta al menos un concepto del recibo.", "conceptos")
    if len(s.conceptos) > MAXIMO_CONCEPTOS:
        raise ErrorDeSolicitud(f"Hasta {MAXIMO_CONCEPTOS} conceptos por recibo.", "conceptos")
    conceptos = tuple(_clasificado(c) for c in s.conceptos)
    resultado = ResultadoRecibo(
        periodo=s.periodo,
        conceptos=conceptos,
        cobrado=None,
        control_neto=_control(conceptos, s.neto),
        a_confirmar=(),
        trazabilidad=(),
        advertencias=(),
        version_datos=version_datos,
    )
    cobrado, pendientes = _haber_del_mes(resultado)
    if any(c.destino == "haber_ordinario" for c in conceptos):
        criterios.aplicar(criterios.HABER_COBRADO_DEL_RECIBO)
    return ResultadoRecibo(
        periodo=s.periodo,
        conceptos=conceptos,
        cobrado=cobrado,
        control_neto=resultado.control_neto,
        a_confirmar=(*pendientes, *_repetidos(conceptos), *_control_pendiente(resultado)),
        trazabilidad=_pasos(resultado),
        advertencias=_advertencias(resultado),
        version_datos=version_datos,
    )


def _clasificado(concepto: ConceptoDelRecibo) -> ConceptoClasificado:
    destino, motivo, norma = clasificar(concepto.descripcion, concepto.signo)
    if concepto.destino is None:
        return ConceptoClasificado(concepto, destino, motivo, norma)
    if concepto.destino == destino:
        return ConceptoClasificado(concepto, destino, motivo, norma)
    return ConceptoClasificado(concepto, concepto.destino, MOTIVO_DECLARADO, None)


def _control(
    conceptos: tuple[ConceptoClasificado, ...], neto: Decimal | None
) -> ControlDelNeto | None:
    if neto is None:
        return None
    return ControlDelNeto(
        cobros=sum((c.importe for c in conceptos if c.importe > 0), Decimal(0)),
        descuentos=-sum((c.importe for c in conceptos if c.importe < 0), Decimal(0)),
        informado=neto,
    )


def _haber_del_mes(r: ResultadoRecibo) -> tuple[HaberDelMes | None, tuple[str, ...]]:
    """Lo cobrado del mes, o por qué todavía no sale."""
    sin_clasificar = [c for c in r.conceptos if c.destino == "sin_clasificar"]
    if sin_clasificar:
        return None, tuple(f"«{_nombre(c)}»: {c.motivo}" for c in sin_clasificar)
    haber = r.total("haber_ordinario")
    if haber <= 0:
        return None, (
            "Falta el haber del mes: ningún concepto quedó como haber ordinario."
            if not any(c.destino == "haber_ordinario" for c in r.conceptos)
            else "Los conceptos del haber no dan un importe mayor que cero. Revisá los signos.",
        )
    partes: dict[str, Decimal | None] = {}
    for destino, nombre in (("suplemento", "El suplemento"), ("subsidios", "El bono")):
        hay = any(c.destino == destino for c in r.conceptos)
        partes[destino] = r.total(destino) if hay else None
        if hay and r.total(destino) < 0:
            return None, (f"{nombre} da un importe negativo. Revisá los signos.",)
    return HaberDelMes(r.periodo, haber, partes["suplemento"], partes["subsidios"]), ()


def _repetidos(conceptos: tuple[ConceptoClasificado, ...]) -> tuple[str, ...]:
    vistos: set[tuple] = set()
    avisos: dict[tuple, str] = {}
    for c in conceptos:
        clave = (normalizar(c.concepto.descripcion), c.importe)
        if clave in vistos and c.importe != 0:
            avisos[clave] = (
                f"«{_nombre(c)}» está más de una vez con {formato.pesos(c.concepto.monto)}. "
                "Fijate si el recibo lo trae repetido."
            )
        vistos.add(clave)
    return tuple(avisos.values())


def _control_pendiente(r: ResultadoRecibo) -> tuple[str, ...]:
    control = r.control_neto
    if control is None:
        return ("Sin el neto del recibo no se puede controlar que los importes estén bien leídos.",)
    if control.coincide:
        return ()
    diferencia = formato.pesos(abs(control.informado - control.calculado))
    return (
        f"Los cobros menos los descuentos dan {formato.pesos(control.calculado)} y el recibo dice "
        f"{formato.pesos(control.informado)}: {diferencia} de diferencia. Revisá los importes o si "
        "falta un renglón.",
    )


def _nombre(c: ConceptoClasificado) -> str:
    texto = " ".join(c.concepto.descripcion.split())
    return texto if len(texto) <= 60 else f"{texto[:59]}…"


def _pasos(r: ResultadoRecibo) -> tuple[Paso, ...]:
    pasos = []
    haberes = [c for c in r.conceptos if c.destino == "haber_ordinario"]
    if haberes:
        cuenta = "".join(
            f"{' + ' if c.importe >= 0 else ' − '}{_nombre(c)} {formato.pesos(c.concepto.monto)}"
            for c in haberes
        )
        normas = dict.fromkeys(c.norma for c in haberes if c.norma)
        pasos.append(
            Paso(
                paso=f"Haber ordinario cobrado en {nombre_de_periodo(r.periodo)}",
                valor=texto_monto(r.total("haber_ordinario")),
                unidad="pesos",
                formula=cuenta.removeprefix(" + ").strip(),
                norma=" · ".join(normas) or SIN_NORMA,
                fuente=FUENTE,
                fuente_url=FUENTE_URL,
            )
        )
    if r.control_neto is not None:
        c = r.control_neto
        pasos.append(
            Paso(
                paso="Control con el neto del recibo",
                valor=texto_monto(c.calculado),
                unidad="pesos",
                formula=(
                    f"cobros {formato.pesos(c.cobros)} − descuentos {formato.pesos(c.descuentos)}; "
                    f"el recibo dice {formato.pesos(c.informado)}"
                ),
                norma=SIN_NORMA,
            )
        )
    return tuple(pasos)


def _advertencias(r: ResultadoRecibo) -> tuple[str, ...]:
    avisos = [AVISO_CLASIFICACION]
    if (retroactivos := r.total("retroactivos")) != 0:
        avisos.append(
            f"Los retroactivos ({formato.pesos(retroactivos)}) son de otros meses y no entran en "
            "el haber cobrado. Si pagan parte de la diferencia que reclamás, cargalos en la "
            "liquidación como pago reconocido de cada mes."
        )
    if (aguinaldo := r.total("aguinaldo")) != 0:
        avisos.append(
            f"El aguinaldo ({formato.pesos(aguinaldo)}) no entra en el haber cobrado: la "
            "liquidación calcula su diferencia sobre el haber ordinario."
        )
    if (zona := r.total("zona_austral")) != 0:
        avisos.append(
            f"La bonificación por zona austral ({formato.pesos(zona)}) no entra en el haber "
            "cobrado: en la liquidación se elige la zona."
        )
    return tuple(avisos)
