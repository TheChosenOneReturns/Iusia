"""Jubilación especial de la Ley 27.675 para personas con VIH o hepatitis B o C (T-134).

El haber es el general: PBU, PC y PAP (art. 25), con la movilidad de la Ley 24.241 (art. 26).
Cambian los requisitos, que se miden al pedir el beneficio y no al cese:

- 50 años de edad;
- 20 años de servicios computables en regímenes de la reciprocidad: los diferenciales cuentan como
  cualquier otro (T-167);
- 10 años desde el diagnóstico.

Res. SSS 42/2022 art. 1: los planes de regularización valen (inc. c), los servicios por declaración
jurada no (inc. b) y el exceso de edad compensa servicios solo si se pasó la edad de la jubilación
ordinaria (inc. a). Con otra caja rige la reciprocidad (art. 2). Es compatible con el suplemento de
un régimen especial «cuando ello sea procedente» (art. 3): ver `con_regimen_especial` (T-179).

El diagnóstico es un dato de salud: la solicitud trae la fecha y nunca cuál es la enfermedad, y el
resultado informa solo los años cumplidos.
"""

from datetime import date

from motor import criterios, formato
from motor.regimenes_diferenciales import EDAD_GENERAL
from motor.servicios import Computo, ServiciosAcreditados, acreditar_servicios, edad_cumplida
from motor.tipos import ErrorDeSolicitud, Requisito, SolicitudHaberInicial

PRESTACION = "jubilacion_ley_27675"
EDAD = 50
ANIOS_SERVICIO = 20
ANIOS_DIAGNOSTICO = 10
PUBLICACION = date(2022, 7, 18)
"""Publicación de la ley en el Boletín Oficial: antes no había beneficio que pedir."""

FUENTE_URL = "https://www.argentina.gob.ar/normativa/nacional/norma-368130/texto"
NORMA_HABER = "Ley 27.675 art. 25 · Ley 24.241 art. 17"

AVISO_INCOMPATIBLE = (
    "La jubilación de la Ley 27.675 es incompatible con el trabajo en relación de dependencia "
    "(art. 27)."
)
AVISO_HEPATITIS = (
    "Si el diagnóstico es hepatitis B o C, además tiene que condicionar la vida o generar un "
    "impedimento (Ley 27.675 art. 24), según los criterios de la Res. 3298/2023 del Ministerio de "
    "Salud. Iusia no lo evalúa ni pide cuál es la enfermedad."
)
AVISO_SERVICIOS = (
    "Para los 20 años no valen los servicios por declaración jurada (Res. SSS 42/2022 art. 1 "
    "inc. b): no los cargues. Si el beneficio lo otorga otra caja de la reciprocidad, ANSES paga "
    "solo su parte, sin la garantía del haber mínimo (art. 2)."
)
AVISO_HIJOS = (
    "Los 20 años se completan con años por hijos (Ley 24.241 art. 22 bis). La ley los admite para "
    "llegar a la PBU, que integra esta jubilación, pero ninguna norma leída dice si ANSES los "
    "acepta en la Ley 27.675: confirmalo antes de iniciar el trámite."
)


def verificar(s: SolicitudHaberInicial) -> None:
    """Los datos propios de esta jubilación: las dos fechas, y ningún régimen que la cambie."""
    if s.prestacion != PRESTACION:
        if s.fecha_diagnostico is not None:
            raise ErrorDeSolicitud(
                "La fecha del diagnóstico solo va con la jubilación de la Ley 27.675.",
                "fecha_diagnostico",
            )
        return
    if s.fecha_solicitud is None:
        raise ErrorDeSolicitud(
            "La jubilación de la Ley 27.675 exige la fecha de la solicitud.", "fecha_solicitud"
        )
    if s.fecha_diagnostico is None:
        raise ErrorDeSolicitud(
            "La jubilación de la Ley 27.675 exige la fecha del diagnóstico.", "fecha_diagnostico"
        )
    if s.fecha_diagnostico > s.fecha_solicitud:
        raise ErrorDeSolicitud(
            "La fecha del diagnóstico no puede ser posterior a la de la solicitud.",
            "fecha_diagnostico",
        )
    if s.fecha_diagnostico < s.afiliado.fecha_nacimiento:
        raise ErrorDeSolicitud(
            "La fecha del diagnóstico no puede ser anterior a la de nacimiento.",
            "fecha_diagnostico",
        )


