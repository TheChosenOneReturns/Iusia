"""Regímenes diferenciales y de edad reducida (informe técnico, "Regímenes diferenciales").

El haber sigue las reglas generales; cambian los requisitos de edad y servicios:

- Prorrateo entre servicios comunes y diferenciales (informe técnico; Ley 26.727 art. 79):
  n_equiv = n_com + n_dif × N_gen / N_dif, que tiene que llegar a N_gen, y
  E = E_gen − (E_gen − E_dif) × mín(1; n_dif / N_dif).
- Construcción (Ley 26.494 art. 1): 55 años, 300 meses con aportes y al menos el 80 % de los últimos
  180 meses en la industria, sin prorrateo.

Cada día con aportes cuenta una sola vez, y un período común y diferencial simultáneo cuenta en el
régimen. Lo que la ley no resuelve está en el issue `criterio` #94 y se avisa en `advertencias`.
"""

import calendar
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import ROUND_DOWN, ROUND_UP, Decimal

from motor.servicios import Duracion, Periodo, duracion, sumar_periodos, unir_periodos
from motor.tipos import (
    CENTAVO,
    ErrorDeSolicitud,
    Paso,
    RegimenDiferencial,
    Requisito,
    ResultadoRegimenDiferencial,
    Servicio,
    SolicitudHaberInicial,
)

ANIOS_GENERALES = 30
EDAD_GENERAL = {"mujer": 60, "varon": 65}
MESES_CONSTRUCCION = 300
VENTANA_CONSTRUCCION = 180
MINIMO_EN_VENTANA = 144
"""El 80 % de los últimos 180 meses (Ley 26.494 art. 1)."""

AVISO_DECLARADO = (
    "Régimen diferencial: el régimen de cada servicio fue declarado por el usuario; "
    "la API no verifica la actividad."
)
AVISO_EDAD_PRORRATEADA = (
    "La edad exigida se prorrateó con la misma proporción que los servicios: la fórmula está "
    "pendiente de revisión (issue #94)."
)
AVISO_REQUISITOS_DECLARADOS = (
    "La edad y los años del régimen diferencial fueron declarados por el usuario: dependen de la "
    "norma de la actividad (issue #94)."
)
AVISO_SIMULTANEOS = (
    "Hay períodos simultáneos en servicios comunes y diferenciales: se contaron en el régimen "
    "diferencial (issue #94)."
)
AVISO_VENTANA_CONSTRUCCION = (
    "Construcción: los últimos 180 meses se cuentan sobre los servicios con aportes, no sobre "
    "meses calendario (issue #94)."
)
AVISO_SIN_COMPENSACIONES = (
    "Con servicios diferenciales no se aplican la compensación por exceso de edad ni el cómputo "
    "por hijos (issue #94)."
)


@dataclass(frozen=True)
class _Definicion:
    norma: str
    edad: int | None
    """Edad del régimen; None si la declara el usuario."""
    anios: int | None
    fuente_url: str | None = None


DEFINICIONES: dict[str, _Definicion] = {
    "construccion": _Definicion(
        "Ley 26.494 art. 1",
        55,
        25,
        "https://www.argentina.gob.ar/normativa/nacional/ley-26494-152510/texto",
    ),
    "rural": _Definicion(
        "Ley 26.727 arts. 78 y 79",
        57,
        25,
        "https://www.argentina.gob.ar/normativa/nacional/192152/texto",
    ),
    "tareas_penosas": _Definicion("Decreto 4257/68", None, None),
    "discapacidad": _Definicion("Ley 20.475", None, None),
    "ceguera": _Definicion("Ley 20.888", None, None),
}


@dataclass(frozen=True)
class DiferencialAplicado:
    resultado: ResultadoRegimenDiferencial
    requisitos: tuple[Requisito, ...]
    pasos: tuple[Paso, ...]
    """Van después de "Años computados" en la trazabilidad."""
    advertencias: tuple[str, ...]


# --- Períodos ---------------------------------------------------------------------------------


def _meses(periodos: list[Periodo]) -> int:
    total = sumar_periodos(periodos)
    return total.anios * 12 + total.meses


