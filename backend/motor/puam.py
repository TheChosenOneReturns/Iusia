"""Pensión Universal para el Adulto Mayor (PUAM): qué puede evaluar la API y qué no.

Normas, leídas en argentina.gob.ar:
- Ley 27.260, art. 13: 65 años y cinco incisos (residencia inicial, no ser beneficiario de otra
  prestación, no cobrar el desempleo, la opción de quien cobra una sola y mantener la residencia).
  El último párrafo, de la Ley 27.467 art. 37, agrega la evaluación de ANSES.
- Decreto 110/2018, anexo II art. 1: tener derecho a otra prestación, aunque no se cobre, también la
  impide; cuentan las cajas provinciales, municipales y profesionales.
- Ley 27.260, art. 16 (texto de la Ley 27.467 art. 38): incompatible con trabajar, salvo el
  monotributo de quien está en el Registro de Efectores.

De todo eso, la solicitud solo trae la edad y, si se declara, lo que se cobra de otras prestaciones.
Lo demás va en `a_confirmar`: la PUAM es una vía posible, nunca un derecho acreditado (#404).
"""

from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from motor import formato
from motor.servicios import edad_cumplida
from motor.tipos import Requisito

PROPORCION_PUAM = Decimal("0.80")
EDAD_PUAM = 65
INICIO_PUAM = "2016-07"
VIGENCIA_PUAM = date(2016, 7, 22)
"""Publicación de la Ley 27.260 en el Boletín Oficial."""

NOMBRE_PUAM = "Pensión Universal para el Adulto Mayor (PUAM)"
NORMA_PUAM = "Ley 27.260 arts. 13 a 16 (texto según la Ley 27.467) · Decreto 110/2018 anexo II"
FUENTE_URL_PUAM = "https://www.argentina.gob.ar/normativa/nacional/ley-27260-263691/actualizacion"

OTRA_PRESTACION = "Sin otra jubilación, pensión o retiro"
_CUALES = (
    "Cuentan las contributivas y las no contributivas, también las de cajas provinciales, "
    "municipales y profesionales (art. 13 inc. 2 y Decreto 110/2018, anexo II art. 1)."
)
CONDICIONES = (
    "Residencia: sin plazo para quien es argentino nativo o por opción; 10 años de residencia "
    "legal antes de la solicitud si es naturalizado; 20 años si es extranjero, 10 de ellos "
    "inmediatamente anteriores (art. 13 inc. 1). Después hay que mantener la residencia en el país "
    "(inc. 5).",
    "Desempleo: no cobrar la prestación por desempleo (art. 13 inc. 3).",
    "Trabajo: no trabajar en relación de dependencia ni por cuenta propia. La excepción es el "
    "monotributo con inscripción en el Registro Nacional de Efectores de Desarrollo Local y "
    "Economía Social (art. 16, texto según la Ley 27.467).",
    "Evaluación de ANSES: socioeconómica y patrimonial, antes del otorgamiento (art. 13, último "
    "párrafo, incorporado por la Ley 27.467).",
)
"""Lo que ninguna solicitud puede acreditar."""


@dataclass(frozen=True)
class ControlPuam:
    requisitos: tuple[Requisito, ...]
    a_confirmar: tuple[str, ...]


def _otras_prestaciones(declarado: Decimal | None) -> tuple[tuple[Requisito, ...], str]:
    """Distingue el dato que falta, la declaración de que no cobra y el importe declarado."""
    if declarado is None:
        return (), (
            "Otras prestaciones: falta saber si cobra una jubilación, una pensión o un retiro, o "
            f"si tiene derecho a una aunque no la cobre. {_CUALES}"
        )
    if declarado > 0:
        return (
            Requisito(
                OTRA_PRESTACION,
                False,
                f"Declara {formato.pesos(declarado)} por mes de otras prestaciones, incompatibles "
                "con la PUAM (Ley 27.260 art. 13 inc. 2). El importe no dice cuántas son ni de qué "
                "tipo.",
            ),
        ), (
            "Opción: si cobra una sola prestación, la ley le permite optar por la PUAM (art. 13 "
            "inc. 4). Hay que saber cuántas cobra y consultarlo con ANSES antes de renunciar a una."
        )
    return (
        Requisito(
            OTRA_PRESTACION,
            True,
            "Declara que no cobra otra (Ley 27.260 art. 13 inc. 2). Es una declaración, sin "
            "comprobar.",
        ),
    ), (
        "Derecho a otra prestación: declara que no cobra ninguna y falta confirmar que tampoco "
        f"tenga derecho a una. {_CUALES}"
    )


def controlar(
    nacimiento: date, al: date, otras_prestaciones: Decimal | None, *, vigente: bool, que: str
) -> ControlPuam:
    """Los requisitos de la PUAM a una fecha y las condiciones que quedan por confirmar.

    `que` nombra la fecha que se compara con la vigencia («la fecha evaluada» o «el alta»).
    """
    edad = edad_cumplida(nacimiento, al)
    requisitos = [
        Requisito(
            "Edad",
            edad >= EDAD_PUAM,
            f"{edad} años al {formato.fecha(al)}; se exigen {EDAD_PUAM} (Ley 27.260 art. 13).",
        )
    ]
    declarados, por_confirmar = _otras_prestaciones(otras_prestaciones)
    requisitos.extend(declarados)
    if not vigente:
        requisitos.append(
            Requisito(
                "Vigencia",
                False,
                f"La PUAM rige desde el {formato.fecha(VIGENCIA_PUAM)} (Ley 27.260) y {que} es "
                "anterior.",
            )
        )
    residencia, *resto = CONDICIONES
    return ControlPuam(tuple(requisitos), (residencia, por_confirmar, *resto))
