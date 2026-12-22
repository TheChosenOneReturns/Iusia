"""Retiro por invalidez y pensión en los regímenes especiales (T-137, #386, etapa 7 de #342).

El porcentaje de la ley especial vale solo si la persona se incapacitó o murió en funciones. Las
reglas están en el contrato (esquema RegimenEspecialContingencia):

1. Haber general: 70 % o 50 % del ingreso base, acotado por el haber mínimo y el máximo del alta.
2. Haber del régimen: 82 % u 85 % de la base. Docente y docente universitario, la suma de los cargos
   al cese; investigador, el cargo con 24 meses o, si ninguno los tiene, el último; magistrado y
   servicio exterior, el promedio de las últimas 120 remuneraciones o de las que haya.
3. Suplemento: máx(0; régimen − general). En la pensión de quien estaba en actividad, las dos partes
   se multiplican antes por el porcentaje del grupo. Así lo manda la circular PREV-11-51 de ANSES
   para los docentes; en los demás regímenes es un criterio.
4. Deducción del art. 9 ap. 2 de la Ley 24.463 sobre el total, en docente, docente universitario e
   investigador.

En la pensión de un jubilado, los porcentajes van sobre el haber más el suplemento que cobraba.
"""

from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from motor import criterios, formato, nombres
from motor.insumos import cita_haberes, del_mes
from motor.regimenes_especiales import (
    AVISO_CARGOS,
    AVISO_DESIGNACION,
    CON_LIMITE,
    DEFINICIONES,
    URL_LEY_22731,
    URL_LEY_22929,
    URL_LEY_24016,
    URL_LEY_24018,
    URL_RES_33_2009,
    VIGENCIA_LEY_27546,
    Base,
    RegimenAplicado,
    aviso_titulo,
    base_120,
    base_docente,
    base_investigador,
    campo_base,
    deducir,
    haber_general_otorgado,
    paso_otorgado,
    paso_titulo,
    validar_cargos,
    validar_titulo,
)
from motor.tipos import (
    DatosContingencia,
    ErrorDeSolicitud,
    Paso,
    Requisito,
    ResultadoRegimenEspecial,
    ResultadoRegimenEspecialPension,
    TopeAplicado,
    dentro_de,
)
from motor.topes import FUENTE_BO, NORMA_TOPES
from tablas import MontosMensuales
from tablas.montos_historicos import MontosHistoricos

CIEN = Decimal(100)
CERO = Decimal("0.00")


@dataclass(frozen=True)
class _Normas:
    """Citas del régimen fuera de la jubilación ordinaria."""

    nombre: str
    en_funciones: str
    invalidez: str
    pension: str
    """Del haber que el causante en actividad tenía derecho a percibir."""
    derivada: str
    """De la pensión de un jubilado."""
    suplemento: str
    fuente_url: str
    regularidad: str | None = None
    """Norma que da por regular a quien estaba en funciones; None si el régimen no lo exige."""
    cualquier_edad: str | None = None
    """Norma que admite la invalidez a cualquier edad; None si rige la regla general."""
    duracion: str = ""
    """Si el retiro es transitorio o definitivo."""


