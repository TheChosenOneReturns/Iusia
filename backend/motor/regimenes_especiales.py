"""Regímenes especiales del 82 % u 85 % (#88, pedido #159).

ANSES paga el haber del régimen general y un suplemento hasta el porcentaje de la ley especial. El
orden del cálculo está en el contrato (esquema Regimen):

1. Haber general otorgado: H_gen = PBU + PC + PAP acotado por el mínimo y el máximo del alta. Es el
   "haber otorgado en el marco de la Ley 24.241" contra el que se paga el suplemento (Decreto 137/05
   art. 2, Decreto 160/05 art. 2).
2. Haber del régimen: porcentaje × base. En magistrado y servicio exterior, nunca más que la
   remuneración del cargo al cese neta del aporte personal (Ley 24.018 art. 10, Ley 22.731 art. 4,
   Res. SSS 10/2020 anexo I pt. 3.c).
3. Suplemento: máx(0, haber del régimen − haber general otorgado). Con servicios universitarios
   simultáneos, el adicional de la Res. SSS 33/2009 se suma entero.
4. Deducción del art. 9 ap. 2 de la Ley 24.463 sobre el haber total, con suplemento, en docente
   (Res. SSS 33/2005 art. 8), docente universitario (Res. SSS 33/2009 art. 3) e investigador (Res.
   SSS 41/2005 art. 5): 15 % del excedente sobre el haber máximo desde marzo 2009 (Res. SSS 6/2009
   art. 9) o la escala de la Ley 25.239 art. 25 antes.
5. Haber inicial = haber total − deducción. Un título de ejecución puede excluir la deducción o el
   haber máximo del paso 1.
"""

from collections import defaultdict
from dataclasses import dataclass, replace
from datetime import date
from decimal import Decimal

from motor import criterios, formato, nombres, prorrata_tempore
from motor.insumos import Insumo, cita_haberes, del_mes
from motor.prorrateo_docente import (
    ANIOS_FRENTE_A_ALUMNOS,
    URL_RES_33_2005,
    requisitos_docente,
)
from motor.servicios import Computo, duracion, edad_cumplida, sumar_periodos, unir_periodos
from motor.tipos import (
    AlcanceTitulo,
    CargoEspecial,
    DatosRegimenEspecial,
    ErrorDeSolicitud,
    EscalaDeduccion,
    Paso,
    Requisito,
    RequisitosPropios,
    ResultadoProrrataTempore,
    ResultadoRegimenEspecial,
    ResultadoSimultaneidad,
    SolicitudHaberInicial,
    TituloEjecucion,
    TopeAplicado,
    dentro_de,
)
from motor.topes import FUENTE_BO, NORMA_TOPES
from tablas import MontosMensuales
from tablas.montos_historicos import MontosHistoricos

URL_LEY_24016 = "https://www.argentina.gob.ar/normativa/nacional/norma-415/texto"
URL_RES_33_2009 = (
    "https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-33-2009-160604/actualizacion"
)
URL_LEY_22929 = "https://www.argentina.gob.ar/normativa/nacional/norma-47999/actualizacion"
URL_LEY_24018 = "https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/417/texact.htm"
URL_LEY_22731 = "https://www.argentina.gob.ar/normativa/nacional/ley-22731-79746/actualizacion"
URL_RES_10_2020 = (
    "https://servicios.infoleg.gob.ar/infolegInternet/anexos/335000-339999/337512/texact.htm"
)
URL_RES_6_2009 = (
    "https://servicios.infoleg.gob.ar/infolegInternet/anexos/150000-154999/150950/texact.htm"
)
URL_LEY_25239 = "https://www.argentina.gob.ar/normativa/nacional/ley-25239-61784/texto"

AVISO_CARGO = "Régimen especial: la remuneración del cargo fue informada por el usuario."
AVISO_PROMEDIO = (
    "Régimen especial: el promedio de las últimas 120 remuneraciones fue informado por el "
    "usuario, ya actualizado al cese."
)
AVISO_CARGOS = (
    "Régimen especial: las remuneraciones de los cargos fueron informadas por el usuario, al "
    "valor vigente al cese."
)
AVISO_SIN_LIMITE = (
    "No se aplicó el límite del haber del régimen (la remuneración del cargo al cese, neta del "
    "aporte personal): falta cargar esa remuneración."
)
AVISO_DESIGNACION = (
    "Servicio exterior: se supone una designación anterior al 07/04/2020. Los designados desde "
    "esa fecha van al régimen general (Ley 27.546 art. 13); con cargos, se verifica."
)
AVISO_SIMULTANEIDAD = (
    "Servicios simultáneos: la PC y la PAP no incluyen la remuneración del cargo simultáneo (Res. "
    "SSS 33/2009 anexo art. 1 inc. b); se calcularon con las remuneraciones o el promedio "
    "informados. La API no verifica que los servicios simultáneos no sean de otro régimen "
    "especial: en ese caso la ley no da el adicional (Ley 26.508 art. 1 inc. b), y el encuadre "
    "muestra el reclamo por los dos haberes."
)
AVISO_CARGOS_SIN_60 = (
    "Hay cargos al cese con menos de 60 meses: la base suma solo los que los tienen, como indica "
    "la Circular GP 11/11 de ANSES (leída en una copia pública, no en un sitio oficial)."
)
AVISO_ESCALA_LEY_25239 = (
    "Alta anterior a marzo 2009: la deducción usa la escala de la Ley 25.239 art. 25, en pesos de "
    "1999 sin actualizar."
)


def aviso_menos_de_120(meses: int) -> str:
    return (
        f"Solo hay {meses} meses con cargo del régimen: el promedio usa esos meses en lugar de "
        "120. La Res. SSS 10/2020 solo prevé un período menor en la invalidez (anexo I pt. 6.c); "
        "es un criterio."
    )


def aviso_titulo(alcance: tuple[AlcanceTitulo, ...]) -> str:
    efectos = "; ".join(TEXTO_ALCANCE[a] for a in alcance)
    return f"Rige un título de ejecución ({efectos}); el resto del cálculo sigue la ley."


TEXTO_ALCANCE: dict[AlcanceTitulo, str] = {
    "sin_deduccion": "sin la deducción del art. 9 ap. 2 de la Ley 24.463",
    "sin_tope_maximo": "sin el haber máximo",
}

ANIOS_UNIVERSITARIO = 25
ANIOS_CON_APORTES = 30
"""Investigador (Ley 22.929 art. 4), magistrado (Ley 24.018 art. 9) y servicio exterior (Ley 22.731
art. 3)."""
HORAS_SIMULTANEIDAD = 20
MESES_MEJOR_CARGO = 60
MESES_CARGO_UNIVERSITARIO = 60
MESES_CARGO_INVESTIGADOR = 24
MESES_CARGO_DOCENTE = 12
"""Circular PREV-11-51 de ANSES, acápite d: meses continuos en el cargo al cese."""
MESES_PROMEDIO = 120
SIMULTANEIDAD_POR_ANIO = Decimal("2.7333")
"""Ley 26.508 art. 1 inc. b y Res. SSS 33/2009 anexo art. 1 inc. b: «el 2.7333% del 82% del mejor
cargo» por año de servicios simultáneos, hasta el 82 %. Cada año suma 2,7333 % × 82 % = 2,241306 %
del cargo, como en los ejemplos publicados (2,7333 % de $ 1.640, el 82 % de $ 2.000). Criterio
del issue #88: la lectura de 2,7333 puntos del cargo por año (82 / 30) no se aplica."""
APORTE_PERSONAL = Decimal(18)
"""11 % (Ley 24.241 art. 11) más 7 puntos (Ley 24.018 art. 31, Ley 22.731 art. 7 bis)."""
VIGENCIA_LEY_27546 = date(2020, 4, 7)
ESCALA_EDAD_MAGISTRADOS = {2020: 60, 2021: 61, 2022: 62, 2023: 63, 2024: 64}
"""Ley 27.546 art. 15: edad de los varones por año; 65 desde 2025 (Ley 24.018 art. 9)."""

