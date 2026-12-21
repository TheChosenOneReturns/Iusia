"""En qué régimen encuadra un caso: todas las vías que sus servicios hacen posibles (T-170).

El usuario carga los servicios como en la Historia Laboral y marca la clase de cada uno. Cada vía se
calcula con las reglas que ya usa el haber inicial, sin agregar ninguna:

- la jubilación ordinaria del régimen general, con los límites de los regímenes diferenciales;
- una por cada régimen especial con servicios marcados o con datos cargados;
- la de la Ley 27.675, si hay fecha de diagnóstico;
- la prestación por edad avanzada (Ley 24.241 art. 34 bis) y la PUAM (Ley 27.260).

Ninguna norma leída obliga a ANSES a otorgar la vía que más paga: el resultado dice cuál es y la
elección es del profesional. Sin la base de un régimen especial se evalúan sus requisitos y se dice
qué dato falta para su haber.
"""

from collections.abc import Callable, Mapping
from dataclasses import dataclass, replace
from decimal import Decimal
from typing import Literal

from motor import formato, ley_27675, nombres
from motor.analisis_haber import Alternativa, alternativa_calculada, alternativa_puam
from motor.clases_especiales import REGIMENES, completar, en_el_regimen, marcados, periodos_de
from motor.haber_inicial import reune_los_de_anses
from motor.integracion import UNIVERSITARIO, Candidato, Integracion, integrar
from motor.prorrateo_docente import REQUISITO_PRORRATEO, REQUISITO_PRORRATEO_CON_DIFERENCIALES
from motor.reciprocidad import (
    REQUISITO_CAJA,
    Reciprocidad,
    con_la_caja,
    repartir_entre_cajas,
)
from motor.regimenes_diferenciales import meses_de, restar
from motor.regimenes_especiales import (
    CON_LIMITE,
    DEFINICIONES,
    campo_base,
    requisitos_regimen_especial,
    verificar_datos_docentes,
    verificar_vigencia,
)
from motor.servicios import computar, unir_periodos
from motor.tipos import (
    DatosRegimenEspecial,
    ErrorDeSolicitud,
    Prestacion,
    Regimen,
    RegimenDiferencial,
    RegimenEspecial,
    Requisito,
    ResultadoHaberInicial,
    ResultadoRegimenEspecial,
    Servicio,
    SolicitudHaberInicial,
    texto_monto,
    ubicar,
)

Codigo = Literal[
    "general",
    "docente",
    "docente_universitario",
    "investigador",
    "magistrado",
    "servicio_exterior",
    "jubilacion_ley_27675",
    "edad_avanzada",
    "puam",
]
"""Qué vía es: el régimen de la jubilación ordinaria o la otra prestación."""

NOMBRE_DE_LA_VIA: dict[str, str] = {
    "general": "jubilación ordinaria del régimen general",
    **{r: f"jubilación del régimen {nombres.regimen(r)}" for r in REGIMENES},
    ley_27675.PRESTACION: "jubilación especial de la Ley 27.675",
    "edad_avanzada": "prestación por edad avanzada",
    "puam": "PUAM",
}

AVISO_ELECCION = (
    "La comparación es entre los haberes de cada vía en el mes de alta. Elegir es del "
    "profesional: ninguna norma leída obliga a ANSES a otorgar la que más paga."
)
AVISO_VARIOS_ESPECIALES = (
    "Hay servicios en {regimenes}. Se calcula una vía por régimen, sin sumar los suplementos: en "
    "cada una, los servicios de los otros cuentan como cualquier otro con aportes."
)
NOTA_DOCENTE = (
    "El suplemento es incompatible con el trabajo en relación de dependencia, salvo la docencia "
    "universitaria y la investigación (Res. SSS 33/2005 art. 11)."
)
NOTA_CESE_FUERA_DE_LA_DOCENCIA = (
    "El último trabajo no fue docente. Ninguna norma leída aclara con qué cargo se calcula el "
    "suplemento en ese caso: confirmalo antes de elegir esta vía."
)
NOTA_DE_LOS_SERVICIOS = "Los años del régimen salen de los servicios marcados: {anios}."
PAIS = "ultimos_cinco_anios_en_el_pais"
REQUISITO_PAIS = "Últimos 5 años en el país"
DATOS_QUE_FALTAN = {
    "remuneracion_cargo": "La remuneración del cargo al cese, para calcular el haber.",
    "promedio_remuneraciones": (
        "El promedio de las últimas 120 remuneraciones, ya actualizado, para calcular el haber."
    ),
    PAIS: ("Si los 5 años previos al cese fueron en el país (Ley 22.929 art. 3)."),
}