NORMAS: dict[str, _Normas] = {
    "docente": _Normas(
        nombre="docente",
        en_funciones="Ley 24.016 art. 6",
        invalidez="Ley 24.016 arts. 4 y 6",
        pension="Ley 24.016 arts. 2 y 4",
        derivada="Ley 24.016 art. 2 · circular PREV-11-51 de ANSES",
        suplemento="Decreto 137/05 art. 2 · circular PREV-11-51 de ANSES",
        fuente_url=URL_LEY_24016,
        regularidad="Res. SSS 33/2005 art. 6",
        duracion="El retiro de un docente es transitorio, como el del régimen general.",
    ),
    "docente_universitario": _Normas(
        nombre="docente universitario",
        en_funciones="Res. SSS 33/2009 anexo art. 1 inc. f",
        invalidez="Ley 26.508 art. 1 · Res. SSS 33/2009 anexo art. 1 inc. f",
        pension="Ley 26.508 art. 1 · Res. SSS 33/2009 anexo art. 1 incs. f y g",
        derivada="Ley 26.508 art. 1 · Res. SSS 33/2009 anexo art. 1 inc. g",
        suplemento="Ley 26.508 art. 1",
        fuente_url=URL_RES_33_2009,
        cualquier_edad="Res. SSS 33/2009 anexo art. 1 inc. f",
        duracion="Ninguna norma leída dice si este retiro es transitorio o definitivo.",
    ),
    "investigador": _Normas(
        nombre="investigador",
        en_funciones="Ley 22.929 art. 8",
        invalidez="Ley 22.929 arts. 5 y 8",
        pension="Ley 22.929 arts. 2, 5 y 8",
        derivada="Ley 22.929 art. 2",
        suplemento="Decreto 160/05 art. 2",
        fuente_url=URL_LEY_22929,
        regularidad="Res. SSS 41/2005 art. 4",
        cualquier_edad="Ley 22.929 art. 8",
        duracion="Ninguna norma leída dice si este retiro es transitorio o definitivo.",
    ),
    "magistrado": _Normas(
        nombre="de magistrados y funcionarios judiciales",
        en_funciones="Ley 24.018 art. 30",
        invalidez="Ley 24.018 art. 30 · Res. SSS 10/2020 anexo I pt. 6.c",
        pension="Ley 24.018 arts. 30 y 32 · Res. SSS 10/2020 anexo I pts. 6.c y 8.b",
        derivada="Ley 24.018 art. 32 · Res. SSS 10/2020 anexo I pt. 8.b",
        suplemento="Ley 24.018 art. 30",
        fuente_url=URL_LEY_24018,
        cualquier_edad="Ley 24.018 art. 30",
        duracion=(
            "La jubilación por invalidez de este régimen es definitiva desde el comienzo (Res. SSS "
            "10/2020 anexo I pt. 6.a)."
        ),
    ),
    "servicio_exterior": _Normas(
        nombre="del Servicio Exterior",
        en_funciones="Ley 22.731 art. 5",
        invalidez="Ley 22.731 art. 5 · Res. SSS 10/2020 anexo II pt. 2.c",
        pension="Ley 22.731 arts. 5 y 5 bis · Res. SSS 10/2020 anexo II pts. 2.c y 3.b",
        derivada="Ley 22.731 art. 5 bis · Res. SSS 10/2020 anexo II pt. 3.b",
        suplemento="Ley 22.731 art. 5",
        fuente_url=URL_LEY_22731,
        duracion=(
            "La jubilación por invalidez de este régimen es definitiva desde el comienzo (Res. SSS "
            "10/2020 anexo II pt. 2.a)."
        ),
    ),
}
EDAD_SERVICIO_EXTERIOR = 65
"""Ley 22.731 art. 3: la edad de la ordinaria, sin distinción de sexo."""

AVISO_CIRCULAR = (
    "La cuenta sale de la circular PREV-11-51 de ANSES, leída en una copia del sindicato docente "
    "UNTER, no en un sitio oficial. La circular también pide 12 meses en el cargo: no se verifica."
)
AVISO_HABER_DEL_CAUSANTE = (
    "El haber y el suplemento del causante fueron informados por el usuario. Tienen que ir sin la "
    "deducción del art. 9 ap. 2 de la Ley 24.463: se calcula de nuevo sobre la pensión del grupo."
)


def aviso_en_funciones(regimen: str, momento: str) -> str:
    return (
        f"Que la persona estaba en funciones al {momento} lo declaró el usuario; la API no lo "
        f"verifica. Sin eso no corresponde el régimen {NORMAS[regimen].nombre}."
    )


def aviso_sin_funciones(regimen: str) -> str:
    normas = NORMAS[regimen]
    return (
        f"La persona no estaba en funciones: el régimen {normas.nombre} no corresponde "
        f"({normas.en_funciones}) y el cálculo es el general."
    )