INICIO_RES_6_2009 = "2009-03"
PORCENTAJE_RES_6_2009 = Decimal(15)
ESCALA_LEY_25239 = (
    (Decimal(9000), Decimal(2080), Decimal(70)),
    (Decimal(7000), Decimal(1080), Decimal(50)),
    (Decimal(5000), Decimal(380), Decimal(35)),
    (Decimal(3100), Decimal(0), Decimal(20)),
)
"""Ley 25.239 art. 25 (art. 9 inc. 2 de la Ley 24.463): (desde, fijo, % del excedente)."""


@dataclass(frozen=True)
class Definicion:
    porcentaje: Decimal
    norma: str
    """Cita de la base y del haber del régimen."""
    norma_suplemento: str
    fuente_url: str
    paso_base: str
    formula_base: str
    aviso_base: str
    norma_deduccion: str | None = None
    """Norma que aplica la escala del art. 9 ap. 2; None si el régimen tiene límite del cargo."""
    norma_limite: str | None = None
    alta_desde: str | None = None
    norma_vigencia: str = ""


REMUNERACION_CARGO = "Remuneración del cargo al cese"
PROMEDIO_120 = "Promedio de las últimas 120 remuneraciones"
FORMULA_PROMEDIO = "Ya actualizado al cese, informado por el usuario (modo simulación)"
DEFINICIONES: dict[str, Definicion] = {
    "docente": Definicion(
        porcentaje=Decimal(82),
        norma="Ley 24.016 art. 4 · Res. SSS 33/2005 art. 7",
        norma_suplemento="Decreto 137/05 art. 2",
        fuente_url=URL_LEY_24016,
        paso_base=REMUNERACION_CARGO,
        formula_base="Suma de cargos y horas al cese, informada por el usuario",
        aviso_base=AVISO_CARGO,
        norma_deduccion="Res. SSS 33/2005 art. 8",
        alta_desde="2005-05",
        norma_vigencia="Decreto 137/05 art. 6",
    ),
    "docente_universitario": Definicion(
        porcentaje=Decimal(82),
        norma="Ley 26.508 art. 1 · Res. SSS 33/2009 anexo art. 1 inc. b",
        norma_suplemento="Ley 26.508 art. 1",
        fuente_url=URL_RES_33_2009,
        paso_base=REMUNERACION_CARGO,
        formula_base=(
            "Cargo o suma de cargos ejercidos al cese durante 60 meses, informada por el usuario"
        ),
        aviso_base=AVISO_CARGO,
        norma_deduccion="Res. SSS 33/2009 art. 3",
        alta_desde="2009-10",
        norma_vigencia="Res. SSS 33/2009 art. 8",
    ),
    "investigador": Definicion(
        porcentaje=Decimal(85),
        norma="Ley 22.929 art. 5",
        norma_suplemento="Decreto 160/05 art. 2",
        fuente_url=URL_LEY_22929,
        paso_base=REMUNERACION_CARGO,
        formula_base="Remuneración del cargo al cese, informada por el usuario",
        aviso_base=AVISO_CARGO,
        norma_deduccion="Res. SSS 41/2005 art. 5",
        alta_desde="2005-06",
        norma_vigencia="Decreto 160/05 art. 6",
    ),
    "magistrado": Definicion(
        porcentaje=Decimal(82),
        norma="Ley 24.018 art. 10 · Res. SSS 10/2020 anexo I pt. 3",
        norma_suplemento="Ley 24.018 art. 10",
        fuente_url=URL_LEY_24018,
        paso_base=PROMEDIO_120,
        formula_base=FORMULA_PROMEDIO,
        aviso_base=AVISO_PROMEDIO,
        norma_limite="Ley 24.018 arts. 10 y 31 · Res. SSS 10/2020 anexo I pt. 3.c",
    ),
    "servicio_exterior": Definicion(
        porcentaje=Decimal(82),
        norma="Ley 22.731 art. 4 · Res. SSS 10/2020 anexo II pt. 1",
        norma_suplemento="Ley 22.731 art. 4",
        fuente_url=URL_LEY_22731,
        paso_base=PROMEDIO_120,
        formula_base=FORMULA_PROMEDIO,
        aviso_base=AVISO_PROMEDIO,
        norma_limite="Ley 22.731 arts. 4 y 7 bis",
    ),
}
CON_LIMITE = ("magistrado", "servicio_exterior")
DOCENTES = ("docente", "docente_universitario")
CON_ANIOS_CONTINUOS = ("investigador", "magistrado", "servicio_exterior")


@dataclass(frozen=True)
class RegimenAplicado:
    resultado: ResultadoRegimenEspecial
    requisitos: tuple[Requisito, ...]
    pasos: tuple[Paso, ...]
    """Del título de ejecución y el haber general otorgado al haber inicial, en ese orden."""
    haber_sin_topes: Decimal
    """Con suplemento, el haber total; sin él, PBU + PC + PAP como en el régimen general."""
    haber: Decimal
    tope: TopeAplicado
    advertencias: tuple[str, ...]


@dataclass(frozen=True)
class Base:
    valor: Decimal
    pasos: tuple[Paso, ...]
    remuneracion_cese: Decimal | None
    advertencias: tuple[str, ...] = ()


# --- Meses de los cargos ----------------------------------------------------------------------


def _mes(dia: date) -> int:
    return dia.year * 12 + dia.month - 1


def _periodo(mes: int) -> str:
    return f"{mes // 12:04d}-{mes % 12 + 1:02d}"


def _meses(cargo: CargoEspecial) -> range:
    """Meses calendario que toca la fila."""
    return range(_mes(cargo.desde), _mes(cargo.hasta) + 1)


@dataclass(frozen=True)
class _Corrida:
    """Meses consecutivos en un mismo cargo."""

    cargo: str
    inicio: int
    fin: int
    remuneracion: Decimal

    @property
    def meses(self) -> int:
        return self.fin - self.inicio + 1


def _corridas(cargos: tuple[CargoEspecial, ...]) -> list[_Corrida]:
    corridas: list[_Corrida] = []
    for nombre in sorted({c.cargo for c in cargos}):
        filas = sorted((c for c in cargos if c.cargo == nombre), key=lambda c: c.desde)
        actual = None
        for fila in filas:
            if actual is not None and _mes(fila.desde) <= actual.fin + 1:
                actual = _Corrida(nombre, actual.inicio, _mes(fila.hasta), fila.remuneracion)
            else:
                if actual is not None:
                    corridas.append(actual)
                actual = _Corrida(nombre, _mes(fila.desde), _mes(fila.hasta), fila.remuneracion)
        corridas.append(actual)
    return corridas


def _paso_cargo(cargo: CargoEspecial, detalle: str, norma: str) -> Paso:
    return Paso(
        paso=f"Cargo: {cargo.cargo}",
        valor=str(formato.redondear(cargo.remuneracion)),
        unidad="pesos",
        formula=detalle,
        norma=norma,
        fuente="Dato de entrada",
    )


def _al_cese(cargos: tuple[CargoEspecial, ...], cese: date) -> list[CargoEspecial]:
    return [c for c in cargos if _mes(c.hasta) == _mes(cese)]


def _suma(montos: list[Decimal]) -> str:
    return " + ".join(formato.pesos(m) for m in montos)


# --- Validación -------------------------------------------------------------------------------


