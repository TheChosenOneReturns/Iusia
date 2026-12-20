"""Un caso con más de una actividad diferencial (T-140, criterio DOS_REGIMENES_DIFERENCIALES, #94).

Cada servicio toma su actividad de `Servicio.actividad_diferencial`; sin ella, la de la solicitud si
es del mismo régimen; en construcción y rural, la propia; y si no, `requisitos_diferenciales`.

Con una sola actividad calcula `motor/regimenes_diferenciales.py`, como siempre. Con dos o más, la
edad y los años se prorratean entre todas con el procedimiento del Decreto 8525/68, que está en
`motor/computo_diferencial.py`. Las normas de cada régimen lo admiten: el Decreto 4257/68 art. 7
remite al Decreto 55.211/35 art. 65, que suma los porcentajes de cada clase; la Ley 26.727 art. 79 y
la Res. SSS 37/2009 prorratean por los límites de cada clase de servicios.

- Construcción: con 144 de los últimos 180 meses rigen sus requisitos propios, y los demás servicios
  diferenciales cuentan como cualquier otro. Si no, entra en el prorrateo.
- La Ley 20.475 y la Ley 20.888 miran todos los servicios, sin prorrateo: no se combinan.
- Un día con dos actividades cuenta en la que más vale: la Antártida (doble), después la que exige
  menos años y, a igual cantidad, la que exige menos edad.
- El exceso de edad no compensa servicios, tampoco en rural: el criterio del instructivo
  PREV-11-32 es para rural con servicios comunes.

`clases_diferenciales` da las mismas actividades, con sus límites y su tiempo, al prorrateo docente
(T-167, `motor/prorrateo_docente.py`).
"""

from collections.abc import Sequence
from dataclasses import dataclass, replace
from decimal import ROUND_DOWN, ROUND_UP, Decimal
from fractions import Fraction

from motor import criterios, nombres
from motor.computo_diferencial import (
    ANIOS_GENERALES,
    Prorrateo,
    Tramo,
    prorratear,
    redondear,
    texto_fraccion,
)
from motor.regimenes_diferenciales import (
    ANTARTIDA,
    AVISO_DECLARADO,
    AVISO_REQUISITOS_DECLARADOS,
    AVISO_SIMULTANEOS,
    AVISO_SUBSIDIARIA,
    CATALOGO,
    EDAD_GENERAL,
    FUENTE_BO,
    MINIMO_EN_VENTANA,
    NORMA_SUBSIDIARIA,
    POR_DEFECTO,
    VENTANA_CONSTRUCCION,
    Caso,
    DiferencialAplicado,
    Limites,
    TiempoComputado,
    actividad_computada,
    anteriores_a_la_declaracion,
    aplicar_regimen_diferencial,
    computar_tiempo,
    con_coma,
    edad_en_meses,
    intersecar,
    limites_del_regimen,
    meses_de,
    requisitos_de_la_construccion,
    restar,
    ruta_del_servicio,
    texto_anios,
    texto_edad,
    ventana_de_la_construccion,
)
from motor.servicios import Periodo, unir_periodos
from motor.tipos import (
    ActividadDiferencial,
    ErrorDeSolicitud,
    Paso,
    RegimenDiferencial,
    Requisito,
    ResultadoRegimenDiferencial,
    Servicio,
    SolicitudHaberInicial,
    texto_decimal,
)

SIN_PRORRATEO = ("discapacidad", "ceguera")
"""Sus actividades del catálogo tienen requisitos propios sobre todos los servicios."""

NORMA_VARIAS = "Decreto 8525/68 art. 16 (t.o. 1975) · Decreto 55.211/35 art. 65"
URL_DECRETO_8525 = (
    "https://archive.org/details/Boletin_Oficial_Republica_Argentina_1ra_seccion_1969-01-10"
)

AVISO_VARIAS = (
    "Hay servicios en {cantidad} actividades diferenciales: la edad y los años se prorratean entre "
    "todas con el procedimiento del Decreto 8525/68. Es un criterio pendiente de revisión "
    "(issue #94)."
)
AVISO_ACTIVIDADES_SIMULTANEAS = (
    "Hay períodos simultáneos en dos actividades diferenciales: cada día se contó una vez, en la "
    "actividad que más vale (issue #94)."
)
AVISO_SIN_PRORRATEO_DOCENTE = (
    "Los servicios del régimen {regimen} tienen requisitos propios y no se prorratean con los "
    "docentes: cuentan como comunes."
)
AVISO_CONSTRUCCION_CON_OTRAS = (
    "Construcción: hay 144 meses en los últimos 180, así que rigen los requisitos de la Ley "
    "26.494. Los servicios en otras actividades diferenciales cuentan como cualquier otro servicio "
    "con aportes (criterio, issue #94)."
)