def aviso_condicion(regimen: str, condicion: str) -> str:
    """Cómo pesa la condición de aportante en un régimen especial."""
    regularidad = NORMAS[regimen].regularidad
    if regularidad is None:
        return (
            f"El régimen {NORMAS[regimen].nombre} no exige la regularidad de los aportes: la "
            "condición de aportante que declaró el usuario solo cambia cuánto es haber general y "
            "cuánto suplemento."
        )
    declarada = "" if condicion == "regular" else ", aunque la solicitud dice irregular con derecho"
    return f"En funciones cuenta como aportante regular ({regularidad}){declarada}: va el 70 %."


def condicion_en_funciones(regimen: str, condicion: str) -> str:
    """Docente e investigador en funciones son aportantes regulares; en los demás, la declarada."""
    return "regular" if NORMAS[regimen].regularidad is not None else condicion


# --- Validación -------------------------------------------------------------------------------

SIN_REGIMEN_ESPECIAL = "Los datos del régimen especial no van con el régimen general."
UNA_SOLA_BASE = (
    "La base del régimen especial llega de una sola forma: la remuneración o el promedio, o los "
    "cargos con sus períodos."
)


def _verificar_vigencia(regimen: str, periodo_alta: str, fecha: date, en_retiro: bool) -> None:
    definicion, nombre = DEFINICIONES[regimen], nombres.regimen(regimen)
    if definicion.alta_desde is not None and periodo_alta < definicion.alta_desde:
        raise ErrorDeSolicitud(
            f"El régimen {nombre} rige para altas desde {definicion.alta_desde} "
            f"({definicion.norma_vigencia}).",
            "periodo_alta",
        )
    if regimen in CON_LIMITE and fecha < VIGENCIA_LEY_27546:
        contingencia = "una invalidez" if en_retiro else "un fallecimiento"
        raise ErrorDeSolicitud(
            f"El régimen {nombre} se calcula con la Ley 27.546, vigente desde el 07/04/2020: con "
            f"{contingencia} anterior rige el régimen previo, que no se modela.",
            "fecha_invalidez" if en_retiro else "fecha_fallecimiento",
        )


def validar_en_actividad(
    regimen: str,
    datos: DatosContingencia | None,
    periodo_alta: str,
    fecha: date,
    en_retiro: bool,
) -> DatosContingencia | None:
    """Los datos del régimen si corresponde aplicarlo; None en el general o fuera de funciones."""
    if regimen == "general":
        if datos is not None:
            raise ErrorDeSolicitud(SIN_REGIMEN_ESPECIAL, "regimen_especial")
        return None
    if regimen not in DEFINICIONES:
        raise ErrorDeSolicitud(f"Régimen desconocido: {regimen}.", "regimen")
    if datos is None:
        raise ErrorDeSolicitud(
            f"Faltan los datos del régimen {nombres.regimen(regimen)}.", "regimen_especial"
        )
    if datos.en_funciones is None:
        raise ErrorDeSolicitud(
            "Falta indicar si la persona ejercía el cargo del régimen.",
            "regimen_especial.en_funciones",
        )
    if datos.suplemento is not None:
        raise ErrorDeSolicitud(
            "El suplemento que cobraba solo va con un causante jubilado.",
            "regimen_especial.suplemento",
        )
    if datos.fecha_cese is not None and not (en_retiro and datos.cargos):
        raise ErrorDeSolicitud(
            "La fecha de cese en el cargo solo va en el retiro por invalidez y con los cargos.",
            "regimen_especial.fecha_cese",
        )
    if not datos.en_funciones:
        return None

    _verificar_vigencia(regimen, periodo_alta, fecha, en_retiro)
    if datos.base is None and not datos.cargos:
        raise ErrorDeSolicitud(UNA_SOLA_BASE, f"regimen_especial.{campo_base(regimen)}")
    if datos.base is not None and datos.cargos:
        raise ErrorDeSolicitud(UNA_SOLA_BASE, None)
    if datos.base is not None and datos.base <= 0:
        raise ErrorDeSolicitud(
            "La base del régimen especial tiene que ser mayor que cero.",
            f"regimen_especial.{campo_base(regimen)}",
        )
    if datos.cargos:
        if datos.fecha_cese is not None and datos.fecha_cese < fecha:
            raise ErrorDeSolicitud(
                "La fecha de cese en el cargo es anterior a la invalidez: la persona no estaba en "
                "funciones.",
                "regimen_especial.fecha_cese",
            )
        with dentro_de("regimen_especial"):
            validar_cargos(datos.cargos, datos.fecha_cese or fecha)
        if (
            regimen == "servicio_exterior"
            and min(c.desde for c in datos.cargos) >= VIGENCIA_LEY_27546
        ):
            raise ErrorDeSolicitud(
                "Los designados en el Servicio Exterior desde el 07/04/2020 van al régimen general "
                "(Ley 27.546 art. 13).",
                "regimen",
            )
    if datos.titulo is not None:
        with dentro_de("regimen_especial"):
            validar_titulo(datos.titulo, regimen, DEFINICIONES[regimen])
    return datos