def campo_base(regimen: str) -> str:
    """El dato con la base del régimen cuando no llega por cargos."""
    return "promedio_remuneraciones" if regimen in CON_LIMITE else "remuneracion_cargo"


def validar_cargos(cargos: tuple[CargoEspecial, ...], cese: date) -> None:
    """Los campos de sus rechazos son de los datos del régimen (`cargos.0.hasta`)."""
    for i, c in enumerate(cargos):
        if c.hasta < c.desde:
            raise ErrorDeSolicitud(
                f"El cargo {c.cargo} termina ({c.hasta}) antes de empezar ({c.desde}).",
                f"cargos.{i}.hasta",
            )
        if c.hasta > cese:
            raise ErrorDeSolicitud(
                f"El cargo {c.cargo} termina después del cese ({c.hasta}).", f"cargos.{i}.hasta"
            )
        if c.remuneracion <= 0:
            raise ErrorDeSolicitud(
                f"La remuneración del cargo {c.cargo} tiene que ser mayor que cero.",
                f"cargos.{i}.remuneracion",
            )
    for nombre in {c.cargo for c in cargos}:
        filas = sorted(
            ((i, c) for i, c in enumerate(cargos) if c.cargo == nombre), key=lambda f: f[1].desde
        )
        for (_, anterior), (i, siguiente) in zip(filas, filas[1:], strict=False):
            if _mes(siguiente.desde) <= _mes(anterior.hasta):
                raise ErrorDeSolicitud(
                    f"El cargo {nombre} tiene filas que comparten meses.", f"cargos.{i}.desde"
                )
    if not _al_cese(cargos, cese):
        raise ErrorDeSolicitud("Ningún cargo llega al mes del cese.", "cargos")


def verificar_vigencia(s: SolicitudHaberInicial) -> None:
    """Las altas y los ceses que alcanza cada régimen."""
    definicion, nombre = DEFINICIONES[s.regimen], nombres.regimen(s.regimen)
    if definicion.alta_desde is not None and s.periodo_alta < definicion.alta_desde:
        raise ErrorDeSolicitud(
            f"El régimen {nombre} rige para altas desde {definicion.alta_desde} "
            f"({definicion.norma_vigencia}).",
            "periodo_alta",
        )
    if s.regimen in CON_LIMITE and s.fecha_cese < VIGENCIA_LEY_27546:
        raise ErrorDeSolicitud(
            f"El régimen {nombre} se calcula con la Ley 27.546, vigente desde el 07/04/2020: "
            "con un cese anterior rige el régimen previo, que no se modela.",
            "fecha_cese",
        )


def verificar_datos_docentes(s: SolicitudHaberInicial) -> None:
    """Lo que los regímenes docentes necesitan para evaluar sus requisitos: los años y el cese, que
    se declaran o salen de los servicios marcados."""
    datos = s.regimen_especial
    if s.regimen in DOCENTES and (
        datos.anios_servicios_regimen is None or datos.anios_frente_a_alumnos is None
    ):
        raise ErrorDeSolicitud(
            "Los regímenes docentes exigen los años de servicios en el régimen y los años frente a "
            "alumnos.",
            "regimen_especial.anios_servicios_regimen"
            if datos.anios_servicios_regimen is None
            else "regimen_especial.anios_frente_a_alumnos",
        )
    if (
        s.regimen == "docente_universitario"
        and datos.simultaneidad is None
        and datos.ultimo_cese_en_regimen is None
    ):
        raise ErrorDeSolicitud(
            "El régimen docente universitario exige indicar si el último cese fue en el régimen.",
            "regimen_especial.ultimo_cese_en_regimen",
        )


def _validar(s: SolicitudHaberInicial) -> DatosRegimenEspecial:
    datos = s.regimen_especial
    if s.regimen not in DEFINICIONES:
        raise ErrorDeSolicitud(f"Régimen desconocido: {s.regimen}.", "regimen")
    nombre = nombres.regimen(s.regimen)
    if datos is None:
        raise ErrorDeSolicitud(f"Faltan los datos del régimen {nombre}.", "regimen_especial")
    if s.prestacion not in ("jubilacion_ordinaria", "jubilacion_ley_27675"):
        raise ErrorDeSolicitud(
            "Un régimen especial va con la jubilación ordinaria o la de la Ley 27.675.",
            "prestacion",
        )
    verificar_vigencia(s)
    formas = (datos.base is not None, bool(datos.cargos), datos.simultaneidad is not None)
    if sum(formas) != 1:
        raise ErrorDeSolicitud(
            "La base del régimen especial llega de una sola forma: la remuneración o el promedio, "
            "los cargos con sus períodos o la simultaneidad.",
            None if any(formas) else f"regimen_especial.{campo_base(s.regimen)}",
        )
    if datos.base is not None and datos.base <= 0:
        raise ErrorDeSolicitud(
            "La base del régimen especial tiene que ser mayor que cero.",
            f"regimen_especial.{campo_base(s.regimen)}",
        )
    if datos.remuneracion_cargo_cese is not None and datos.remuneracion_cargo_cese <= 0:
        raise ErrorDeSolicitud(
            "La remuneración del cargo al cese tiene que ser mayor que cero.",
            "regimen_especial.remuneracion_cargo",
        )
    if datos.simultaneidad is not None and s.regimen != "docente_universitario":
        raise ErrorDeSolicitud(
            "La simultaneidad solo va con el régimen docente universitario.",
            "regimen_especial.simultaneidad",
        )
    if datos.remuneracion_cargo_cese is not None and (
        s.regimen not in CON_LIMITE or datos.base is None
    ):
        raise ErrorDeSolicitud(
            "La remuneración del cargo al cese para el límite solo va con el promedio de "
            "magistrados o del Servicio Exterior.",
            "regimen_especial.remuneracion_cargo",
        )
    verificar_datos_docentes(s)
    if datos.ultimo_cese_en_regimen is not None and s.regimen in ("docente", "servicio_exterior"):
        raise ErrorDeSolicitud(
            f"En el régimen {nombre} no se informa si el último cese fue en el régimen.",
            "regimen_especial.ultimo_cese_en_regimen",
        )
    if datos.anios_continuos_regimen is not None:
        if s.regimen not in CON_ANIOS_CONTINUOS:
            raise ErrorDeSolicitud(
                f"En el régimen {nombre} no se informan los años continuos.",
                "regimen_especial.anios_continuos_regimen",
            )
        if (
            datos.anios_servicios_regimen is not None
            and datos.anios_continuos_regimen > datos.anios_servicios_regimen
        ):
            raise ErrorDeSolicitud(
                "Los años continuos no pueden superar los años de servicios en el régimen.",
                "regimen_especial.anios_continuos_regimen",
            )
    if datos.anios_escuelas_desfavorables is not None:
        if s.regimen != "docente":
            raise ErrorDeSolicitud(
                "Los años en escuelas muy desfavorables o de educación especial solo van con el "
                "régimen docente.",
                "regimen_especial.anios_escuelas_desfavorables",
            )
        if datos.anios_escuelas_desfavorables > datos.anios_servicios_regimen:
            raise ErrorDeSolicitud(
                "Los años en escuelas muy desfavorables o de educación especial no pueden superar "
                "los años de servicios en el régimen.",
                "regimen_especial.anios_escuelas_desfavorables",
            )
    if datos.ultimos_cinco_anios_en_el_pais is not None and s.regimen != "investigador":
        raise ErrorDeSolicitud(
            "Si los últimos 5 años fueron en el país se informa solo en el régimen de "
            "investigadores.",
            "regimen_especial.ultimos_cinco_anios_en_el_pais",
        )
    if datos.cargos:
        with dentro_de("regimen_especial"):
            validar_cargos(datos.cargos, s.fecha_cese)
    if datos.simultaneidad is not None:
        mejor = datos.simultaneidad.mejor_cargo
        if mejor.hasta < mejor.desde or mejor.hasta > s.fecha_cese or mejor.remuneracion <= 0:
            raise ErrorDeSolicitud(
                "El mejor cargo de la simultaneidad tiene que terminar después de empezar y no "
                "después del cese, con remuneración mayor que cero.",
                "regimen_especial.simultaneidad.mejor_cargo.hasta"
                if mejor.hasta < mejor.desde or mejor.hasta > s.fecha_cese
                else "regimen_especial.simultaneidad.mejor_cargo.remuneracion",
            )
        for i, (_, hasta) in enumerate(datos.simultaneidad.periodos):
            if hasta > s.fecha_cese:
                raise ErrorDeSolicitud(
                    "Un período simultáneo termina después del cese.",
                    f"regimen_especial.simultaneidad.periodos.{i}.hasta",
                )
    if datos.titulo is not None:
        with dentro_de("regimen_especial"):
            validar_titulo(datos.titulo, s.regimen, DEFINICIONES[s.regimen])
    return datos


