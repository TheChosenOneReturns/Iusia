"""Regímenes especiales del 82 % u 85 % (informe técnico, "Regímenes especiales").

ANSES calcula primero el haber del régimen general y paga un suplemento hasta el porcentaje de la
ley especial: H = H_gen + S, con S = máx(0, p × base − H_gen). Los topes de haber mínimo y máximo
se aplican después sobre H, como en el pseudocódigo del informe.

Lo que el informe no resuelve (escala de deducción, algunos requisitos) queda en el issue
`criterio` #88 y se avisa en `advertencias`.
"""

from dataclasses import dataclass
from decimal import Decimal

from motor import formato
from motor.servicios import Computo, edad_cumplida
from motor.tipos import (
    DatosRegimenEspecial,
    ErrorDeSolicitud,
    Paso,
    Requisito,
    ResultadoRegimenEspecial,
    SolicitudHaberInicial,
)

AVISO_CARGO = "Régimen especial: la remuneración del cargo fue informada por el usuario."
AVISO_PROMEDIO = (
    "Régimen especial: el promedio de las últimas 120 remuneraciones fue informado por el "
    "usuario, ya actualizado al cese."
)
AVISO_ESCALA_DOCENTE = (
    "No se aplicó la escala de deducción del art. 9, ap. 2, de la Ley 24.463 sobre el haber total "
    "(Res. SSS 33/2005 art. 8): el criterio está pendiente de revisión (issue #88)."
)
AVISO_ESCALA = (
    "No se aplicó la escala de deducción del art. 9, ap. 2, de la Ley 24.463 sobre el haber "
    "total: el criterio está pendiente de revisión (issue #88)."
)
AVISO_REQUISITOS_INVESTIGADOR = (
    "No se evaluaron la edad, los servicios ni la antigüedad en investigación que exige la "
    "Ley 22.929: el informe técnico no los precisa (issue #88)."
)
AVISO_REQUISITOS_SERVICIO_EXTERIOR = (
    "No se evaluaron la edad ni los servicios que exige la Ley 22.731: el informe técnico no los "
    "precisa (issue #88)."
)
AVISO_EDAD_MAGISTRADA = (
    "No se evaluó la edad: la escala transitoria de las magistradas y funcionarias "
    "(Ley 27.546) está pendiente de revisión (issue #88)."
)
AVISO_ANTIGUEDAD_JUDICIAL = (
    "No se evaluó la antigüedad mínima en el Poder Judicial o el Ministerio Público: el informe "
    "técnico no la precisa (issue #88)."
)

ANIOS_DOCENTE = 30
ANIOS_DOCENTE_CON_ALUMNOS = 25
ANIOS_FRENTE_A_ALUMNOS = 10
ANIOS_UNIVERSITARIO = 25
ANIOS_MAGISTRADO = 30


@dataclass(frozen=True)
class _Definicion:
    porcentaje: Decimal
    norma: str
    """Ley del régimen: cita de la base y del haber del régimen."""
    norma_suplemento: str
    paso_base: str
    formula_base: str
    aviso_base: str
    aviso_escala: str


REMUNERACION_CARGO = "Remuneración del cargo al cese"
DEFINICIONES: dict[str, _Definicion] = {
    "docente": _Definicion(
        porcentaje=Decimal(82),
        norma="Ley 24.016 · Decreto 137/05",
        norma_suplemento="Decreto 137/05 · Res. SSS 33/2005",
        paso_base=REMUNERACION_CARGO,
        formula_base="Suma de cargos y horas al cese, informada por el usuario",
        aviso_base=AVISO_CARGO,
        aviso_escala=AVISO_ESCALA_DOCENTE,
    ),
    "docente_universitario": _Definicion(
        porcentaje=Decimal(82),
        norma="Ley 26.508 art. 1",
        norma_suplemento="Ley 26.508 art. 1",
        paso_base=REMUNERACION_CARGO,
        formula_base=(
            "Cargo o suma de cargos ejercidos al cese durante 60 meses, informada por el usuario"
        ),
        aviso_base=AVISO_CARGO,
        aviso_escala=AVISO_ESCALA,
    ),
    "investigador": _Definicion(
        porcentaje=Decimal(85),
        norma="Ley 22.929",
        norma_suplemento="Ley 22.929",
        paso_base=REMUNERACION_CARGO,
        formula_base="Remuneración del cargo al cese, informada por el usuario",
        aviso_base=AVISO_CARGO,
        aviso_escala=AVISO_ESCALA,
    ),
    "magistrado": _Definicion(
        porcentaje=Decimal(82),
        norma="Ley 24.018 · Ley 27.546",
        norma_suplemento="Ley 24.018 · Ley 27.546",
        paso_base="Promedio de las últimas 120 remuneraciones",
        formula_base="Ya actualizado al cese, informado por el usuario (modo simulación)",
        aviso_base=AVISO_PROMEDIO,
        aviso_escala=AVISO_ESCALA,
    ),
    "servicio_exterior": _Definicion(
        porcentaje=Decimal(82),
        norma="Ley 22.731 · Ley 27.546 art. 8",
        norma_suplemento="Ley 22.731 · Ley 27.546 art. 8",
        paso_base="Promedio de las últimas 120 remuneraciones",
        formula_base="Ya actualizado al cese, informado por el usuario (modo simulación)",
        aviso_base=AVISO_PROMEDIO,
        aviso_escala=AVISO_ESCALA,
    ),
}


@dataclass(frozen=True)
class RegimenAplicado:
    resultado: ResultadoRegimenEspecial
    requisitos: tuple[Requisito, ...]
    pasos: tuple[Paso, ...]
    """Base, haber del régimen y suplemento, en ese orden."""
    norma_suplemento: str
    advertencias: tuple[str, ...]