@dataclass(frozen=True)
class Grupo:
    """Los servicios de una actividad. Sin código, la edad y los años los declara el usuario."""

    regimen: RegimenDiferencial
    codigo: ActividadDiferencial | None
    servicios: tuple[Servicio, ...]


@dataclass(frozen=True)
class _Actividad:
    """Un grupo con sus límites y el tiempo que se le computa."""

    grupo: Grupo
    limites: Limites
    periodos: list[Periodo]
    tiempo: TiempoComputado

    @property
    def nombre(self) -> str:
        if self.limites.actividad is not None:
            return self.limites.actividad.actividad
        return "Actividad declarada por el usuario"

    @property
    def tramo(self) -> Tramo:
        return Tramo(self.limites.edad, self.limites.anios, self.tiempo.meses_computados)


def _codigo(servicio: Servicio, s: SolicitudHaberInicial) -> ActividadDiferencial | None:
    """La actividad que vale para un servicio diferencial."""
    regimen, propia = servicio.regimen_diferencial, servicio.actividad_diferencial
    if propia is not None:
        if CATALOGO[propia].regimen != regimen:
            raise ErrorDeSolicitud(
                f"La actividad del servicio ({CATALOGO[propia].norma}) es del régimen "
                f"{nombres.regimen(CATALOGO[propia].regimen)} y el servicio es del régimen "
                f"{nombres.regimen(regimen)}.",
                ruta_del_servicio(s, servicio, "actividad_diferencial"),
            )
        return propia
    general = s.actividad_diferencial
    if general is not None and CATALOGO[general].regimen == regimen:
        return general
    return POR_DEFECTO.get(regimen)


def agrupar(s: SolicitudHaberInicial) -> tuple[Grupo, ...]:
    """Los servicios diferenciales por actividad, en el orden en que aparecen."""
    for servicio in s.servicios:
        if servicio.actividad_diferencial is not None and servicio.regimen_diferencial is None:
            raise ErrorDeSolicitud(
                "La actividad solo va en servicios de un régimen diferencial.",
                ruta_del_servicio(s, servicio, "actividad_diferencial"),
            )
    marcados = [x for x in s.servicios if x.regimen_diferencial]
    por_actividad: dict[tuple, list[Servicio]] = {}
    for servicio in marcados:
        clave = (servicio.regimen_diferencial, _codigo(servicio, s))
        por_actividad.setdefault(clave, []).append(servicio)

    general, declarados = s.actividad_diferencial, s.requisitos_diferenciales
    if general is not None:
        regimen = CATALOGO[general].regimen
        if all(x.regimen_diferencial != regimen for x in marcados):
            raise ErrorDeSolicitud(
                f"La actividad elegida ({CATALOGO[general].norma}) es del régimen "
                f"{nombres.regimen(regimen)} y no hay servicios de ese régimen.",
                "actividad_diferencial",
            )
        if declarados is not None:
            raise ErrorDeSolicitud(
                "Con una actividad del catálogo, la edad y los años salen de su norma: no se "
                "declaran. Para mezclar, cargá la actividad en cada servicio.",
                "requisitos_diferenciales",
            )
    sin_codigo = [regimen for regimen, codigo in por_actividad if codigo is None]
    if sin_codigo and (declarados is None or len(sin_codigo) > 1):
        primero = por_actividad[(sin_codigo[0], None)][0]
        raise ErrorDeSolicitud(
            f"Los servicios del régimen {nombres.regimen(sin_codigo[0])} exigen elegir la "
            "actividad o declarar la edad y los años que pide."
            if declarados is None
            else "La edad y los años declarados valen para un solo régimen y hay servicios sin "
            f"actividad en el {' y en el '.join(nombres.regimen(r) for r in sin_codigo)}: cargá la "
            "actividad de cada uno.",
            ruta_del_servicio(s, primero, "actividad_diferencial"),
        )
    if declarados is not None and not sin_codigo:
        raise ErrorDeSolicitud(
            "Todos los servicios diferenciales tienen su actividad: la edad y los años no se "
            "declaran.",
            "requisitos_diferenciales",
        )
    return tuple(
        Grupo(regimen, codigo, tuple(servicios))
        for (regimen, codigo), servicios in por_actividad.items()
    )