def validar_titulo(titulo: TituloEjecucion, regimen: str, definicion: Definicion) -> None:
    """Los campos de sus rechazos son de los datos del régimen."""
    if titulo.fecha_firmeza < titulo.fecha_sentencia:
        raise ErrorDeSolicitud(
            "La sentencia no puede quedar firme antes de dictarse.",
            "titulo_ejecucion.fecha_firmeza",
        )
    if not titulo.alcance or len(set(titulo.alcance)) != len(titulo.alcance):
        raise ErrorDeSolicitud(
            "El alcance del título de ejecución no puede estar vacío ni repetido.",
            "titulo_ejecucion.alcance",
        )
    if "sin_deduccion" in titulo.alcance and definicion.norma_deduccion is None:
        raise ErrorDeSolicitud(
            f"El régimen {nombres.regimen(regimen)} no tiene la deducción del art. 9 ap. 2: el "
            "título no tiene qué excluir.",
            "titulo_ejecucion.alcance",
        )


# --- Requisitos -------------------------------------------------------------------------------


def _anios_regimen(
    nombre: str, datos: DatosRegimenEspecial, continuos: int, discontinuos: int
) -> Requisito:
    """Años en el régimen: `continuos` seguidos o `discontinuos` en total."""
    anios, seguidos = datos.anios_servicios_regimen, datos.anios_continuos_regimen
    exigencia = f"se exigen {continuos} continuos o {discontinuos} discontinuos"
    if anios is None:
        return Requisito(nombre, False, f"Faltan los años de servicios en el régimen; {exigencia}.")
    acreditados = f"{anios} años" + (f", {seguidos} continuos" if seguidos is not None else "")
    if anios >= discontinuos:
        return Requisito(nombre, True, f"{acreditados}; {exigencia}.")
    if seguidos is None:
        return Requisito(
            nombre, False, f"{acreditados} y falta cuántos son continuos; {exigencia}."
        )
    return Requisito(nombre, seguidos >= continuos, f"{acreditados}; {exigencia}.")


def _dato_si_no(nombre: str, valor: bool | None, pregunta: str, si: str, no: str) -> Requisito:
    if valor is None:
        return Requisito(nombre, False, f"Falta indicar si {pregunta}; {no}")
    return Requisito(nombre, valor, si if valor else f"No; {no}")


def edad_magistrado(sexo: str, cese: date) -> tuple[int, str]:
    """Edad exigida y su aclaración (Ley 24.018 art. 9, escala de la Ley 27.546 art. 15)."""
    if sexo == "mujer":
        return 60, "mujer"
    if cese.year in ESCALA_EDAD_MAGISTRADOS:
        return ESCALA_EDAD_MAGISTRADOS[
            cese.year
        ], f"varón, escala de la Ley 27.546 para {cese.year}"
    return 65, "varón"


def requisitos_regimen_especial(s: SolicitudHaberInicial, computo: Computo) -> RequisitosPropios:
    """Requisitos propios del régimen (esquema Regimen), con sus avisos y sus pasos."""
    if s.regimen == "docente":
        return requisitos_docente(s)
    requisitos, avisos = _requisitos(s, computo)
    return RequisitosPropios(tuple(requisitos), advertencias=tuple(avisos))


def _requisitos(s: SolicitudHaberInicial, computo: Computo) -> tuple[list[Requisito], list[str]]:
    """Requisitos de los demás regímenes y avisos de los que se suponen."""
    datos = s.regimen_especial
    edad = edad_cumplida(s.afiliado.fecha_nacimiento, s.fecha_cese)
    mujer = s.afiliado.sexo == "mujer"
    genero = "mujer" if mujer else "varón"
    con_aportes = computo.anios_con_aportes
    servicios = Requisito(
        "Servicios con aportes",
        con_aportes >= ANIOS_CON_APORTES,
        f"{con_aportes} años; se exigen {ANIOS_CON_APORTES}.",
    )

    if s.regimen == "docente_universitario":
        exigida = 60 if mujer else 65
        anios, frente = datos.anios_servicios_regimen, datos.anios_frente_a_alumnos
        ultimo = bool(datos.ultimo_cese_en_regimen)
        servicios_docentes = [
            Requisito(
                "Servicios docentes universitarios",
                anios >= ANIOS_UNIVERSITARIO,
                f"{anios} años; se exigen {ANIOS_UNIVERSITARIO}.",
            ),
            Requisito(
                "Servicios frente a alumnos",
                frente >= ANIOS_FRENTE_A_ALUMNOS,
                f"{frente} años; se exigen {ANIOS_FRENTE_A_ALUMNOS}.",
            ),
        ]
        if datos.simultaneidad is not None:
            # Res. SSS 33/2009 anexo art. 1 inc. b, párrafo segundo: el adicional va con la
            # jubilación ordinaria del régimen general (cuyos requisitos suma `haber_inicial`),
            # con hasta 20 horas y los servicios de la Ley 26.508 art. 1 inc. a ap. 1.
            return [*servicios_docentes, *_requisitos_simultaneidad(datos)], []
        return [
            Requisito(
                "Edad", edad >= exigida, f"{edad} años al cese; se exigen {exigida} ({genero})."
            ),
            *servicios_docentes,
            Requisito(
                "Último cese en la universidad",
                ultimo,
                "El último cese fue en la universidad."
                if ultimo
                else "El último cese no fue en la universidad; la Ley 26.508 lo exige.",
            ),
        ], []

    if s.regimen == "investigador":
        exigida = 60 if mujer else 65
        return [
            Requisito(
                "Edad", edad >= exigida, f"{edad} años al cese; se exigen {exigida} ({genero})."
            ),
            servicios,
            _anios_regimen("Servicios en investigación", datos, 15, 20),
            _dato_si_no(
                "Últimos 5 años en el país",
                datos.ultimos_cinco_anios_en_el_pais,
                "los últimos 5 años fueron en el país",
                "Los 5 años previos al cese fueron en el país.",
                "la Ley 22.929 art. 3 exige que los 5 años previos al cese sean en el país.",
            ),
            _dato_si_no(
                "Cese en la investigación",
                datos.ultimo_cese_en_regimen,
                "cesó en la actividad de investigación",
                "Cesó en la actividad de investigación.",
                "la Res. SSS 41/2005 art. 2 exige el cese en esa actividad.",
            ),
        ], []

    if s.regimen == "magistrado":
        exigida, aclaracion = edad_magistrado(s.afiliado.sexo, s.fecha_cese)
        en_el_cargo = _anios_regimen("Servicios en cargos del régimen", datos, 10, 15)
        ultimo = _dato_si_no(
            "Último cese en los cargos del régimen",
            datos.ultimo_cese_en_regimen,
            "el último cese fue en un cargo del régimen",
            "El último cese fue en un cargo del Anexo I.",
            "la Ley 24.018 art. 9 y la Res. SSS 10/2020 (anexo I pt. 2) lo exigen.",
        )
        prorrata = prorrata_tempore.prorrata(s, computo, en_el_cargo, exigida)
        if prorrata is not None:
            return prorrata_tempore.requisitos(s, prorrata, servicios, en_el_cargo, ultimo), [
                prorrata_tempore.AVISO
            ]
        return [
            Requisito(
                "Edad", edad >= exigida, f"{edad} años al cese; se exigen {exigida} ({aclaracion})."
            ),
            servicios,
            en_el_cargo,
            ultimo,
        ], []

    requisitos = [
        Requisito(
            "Edad", edad >= 65, f"{edad} años al cese; se exigen 65 (sin distinción de sexo)."
        ),
        servicios,
        _anios_regimen("Servicios en el Servicio Exterior", datos, 15, 20),
    ]
    if not datos.cargos:
        criterios.aplicar(criterios.SERVICIO_EXTERIOR_DESIGNACION)
        return requisitos, [AVISO_DESIGNACION]
    primero = min(c.desde for c in datos.cargos)
    requisitos.append(
        Requisito(
            "Designación anterior a la Ley 27.546",
            primero < VIGENCIA_LEY_27546,
            f"Primer cargo desde el {formato.fecha(primero)}; los designados desde el 07/04/2020 "
            "van al régimen general (Ley 27.546 art. 13).",
        )
    )
    return requisitos, []