def _validar(s: SolicitudHaberInicial) -> DatosRegimenEspecial:
    datos = s.regimen_especial
    if datos is None:
        raise ErrorDeSolicitud(f"El régimen {s.regimen} exige regimen_especial.")
    if s.prestacion != "jubilacion_ordinaria":
        raise ErrorDeSolicitud("Un régimen especial exige prestacion jubilacion_ordinaria.")
    if datos.base <= 0:
        raise ErrorDeSolicitud("La base del régimen especial debe ser mayor que cero.")
    if s.regimen in ("docente", "docente_universitario") and (
        datos.anios_servicios_regimen is None or datos.anios_frente_a_alumnos is None
    ):
        raise ErrorDeSolicitud(
            "Los regímenes docentes exigen anios_servicios_regimen y anios_frente_a_alumnos."
        )
    if s.regimen == "docente_universitario" and datos.ultimo_cese_en_regimen is None:
        raise ErrorDeSolicitud("El régimen docente_universitario exige ultimo_cese_en_regimen.")
    return datos


def _requisitos(
    s: SolicitudHaberInicial, datos: DatosRegimenEspecial, computo: Computo
) -> tuple[list[Requisito], list[str]]:
    """Requisitos que precisa el informe técnico y avisos de los que no se evalúan."""
    edad = edad_cumplida(s.afiliado.fecha_nacimiento, s.fecha_cese)
    mujer = s.afiliado.sexo == "mujer"
    genero = "mujer" if mujer else "varón"
    anios = datos.anios_servicios_regimen
    frente = datos.anios_frente_a_alumnos

    if s.regimen == "docente":
        exigida = 57 if mujer else 60
        return [
            Requisito(
                "Edad",
                edad >= exigida,
                f"{edad} años al cese; se exigen {exigida} ({genero}), "
                "sin compensar con servicios.",
            ),
            Requisito(
                "Servicios docentes",
                anios >= ANIOS_DOCENTE
                or (anios >= ANIOS_DOCENTE_CON_ALUMNOS and frente >= ANIOS_FRENTE_A_ALUMNOS),
                f"{anios} años, {frente} frente a alumnos; se exigen {ANIOS_DOCENTE}, o "
                f"{ANIOS_DOCENTE_CON_ALUMNOS} con al menos {ANIOS_FRENTE_A_ALUMNOS} frente a "
                "alumnos.",
            ),
        ], []

    if s.regimen == "docente_universitario":
        exigida = 60 if mujer else 65
        ultimo = bool(datos.ultimo_cese_en_regimen)
        return [
            Requisito(
                "Edad", edad >= exigida, f"{edad} años al cese; se exigen {exigida} ({genero})."
            ),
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
            Requisito(
                "Último cese en la universidad",
                ultimo,
                "El último cese fue en la universidad."
                if ultimo
                else "El último cese no fue en la universidad; la Ley 26.508 lo exige.",
            ),
        ], []

    if s.regimen == "magistrado":
        requisitos = []
        avisos = []
        if mujer:
            avisos.append(AVISO_EDAD_MAGISTRADA)
        else:
            requisitos.append(
                Requisito("Edad", edad >= 65, f"{edad} años al cese; se exigen 65 (varón).")
            )
        con_aportes = computo.anios_con_aportes
        requisitos.append(
            Requisito(
                "Servicios con aportes",
                con_aportes >= ANIOS_MAGISTRADO,
                f"{con_aportes} años; se exigen {ANIOS_MAGISTRADO}.",
            )
        )
        avisos.append(AVISO_ANTIGUEDAD_JUDICIAL)
        return requisitos, avisos

    if s.regimen == "investigador":
        return [], [AVISO_REQUISITOS_INVESTIGADOR]
    return [], [AVISO_REQUISITOS_SERVICIO_EXTERIOR]


def aplicar_regimen_especial(
    s: SolicitudHaberInicial, computo: Computo, haber_general: Decimal
) -> RegimenAplicado:
    """Suplemento hasta el porcentaje del régimen, requisitos propios y su trazabilidad."""
    if s.regimen not in DEFINICIONES:
        raise ErrorDeSolicitud(f"Régimen desconocido: {s.regimen}.")
    datos = _validar(s)
    definicion = DEFINICIONES[s.regimen]
    p = definicion.porcentaje

    base = formato.redondear(datos.base)
    haber_regimen = formato.redondear(p / 100 * base)
    suplemento = max(Decimal("0.00"), haber_regimen - haber_general)
    requisitos, avisos = _requisitos(s, datos, computo)

    pasos = (
        Paso(
            paso=definicion.paso_base,
            valor=str(base),
            unidad="pesos",
            formula=definicion.formula_base,
            norma=definicion.norma,
            fuente="Dato de entrada",
        ),
        Paso(
            paso="Haber del régimen especial",
            valor=str(haber_regimen),
            unidad="pesos",
            formula=f"{p} % × {formato.pesos(base)}",
            norma=definicion.norma,
        ),
        Paso(
            paso="Suplemento del régimen especial",
            valor=str(suplemento),
            unidad="pesos",
            formula=(f"máx(0; {formato.pesos(haber_regimen)} − {formato.pesos(haber_general)})"),
            norma=definicion.norma_suplemento,
        ),
    )
    return RegimenAplicado(
        resultado=ResultadoRegimenEspecial(
            regimen=s.regimen,
            porcentaje=p,
            base=base,
            haber_regimen=haber_regimen,
            haber_general=haber_general,
            suplemento=suplemento,
        ),
        requisitos=tuple(requisitos),
        pasos=pasos,
        norma_suplemento=definicion.norma_suplemento,
        advertencias=(definicion.aviso_base, definicion.aviso_escala, *avisos),
    )
