"""Los servicios marcados en un régimen especial (T-169): de ahí salen sus años.

`Servicio.regimen_especial` dice en qué régimen se prestó un servicio. Con eso, los datos que antes
se declaraban en `regimen_especial` se cuentan: los años en el régimen, los seguidos, los que fueron
frente a alumnos o en escuelas muy desfavorables, y si el último cese fue en el régimen. Lo que el
usuario declara tiene prioridad.

Los años van enteros, hacia abajo: una certificación cuenta años cumplidos, y los meses que sobran
siguen en el total de servicios con aportes.
"""

from dataclasses import replace
from datetime import timedelta
from typing import get_args

from motor.servicios import Periodo, sumar_periodos, unir_periodos
from motor.tipos import (
    DatosRegimenEspecial,
    RegimenEspecial,
    Servicio,
    SolicitudHaberInicial,
)

REGIMENES: tuple[RegimenEspecial, ...] = get_args(RegimenEspecial)
CON_ALUMNOS = ("docente", "docente_universitario")
CON_CONTINUOS = ("investigador", "magistrado", "servicio_exterior")
CON_ULTIMO_CESE = ("docente_universitario", "investigador", "magistrado")


def periodos_de(servicios) -> list[Periodo]:
    """Los períodos con aportes, cada día una sola vez."""
    return unir_periodos([(s.desde, s.hasta) for s in servicios if s.con_aportes])


def en_el_regimen(servicios, regimen: RegimenEspecial) -> list[Servicio]:
    return [s for s in servicios if s.regimen_especial == regimen and s.con_aportes]


def tramos_seguidos(periodos: list[Periodo]) -> list[list[Periodo]]:
    """Los períodos agrupados en tramos sin un solo día de interrupción."""
    tramos: list[list[Periodo]] = []
    for periodo in periodos:
        if tramos and periodo[0] <= tramos[-1][-1][1] + timedelta(days=1):
            tramos[-1].append(periodo)
        else:
            tramos.append([periodo])
    return tramos


def anios_seguidos(periodos: list[Periodo]) -> int:
    return max((sumar_periodos(t).anios for t in tramos_seguidos(periodos)), default=0)


def datos_de_los_servicios(servicios, regimen: RegimenEspecial) -> dict[str, int | bool]:
    """Lo que dicen los servicios marcados, con los nombres de `DatosRegimenEspecial`."""
    suyos = en_el_regimen(servicios, regimen)
    if not suyos:
        return {}
    periodos = periodos_de(suyos)
    datos: dict[str, int | bool] = {"anios_servicios_regimen": sumar_periodos(periodos).anios}
    if regimen in CON_ALUMNOS:
        frente = periodos_de([s for s in suyos if s.frente_a_alumnos])
        datos["anios_frente_a_alumnos"] = sumar_periodos(frente).anios
    if regimen == "docente":
        lejos = periodos_de([s for s in suyos if s.escuela_desfavorable])
        if anios := sumar_periodos(lejos).anios:
            datos["anios_escuelas_desfavorables"] = anios
    if regimen in CON_CONTINUOS:
        datos["anios_continuos_regimen"] = anios_seguidos(periodos)
    if regimen in CON_ULTIMO_CESE:
        ultimo = max(s.hasta for s in servicios if s.con_aportes)
        datos["ultimo_cese_en_regimen"] = any(s.hasta == ultimo for s in suyos)
    return datos


def completar(s: SolicitudHaberInicial) -> SolicitudHaberInicial:
    """La solicitud de un régimen especial con los años que salen de sus servicios. Con la
    simultaneidad universitaria no se completa el último cese, que ahí no se evalúa."""
    if s.regimen == "general" or s.regimen_especial is None:
        return s
    datos = s.regimen_especial
    faltan = {
        campo: valor
        for campo, valor in datos_de_los_servicios(s.servicios, s.regimen).items()
        if getattr(datos, campo) is None
        and not (campo == "ultimo_cese_en_regimen" and datos.simultaneidad is not None)
    }
    return replace(s, regimen_especial=replace(datos, **faltan)) if faltan else s


def marcados(servicios) -> tuple[RegimenEspecial, ...]:
    """Los regímenes especiales con algún servicio marcado, en el orden del contrato."""
    return tuple(r for r in REGIMENES if en_el_regimen(servicios, r))


__all__ = [
    "DatosRegimenEspecial",
    "REGIMENES",
    "completar",
    "datos_de_los_servicios",
    "marcados",
    "periodos_de",
]