def _meses_continuos(cargo: CargoEspecial) -> int:
    tramo = duracion(cargo.desde, cargo.hasta)
    return tramo.anios * 12 + tramo.meses


def _requisitos_simultaneidad(datos: DatosRegimenEspecial) -> list[Requisito]:
    simultaneidad = datos.simultaneidad
    horas = simultaneidad.horas_semanales
    meses = _meses_continuos(simultaneidad.mejor_cargo)
    return [
        Requisito(
            "Dedicación simultánea de hasta 20 horas",
            horas <= HORAS_SIMULTANEIDAD,
            f"{horas} horas semanales; se admiten hasta {HORAS_SIMULTANEIDAD}.",
        ),
        Requisito(
            "Mejor cargo con 60 meses continuos",
            meses >= MESES_MEJOR_CARGO,
            f"{meses} meses continuos; se exigen {MESES_MEJOR_CARGO}.",
        ),
    ]


# --- Base -------------------------------------------------------------------------------------


def base_docente(
    cargos: tuple[CargoEspecial, ...],
    cese: date,
    norma: str,
    fuente_url: str = URL_RES_33_2005,
) -> Base:
    """Res. SSS 33/2005 art. 7: suma de los cargos y horas asignados al cese."""
    al_cese = _al_cese(cargos, cese)
    valor = sum((c.remuneracion for c in al_cese), Decimal(0))
    pasos = [
        _paso_cargo(c, f"Asignado al cese desde el {formato.fecha(c.desde)}", norma)
        for c in al_cese
    ]
    pasos.append(
        Paso(
            REMUNERACION_CARGO,
            str(formato.redondear(valor)),
            "pesos",
            _suma([c.remuneracion for c in al_cese]),
            norma,
            fuente_url=fuente_url,
        )
    )
    return Base(valor, tuple(pasos), None)


def aviso_12_meses(cargos: tuple[CargoEspecial, ...], cese: date) -> str | None:
    """La base que tomaría ANSES si un cargo al cese no llega a 12 meses continuos (T-185).

    La circular PREV-11-51 (acápite d) toma entonces «el cargo inmediato anterior desempeñado por
    dicho tiempo», por el decreto reglamentario de la Ley 22.955. La Ley 24.016 art. 4 y la Res. SSS
    33/2005 art. 7 toman los cargos al cese sin ese mínimo: el haber sigue la ley y esto se avisa.
    """
    corridas = _corridas(cargos)
    al_cese = sorted((c for c in corridas if c.fin == _mes(cese)), key=lambda c: c.inicio)
    cortos = [c for c in al_cese if c.meses < MESES_CARGO_DOCENTE]
    if not cortos:
        return None
    criterios.aplicar(criterios.DOCENTE_12_MESES_EN_EL_CARGO)
    anteriores = sorted(
        (c for c in corridas if c not in al_cese and c.meses >= MESES_CARGO_DOCENTE),
        key=lambda c: c.fin,
        reverse=True,
    )
    reemplazos = []
    for corto in cortos:
        previo = next((c for c in anteriores if c.inicio < corto.inicio), None)
        if previo is not None:
            anteriores.remove(previo)
            reemplazos.append(previo)
    tienen = " y ".join(
        f"{c.cargo} ({c.meses} {'mes' if c.meses == 1 else 'meses'})" for c in cortos
    )
    texto = (
        f"No llega a 12 meses continuos al cese: {tienen}. La circular PREV-11-51 de ANSES toma en "
        "ese caso el cargo inmediato anterior que los tenga"
    )
    if len(reemplazos) < len(cortos):
        texto += ", y no hay uno cargado para cada cargo corto: cargalo para ver qué base tomaría. "
    else:
        base = sum((c.remuneracion for c in al_cese), Decimal(0))
        suya = sum((c.remuneracion for c in [*al_cese, *reemplazos] if c not in cortos), Decimal(0))
        p = DEFINICIONES["docente"].porcentaje / 100
        texto += (
            f" ({', '.join(c.cargo for c in reemplazos)}): la base sería {formato.pesos(suya)} y "
            f"el 82 %, {formato.pesos(formato.redondear(suya * p))}, en lugar de "
            f"{formato.pesos(base)} y {formato.pesos(formato.redondear(base * p))}. "
        )
    return texto + (
        "Iusia toma el cargo al cese, porque la Ley 24.016 art. 4 y la Res. SSS 33/2005 art. 7 no "
        "piden ese mínimo."
    )


def _base_universitario(cargos: tuple[CargoEspecial, ...], cese: date, norma: str) -> Base:
    """Res. SSS 33/2009 anexo art. 1 inc. b: los cargos al cese con 60 meses o, si ninguno los
    tiene, el promedio de los últimos 60 meses (Circular GP 11/11 de ANSES)."""
    al_cese = _al_cese(cargos, cese)
    meses = {
        nombre: sum(len(_meses(c)) for c in cargos if c.cargo == nombre)
        for nombre in {c.cargo for c in al_cese}
    }
    con_60 = [c for c in al_cese if meses[c.cargo] >= MESES_CARGO_UNIVERSITARIO]
    if con_60:
        sin_60 = [c for c in al_cese if c not in con_60]
        valor = sum((c.remuneracion for c in con_60), Decimal(0))
        pasos = [
            _paso_cargo(c, f"{meses[c.cargo]} meses en el cargo, al cese (60 como mínimo)", norma)
            for c in con_60
        ]
        pasos.extend(
            _paso_cargo(
                c,
                f"{meses[c.cargo]} meses en el cargo, al cese: no llega a 60 y no entra en la base "
                "(Circular GP 11/11)",
                norma,
            )
            for c in sin_60
        )
        pasos.append(
            Paso(
                REMUNERACION_CARGO,
                str(formato.redondear(valor)),
                "pesos",
                _suma([c.remuneracion for c in con_60]),
                f"{norma} · Circular GP 11/11" if sin_60 else norma,
                fuente_url=URL_RES_33_2009,
            )
        )
        if sin_60:
            criterios.aplicar(criterios.CARGOS_CON_60_MESES)
        return Base(valor, tuple(pasos), None, (AVISO_CARGOS_SIN_60,) if sin_60 else ())

    ventana = set(range(_mes(cese) - MESES_CARGO_UNIVERSITARIO + 1, _mes(cese) + 1))
    terminos, pasos, con_cargo = [], [], set()
    for c in sorted(cargos, key=lambda c: (c.desde, c.cargo)):
        en_ventana = ventana.intersection(_meses(c))
        if en_ventana:
            con_cargo |= en_ventana
            terminos.append((len(en_ventana), c.remuneracion))
            pasos.append(_paso_cargo(c, f"{len(en_ventana)} meses de los últimos 60", norma))
    total = sum((n * r for n, r in terminos), Decimal(0))
    valor = formato.redondear(total / len(con_cargo))
    suma = " + ".join(f"{n} × {formato.pesos(r)}" for n, r in terminos)
    pasos.append(
        Paso(
            "Promedio de los cargos de los últimos 60 meses",
            str(valor),
            "pesos",
            f"({suma}) / {len(con_cargo)} meses con cargo: ningún cargo al cese llega a 60 meses",
            norma,
            fuente_url=URL_RES_33_2009,
        )
    )
    return Base(valor, tuple(pasos), None)