def validar_jubilado(
    regimen: str, datos: DatosContingencia | None, periodo_alta: str, fecha: date
) -> DatosContingencia | None:
    """Los datos del régimen de un causante jubilado; None en el general."""
    if regimen == "general":
        if datos is not None:
            raise ErrorDeSolicitud(SIN_REGIMEN_ESPECIAL, "regimen_especial")
        return None
    if regimen not in DEFINICIONES:
        raise ErrorDeSolicitud(f"Régimen desconocido: {regimen}.", "regimen")
    datos = datos or DatosContingencia()
    sobrantes = [
        (campo, nombre)
        for campo, nombre, valor in (
            ("en_funciones", "si estaba en funciones", datos.en_funciones is not None),
            (campo_base(regimen), "la base del régimen", datos.base is not None),
            ("cargos", "los cargos", bool(datos.cargos)),
            ("fecha_cese", "la fecha de cese en el cargo", datos.fecha_cese is not None),
        )
        if valor
    ]
    if sobrantes:
        raise ErrorDeSolicitud(
            "Con un causante jubilado no corresponde informar "
            f"{' ni '.join(nombre for _, nombre in sobrantes)}.",
            f"regimen_especial.{sobrantes[0][0]}",
        )
    _verificar_vigencia(regimen, periodo_alta, fecha, en_retiro=False)
    if datos.suplemento is None and regimen not in CON_LIMITE:
        raise ErrorDeSolicitud(
            f"Con un causante jubilado del régimen {nombres.regimen(regimen)} falta el suplemento "
            "que cobraba, aparte del haber. La jubilación otorgada sin suplemento no se modela.",
            "regimen_especial.suplemento",
        )
    if datos.suplemento is not None and datos.suplemento <= 0:
        raise ErrorDeSolicitud(
            "El suplemento del causante tiene que ser mayor que cero.",
            "regimen_especial.suplemento",
        )
    if datos.titulo is not None:
        with dentro_de("regimen_especial"):
            validar_titulo(datos.titulo, regimen, DEFINICIONES[regimen])
        if "sin_tope_maximo" in datos.titulo.alcance:
            raise ErrorDeSolicitud(
                "El título no puede excluir el haber máximo: la pensión de un jubilado del régimen "
                "especial no lo lleva.",
                "regimen_especial.titulo_ejecucion.alcance",
            )
    return datos


# --- Requisitos del retiro --------------------------------------------------------------------


def requisito_en_funciones(regimen: str) -> Requisito:
    return Requisito(
        "En funciones",
        True,
        f"Se incapacitó mientras ejercía el cargo, según el usuario "
        f"({NORMAS[regimen].en_funciones}).",
    )