@dataclass(frozen=True)
class DatoQueFalta:
    campo: str
    """Su nombre en `RegimenEspecialSolicitud`."""
    texto: str

    def a_contrato(self) -> dict:
        return {"campo": self.campo, "texto": self.texto}


@dataclass(frozen=True)
class Via:
    codigo: Codigo
    prestacion: Prestacion | Literal["puam"]
    regimen: Regimen | None
    requisitos: tuple[Requisito, ...]
    haber: Decimal | None
    total_mensual: Decimal | None
    a_confirmar: tuple[str, ...]
    notas: tuple[str, ...]
    norma: str
    fuente_url: str
    faltan: tuple[DatoQueFalta, ...] = ()
    solicitud: SolicitudHaberInicial | None = None
    """La que reproduce la vía en el haber inicial. Sin ella no se puede calcular entera."""
    especial: ResultadoRegimenEspecial | None = None
    """El desglose del régimen especial, para integrar dos regímenes. No sale en el contrato."""

    @property
    def disponible(self) -> bool:
        return all(r.cumple for r in self.requisitos)

    @property
    def sin_evaluar(self) -> bool:
        """Lo único que no se cumple es un requisito del que falta el dato."""
        return any(f.campo == PAIS for f in self.faltan) and all(
            r.cumple or r.requisito == REQUISITO_PAIS for r in self.requisitos
        )

    @property
    def nombre(self) -> str:
        return NOMBRE_DE_LA_VIA[self.codigo]

    def a_contrato(self) -> dict:
        """Esquema ViaEncuadre de contracts/openapi.yaml, sin `solicitud`, que arma la API."""
        datos: dict = {"codigo": self.codigo, "prestacion": self.prestacion}
        if self.regimen is not None:
            datos["regimen"] = self.regimen
        datos["disponible"] = self.disponible
        if self.haber is not None:
            datos["haber"] = texto_monto(self.haber)
        if self.total_mensual is not None:
            datos["total_mensual"] = texto_monto(self.total_mensual)
        return datos | {
            "requisitos": [
                {"requisito": r.requisito, "cumple": r.cumple, "detalle": r.detalle}
                for r in self.requisitos
            ],
            "a_confirmar": list(self.a_confirmar),
            "faltan": [f.a_contrato() for f in self.faltan],
            "notas": list(self.notas),
            "norma": self.norma,
            "fuente_url": self.fuente_url,
        }


@dataclass(frozen=True)
class ClaseDeServicio:
    clase: Literal["comun", "diferencial", "especial"]
    meses: int
    regimen: RegimenDiferencial | RegimenEspecial | None = None

    def a_contrato(self) -> dict:
        datos: dict = {"clase": self.clase}
        if self.regimen is not None:
            datos["regimen"] = self.regimen
        return datos | {"meses": self.meses}


@dataclass(frozen=True)
class NoAplica:
    codigo: Codigo
    motivo: str

    def a_contrato(self) -> dict:
        return {"codigo": self.codigo, "motivo": self.motivo}


@dataclass(frozen=True)
class ResultadoEncuadre:
    periodo_alta: str
    meses_con_aportes: int
    clases: tuple[ClaseDeServicio, ...]
    vias: tuple[Via, ...]
    no_aplican: tuple[NoAplica, ...]
    resumen: str
    advertencias: tuple[str, ...]
    version_datos: str
    integracion: Integracion | None = None
    """El reclamo por los haberes de dos regímenes especiales simultáneos (T-188)."""

    @property
    def mayor_haber(self) -> Via | None:
        """La vía que se cumple, sin nada por confirmar, y paga más."""
        comparables = [
            v for v in self.vias if v.disponible and v.haber is not None and not v.a_confirmar
        ]
        return max(comparables, key=lambda v: v.haber, default=None)

    def a_contrato(self) -> dict:
        """Esquema EncuadreResultado de contracts/openapi.yaml."""
        datos: dict = {
            "periodo_alta": self.periodo_alta,
            "meses_con_aportes": self.meses_con_aportes,
            "clases": [c.a_contrato() for c in self.clases],
            "vias": [v.a_contrato() for v in self.vias],
            "no_aplican": [n.a_contrato() for n in self.no_aplican],
        }
        if (mayor := self.mayor_haber) is not None:
            datos["mayor_haber"] = mayor.codigo
        if self.integracion is not None:
            datos["integracion"] = self.integracion.a_contrato()
        return datos | {
            "resumen": self.resumen,
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
        }