def sin_actividad_ausente(s: SolicitudHaberInicial) -> SolicitudHaberInicial:
    """La solicitud sin la actividad ni los requisitos que ya no usa ningún servicio. Pasa al cortar
    los servicios en una fecha de cese anterior (motor/fechas_de_cese.py)."""
    marcados = [x for x in s.servicios if x.regimen_diferencial]
    general = s.actividad_diferencial
    if general is not None and all(
        x.regimen_diferencial != CATALOGO[general].regimen for x in marcados
    ):
        s = replace(s, actividad_diferencial=None)
    if all(_codigo(x, s) is not None for x in marcados):
        s = replace(s, requisitos_diferenciales=None)
    return s


def aplicar_diferenciales(s: SolicitudHaberInicial) -> DiferencialAplicado:
    """Los requisitos de un caso con servicios diferenciales, de una actividad o de varias."""
    regimenes = {x.regimen_diferencial for x in s.servicios if x.regimen_diferencial}
    if len(regimenes) == 1 and not any(x.actividad_diferencial for x in s.servicios):
        return aplicar_regimen_diferencial(s, regimenes.pop())
    grupos = agrupar(s)
    if len(grupos) == 1:
        # Todos los servicios son de la misma actividad: es el caso de siempre.
        return aplicar_regimen_diferencial(
            replace(s, actividad_diferencial=grupos[0].codigo), grupos[0].regimen, s
        )
    return _varias(s, grupos)


def _solo(s: SolicitudHaberInicial, grupo: Grupo) -> SolicitudHaberInicial:
    """La solicitud con los servicios comunes y los de una sola actividad, para validarla."""
    comunes = tuple(x for x in s.servicios if not x.regimen_diferencial)
    return replace(
        s,
        servicios=(*comunes, *grupo.servicios),
        actividad_diferencial=grupo.codigo,
        requisitos_diferenciales=None if grupo.codigo else s.requisitos_diferenciales,
    )


def _valor(grupo: Grupo, limites: Limites) -> tuple:
    """Orden de las actividades cuando un día está en dos: primero la que más vale."""
    factor = Fraction(2) if grupo.codigo == ANTARTIDA else Fraction(ANIOS_GENERALES, limites.anios)
    return (-factor, limites.edad)


def _varias(s: SolicitudHaberInicial, grupos: tuple[Grupo, ...]) -> DiferencialAplicado:
    limites = [limites_del_regimen(_solo(s, g), g.regimen, s) for g in grupos]
    for grupo, limite in zip(grupos, limites, strict=True):
        if grupo.regimen in SIN_PRORRATEO and limite.actividad is not None:
            raise ErrorDeSolicitud(
                f"La actividad del régimen {nombres.regimen(grupo.regimen)} ({limite.norma}) tiene "
                "requisitos propios sobre todos los servicios y no se prorratea con otra. Para "
                "evaluarla, dejá los demás servicios como comunes.",
                None,
            )

    reparto = _repartir(s, grupos, limites)
    todos, propios, avisos, previos = (
        reparto.todos,
        reparto.propios,
        reparto.avisos,
        reparto.previos,
    )

    construccion = next((i for i, g in enumerate(grupos) if g.regimen == "construccion"), None)
    ventana = None
    if construccion is not None:
        caso = _caso_de_la_construccion(
            s, grupos[construccion], limites[construccion], todos, avisos
        )
        v, paso_ventana = ventana_de_la_construccion(caso)
        if v.meses_en >= MINIMO_EN_VENTANA:
            avisos.append(AVISO_CONSTRUCCION_CON_OTRAS)
            aplicado = requisitos_de_la_construccion(caso)
            return replace(
                aplicado,
                pasos=(*previos, *aplicado.pasos),
                equivalencia=_para_la_equivalencia(s, grupos, limites),
            )
        avisos.append(AVISO_SUBSIDIARIA)
        previos = (*previos, paso_ventana)
        ventana = v.contrato(VENTANA_CONSTRUCCION)

    actividades = _con_su_tiempo(grupos, limites, propios, avisos)
    aplicado = _prorrateo(s, actividades, reparto.meses_fuera, avisos, previos, ventana)
    return replace(aplicado, equivalencia=_para_la_equivalencia(s, grupos, limites))