def _acreditados(s: SolicitudHaberInicial, computo: Computo) -> ServiciosAcreditados:
    """Los 20 años. El exceso de edad se cuenta desde los 60 o 65, no desde los 50 (Res. SSS 42/2022
    art. 1 inc. a)."""
    edad = edad_cumplida(s.afiliado.fecha_nacimiento, s.fecha_solicitud)
    return acreditar_servicios(
        computo.anios_con_aportes, ANIOS_SERVICIO, s.afiliado, edad, EDAD_GENERAL[s.afiliado.sexo]
    )


def requisitos(s: SolicitudHaberInicial, computo: Computo) -> list[Requisito]:
    """Los del art. 25, medidos a la fecha de la solicitud."""
    al = s.fecha_solicitud
    edad = edad_cumplida(s.afiliado.fecha_nacimiento, al)
    diagnostico = edad_cumplida(s.fecha_diagnostico, al)
    acreditados = _acreditados(s, computo)
    if acreditados.por_hijos:
        criterios.aplicar(criterios.HIJOS_EN_LA_LEY_27675)
    propios = [
        Requisito(
            "Edad",
            edad >= EDAD,
            f"{edad} años al {formato.fecha(al)}; se exigen {EDAD} al pedirla (Ley 27.675 art. 25 "
            "inc. a).",
        ),
        Requisito(
            "Servicios con aportes",
            acreditados.faltan == 0,
            f"{acreditados.detalle}; se exigen {ANIOS_SERVICIO} (inc. b).",
        ),
        Requisito(
            "Antigüedad del diagnóstico",
            diagnostico >= ANIOS_DIAGNOSTICO,
            f"{diagnostico} años al {formato.fecha(al)}; se exigen {ANIOS_DIAGNOSTICO} al pedirla "
            "(inc. c).",
        ),
    ]
    if al < PUBLICACION:
        propios.append(
            Requisito(
                "Vigencia",
                False,
                f"La Ley 27.675 se publicó el {formato.fecha(PUBLICACION)}: la solicitud es "
                "anterior.",
            )
        )
    return propios


AVISO_SUPLEMENTO = (
    "La Res. SSS 42/2022 art. 3 hace compatible esta jubilación con el suplemento del régimen "
    "especial «cuando ello sea procedente», sin decir con qué requisitos. Iusia exige los del "
    "régimen salvo la edad, que reemplaza la de la Ley 27.675."
)


def con_regimen_especial(
    s: SolicitudHaberInicial, computo: Computo, propios: list[Requisito] | tuple[Requisito, ...]
) -> list[Requisito]:
    """Los requisitos de la ley y los del régimen especial salvo la edad (criterio
    LEY_27675_CON_SUPLEMENTO_ESPECIAL). Exigir también la edad del régimen dejaría sin efecto el
    art. 3 de la Res. SSS 42/2022: quien la tiene se jubila por el régimen."""
    criterios.aplicar(criterios.LEY_27675_CON_SUPLEMENTO_ESPECIAL)
    return [*requisitos(s, computo), *(r for r in propios if r.requisito != "Edad")]


def avisos(s: SolicitudHaberInicial, computo: Computo) -> list[str]:
    """Lo que la API no puede evaluar y cambia el derecho o lo que se cobra."""
    textos = [AVISO_INCOMPATIBLE, AVISO_HEPATITIS, AVISO_SERVICIOS]
    if _acreditados(s, computo).por_hijos:
        textos.append(AVISO_HIJOS)
    return textos