def _restar(base: list[Periodo], quitar: list[Periodo]) -> list[Periodo]:
    """Partes de `base` que no están en `quitar` (las dos listas ordenadas y sin superponerse)."""
    resultado = []
    for desde, hasta in base:
        inicio = desde
        for q_desde, q_hasta in quitar:
            if q_hasta < inicio or q_desde > hasta:
                continue
            if q_desde > inicio:
                resultado.append((inicio, q_desde - timedelta(days=1)))
            inicio = max(inicio, q_hasta + timedelta(days=1))
            if inicio > hasta:
                break
        if inicio <= hasta:
            resultado.append((inicio, hasta))
    return resultado


def _intersecar(a: list[Periodo], b: list[Periodo]) -> list[Periodo]:
    partes = []
    for a_desde, a_hasta in a:
        for b_desde, b_hasta in b:
            desde, hasta = max(a_desde, b_desde), min(a_hasta, b_hasta)
            if desde <= hasta:
                partes.append((desde, hasta))
    return sorted(partes)


def _restar_meses(fecha: date, meses: int) -> date:
    anio, mes = divmod(fecha.year * 12 + fecha.month - 1 - meses, 12)
    ultimo_dia = calendar.monthrange(anio, mes + 1)[1]
    return date(anio, mes + 1, min(fecha.day, ultimo_dia))


def _dias(d: Duracion) -> int:
    """Duración en días de la convención previsional: meses de 30 días y años de 12 meses."""
    return (d.anios * 12 + d.meses) * 30 + d.dias