def clases_de(servicios: tuple[Servicio, ...]) -> tuple[int, tuple[ClaseDeServicio, ...]]:
    """Los meses con aportes y cuántos hay de cada clase. Un período en dos clases cuenta en las
    dos; los comunes son los que no están en ninguna."""
    todos = periodos_de(servicios)
    clases: list[ClaseDeServicio] = []
    marcas = []
    for regimen in marcados(servicios):
        suyos = periodos_de(en_el_regimen(servicios, regimen))
        marcas += suyos
        clases.append(ClaseDeServicio("especial", meses_de(suyos), regimen))
    for regimen in dict.fromkeys(s.regimen_diferencial for s in servicios if s.con_aportes):
        if regimen is not None:
            suyos = periodos_de([s for s in servicios if s.regimen_diferencial == regimen])
            marcas += suyos
            clases.append(ClaseDeServicio("diferencial", meses_de(suyos), regimen))
    comunes = meses_de(restar(todos, unir_periodos(marcas)))
    if comunes:
        clases.append(ClaseDeServicio("comun", comunes))
    return meses_de(todos), tuple(clases)


def _de_alternativa(
    codigo: Codigo,
    solicitud: SolicitudHaberInicial,
    resultado: ResultadoHaberInicial,
) -> Via:
    """Una vía del régimen general, con las notas y la norma que ya usa el haber inicial."""
    alternativa = alternativa_calculada(solicitud.prestacion, resultado)
    return Via(
        codigo=codigo,
        prestacion=solicitud.prestacion,
        regimen="general",
        requisitos=resultado.requisitos,
        haber=resultado.haber_inicial,
        total_mensual=resultado.total_mensual,
        a_confirmar=(),
        notas=(*_de_las_cajas(resultado.reciprocidad), *alternativa.notas),
        norma=alternativa.norma,
        fuente_url=alternativa.fuente_url,
        solicitud=solicitud,
    )


def _de_las_cajas(reciprocidad: Reciprocidad | None) -> tuple[str, ...]:
    """Cómo entra la otra caja en la vía. Con una provincial ya lo dice el requisito."""
    if reciprocidad is None or reciprocidad.sistema == "decreto_ley_9316":
        return ()
    return (reciprocidad.explicacion,)


def _de_puam(alternativa: Alternativa) -> Via:
    return Via(
        codigo="puam",
        prestacion="puam",
        regimen=None,
        requisitos=alternativa.requisitos,
        haber=alternativa.haber,
        total_mensual=None,
        a_confirmar=alternativa.a_confirmar,
        notas=alternativa.notas,
        norma=alternativa.norma,
        fuente_url=alternativa.fuente_url,
    )


def _anios_en_palabras(s: SolicitudHaberInicial) -> str:
    """«12 años, 10 frente a alumnos», para decir qué se contó."""
    datos = s.regimen_especial
    partes = [f"{datos.anios_servicios_regimen} años"]
    if datos.anios_frente_a_alumnos is not None:
        partes.append(f"{datos.anios_frente_a_alumnos} frente a alumnos")
    if datos.anios_escuelas_desfavorables:
        partes.append(f"{datos.anios_escuelas_desfavorables} en escuelas muy desfavorables")
    if datos.anios_continuos_regimen is not None:
        partes.append(f"{datos.anios_continuos_regimen} seguidos")
    return ", ".join(partes)


def en_los_datos_del_regimen(posicion: int | None) -> Callable[[str], str | None]:
    """`regimen_especial.cargos.0.hasta` → `regimenes.1.datos.cargos.0.hasta`. Sin posición, el dato
    salió de los servicios y no hay un campo que señalar."""

    def ruta(campo: str) -> str | None:
        if not campo.startswith("regimen_especial"):
            return campo
        if posicion is None:
            return None
        resto = campo.removeprefix("regimen_especial")
        return f"regimenes.{posicion}.datos{resto}"

    return ruta


def _termina_en(servicios: tuple[Servicio, ...], regimen: RegimenEspecial) -> bool:
    """Si el último servicio con aportes es del régimen. Sin servicios marcados no se sabe."""
    suyos = en_el_regimen(servicios, regimen)
    return not suyos or max(s.hasta for s in suyos) == max(
        s.hasta for s in servicios if s.con_aportes
    )