def base_investigador(
    cargos: tuple[CargoEspecial, ...], cese: date, norma: str, exige_24_meses: bool = True
) -> Base:
    """Ley 22.929 art. 5: cargo al cese con 24 meses consecutivos, o el anterior que los tenga.

    En la invalidez y la pensión (`exige_24_meses=False`), sin ninguno con 24 meses va el último: el
    art. 8 no exige antigüedad (criterio)."""
    if len({c.cargo for c in _al_cese(cargos, cese)}) != 1:
        raise ErrorDeSolicitud(
            "El investigador tiene un solo cargo al cese (Ley 22.929 art. 5).",
            "regimen_especial.cargos",
        )
    corridas = _corridas(cargos)
    actual = next(c for c in corridas if c.fin == _mes(cese))
    if actual.meses >= MESES_CARGO_INVESTIGADOR:
        elegida, detalle = (
            actual,
            f"{actual.meses} meses consecutivos hasta el cese (24 como mínimo)",
        )
    else:
        previas = [
            c
            for c in corridas
            if c is not actual and c.inicio < actual.inicio and c.meses >= MESES_CARGO_INVESTIGADOR
        ]
        if previas:
            elegida = max(previas, key=lambda c: c.fin)
            detalle = (
                f"El cargo al cese suma {actual.meses} meses consecutivos: se toma el anterior, "
                f"con {elegida.meses} entre {_periodo(elegida.inicio)} y {_periodo(elegida.fin)}"
            )
        elif exige_24_meses:
            raise ErrorDeSolicitud(
                "Ningún cargo acredita 24 meses consecutivos (Ley 22.929 art. 5).",
                "regimen_especial.cargos",
            )
        else:
            criterios.aplicar(criterios.INVESTIGADOR_SIN_24_MESES)
            elegida = actual
            detalle = (
                f"{actual.meses} meses consecutivos hasta el cese: ningún cargo llega a 24 y se "
                "toma el último"
            )
    paso = Paso(
        f"Cargo: {elegida.cargo}",
        str(formato.redondear(elegida.remuneracion)),
        "pesos",
        detalle,
        norma,
        fuente="Dato de entrada",
    )
    base = Paso(
        REMUNERACION_CARGO,
        str(formato.redondear(elegida.remuneracion)),
        "pesos",
        f"{elegida.cargo}, al valor vigente al cese",
        norma,
        fuente_url=URL_LEY_22929,
    )
    return Base(elegida.remuneracion, (paso, base), None)


def base_120(
    cargos: tuple[CargoEspecial, ...],
    cese: date,
    regimen: str,
    norma: str,
    en_contingencia: bool = False,
) -> Base:
    """Promedio de los últimos 120 meses con cargo, cada uno al salario del cargo vigente al cese.

    Ley 27.546 art. 17 inc. b y Res. SSS 10/2020 anexo I pt. 3.b (anexo II pt. 1.b en el servicio
    exterior): los meses son continuos o discontinuos, desde el cese hacia atrás.

    Con menos de 120 se promedian los que hay. En la invalidez y la pensión (`en_contingencia`) lo
    dice la ley (Ley 24.018 art. 30, Ley 22.731 art. 5); en la ordinaria es un criterio.
    """
    por_mes: dict[int, Decimal] = defaultdict(Decimal)
    for c in cargos:
        for mes in _meses(c):
            por_mes[mes] += c.remuneracion
    elegidos = set(sorted(por_mes, reverse=True)[:MESES_PROMEDIO])
    terminos, pasos = [], []
    for c in sorted(cargos, key=lambda c: (c.desde, c.cargo)):
        meses = sorted(elegidos.intersection(_meses(c)))
        if meses:
            terminos.append((len(meses), c.remuneracion))
            pasos.append(
                _paso_cargo(
                    c,
                    f"{len(meses)} meses entre {_periodo(meses[0])} y {_periodo(meses[-1])}, al "
                    "salario del cargo vigente al cese",
                    norma,
                )
            )
    total = sum((por_mes[m] for m in elegidos), Decimal(0))
    incompleto = len(elegidos) < MESES_PROMEDIO
    valor = formato.redondear(total / len(elegidos))
    suma = " + ".join(f"{n} × {formato.pesos(r)}" for n, r in terminos)
    anexo = "anexo I pt. 3.b" if regimen == "magistrado" else "anexo II pt. 1.b"
    pasos.append(
        Paso(
            PROMEDIO_120,
            str(valor),
            "pesos",
            f"({suma}) / {len(elegidos)}"
            + (
                " meses: con menos de 120 se promedian los que hay"
                if incompleto and en_contingencia
                else ""
            ),
            f"{norma} · Ley 27.546 art. 17 inc. b"
            if en_contingencia
            else f"Ley 27.546 art. 17 inc. b · Res. SSS 10/2020 {anexo}",
            fuente_url=URL_RES_10_2020,
        )
    )
    avisos = (aviso_menos_de_120(len(elegidos)),) if incompleto and not en_contingencia else ()
    if avisos:
        criterios.aplicar(criterios.ESPECIAL_MENOS_DE_120_MESES)
    remuneracion_cese = sum((c.remuneracion for c in _al_cese(cargos, cese)), Decimal(0))
    return Base(valor, tuple(pasos), remuneracion_cese, avisos)


def _base(s: SolicitudHaberInicial, datos: DatosRegimenEspecial, definicion: Definicion) -> Base:
    if datos.base is not None:
        paso = Paso(
            paso=definicion.paso_base,
            valor=str(formato.redondear(datos.base)),
            unidad="pesos",
            formula=definicion.formula_base,
            norma=definicion.norma,
            fuente="Dato de entrada",
        )
        return Base(
            formato.redondear(datos.base),
            (paso,),
            datos.remuneracion_cargo_cese,
            (definicion.aviso_base,),
        )
    if s.regimen == "docente":
        base = base_docente(datos.cargos, s.fecha_cese, definicion.norma)
        if (aviso := aviso_12_meses(datos.cargos, s.fecha_cese)) is not None:
            base = replace(base, advertencias=(*base.advertencias, aviso))
    elif s.regimen == "docente_universitario":
        base = _base_universitario(datos.cargos, s.fecha_cese, definicion.norma)
    elif s.regimen == "investigador":
        base = base_investigador(datos.cargos, s.fecha_cese, definicion.norma)
    else:
        base = base_120(datos.cargos, s.fecha_cese, s.regimen, definicion.norma)
    return Base(
        formato.redondear(base.valor),
        base.pasos,
        base.remuneracion_cese,
        (AVISO_CARGOS, *base.advertencias),
    )