def _inicio_para(desde: date, hasta: date, faltan: int) -> date:
    """El inicio más tardío dentro de [desde, hasta] que junta `faltan` días de la convención."""
    inicio = _restar_meses(hasta + timedelta(days=1), faltan // 30) - timedelta(days=faltan % 30)
    inicio = min(max(inicio, desde), hasta)
    while inicio > desde and _dias(duracion(inicio, hasta)) < faltan:
        inicio -= timedelta(days=1)
    while inicio < hasta and _dias(duracion(inicio + timedelta(days=1), hasta)) >= faltan:
        inicio += timedelta(days=1)
    return inicio


def _ultimos_meses(periodos: list[Periodo], cantidad: int) -> list[Periodo]:
    """Los últimos `cantidad` meses de servicios con aportes, contados hacia atrás desde el cese.

    Acumula días con la convención del cómputo total (`sumar_periodos`): los días sueltos de cada
    fila se suman entre sí, así que partir un período en filas contiguas no mueve la ventana.
    """
    ventana = []
    faltan = cantidad * 30
    for desde, hasta in reversed(periodos):
        dias = _dias(duracion(desde, hasta))
        if dias < faltan:
            ventana.append((desde, hasta))
            faltan -= dias
            continue
        ventana.append((_inicio_para(desde, hasta, faltan), hasta))
        break
    return sorted(ventana)


# --- Textos -----------------------------------------------------------------------------------


def _anios(meses: int) -> str:
    """Años de unos meses, con hasta dos decimales y coma: "15", "15,5", "8,33"."""
    valor = (Decimal(meses) / 12).quantize(CENTAVO).normalize()
    return format(valor, "f").replace(".", ",")


def _coma(valor: Decimal) -> str:
    return f"{valor:.2f}".replace(".", ",")


def _edad(meses: int) -> str:
    anios, resto = divmod(meses, 12)
    if resto == 0:
        return f"{anios} años"
    return f"{anios} años y {resto} {'mes' if resto == 1 else 'meses'}"


def edad_en_meses(nacimiento: date, al: date) -> int:
    meses = (al.year - nacimiento.year) * 12 + al.month - nacimiento.month
    return meses - 1 if al.day < nacimiento.day else meses


# --- Cálculo ----------------------------------------------------------------------------------


def regimen_de(servicios: tuple[Servicio, ...]) -> RegimenDiferencial | None:
    """Régimen diferencial de los servicios marcados, o None si todos son comunes."""
    marcados = {s.regimen_diferencial for s in servicios if s.regimen_diferencial}
    if len(marcados) > 1:
        raise ErrorDeSolicitud(
            "Todos los servicios diferenciales tienen que ser del mismo régimen: "
            f"llegaron {', '.join(sorted(marcados))}."
        )
    return next(iter(marcados), None)


def _limites(s: SolicitudHaberInicial, regimen: str) -> tuple[int, int]:
    """(E_dif, N_dif) del régimen, validando la solicitud."""
    if s.prestacion != "jubilacion_ordinaria":
        raise ErrorDeSolicitud("Un régimen diferencial exige prestacion jubilacion_ordinaria.")
    if s.regimen != "general":
        raise ErrorDeSolicitud(
            "Los servicios diferenciales no se combinan con un régimen especial."
        )
    definicion = DEFINICIONES[regimen]
    declarados = s.requisitos_diferenciales
    if definicion.edad is not None:
        if declarados is not None:
            raise ErrorDeSolicitud(
                f"El régimen {regimen} tiene requisitos fijos: "
                "requisitos_diferenciales no corresponde."
            )
        return definicion.edad, definicion.anios
    if declarados is None:
        raise ErrorDeSolicitud(f"El régimen {regimen} exige requisitos_diferenciales.")
    edad_general = EDAD_GENERAL[s.afiliado.sexo]
    if not 1 <= declarados.edad <= edad_general:
        raise ErrorDeSolicitud(
            f"La edad del régimen diferencial tiene que estar entre 1 y {edad_general}."
        )
    if not 1 <= declarados.anios_servicios <= ANIOS_GENERALES:
        raise ErrorDeSolicitud(
            f"Los años del régimen diferencial tienen que estar entre 1 y {ANIOS_GENERALES}."
        )
    return declarados.edad, declarados.anios_servicios


def aplicar_regimen_diferencial(
    s: SolicitudHaberInicial, regimen: RegimenDiferencial
) -> DiferencialAplicado:
    """Requisitos de edad y servicios con servicios diferenciales, y su trazabilidad."""
    e_dif, n_dif = _limites(s, regimen)
    definicion = DEFINICIONES[regimen]
    e_gen = EDAD_GENERAL[s.afiliado.sexo]

    con_aportes = [x for x in s.servicios if x.con_aportes]
    todos = unir_periodos([(x.desde, x.hasta) for x in con_aportes])
    en_regimen = unir_periodos([(x.desde, x.hasta) for x in con_aportes if x.regimen_diferencial])
    solo_comunes = unir_periodos(
        [(x.desde, x.hasta) for x in con_aportes if not x.regimen_diferencial]
    )
    comunes = _restar(todos, en_regimen)
    m_dif, m_com = _meses(en_regimen), _meses(comunes)
    edad_meses = edad_en_meses(s.afiliado.fecha_nacimiento, s.fecha_cese)

    avisos = [AVISO_DECLARADO]
    if _intersecar(solo_comunes, en_regimen):
        avisos.append(AVISO_SIMULTANEOS)
    if definicion.edad is None:
        avisos.append(AVISO_REQUISITOS_DECLARADOS)
    norma = f"Ley 24.241 art. 19 · {definicion.norma}"
    fuente = "Boletín Oficial" if definicion.fuente_url else "Dato de entrada"

    if regimen == "construccion":
        return _construccion(
            regimen, e_gen, e_dif, n_dif, todos, en_regimen, m_com, m_dif, edad_meses, avisos
        )

    anios_dif = Decimal(m_dif) / 12
    proporcion = min(Decimal(1), anios_dif / n_dif)
    edad_exacta = e_gen - (e_gen - e_dif) * proporcion
    equivalentes = (Decimal(m_com) + Decimal(m_dif) * ANIOS_GENERALES / n_dif) / 12
    # Se informan sin pasarse del valor exacto que decide el requisito: los años hacia abajo y la
    # edad hacia arriba.
    anios_equivalentes = equivalentes.quantize(CENTAVO, ROUND_DOWN)
    edad_exigida = edad_exacta.quantize(CENTAVO, ROUND_UP)

    formula_servicios = (
        f"{_anios(m_com)} años comunes + {_anios(m_dif)} años en el régimen × "
        f"{ANIOS_GENERALES} / {n_dif}"
    )
    if proporcion < 1:
        formula_edad = f"{e_gen} − ({e_gen} − {e_dif}) × {_anios(m_dif)} / {n_dif}"
        detalle_edad = (
            f"{_edad(edad_meses)} al cese; se exigen {_coma(edad_exigida)} por el prorrateo: "
            f"{formula_edad}."
        )
        if proporcion > 0:
            avisos.append(AVISO_EDAD_PRORRATEADA)
    else:
        formula_edad = f"{e_dif}: {_anios(m_dif)} años en el régimen cubren los {n_dif} exigidos"
        detalle_edad = (
            f"{_edad(edad_meses)} al cese; se exigen {e_dif} del régimen: {_anios(m_dif)} años "
            f"en el régimen cubren los {n_dif} exigidos."
        )

    requisitos = (
        Requisito("Edad", Decimal(edad_meses) >= edad_exacta * 12, detalle_edad),
        Requisito(
            "Servicios con aportes",
            equivalentes >= ANIOS_GENERALES,
            f"{formula_servicios} = {_coma(anios_equivalentes)} años equivalentes; "
            f"se exigen {ANIOS_GENERALES}.",
        ),
    )
    pasos = (
        Paso(
            "Años equivalentes (prorrateo)",
            f"{anios_equivalentes:.2f}",
            "anios",
            formula_servicios,
            norma,
            fuente,
            definicion.fuente_url,
        ),
        Paso(
            "Edad exigida (prorrateo)",
            f"{edad_exigida:.2f}",
            "anios",
            formula_edad,
            norma,
            fuente,
            definicion.fuente_url,
        ),
    )
    if not all(r.cumple for r in requisitos):
        avisos.append(AVISO_SIN_COMPENSACIONES)
    return DiferencialAplicado(
        resultado=ResultadoRegimenDiferencial(
            regimen=regimen,
            metodo="prorrateo",
            edad_general=e_gen,
            anios_generales=ANIOS_GENERALES,
            edad_regimen=e_dif,
            anios_regimen=n_dif,
            meses_comunes=m_com,
            meses_en_regimen=m_dif,
            edad_exigida=edad_exigida,
            anios_equivalentes=anios_equivalentes,
        ),
        requisitos=requisitos,
        pasos=pasos,
        advertencias=tuple(avisos),
    )


def _construccion(
    regimen: RegimenDiferencial,
    e_gen: int,
    e_dif: int,
    n_dif: int,
    todos: list[Periodo],
    en_regimen: list[Periodo],
    m_com: int,
    m_dif: int,
    edad_meses: int,
    avisos: list[str],
) -> DiferencialAplicado:
    """Requisitos propios de la Ley 26.494 art. 1, sin prorrateo."""
    definicion = DEFINICIONES[regimen]
    m_total = _meses(todos)
    ventana = _ultimos_meses(todos, VENTANA_CONSTRUCCION)
    largo_ventana = min(VENTANA_CONSTRUCCION, m_total)
    en_ventana = _meses(_intersecar(ventana, en_regimen))
    avisos.append(AVISO_VENTANA_CONSTRUCCION)

    requisitos = (
        Requisito(
            "Edad",
            edad_meses >= e_dif * 12,
            f"{_edad(edad_meses)} al cese; se exigen {e_dif}, sin distinción de sexo.",
        ),
        Requisito(
            "Servicios con aportes",
            m_total >= MESES_CONSTRUCCION,
            f"{m_total} meses; se exigen {MESES_CONSTRUCCION}.",
        ),
        Requisito(
            "Servicios en la construcción",
            en_ventana >= MINIMO_EN_VENTANA,
            f"{en_ventana} de los últimos {largo_ventana} meses con aportes; se exigen "
            f"{MINIMO_EN_VENTANA} (80 % de {VENTANA_CONSTRUCCION}).",
        ),
    )
    pasos = (
        Paso(
            "Servicios en la construcción",
            f"{en_ventana} de {largo_ventana} meses",
            "texto",
            f"Meses en la construcción dentro de los últimos {VENTANA_CONSTRUCCION} meses con "
            f"aportes; se exige el 80 % ({MINIMO_EN_VENTANA})",
            definicion.norma,
            "Boletín Oficial",
            definicion.fuente_url,
        ),
    )
    if not all(r.cumple for r in requisitos):
        avisos.append(AVISO_SIN_COMPENSACIONES)
    return DiferencialAplicado(
        resultado=ResultadoRegimenDiferencial(
            regimen=regimen,
            metodo="requisitos_propios",
            edad_general=e_gen,
            anios_generales=ANIOS_GENERALES,
            edad_regimen=e_dif,
            anios_regimen=n_dif,
            meses_comunes=m_com,
            meses_en_regimen=m_dif,
            edad_exigida=Decimal(e_dif),
        ),
        requisitos=requisitos,
        pasos=pasos,
        advertencias=tuple(avisos),
    )