def requisito_edad(regimen: str, edad: int) -> Requisito | None:
    """La edad en el retiro del régimen; None si rige la regla general."""
    normas = NORMAS[regimen]
    if normas.cualquier_edad is not None:
        salvo = (
            ", si no reúne los requisitos de la jubilación ordinaria"
            if regimen == "docente_universitario"
            else ""
        )
        return Requisito(
            "Edad",
            True,
            f"{edad} años a la invalidez; el régimen admite cualquier edad{salvo} "
            f"({normas.cualquier_edad}).",
        )
    if regimen == "servicio_exterior":
        alcanzo = "ya alcanzó" if edad >= EDAD_SERVICIO_EXTERIOR else "no alcanzó"
        return Requisito(
            "Edad",
            edad < EDAD_SERVICIO_EXTERIOR,
            f"{edad} años a la invalidez; {alcanzo} los {EDAD_SERVICIO_EXTERIOR} de la jubilación "
            "ordinaria (sin distinción de sexo).",
        )
    return None


# --- Haber del régimen ------------------------------------------------------------------------


def _base(regimen: str, datos: DatosContingencia, cese: date, norma: str) -> Base:
    definicion = DEFINICIONES[regimen]
    if datos.base is not None:
        valor = formato.redondear(datos.base)
        formula = definicion.formula_base
        if regimen == "docente_universitario":
            formula = "Suma de cargos y horas al cese, informada por el usuario"
        paso = Paso(
            definicion.paso_base, str(valor), "pesos", formula, norma, fuente="Dato de entrada"
        )
        return Base(valor, (paso,), None, (definicion.aviso_base,))
    if regimen in ("docente", "docente_universitario"):
        base = base_docente(datos.cargos, cese, norma, NORMAS[regimen].fuente_url)
    elif regimen == "investigador":
        base = base_investigador(datos.cargos, cese, norma, exige_24_meses=False)
    else:
        base = base_120(datos.cargos, cese, regimen, norma, en_contingencia=True)
    return Base(formato.redondear(base.valor), base.pasos, None, (AVISO_CARGOS, *base.advertencias))


@dataclass(frozen=True)
class _HaberDelRegimen:
    base: Decimal
    valor: Decimal
    pasos: tuple[Paso, ...]
    advertencias: tuple[str, ...]


def _haber_del_regimen(
    regimen: str, datos: DatosContingencia, cese: date, norma: str
) -> _HaberDelRegimen:
    """Porcentaje × base, con los criterios que usa cada régimen."""
    definicion = DEFINICIONES[regimen]
    base = _base(regimen, datos, cese, norma)
    avisos = list(base.advertencias)
    if regimen != "docente":
        criterios.aplicar(criterios.SUPLEMENTO_EN_INVALIDEZ_Y_PENSION)
    if regimen in CON_LIMITE:
        criterios.aplicar(criterios.LIMITE_DEL_CARGO_SOLO_EN_LA_ORDINARIA)
    if regimen == "servicio_exterior" and not datos.cargos:
        criterios.aplicar(criterios.SERVICIO_EXTERIOR_DESIGNACION)
        avisos.append(AVISO_DESIGNACION)
    valor = formato.redondear(definicion.porcentaje / CIEN * base.valor)
    paso = Paso(
        "Haber del régimen especial",
        str(valor),
        "pesos",
        f"{definicion.porcentaje} % × {formato.pesos(base.valor)}",
        norma,
        fuente_url=NORMAS[regimen].fuente_url,
    )
    return _HaberDelRegimen(base.valor, valor, (*base.pasos, paso), tuple(avisos))


def _paso_suplemento(suplemento: Decimal, regimen: Decimal, general: Decimal, norma: str) -> Paso:
    return Paso(
        "Suplemento del régimen especial",
        str(suplemento),
        "pesos",
        f"máx(0; {formato.pesos(regimen)} − {formato.pesos(general)})",
        norma,
    )


def _alcance(datos: DatosContingencia) -> tuple:
    return datos.titulo.alcance if datos.titulo is not None else ()