# --- Deducción --------------------------------------------------------------------------------


def escala_del_alta(periodo_alta: str) -> EscalaDeduccion:
    return "res_sss_6_2009" if periodo_alta >= INICIO_RES_6_2009 else "ley_25239"


def deduccion_art9(
    haber_total: Decimal, periodo_alta: str, haber_maximo: Decimal
) -> tuple[Decimal, EscalaDeduccion, str]:
    """Deducción del art. 9 ap. 2 de la Ley 24.463 sobre el haber total, con su fórmula."""
    escala = escala_del_alta(periodo_alta)
    total = formato.pesos(haber_total)
    if escala == "res_sss_6_2009":
        excedente = max(Decimal(0), haber_total - haber_maximo)
        valor = formato.redondear(PORCENTAJE_RES_6_2009 / 100 * excedente)
        formula = f"15 % × máx(0; {total} − {formato.pesos(haber_maximo)})"
        return valor, escala, formula
    for desde, fijo, porcentaje in ESCALA_LEY_25239:
        if haber_total > desde:
            valor = formato.redondear(fijo + porcentaje / 100 * (haber_total - desde))
            variable = f"{porcentaje} % × ({total} − {formato.pesos(desde)})"
            formula = f"{formato.pesos(fijo)} + {variable}" if fijo else variable
            return valor, escala, formula
    return Decimal("0.00"), escala, f"{total} no supera {formato.pesos(Decimal(3100))}"


def insumos_de_la_deduccion(
    escala: EscalaDeduccion, montos: MontosMensuales | MontosHistoricos
) -> tuple[Insumo, ...]:
    """El haber máximo del alta. La escala de la Ley 25.239 no usa ningún valor de las tablas."""
    return del_mes(montos, "haber_maximo") if escala == "res_sss_6_2009" else ()


@dataclass(frozen=True)
class Deduccion:
    """La deducción del art. 9 ap. 2 de un haber con suplemento, con su paso y su aviso."""

    valor: Decimal
    escala: EscalaDeduccion
    pasos: tuple[Paso, ...] = ()
    advertencias: tuple[str, ...] = ()


def deducir(
    total: Decimal,
    suplemento: Decimal,
    periodo_alta: str,
    montos: MontosMensuales | MontosHistoricos,
    definicion: Definicion,
    alcance: tuple[AlcanceTitulo, ...],
) -> Deduccion | None:
    """Deducción sobre `total`; None si el régimen no la tiene. Sin suplemento es cero y no suma
    ningún paso."""
    if definicion.norma_deduccion is None:
        return None
    escala = escala_del_alta(periodo_alta)
    if suplemento <= 0:
        return Deduccion(Decimal("0.00"), escala)
    avisos: tuple[str, ...] = ()
    usados: tuple[Insumo, ...] = ()
    if "sin_deduccion" in alcance:
        valor, formula = Decimal("0.00"), "Excluida por el título de ejecución"
    else:
        valor, escala, formula = deduccion_art9(total, periodo_alta, montos.haber_maximo)
        usados = insumos_de_la_deduccion(escala, montos)
        if escala == "ley_25239":
            avisos = (AVISO_ESCALA_LEY_25239,)
    norma_escala = "Res. SSS 6/2009 art. 9" if escala == "res_sss_6_2009" else "Ley 25.239 art. 25"
    paso = Paso(
        "Deducción del art. 9 ap. 2 de la Ley 24.463",
        str(valor),
        "pesos",
        formula,
        f"Ley 24.463 art. 9 ap. 2 · {norma_escala} · {definicion.norma_deduccion}",
        FUENTE_BO,
        URL_RES_6_2009 if escala == "res_sss_6_2009" else URL_LEY_25239,
        usados,
    )
    return Deduccion(valor, escala, (paso,), avisos)


# --- Cálculo ----------------------------------------------------------------------------------


def paso_titulo(titulo: TituloEjecucion) -> Paso:
    efectos = "; ".join(TEXTO_ALCANCE[a] for a in titulo.alcance)
    return Paso(
        paso="Título de ejecución",
        valor=", ".join(titulo.alcance),
        unidad="texto",
        formula=(
            f"Sentencia del {formato.fecha(titulo.fecha_sentencia)}, firme desde el "
            f"{formato.fecha(titulo.fecha_firmeza)}: {efectos}"
        ),
        norma=f"{titulo.tribunal} · {titulo.autos}",
        fuente=titulo.fuente,
    )


def haber_general_otorgado(
    haber_general: Decimal, montos: MontosMensuales | MontosHistoricos, sin_maximo: bool
) -> tuple[Decimal, TopeAplicado, str]:
    minimo, maximo = montos.haber_minimo, montos.haber_maximo
    piso = f"máx({formato.pesos(minimo)}; {formato.pesos(haber_general)})"
    if haber_general < minimo:
        return minimo, "minimo", piso if sin_maximo else f"mín({formato.pesos(maximo)}; {piso})"
    if sin_maximo:
        return haber_general, "ninguno", f"{piso}, sin haber máximo por el título de ejecución"
    if haber_general > maximo:
        return maximo, "maximo", f"mín({formato.pesos(maximo)}; {piso})"
    return haber_general, "ninguno", f"mín({formato.pesos(maximo)}; {piso})"


def paso_otorgado(
    otorgado: Decimal,
    formula: str,
    montos: MontosMensuales | MontosHistoricos,
    paso: str = "Haber del régimen general otorgado",
    sin_maximo: bool = False,
) -> Paso:
    return Paso(
        paso,
        str(otorgado),
        "pesos",
        formula,
        f"{NORMA_TOPES} · {cita_haberes(montos)}",
        FUENTE_BO,
        montos.fuente_url,
        del_mes(montos, "haber_minimo", *(() if sin_maximo else ("haber_maximo",))),
    )