def _especial(
    s: SolicitudHaberInicial,
    regimen: RegimenEspecial,
    datos: DatosRegimenEspecial | None,
    calcular: Callable[[SolicitudHaberInicial], ResultadoHaberInicial],
) -> Via:
    definicion = DEFINICIONES[regimen]
    propia = completar(
        replace(s, regimen=regimen, regimen_especial=datos or DatosRegimenEspecial())
    )
    verificar_vigencia(propia)
    completos = propia.regimen_especial
    faltan = []
    if regimen == "investigador" and completos.ultimos_cinco_anios_en_el_pais is None:
        faltan.append(PAIS)
    sin_base = completos.base is None and not completos.cargos and completos.simultaneidad is None
    if sin_base:
        verificar_datos_docentes(propia)
        faltan.insert(0, campo_base(regimen))
        contados, reciprocidad = repartir_entre_cajas(propia, reune_los_de_anses)
        propios = requisitos_regimen_especial(contados, computar(contados.servicios)).requisitos
        requisitos, haber, total = con_la_caja(propios, reciprocidad), None, None
        desglose = None
    else:
        resultado = calcular(propia)
        requisitos, haber, total = (
            resultado.requisitos,
            resultado.haber_inicial,
            resultado.total_mensual,
        )
        reciprocidad = resultado.reciprocidad
        desglose = resultado.regimen_especial
    porcentaje = formato.decimal_coma(definicion.porcentaje).rstrip("0").rstrip(",")
    que_base = "promedio de las 120 remuneraciones" if regimen in CON_LIMITE else "cargo"
    notas = [f"Paga el haber general más un suplemento hasta el {porcentaje} % del {que_base}."]
    if en_el_regimen(s.servicios, regimen):
        notas.append(NOTA_DE_LOS_SERVICIOS.format(anios=_anios_en_palabras(propia)))
    notas.extend(_de_las_cajas(reciprocidad))
    if regimen == "docente":
        notas.append(NOTA_DOCENTE)
        if not _termina_en(s.servicios, regimen):
            notas.append(NOTA_CESE_FUERA_DE_LA_DOCENCIA)
        if {r.requisito for r in requisitos} & {
            REQUISITO_PRORRATEO,
            REQUISITO_PRORRATEO_CON_DIFERENCIALES,
        }:
            notas.append("Los años docentes no alcanzan solos: se prorratean con los demás.")
    return Via(
        codigo=regimen,
        prestacion="jubilacion_ordinaria",
        regimen=regimen,
        requisitos=tuple(requisitos),
        haber=haber,
        total_mensual=total,
        a_confirmar=(),
        notas=tuple(notas),
        norma=definicion.norma,
        fuente_url=definicion.fuente_url,
        faltan=tuple(DatoQueFalta(campo, DATOS_QUE_FALTAN[campo]) for campo in faltan),
        solicitud=None if sin_base else propia,
        especial=desglose,
    )


def _integracion(
    vias: list[Via], servicios: tuple[Servicio, ...], periodo_alta: str, haber_maximo: Decimal
) -> Integracion | None:
    """El reclamo por los dos regímenes, si uno es el universitario (T-188)."""
    if not en_el_regimen(servicios, UNIVERSITARIO):
        return None
    candidatos = [
        Candidato(
            v.codigo,
            v.requisitos,
            v.especial,
            v.haber,
            v.norma,
            periodos_de(en_el_regimen(servicios, v.codigo)),
        )
        for v in vias
        if v.especial is not None and v.haber is not None
    ]
    return integrar(candidatos, periodo_alta, haber_maximo)


def _ley_27675(s: SolicitudHaberInicial, calcular) -> Via:
    solicitud = replace(s, prestacion=ley_27675.PRESTACION)
    resultado = calcular(solicitud)
    return Via(
        codigo="jubilacion_ley_27675",
        prestacion=ley_27675.PRESTACION,
        regimen="general",
        requisitos=resultado.requisitos,
        haber=resultado.haber_inicial,
        total_mensual=resultado.total_mensual,
        a_confirmar=(),
        notas=(
            *_de_las_cajas(resultado.reciprocidad),
            *ley_27675.avisos(solicitud, computar(s.servicios)),
        ),
        norma="Ley 27.675 arts. 24 a 28 · Res. SSS 42/2022",
        fuente_url=ley_27675.FUENTE_URL,
        solicitud=solicitud,
    )


NOTA_27675_CON_REGIMEN = (
    "Con los años de un régimen especial también puede cobrar su suplemento (Res. SSS 42/2022 "
    "art. 3): calculalo en la carga con la Ley 27.675 y ese régimen."
)