@dataclass(frozen=True)
class _Reparto:
    """Cada día con aportes en una sola clase de servicios."""

    todos: list[Periodo]
    propios: list[list[Periodo]]
    """Los períodos de cada actividad, en el orden de los grupos."""
    meses_fuera: int
    """Los meses con aportes que no están en ninguna de esas actividades."""
    avisos: list[str]
    previos: tuple[Paso, ...]


def _repartir(
    s: SolicitudHaberInicial, grupos: Sequence[Grupo], limites: Sequence[Limites]
) -> _Reparto:
    con_aportes = [x for x in s.servicios if x.con_aportes]
    todos = unir_periodos([(x.desde, x.hasta) for x in con_aportes])
    solo_comunes = unir_periodos(
        [(x.desde, x.hasta) for x in con_aportes if not x.regimen_diferencial]
    )
    propios: list[list[Periodo]] = [[] for _ in grupos]
    en_regimen: list[Periodo] = []
    simultaneas = False
    for i in sorted(range(len(grupos)), key=lambda i: _valor(grupos[i], limites[i])):
        suyos = unir_periodos([(x.desde, x.hasta) for x in grupos[i].servicios if x.con_aportes])
        propios[i] = restar(suyos, en_regimen)
        simultaneas = simultaneas or bool(intersecar(suyos, en_regimen))
        en_regimen = sorted([*en_regimen, *propios[i]])

    if any(x.moratoria for x in con_aportes):
        criterios.aplicar(criterios.MORATORIA_SIN_TAREAS_DIFERENCIALES)
    avisos = [AVISO_DECLARADO]
    if intersecar(solo_comunes, en_regimen):
        avisos.append(AVISO_SIMULTANEOS)
    if simultaneas:
        avisos.append(AVISO_ACTIVIDADES_SIMULTANEAS)
    if any(limite.actividad is None for limite in limites):
        avisos.append(AVISO_REQUISITOS_DECLARADOS)
    paso_insalubridad = anteriores_a_la_declaracion(con_aportes, avisos)
    previos = (paso_insalubridad,) if paso_insalubridad is not None else ()
    return _Reparto(todos, propios, meses_de(restar(todos, en_regimen)), avisos, previos)


def _con_su_tiempo(
    grupos: Sequence[Grupo],
    limites: Sequence[Limites],
    propios: Sequence[list[Periodo]],
    avisos: list[str],
) -> list[_Actividad]:
    return [
        _Actividad(
            grupo,
            limite,
            periodos,
            computar_tiempo(
                grupo.codigo, periodos, [x for x in grupo.servicios if x.con_aportes], avisos
            ),
        )
        for grupo, limite, periodos in zip(grupos, limites, propios, strict=True)
    ]


@dataclass(frozen=True)
class ClasesDiferenciales:
    """Los servicios diferenciales de un docente, para prorratearlos con los demás."""

    actividades: tuple[_Actividad, ...]
    meses_fuera: int
    """Los meses con aportes fuera de esas actividades: los docentes y los comunes."""
    avisos: tuple[str, ...]
    pasos: tuple[Paso, ...]


def clases_diferenciales(s: SolicitudHaberInicial) -> ClasesDiferenciales:
    """Cada actividad diferencial con «los límites de edad y servicios» de su régimen, como manda la
    Res. SSS 33/2005 art. 4 (texto de la Res. SSS 98/2006) para el prorrateo docente.

    La construcción entra con los límites de su regla subsidiaria: sus requisitos propios (144 de
    los últimos 180 meses) son de otra jubilación. Las actividades con requisitos sobre todos los
    servicios (Leyes 20.475 y 20.888) no se prorratean y quedan como comunes.
    """
    general = replace(
        s, prestacion="jubilacion_ordinaria", regimen="general", regimen_especial=None
    )
    grupos = agrupar(general)
    limites = [limites_del_regimen(_solo(general, g), g.regimen, general) for g in grupos]
    entran, afuera = [], []
    for grupo, limite in zip(grupos, limites, strict=True):
        sin_prorrateo = grupo.regimen in SIN_PRORRATEO and limite.actividad is not None
        (afuera if sin_prorrateo else entran).append((grupo, limite))
    avisos = [
        AVISO_SIN_PRORRATEO_DOCENTE.format(regimen=nombres.regimen(grupo.regimen))
        for grupo, _ in afuera
    ]
    if not entran:
        con_aportes = [(x.desde, x.hasta) for x in s.servicios if x.con_aportes]
        return ClasesDiferenciales((), meses_de(unir_periodos(con_aportes)), tuple(avisos), ())
    suyos, sus_limites = zip(*entran, strict=True)
    reparto = _repartir(general, suyos, sus_limites)
    actividades = _con_su_tiempo(suyos, sus_limites, reparto.propios, reparto.avisos)
    return ClasesDiferenciales(
        actividades=tuple(actividades),
        meses_fuera=reparto.meses_fuera,
        avisos=(*reparto.avisos, *avisos),
        pasos=(
            *reparto.previos,
            *(paso for a in actividades for paso in a.tiempo.pasos),
            _paso_de_las_actividades(actividades),
        ),
    )