def _del_titulo(datos: DatosContingencia) -> tuple[list[Paso], list[str]]:
    if datos.titulo is None:
        return [], []
    return [paso_titulo(datos.titulo)], [aviso_titulo(datos.titulo.alcance)]


# --- Retiro por invalidez ---------------------------------------------------------------------


def retiro_especial(
    regimen: str,
    datos: DatosContingencia,
    periodo_alta: str,
    fecha_invalidez: date,
    haber_general: Decimal,
    montos: MontosMensuales | MontosHistoricos,
) -> RegimenAplicado:
    """Del 70 % o el 50 % del ingreso base al haber del retiro, con el suplemento del régimen."""
    definicion, normas = DEFINICIONES[regimen], NORMAS[regimen]
    alcance = _alcance(datos)
    pasos, avisos = _del_titulo(datos)

    otorgado, tope, formula = haber_general_otorgado(
        haber_general, montos, "sin_tope_maximo" in alcance
    )
    nombre_general = "Haber del retiro por invalidez"
    if otorgado != haber_general or "sin_tope_maximo" in alcance:
        nombre_general = "Haber del régimen general otorgado"
        sin_maximo = "sin_tope_maximo" in alcance
        pasos.append(paso_otorgado(otorgado, formula, montos, sin_maximo=sin_maximo))
    if tope != "ninguno":
        criterios.aplicar(criterios.TOPES_EN_RETIRO_Y_PENSION)

    propio = _haber_del_regimen(
        regimen, datos, datos.fecha_cese or fecha_invalidez, normas.invalidez
    )
    pasos.extend(propio.pasos)
    avisos.extend(propio.advertencias)
    if regimen == "docente":
        avisos.append(AVISO_CIRCULAR)
    avisos.append(normas.duracion)

    suplemento = max(CERO, propio.valor - otorgado)
    total = otorgado + suplemento
    pasos.append(_paso_suplemento(suplemento, propio.valor, otorgado, normas.suplemento))
    pasos.append(
        Paso(
            "Haber total",
            str(total),
            "pesos",
            f"{nombre_general} + suplemento",
            normas.suplemento,
        )
    )
    descuento = deducir(total, suplemento, periodo_alta, montos, definicion, alcance)
    if descuento is not None:
        pasos.extend(descuento.pasos)
        avisos.extend(descuento.advertencias)
    deduccion = descuento.valor if descuento is not None else None
    haber = total - (deduccion or CERO)
    if suplemento == 0:
        formula_final = "Sin suplemento: el haber general otorgado"
        norma_final = f"{NORMA_TOPES} · {cita_haberes(montos)}"
    elif deduccion is not None:
        formula_final = f"{formato.pesos(total)} − {formato.pesos(deduccion)}"
        norma_final = f"Ley 24.463 art. 9 ap. 2 · {definicion.norma_deduccion}"
    else:
        formula_final = "Haber total, sin haber máximo ni deducción"
        norma_final = normas.invalidez
    pasos.append(Paso("Haber inicial", str(haber), "pesos", formula_final, norma_final))

    return RegimenAplicado(
        resultado=ResultadoRegimenEspecial(
            regimen=regimen,
            porcentaje=definicion.porcentaje,
            base=propio.base,
            haber_regimen=propio.valor,
            haber_general=haber_general,
            suplemento=suplemento,
            haber_general_otorgado=otorgado,
            deduccion=deduccion,
            escala_deduccion=descuento.escala if descuento is not None else None,
            titulo_ejecucion=alcance,
        ),
        requisitos=(),
        pasos=tuple(pasos),
        haber_sin_topes=total if suplemento > 0 else haber_general,
        haber=haber,
        tope="ninguno" if suplemento > 0 else tope,
        advertencias=tuple(avisos),
    )


# --- Pensión por fallecimiento ----------------------------------------------------------------