def aplicar_regimen_especial(
    s: SolicitudHaberInicial,
    computo: Computo,
    haber_general: Decimal,
    montos: MontosMensuales | MontosHistoricos,
) -> RegimenAplicado:
    """Suplemento, deducción o límite del régimen, requisitos propios y su trazabilidad."""
    datos = _validar(s)
    definicion = DEFINICIONES[s.regimen]
    p = definicion.porcentaje
    titulo = datos.titulo
    alcance = titulo.alcance if titulo is not None else ()
    propios = requisitos_regimen_especial(s, computo)
    avisos, pasos = list(propios.advertencias), list(propios.pasos)
    if titulo is not None:
        pasos.append(paso_titulo(titulo))
        avisos.append(aviso_titulo(alcance))

    otorgado, tope_general, formula_otorgado = haber_general_otorgado(
        haber_general, montos, "sin_tope_maximo" in alcance
    )
    if otorgado != haber_general or "sin_tope_maximo" in alcance:
        sin_maximo = "sin_tope_maximo" in alcance
        pasos.append(paso_otorgado(otorgado, formula_otorgado, montos, sin_maximo=sin_maximo))
    nombre_general = (
        "Haber del régimen general"
        if otorgado == haber_general
        else "Haber del régimen general otorgado"
    )

    limite = None
    simultaneidad = None
    proporcional = None
    if datos.simultaneidad is not None:
        simultaneidad, pasos_simultaneidad, aviso_literal = _simultaneidad(datos, definicion)
        pasos.extend(pasos_simultaneidad)
        avisos.append(AVISO_SIMULTANEIDAD)
        if aviso_literal is not None:
            avisos.append(aviso_literal)
        base = simultaneidad.remuneracion_mejor_cargo
        haber_regimen = simultaneidad.adicional
        suplemento = simultaneidad.adicional
        pasos.append(
            Paso(
                "Suplemento del régimen especial",
                str(suplemento),
                "pesos",
                f"El adicional se suma entero al {nombre_general.lower()}",
                "Res. SSS 33/2009 anexo art. 1 inc. b",
                fuente_url=URL_RES_33_2009,
            )
        )
    else:
        calculada = _base(s, datos, definicion)
        pasos.extend(calculada.pasos)
        avisos.extend(calculada.advertencias)
        base = calculada.valor
        haber_regimen = formato.redondear(p / 100 * base)
        formula_regimen = f"{p} % × {formato.pesos(base)}"
        if s.regimen in CON_LIMITE:
            if calculada.remuneracion_cese is None:
                avisos.append(AVISO_SIN_LIMITE)
            else:
                cese = calculada.remuneracion_cese
                limite = formato.redondear(cese * (100 - APORTE_PERSONAL) / 100)
                pasos.append(
                    Paso(
                        "Límite del haber del régimen",
                        str(limite),
                        "pesos",
                        f"{formato.pesos(cese)} del cargo al cese − 18 % de aporte personal",
                        definicion.norma_limite,
                        fuente_url=URL_RES_10_2020 if s.regimen == "magistrado" else URL_LEY_22731,
                    )
                )
                formula_regimen = f"mín({formula_regimen}; {formato.pesos(limite)})"
                haber_regimen = min(haber_regimen, limite)
        pasos.append(
            Paso(
                "Haber del régimen especial",
                str(haber_regimen),
                "pesos",
                formula_regimen,
                definicion.norma,
                fuente_url=definicion.fuente_url,
            )
        )
        suplemento = max(Decimal("0.00"), haber_regimen - otorgado)
        pasos.append(
            Paso(
                "Suplemento del régimen especial",
                str(suplemento),
                "pesos",
                f"máx(0; {formato.pesos(haber_regimen)} − {formato.pesos(otorgado)})",
                definicion.norma_suplemento,
            )
        )
        prorrata = _prorrata(s, computo)
        if prorrata is not None:
            pleno = suplemento
            suplemento = prorrata.suplemento(pleno)
            proporcional = ResultadoProrrataTempore(
                anios_regimen=prorrata.anios_regimen,
                anios_general=prorrata.anios_general,
                porcentaje=prorrata.porcentaje,
                suplemento_pleno=pleno,
                edad_exigida=prorrata.edad_exigida,
            )
            pasos.append(
                Paso(
                    "Suplemento a prorrata tempore",
                    str(suplemento),
                    "pesos",
                    f"{formato.pesos(pleno)} × {prorrata.formula()} "
                    f"({formato.decimal_coma(prorrata.porcentaje)} %)",
                    prorrata_tempore.NORMA,
                    fuente_url=URL_RES_10_2020,
                )
            )

    total = otorgado + suplemento
    pasos.append(
        Paso(
            "Haber total",
            str(total),
            "pesos",
            f"{nombre_general} + suplemento",
            definicion.norma_suplemento,
        )
    )

    descuento = deducir(total, suplemento, s.periodo_alta, montos, definicion, alcance)
    deduccion = escala = None
    if descuento is not None:
        deduccion, escala = descuento.valor, descuento.escala
        pasos.extend(descuento.pasos)
        avisos.extend(descuento.advertencias)

    haber = total - (deduccion or Decimal(0))
    if suplemento == 0:
        formula_final, norma_final = (
            "Sin suplemento: el haber del régimen general otorgado",
            (f"{NORMA_TOPES} · {cita_haberes(montos)}"),
        )
    elif deduccion is not None:
        formula_final = f"{formato.pesos(total)} − {formato.pesos(deduccion)}"
        norma_final = f"Ley 24.463 art. 9 ap. 2 · {definicion.norma_deduccion}"
    else:
        formula_final = "Haber total, sin haber máximo ni deducción: el límite es el del cargo"
        norma_final = definicion.norma_limite
    pasos.append(Paso("Haber inicial", str(haber), "pesos", formula_final, norma_final))

    return RegimenAplicado(
        resultado=ResultadoRegimenEspecial(
            regimen=s.regimen,
            porcentaje=p,
            base=formato.redondear(base),
            haber_regimen=haber_regimen,
            haber_general=haber_general,
            suplemento=suplemento,
            haber_general_otorgado=otorgado,
            limite=limite,
            deduccion=deduccion,
            escala_deduccion=escala,
            metodo=(
                "simultaneidad"
                if simultaneidad is not None
                else "prorrata_tempore"
                if proporcional is not None
                else "suplemento"
            ),
            simultaneidad=simultaneidad,
            titulo_ejecucion=alcance,
            prorrata_tempore=proporcional,
        ),
        requisitos=propios.requisitos,
        pasos=tuple(pasos),
        haber_sin_topes=total if suplemento > 0 else haber_general,
        haber=haber,
        tope="ninguno" if suplemento > 0 else tope_general,
        advertencias=tuple(avisos),
    )


def _prorrata(s: SolicitudHaberInicial, computo: Computo) -> prorrata_tempore.Prorrata | None:
    """La prorrata tempore del magistrado, con los mismos años que sus requisitos."""
    if s.regimen != "magistrado":
        return None
    en_el_cargo = _anios_regimen("Servicios en cargos del régimen", s.regimen_especial, 10, 15)
    exigida, _ = edad_magistrado(s.afiliado.sexo, s.fecha_cese)
    return prorrata_tempore.prorrata(s, computo, en_el_cargo, exigida)


def _simultaneidad(
    datos: DatosRegimenEspecial, definicion: Definicion
) -> tuple[ResultadoSimultaneidad, list[Paso], str | None]:
    """Ley 26.508 art. 1 inc. b y Res. SSS 33/2009 anexo art. 1 inc. b: mín(años × 2,7333 % ×
    82 %; 82 %) del mejor cargo. Sin aviso: ya no hay otra lectura en juego (issue #88)."""
    criterios.aplicar(criterios.SIMULTANEIDAD_UNIVERSITARIA)
    simultaneidad = datos.simultaneidad
    mejor = simultaneidad.mejor_cargo
    unidos = unir_periodos(list(simultaneidad.periodos))
    anios = sumar_periodos(unidos).anios
    p = definicion.porcentaje
    # Sin ceros de más: 10 años dan 22,41306 %, no 22,413060 %.
    porcentaje = min(SIMULTANEIDAD_POR_ANIO * p / 100 * anios, p).normalize()
    adicional = formato.redondear(porcentaje / 100 * mejor.remuneracion)
    aviso = None
    norma = "Ley 26.508 art. 1 inc. b · Res. SSS 33/2009 anexo art. 1 inc. b"
    pasos = [
        _paso_cargo(
            mejor,
            f"Mejor cargo de la carrera, {_meses_continuos(mejor)} meses continuos desde el "
            f"{formato.fecha(mejor.desde)}",
            norma,
        ),
        Paso(
            "Años de servicios simultáneos",
            str(anios),
            "anios",
            f"{anios} años completos en {len(unidos)} "
            f"{'período' if len(unidos) == 1 else 'períodos'} sin superposición",
            norma,
        ),
        Paso(
            "Adicional por servicios simultáneos",
            str(adicional),
            "pesos",
            f"mín({anios} × 2,7333 % × 82 %; 82 %) = {formato.decimal_coma(porcentaje)} % × "
            f"{formato.pesos(mejor.remuneracion)}",
            norma,
            fuente_url=URL_RES_33_2009,
        ),
    ]
    return (
        ResultadoSimultaneidad(
            anios=anios,
            porcentaje=porcentaje,
            remuneracion_mejor_cargo=formato.redondear(mejor.remuneracion),
            adicional=adicional,
        ),
        pasos,
        aviso,
    )