def _caso_de_la_construccion(
    s: SolicitudHaberInicial,
    grupo: Grupo,
    limites: Limites,
    todos: list[Periodo],
    avisos: list[str],
) -> Caso:
    """El caso como lo mira la Ley 26.494: lo demás, también lo diferencial, es común."""
    suyos = unir_periodos([(x.desde, x.hasta) for x in grupo.servicios if x.con_aportes])
    return Caso(
        regimen="construccion",
        limites=limites,
        sexo=s.afiliado.sexo,
        cese=s.fecha_cese,
        solicitud=s.fecha_solicitud,
        e_gen=EDAD_GENERAL[s.afiliado.sexo],
        todos=todos,
        en_regimen=suyos,
        m_com=meses_de(restar(todos, suyos)),
        m_dif=meses_de(suyos),
        edad_meses=edad_en_meses(s.afiliado.fecha_nacimiento, s.fecha_cese),
        avisos=avisos,
        actividad_pedida=None,
    )


def _para_la_equivalencia(
    s: SolicitudHaberInicial, grupos: tuple[Grupo, ...], limites: list[Limites]
) -> tuple[tuple[Servicio, ...], int] | None:
    """Los servicios del reclamo por los años equivalentes: los de tareas penosas que exigen menos
    de 30 años, si todos exigen los mismos. Con años distintos no hay un solo 30 / N."""
    alcanzados = [
        (grupo, limite.anios)
        for grupo, limite in zip(grupos, limites, strict=True)
        if grupo.regimen == "tareas_penosas" and limite.anios < ANIOS_GENERALES
    ]
    if len({anios for _, anios in alcanzados}) != 1:
        return None
    suyos = {id(x) for grupo, _ in alcanzados for x in grupo.servicios}
    servicios = tuple(
        x if id(x) in suyos or not x.regimen_diferencial else replace(x, regimen_diferencial=None)
        for x in s.servicios
    )
    return servicios, alcanzados[0][1]


def _prorrateo(
    s: SolicitudHaberInicial,
    actividades: list[_Actividad],
    m_com: int,
    avisos: list[str],
    previos: tuple[Paso, ...],
    ventana: dict | None,
) -> DiferencialAplicado:
    criterios.aplicar(criterios.DOS_REGIMENES_DIFERENCIALES)
    avisos.append(AVISO_VARIAS.format(cantidad=len(actividades)))
    e_gen = EDAD_GENERAL[s.afiliado.sexo]
    edad_meses = edad_en_meses(s.afiliado.fecha_nacimiento, s.fecha_cese)
    cuenta = prorratear([a.tramo for a in actividades], m_com, e_gen)
    anios_equivalentes = redondear(cuenta.equivalentes, ROUND_DOWN)
    edad_exigida = redondear(Fraction(cuenta.edad_meses, 12), ROUND_UP)
    norma = f"Ley 24.241 art. 19 · {NORMA_VARIAS}"
    if ventana is not None:
        norma += f" · {NORMA_SUBSIDIARIA}"

    formula_servicios = " + ".join(
        [
            f"{texto_anios(m_com)} años comunes",
            *(
                f"{texto_anios(a.tiempo.meses_computados)} × {ANIOS_GENERALES} / {a.limites.anios}"
                for a in actividades
            ),
        ]
    )
    formula_edad = _formula_de_la_edad(e_gen, actividades, cuenta)
    pasos = [
        *previos,
        *(paso for a in actividades for paso in a.tiempo.pasos),
        _paso_de_las_actividades(actividades),
        Paso(
            "Años equivalentes (prorrateo)",
            texto_decimal(anios_equivalentes),
            "anios",
            formula_servicios,
            norma,
            FUENTE_BO,
            URL_DECRETO_8525,
        ),
    ]
    if cuenta.excedente:
        pasos.append(_paso_del_excedente(actividades, cuenta))
    pasos.append(
        Paso(
            "Edad exigida (prorrateo)",
            texto_decimal(edad_exigida),
            "anios",
            formula_edad,
            norma,
            FUENTE_BO,
            URL_DECRETO_8525,
        )
    )
    return DiferencialAplicado(
        resultado=ResultadoRegimenDiferencial(
            regimen=None,
            metodo="prorrateo" if ventana is None else "prorrateo_subsidiario",
            edad_general=e_gen,
            anios_generales=ANIOS_GENERALES,
            edad_regimen=None,
            anios_regimen=None,
            meses_comunes=m_com,
            meses_en_regimen=sum(a.tiempo.meses for a in actividades),
            edad_exigida=edad_exigida,
            anios_equivalentes=anios_equivalentes,
            actividades=tuple(
                actividad_computada(a.grupo.regimen, a.limites, a.tiempo) for a in actividades
            ),
            **(ventana or {}),
        ),
        requisitos=(
            Requisito(
                "Edad",
                edad_meses >= cuenta.edad_meses,
                f"{texto_edad(edad_meses)} al cese; se exigen {texto_edad(cuenta.edad_meses)} por "
                f"el prorrateo: {formula_edad}.",
            ),
            Requisito(
                "Servicios con aportes",
                cuenta.equivalentes >= ANIOS_GENERALES,
                f"{formula_servicios} = {con_coma(anios_equivalentes)} años equivalentes; se "
                f"exigen {ANIOS_GENERALES}.",
            ),
        ),
        pasos=tuple(pasos),
        advertencias=tuple(avisos),
    )