@dataclass(frozen=True)
class PensionEspecial:
    """La pensión del grupo con el régimen del causante."""

    resultado: ResultadoRegimenEspecialPension
    total: Decimal
    """Lo que se reparte entre los beneficiarios."""
    sin_topes: Decimal
    tope: TopeAplicado
    del_grupo: str | None
    """Cómo nombra la parte de cada uno a la pensión del grupo; None si sale directo del haber."""
    pasos: tuple[Paso, ...]
    advertencias: tuple[str, ...]


def _texto_porcentaje(valor: Decimal) -> str:
    return formato.decimal_coma(valor.normalize())


def _paso_pension_del_regimen(
    pension: Decimal, porcentaje_grupo: Decimal, haber: Decimal, norma: str
) -> Paso:
    return Paso(
        "Pensión del régimen especial",
        str(pension),
        "pesos",
        f"{_texto_porcentaje(porcentaje_grupo)} % × {formato.pesos(haber)}",
        f"Ley 24.241 art. 98 · {norma}",
    )


def _paso_del_grupo(valor: Decimal, formula: str, norma: str) -> Paso:
    return Paso("Pensión del grupo", str(valor), "pesos", formula, norma)


def pension_en_actividad(
    regimen: str,
    datos: DatosContingencia,
    periodo_alta: str,
    fecha_fallecimiento: date,
    haber_general: Decimal,
    porcentaje_grupo: Decimal,
    montos: MontosMensuales | MontosHistoricos,
) -> PensionEspecial:
    """Pensión de quien murió en funciones: la general del grupo más el suplemento del régimen."""
    definicion, normas = DEFINICIONES[regimen], NORMAS[regimen]
    alcance = _alcance(datos)
    pasos, avisos = _del_titulo(datos)

    sin_topes = formato.redondear(haber_general * porcentaje_grupo / CIEN)
    general, tope, formula = haber_general_otorgado(sin_topes, montos, "sin_tope_maximo" in alcance)
    if tope != "ninguno":
        criterios.aplicar(criterios.TOPES_EN_RETIRO_Y_PENSION)
    cuenta = f"{_texto_porcentaje(porcentaje_grupo)} % × {formato.pesos(haber_general)}"
    pasos.append(
        paso_otorgado(
            general,
            f"{cuenta} = {formato.pesos(sin_topes)}; {formula}",
            montos,
            "Pensión general del grupo",
            "sin_tope_maximo" in alcance,
        )
    )

    propio = _haber_del_regimen(regimen, datos, fecha_fallecimiento, normas.pension)
    pasos.extend(propio.pasos)
    avisos.extend(propio.advertencias)
    if regimen == "docente":
        avisos.append(AVISO_CIRCULAR)
    pension = formato.redondear(propio.valor * porcentaje_grupo / CIEN)
    pasos.append(_paso_pension_del_regimen(pension, porcentaje_grupo, propio.valor, normas.pension))
    suplemento = max(CERO, pension - general)
    pasos.append(_paso_suplemento(suplemento, pension, general, normas.suplemento))
    con_suplemento = general + suplemento

    descuento = deducir(con_suplemento, suplemento, periodo_alta, montos, definicion, alcance)
    deduccion = _aplicar_deduccion(descuento, pasos, avisos)
    total = con_suplemento - (deduccion or CERO)
    if suplemento == 0:
        formula_grupo = "Sin suplemento: la pensión general del grupo"
    else:
        formula_grupo = f"{formato.pesos(general)} + {formato.pesos(suplemento)}"
        if deduccion is None:
            criterios.aplicar(criterios.PENSION_ESPECIAL_SIN_MAXIMO)
            formula_grupo += ", sin haber máximo ni deducción"
        else:
            formula_grupo += f" − {formato.pesos(deduccion)}"
    pasos.append(_paso_del_grupo(total, formula_grupo, f"Ley 24.241 art. 98 · {normas.pension}"))

    return PensionEspecial(
        resultado=ResultadoRegimenEspecialPension(
            regimen=regimen,
            porcentaje=definicion.porcentaje,
            base=propio.base,
            haber_regimen=propio.valor,
            porcentaje_grupo=porcentaje_grupo,
            pension_regimen=pension,
            pension_general=general,
            suplemento=suplemento,
            deduccion=deduccion,
            escala_deduccion=descuento.escala if descuento is not None else None,
            titulo_ejecucion=alcance,
        ),
        total=total,
        sin_topes=sin_topes,
        tope="ninguno" if suplemento > 0 else tope,
        del_grupo="con el régimen especial" if suplemento > 0 else None,
        pasos=tuple(pasos),
        advertencias=tuple(avisos),
    )