def encuadrar(
    s: SolicitudHaberInicial,
    datos: Mapping[RegimenEspecial, DatosRegimenEspecial],
    haber_minimo: Decimal,
    haber_maximo: Decimal,
    calcular: Callable[[SolicitudHaberInicial], ResultadoHaberInicial],
) -> ResultadoEncuadre:
    """Las vías posibles de `s`, que llega como jubilación ordinaria del régimen general.

    `datos` trae lo cargado de cada régimen especial. `calcular` es el haber inicial ya armado con
    las tablas, como en el comparativo: así el motor sigue sin conocerlas.
    """
    ordinaria = replace(s, fecha_diagnostico=None)
    general = calcular(ordinaria)
    vias = [_de_alternativa("general", ordinaria, general)]
    no_aplican: list[NoAplica] = []
    especiales = [r for r in REGIMENES if r in datos or en_el_regimen(s.servicios, r)]
    cargados = list(datos)
    for regimen in especiales:
        posicion = cargados.index(regimen) if regimen in datos else None
        try:
            with ubicar(en_los_datos_del_regimen(posicion)):
                vias.append(_especial(ordinaria, regimen, datos.get(regimen), calcular))
        except ErrorDeSolicitud as error:
            # El alta o el cese están fuera de la vigencia del régimen: no es un dato a corregir.
            if error.campo not in ("periodo_alta", "fecha_cese"):
                raise
            no_aplican.append(NoAplica(regimen, str(error)))
    if s.fecha_diagnostico is not None:
        via = _ley_27675(s, calcular)
        if especiales:
            via = replace(via, notas=(*via.notas, NOTA_27675_CON_REGIMEN))
        vias.append(via)
    avanzada = replace(ordinaria, prestacion="edad_avanzada")
    vias.append(_de_alternativa("edad_avanzada", avanzada, calcular(avanzada)))
    vias.append(_de_puam(alternativa_puam(ordinaria, haber_minimo)))

    advertencias = [AVISO_ELECCION]
    con_servicios = marcados(s.servicios)
    if len(con_servicios) > 1:
        lista = [f"el régimen {nombres.regimen(r)}" for r in con_servicios]
        advertencias.append(
            AVISO_VARIOS_ESPECIALES.format(regimenes=" y ".join([", ".join(lista[:-1]), lista[-1]]))
        )
    if general.reciprocidad is not None:
        advertencias.extend(general.reciprocidad.advertencias)
    meses, clases = clases_de(s.servicios)
    resultado = ResultadoEncuadre(
        periodo_alta=s.periodo_alta,
        meses_con_aportes=meses,
        clases=clases,
        vias=tuple(sorted(vias, key=_orden)),
        no_aplican=tuple(no_aplican),
        resumen="",
        advertencias=tuple(advertencias),
        version_datos=general.version_datos,
        integracion=_integracion(vias, s.servicios, s.periodo_alta, haber_maximo),
    )
    return replace(resultado, resumen=_resumen(resultado))


def _orden(via: Via) -> tuple:
    """Primero las que se cumplen, de mayor a menor haber; la PUAM, siempre al final."""
    return (
        via.codigo == "puam",
        not via.disponible,
        via.haber is None,
        -(via.haber or 0) if via.disponible else 0,
    )


def _resumen(r: ResultadoEncuadre) -> str:
    cumplen = [v for v in r.vias if v.disponible and v.codigo != "puam"]
    puam = next(v for v in r.vias if v.codigo == "puam")
    pendientes = "".join(
        f" Falta un dato para evaluar la {v.nombre}." for v in r.vias if v.sin_evaluar
    )
    if not cumplen:
        general = next(v for v in r.vias if v.codigo == "general")
        otra = next((q for q in general.requisitos if q.requisito == REQUISITO_CAJA), None)
        if otra is not None and not otra.cumple:
            return f"ANSES no otorga ninguna jubilación con estos servicios. {otra.detalle}"
        return (
            "Con estos datos no se cumplen los requisitos de ninguna jubilación."
            + (" Queda la PUAM, a confirmar." if puam.disponible else "")
            + pendientes
        )
    mayor = r.mayor_haber
    if len(cumplen) == 1:
        texto = f"Se cumplen los requisitos de una sola vía: la {cumplen[0].nombre}"
        texto += f", con {formato.pesos(mayor.haber)}." if mayor else "."
    else:
        texto = f"Se cumplen los requisitos de {len(cumplen)} vías."
        if mayor:
            texto += f" La que más paga es la {mayor.nombre}, con {formato.pesos(mayor.haber)}."
    sin_haber = [v for v in cumplen if v.haber is None]
    if sin_haber:
        nombres_sin_haber = " y de la ".join(v.nombre for v in sin_haber)
        texto += (
            f" Falta el haber de la {nombres_sin_haber}: cargá "
            + ("su base" if len(sin_haber) == 1 else "la base de cada una")
            + " para compararla."
        )
    return texto + pendientes