def _formula_de_la_edad(e_gen: int, actividades: list[_Actividad], cuenta: Prorrateo) -> str:
    """«65 − (65 − 55) × 10 / 25 − (65 − 50) × 10 / 25», con los años que quedaron."""
    formula = str(e_gen)
    for a, anios in zip(actividades, cuenta.considerados, strict=True):
        if anios and a.limites.edad != e_gen:
            formula += (
                f" − ({e_gen} − {a.limites.edad}) × {texto_fraccion(anios)} / {a.limites.anios}"
            )
    exacta = e_gen * 12 - sum(
        (
            (e_gen - a.limites.edad) * 12 * anios / a.limites.anios
            for a, anios in zip(actividades, cuenta.considerados, strict=True)
        ),
        Fraction(0),
    )
    if exacta != cuenta.edad_meses:
        formula += ", sin la fracción menor de un mes"
    return formula


def _paso_de_las_actividades(actividades: list[_Actividad]) -> Paso:
    reales = sum(a.tiempo.meses for a in actividades)
    normas = dict.fromkeys(a.limites.norma_prorrateo for a in actividades)
    return Paso(
        "Servicios diferenciales",
        f"{texto_anios(reales)} años en {len(actividades)} "
        + ("actividad" if len(actividades) == 1 else "actividades"),
        "texto",
        "; ".join(
            f"{a.nombre} ({a.limites.edad} años de edad y {a.limites.anios} de servicios): "
            f"{texto_anios(a.tiempo.meses_computados)} años"
            + (" computados" if a.tiempo.bonificados else "")
            for a in actividades
        ),
        " · ".join(normas),
        FUENTE_BO if all(a.limites.actividad for a in actividades) else "Dato de entrada",
    )


def _paso_del_excedente(actividades: list[_Actividad], cuenta: Prorrateo) -> Paso:
    """Decreto 8525/68 art. 16 incs. a) y c): qué servicios no entran en la edad."""
    excedente = redondear(cuenta.excedente, ROUND_DOWN)
    quedan = [f"{texto_fraccion(cuenta.comunes_considerados)} años comunes"] + [
        f"{texto_fraccion(anios)} de {a.nombre[0].lower()}{a.nombre[1:]}"
        for a, anios in zip(actividades, cuenta.considerados, strict=True)
    ]
    return Paso(
        "Años que pasan de los exigidos",
        texto_decimal(Decimal(excedente)),
        "anios",
        f"{texto_fraccion(cuenta.equivalentes)} − {ANIOS_GENERALES}. Para la edad se descuentan de "
        "los servicios comunes y después del régimen que exige más años y más edad. Quedan "
        + "; ".join(quedan),
        "Decreto 8525/68 art. 16 incs. a) y c) (t.o. 1975)",
        FUENTE_BO,
        URL_DECRETO_8525,
    )