def _aplicar_deduccion(descuento, pasos: list[Paso], avisos: list[str]) -> Decimal | None:
    if descuento is None:
        return None
    if descuento.pasos:
        criterios.aplicar(criterios.DEDUCCION_EN_LA_PENSION_DEL_GRUPO)
    pasos.extend(descuento.pasos)
    avisos.extend(descuento.advertencias)
    return descuento.valor


def pension_de_jubilado(
    regimen: str,
    datos: DatosContingencia,
    periodo_alta: str,
    haber: Decimal,
    porcentaje_grupo: Decimal,
    montos: MontosMensuales | MontosHistoricos,
) -> PensionEspecial:
    """Pensión de un jubilado del régimen: los porcentajes van sobre el haber más el suplemento."""
    definicion, normas = DEFINICIONES[regimen], NORMAS[regimen]
    alcance = _alcance(datos)
    pasos, avisos = _del_titulo(datos)

    haber_regimen = haber + formato.redondear(datos.suplemento or CERO)
    pension = formato.redondear(haber_regimen * porcentaje_grupo / CIEN)
    pasos.append(
        _paso_pension_del_regimen(pension, porcentaje_grupo, haber_regimen, normas.derivada)
    )
    general = suplemento = None
    if datos.suplemento is not None:
        general = formato.redondear(haber * porcentaje_grupo / CIEN)
        suplemento = pension - general
    if regimen not in CON_LIMITE:
        avisos.append(AVISO_HABER_DEL_CAUSANTE)

    descuento = deducir(pension, suplemento or CERO, periodo_alta, montos, definicion, alcance)
    deduccion = _aplicar_deduccion(descuento, pasos, avisos)
    if deduccion is None:
        criterios.aplicar(criterios.PENSION_ESPECIAL_SIN_MAXIMO)
    neta = pension - (deduccion or CERO)
    total = max(montos.haber_minimo, neta)
    tope: TopeAplicado = "minimo" if total > neta else "ninguno"
    if tope == "minimo":
        criterios.aplicar(criterios.TOPES_EN_RETIRO_Y_PENSION)
    cuenta = formato.pesos(pension)
    if deduccion is not None:
        cuenta += f" − {formato.pesos(deduccion)}"
    pasos.append(
        Paso(
            "Pensión del grupo",
            str(total),
            "pesos",
            f"máx({formato.pesos(montos.haber_minimo)}; {cuenta}), sin haber máximo",
            f"Ley 24.241 arts. 98 y 125 · {normas.derivada} · {cita_haberes(montos)}",
            FUENTE_BO,
            montos.fuente_url,
            del_mes(montos, "haber_minimo"),
        )
    )
    return PensionEspecial(
        resultado=ResultadoRegimenEspecialPension(
            regimen=regimen,
            haber_regimen=haber_regimen,
            porcentaje_grupo=porcentaje_grupo,
            pension_regimen=pension,
            pension_general=general,
            suplemento=suplemento,
            deduccion=deduccion,
            escala_deduccion=descuento.escala if descuento is not None else None,
            titulo_ejecucion=alcance,
        ),
        total=total,
        sin_topes=neta,
        tope=tope,
        del_grupo="con la deducción del art. 9 ap. 2" if deduccion else None,
        pasos=tuple(pasos),
        advertencias=tuple(avisos),
    )
