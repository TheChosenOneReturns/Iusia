"""Evaluación previa del derecho a jubilarse (sin depender de montos ni remuneraciones)."""

from dataclasses import dataclass, replace
from datetime import date
from decimal import ROUND_CEILING, Decimal

from motor import formato, ley_27675
from motor.analisis_haber import (
    EDAD_PUAM,
    FUENTE_URL_LEY_24241,
    FUENTE_URL_PUAM,
    NORMA_EDAD_AVANZADA,
    NORMA_ORDINARIA,
    NORMA_PUAM,
)
from motor.garantias import ViaAcceso
from motor.haber_inicial import (
    ANIOS_SERVICIO,
    ANIOS_SERVICIO_EDAD_AVANZADA,
    EDAD_AVANZADA,
    EDAD_JUBILACION,
    _requisitos,
    _requisitos_diferenciales,
    _via_acceso,
)
from motor.regimenes_diferenciales import tiene_diferenciales
from motor.servicios import computar, edad_cumplida, sumar_periodos, unir_periodos
from motor.tipos import (
    ActividadDiferencial,
    Afiliado,
    ErrorDeSolicitud,
    Paso,
    Prestacion,
    Requisito,
    RequisitosDiferenciales,
    ResultadoRegimenDiferencial,
    Servicio,
    SolicitudHaberInicial,
    texto_decimal,
    ubicar,
)

VIGENCIA_PUAM = date(2016, 7, 22)
"""Publicación de la Ley 27.260 en el Boletín Oficial."""

NORMA_DERECHO_GENERAL = "Ley 24.241 arts. 19, 22 bis y 38 · Decreto 475/2021"
NOMBRE_PRESTACION = {
    "jubilacion_ordinaria": "jubilación ordinaria",
    "edad_avanzada": "prestación por edad avanzada",
    ley_27675.PRESTACION: "jubilación especial de la Ley 27.675",
    "puam": "Pensión Universal para el Adulto Mayor (PUAM)",
}


def fecha_cumple_edad(nacimiento: date, edad_exigida: int) -> date:
    """Fecha en la que se alcanzan `edad_exigida` años (29/02 cae al 01/03 en año no bisiesto)."""
    anio = nacimiento.year + edad_exigida
    if nacimiento.month == 2 and nacimiento.day == 29:
        try:
            return date(anio, 2, 29)
        except ValueError:
            return date(anio, 3, 1)
    return date(anio, nacimiento.month, nacimiento.day)


@dataclass(frozen=True)
class SolicitudDerecho:
    """Datos mínimos para evaluar el derecho previsional a una fecha determinada."""

    fecha_evaluacion: date
    afiliado: Afiliado
    prestacion: Prestacion = "jubilacion_ordinaria"
    servicios: tuple[Servicio, ...] = ()
    requisitos_diferenciales: RequisitosDiferenciales | None = None
    actividad_diferencial: ActividadDiferencial | None = None
    otras_prestaciones: Decimal = Decimal(0)
    fecha_diagnostico: date | None = None


@dataclass(frozen=True)
class ServiciosDerecho:
    """Resumen cuantitativo de años y meses computados y faltantes."""

    anios_con_aportes: int
    meses_con_aportes: int
    anios_pc: int
    anios_pap: int
    anios_por_hijos: int
    anios_por_exceso_edad: int
    anios_acreditados_total: int
    anios_exigidos: int
    anios_faltantes: int
    meses_faltantes: int

    def a_contrato(self) -> dict:
        return {
            "anios_con_aportes": self.anios_con_aportes,
            "meses_con_aportes": self.meses_con_aportes,
            "anios_pc": self.anios_pc,
            "anios_pap": self.anios_pap,
            "anios_por_hijos": self.anios_por_hijos,
            "anios_por_exceso_edad": self.anios_por_exceso_edad,
            "anios_acreditados_total": self.anios_acreditados_total,
            "anios_exigidos": self.anios_exigidos,
            "anios_faltantes": self.anios_faltantes,
            "meses_faltantes": self.meses_faltantes,
        }


@dataclass(frozen=True)
class AlternativaDerecho:
    """Otra vía de acceso previsional evaluada sin depender de tablas de montos."""

    prestacion: str
    requisitos: tuple[Requisito, ...]
    a_confirmar: tuple[str, ...]
    notas: tuple[str, ...]
    norma: str
    fuente_url: str

    @property
    def disponible(self) -> bool:
        return all(r.cumple for r in self.requisitos)

    def a_contrato(self) -> dict:
        return {
            "prestacion": self.prestacion,
            "disponible": self.disponible,
            "requisitos": [
                {"requisito": r.requisito, "cumple": r.cumple, "detalle": r.detalle}
                for r in self.requisitos
            ],
            "a_confirmar": list(self.a_confirmar),
            "notas": list(self.notas),
            "norma": self.norma,
            "fuente_url": self.fuente_url,
        }


@dataclass(frozen=True)
class ResultadoDerecho:
    """Veredicto sobre el derecho a jubilarse y sus vías posibles."""

    estado_derecho: str
    tiene_derecho: bool
    cumple_prestacion: bool
    prestacion: Prestacion
    via_recomendada: str | None
    via_acceso: ViaAcceso
    resumen: str
    fecha_evaluacion: date
    edad_actual: int
    edad_exigida: Decimal
    anios_faltantes_edad: int
    fecha_cumple: date | None
    servicios: ServiciosDerecho
    requisitos: tuple[Requisito, ...]
    alternativas: tuple[AlternativaDerecho, ...]
    puede_analizar_moratoria: bool
    regimen_diferencial: ResultadoRegimenDiferencial | None
    trazabilidad: tuple[Paso, ...]
    advertencias: tuple[str, ...]

    def a_contrato(self) -> dict:
        datos: dict = {
            "estado_derecho": self.estado_derecho,
            "tiene_derecho": self.tiene_derecho,
            "cumple_prestacion": self.cumple_prestacion,
            "prestacion": self.prestacion,
            "via_acceso": self.via_acceso,
            "resumen": self.resumen,
            "fecha_evaluacion": self.fecha_evaluacion.isoformat(),
            "edad_actual": self.edad_actual,
            "edad_exigida": texto_decimal(self.edad_exigida),
            "anios_faltantes_edad": self.anios_faltantes_edad,
            "servicios": self.servicios.a_contrato(),
            "requisitos": [
                {"requisito": r.requisito, "cumple": r.cumple, "detalle": r.detalle}
                for r in self.requisitos
            ],
            "alternativas": [a.a_contrato() for a in self.alternativas],
            "puede_analizar_moratoria": self.puede_analizar_moratoria,
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
        }
        if self.via_recomendada is not None:
            datos["via_recomendada"] = self.via_recomendada
        if self.fecha_cumple is not None:
            datos["fecha_cumple_edad"] = self.fecha_cumple.isoformat()
        if self.regimen_diferencial is not None:
            datos["regimen_diferencial"] = self.regimen_diferencial.a_contrato()
        return datos


def _alternativa_puam(s: SolicitudDerecho) -> AlternativaDerecho:
    al = s.fecha_evaluacion
    edad = edad_cumplida(s.afiliado.fecha_nacimiento, al)
    requisitos = [
        Requisito(
            "Edad",
            edad >= EDAD_PUAM,
            f"{edad} años al {formato.fecha(al)}; se exigen {EDAD_PUAM} (Ley 27.260 art. 13).",
        ),
        (
            Requisito(
                "Sin otra jubilación, pensión o retiro",
                False,
                f"Declara otras prestaciones por {formato.pesos(s.otras_prestaciones)}. Si cobra "
                "una sola, puede optar por la PUAM (Ley 27.260 art. 13 inc. 4).",
            )
            if s.otras_prestaciones > 0
            else Requisito(
                "Sin otra jubilación, pensión o retiro",
                True,
                "No declara otras jubilaciones, pensiones ni retiros (Ley 27.260 art. 13 inc. 3).",
            )
        ),
    ]
    if al < VIGENCIA_PUAM:
        requisitos.append(
            Requisito(
                "Vigencia",
                False,
                "La PUAM rige desde el 22/07/2016 (Ley 27.260): la fecha evaluada es anterior.",
            )
        )
    return AlternativaDerecho(
        prestacion="puam",
        requisitos=tuple(requisitos),
        a_confirmar=(
            "Residencia: nativos y por opción, sin plazo; naturalizados, 10 años de residencia "
            "legal antes de la solicitud; extranjeros, 20 años, de los cuales 10 inmediatamente "
            "anteriores (art. 13 inc. 2). Hay que mantener la residencia en el país (inc. 5).",
            "No cobrar la prestación por desempleo y pasar la evaluación socioeconómica y "
            "patrimonial de ANSES (art. 13).",
            "No trabajar en relación de dependencia ni por cuenta propia, salvo el monotributo "
            "social (art. 16, texto según la Ley 27.467).",
        ),
        notas=(
            (
                "Paga el 80 % del haber mínimo vigente y se actualiza con la movilidad "
                "(Ley 27.260 art. 14)."
            ),
            "No genera derecho a pensión: es personalísima (art. 15 inc. a).",
        ),
        norma=NORMA_PUAM,
        fuente_url=FUENTE_URL_PUAM,
    )


def _alternativas(
    s: SolicitudDerecho,
    sintetica: SolicitudHaberInicial,
    computo,
    cumple_prestacion: bool,
) -> tuple[AlternativaDerecho, ...]:
    otras = {
        "edad_avanzada": ("jubilacion_ordinaria",),
        ley_27675.PRESTACION: ("jubilacion_ordinaria", "edad_avanzada"),
    }.get(s.prestacion, ("edad_avanzada",))
    evaluadas: list[AlternativaDerecho] = []
    if not tiene_diferenciales(s.servicios):
        for otra in otras:
            reqs = tuple(
                _requisitos(replace(sintetica, prestacion=otra, fecha_diagnostico=None), computo)
            )
            if otra == "edad_avanzada":
                notas = (
                    "La PBU entra al 70 % (art. 34 bis ap. 3); la PC y la PAP, completas.",
                    (
                        "Es incompatible con cualquier jubilación, pensión o retiro, "
                        "salvo que opte por esta (art. 34 bis ap. 4)."
                    ),
                )
                norma = NORMA_EDAD_AVANZADA
            else:
                notas = ("La PBU entra completa y el haber genera derecho a pensión.",)
                norma = NORMA_ORDINARIA
            evaluadas.append(
                AlternativaDerecho(
                    prestacion=otra,
                    requisitos=reqs,
                    a_confirmar=(),
                    notas=notas,
                    norma=norma,
                    fuente_url=FUENTE_URL_LEY_24241,
                )
            )
    if not cumple_prestacion:
        evaluadas.append(_alternativa_puam(s))
    return tuple(evaluadas)


def _acreditacion_servicios(
    s: SolicitudDerecho,
    computo,
    meses_con_aportes: int,
    edad_actual: int,
    diferencial,
    requisitos: list[Requisito],
) -> ServiciosDerecho:
    from motor.servicios import acreditar_servicios

    anios_pc = sum(computo.pc.values())
    anios_pap = sum(computo.pap.values())

    if (
        diferencial is not None
        and diferencial.resultado.requisitos_aplicados == "regimen_diferencial"
    ):
        res_dif = diferencial.resultado
        anios_exigidos = (
            res_dif.anios_regimen
            if res_dif.metodo == "requisitos_propios" and res_dif.anios_regimen is not None
            else res_dif.anios_generales
        )
        por_hijos = 0
        por_edad = res_dif.anios_compensados or 0
        total_acreditado = computo.anios_con_aportes + por_edad
        servicios_ok = all(r.cumple for r in requisitos if "edad" not in r.requisito.lower())
        faltan_anios = 0 if servicios_ok else max(0, anios_exigidos - total_acreditado)
    elif s.prestacion == "edad_avanzada":
        anios_exigidos = ANIOS_SERVICIO_EDAD_AVANZADA
        por_hijos = 0
        por_edad = 0
        total_acreditado = computo.anios_con_aportes
        servicios_ok = all(r.cumple for r in requisitos if r.requisito != "Edad")
        faltan_anios = 0 if servicios_ok else max(0, anios_exigidos - total_acreditado)
    else:
        exigidos = (
            ley_27675.ANIOS_SERVICIO if s.prestacion == ley_27675.PRESTACION else ANIOS_SERVICIO
        )
        anios_exigidos = exigidos
        acreditados = acreditar_servicios(
            computo.anios_con_aportes,
            exigidos,
            s.afiliado,
            edad_actual,
            EDAD_JUBILACION[s.afiliado.sexo],
        )
        por_hijos = acreditados.por_hijos
        por_edad = acreditados.por_edad
        total_acreditado = computo.anios_con_aportes + por_hijos + por_edad
        faltan_anios = acreditados.faltan

    meses_faltantes = (
        0
        if faltan_anios == 0
        else max(0, anios_exigidos * 12 - (meses_con_aportes + (por_hijos + por_edad) * 12))
    )
    return ServiciosDerecho(
        anios_con_aportes=computo.anios_con_aportes,
        meses_con_aportes=meses_con_aportes,
        anios_pc=anios_pc,
        anios_pap=anios_pap,
        anios_por_hijos=por_hijos,
        anios_por_exceso_edad=por_edad,
        anios_acreditados_total=total_acreditado,
        anios_exigidos=anios_exigidos,
        anios_faltantes=faltan_anios,
        meses_faltantes=meses_faltantes,
    )


def _en_la_evaluacion(campo: str) -> str:
    """El derecho se evalúa como un haber con el cese, el alta y la solicitud en la misma fecha."""
    fechas = ("fecha_cese", "periodo_alta", "fecha_solicitud")
    return "fecha_evaluacion" if campo in fechas else campo


@ubicar(_en_la_evaluacion)
def evaluar_derecho(s: SolicitudDerecho) -> ResultadoDerecho:
    """Determina si la persona cumple el derecho previsional antes de liquidar el haber inicial."""
    if s.fecha_evaluacion <= s.afiliado.fecha_nacimiento:
        raise ErrorDeSolicitud(
            "La fecha de evaluación tiene que ser posterior a la de nacimiento.",
            "fecha_evaluacion",
        )
    if s.otras_prestaciones < 0:
        raise ErrorDeSolicitud(
            "El importe de las otras prestaciones no puede ser negativo.", "otras_prestaciones"
        )

    sintetica = SolicitudHaberInicial(
        periodo_alta=f"{s.fecha_evaluacion.year}-{s.fecha_evaluacion.month:02d}",
        fecha_cese=s.fecha_evaluacion,
        prestacion=s.prestacion,
        afiliado=s.afiliado,
        servicios=s.servicios,
        otras_prestaciones=s.otras_prestaciones,
        fecha_solicitud=s.fecha_evaluacion,
        fecha_diagnostico=s.fecha_diagnostico,
        requisitos_diferenciales=s.requisitos_diferenciales,
        actividad_diferencial=s.actividad_diferencial,
    )
    ley_27675.verificar(sintetica)

    computo = computar(s.servicios)
    con_aportes = [(sv.desde, sv.hasta) for sv in s.servicios if sv.con_aportes]
    duracion_total = sumar_periodos(unir_periodos(con_aportes))
    meses_con_aportes = duracion_total.anios * 12 + duracion_total.meses

    requisitos_diferenciales, diferencial = (
        _requisitos_diferenciales(sintetica, computo)
        if tiene_diferenciales(s.servicios)
        else ([], None)
    )
    requisitos = requisitos_diferenciales if diferencial else _requisitos(sintetica, computo)

    edad_actual = edad_cumplida(s.afiliado.fecha_nacimiento, s.fecha_evaluacion)
    if s.prestacion == ley_27675.PRESTACION:
        edad_exigida = Decimal(ley_27675.EDAD)
        norma_edad = "Ley 27.675 art. 25"
    elif s.prestacion == "edad_avanzada":
        edad_exigida = Decimal(EDAD_AVANZADA)
        norma_edad = NORMA_EDAD_AVANZADA
    elif (
        diferencial is not None
        and diferencial.resultado.requisitos_aplicados == "regimen_diferencial"
    ):
        edad_exigida = diferencial.resultado.edad_exigida
        norma_edad = "Ley 24.241 art. 19 · Régimen diferencial aplicable"
    else:
        edad_exigida = Decimal(EDAD_JUBILACION[s.afiliado.sexo])
        norma_edad = "Ley 24.241 art. 19"

    edad_techo = int(edad_exigida.to_integral_value(rounding=ROUND_CEILING))
    anios_faltantes_edad = max(0, edad_techo - edad_actual)
    fecha_cumple = (
        fecha_cumple_edad(s.afiliado.fecha_nacimiento, edad_techo)
        if edad_actual < edad_techo
        else None
    )

    servicios_derecho = _acreditacion_servicios(
        s, computo, meses_con_aportes, edad_actual, diferencial, list(requisitos)
    )
    via_acceso = _via_acceso(sintetica, list(requisitos), Decimal(0))
    cumple_prestacion = all(r.cumple for r in requisitos)
    alternativas = _alternativas(s, sintetica, computo, cumple_prestacion)

    disponibles = [alt.prestacion for alt in alternativas if alt.disponible]
    if cumple_prestacion:
        estado_derecho = "cumple"
        tiene_derecho = True
        via_recomendada: str | None = s.prestacion
        resumen = (
            f"Cumple los requisitos de {NOMBRE_PRESTACION[s.prestacion]} "
            f"al {formato.fecha(s.fecha_evaluacion)}."
        )
    elif disponibles:
        estado_derecho = "solo_alternativa"
        tiene_derecho = True
        via_recomendada = disponibles[0]
        resumen = (
            f"No cumple {NOMBRE_PRESTACION[s.prestacion]}, pero califica para "
            f"{NOMBRE_PRESTACION[via_recomendada]} con estos mismos datos."
        )
    else:
        estado_derecho = "sin_derecho"
        tiene_derecho = False
        via_recomendada = None
        faltantes_txt = []
        if anios_faltantes_edad > 0 and fecha_cumple is not None:
            faltantes_txt.append(
                f"faltan {anios_faltantes_edad} año(s) de edad "
                f"(la cumple el {formato.fecha(fecha_cumple)})"
            )
        if servicios_derecho.meses_faltantes > 0:
            faltantes_txt.append(f"faltan {servicios_derecho.meses_faltantes} mes(es) con aportes")
        detalle_falta = (
            " y ".join(faltantes_txt) if faltantes_txt else "revisá los requisitos incumplidos"
        )
        resumen = f"Aún no tiene derecho a {NOMBRE_PRESTACION[s.prestacion]}: {detalle_falta}."

    puede_analizar_moratoria = (not cumple_prestacion) and servicios_derecho.meses_faltantes > 0

    advertencias: list[str] = []
    if diferencial is not None:
        advertencias.extend(diferencial.advertencias)
    if s.prestacion == ley_27675.PRESTACION:
        advertencias.extend(ley_27675.avisos(sintetica, computo))

    partes_serv = [f"{servicios_derecho.anios_con_aportes} años con aportes"]
    if servicios_derecho.anios_por_hijos:
        partes_serv.append(f"{servicios_derecho.anios_por_hijos} por hijos")
    if servicios_derecho.anios_por_exceso_edad:
        partes_serv.append(f"{servicios_derecho.anios_por_exceso_edad} por exceso de edad")

    trazabilidad = (
        Paso(
            paso="Edad al evaluar el derecho",
            valor=str(edad_actual),
            unidad="anios",
            formula=(
                f"{edad_actual} años al {formato.fecha(s.fecha_evaluacion)}; "
                f"se exigen {formato.decimal_coma(edad_exigida)} años"
            ),
            norma=norma_edad,
        ),
        Paso(
            paso="Servicios y acreditación",
            valor=str(servicios_derecho.anios_acreditados_total),
            unidad="anios",
            formula=(
                f"{' + '.join(partes_serv)} = {servicios_derecho.anios_acreditados_total} años "
                f"(de {servicios_derecho.anios_exigidos} exigidos · "
                f"{meses_con_aportes} meses efectivos)"
            ),
            norma=NORMA_DERECHO_GENERAL,
        ),
        *(diferencial.pasos if diferencial else ()),
        Paso(
            paso="Evaluación final del derecho",
            valor={
                "cumple": "cumple",
                "solo_alternativa": "solo alternativa",
                "sin_derecho": "sin derecho",
            }[estado_derecho],
            unidad="texto",
            formula=resumen,
            norma=NORMA_DERECHO_GENERAL,
        ),
    )

    return ResultadoDerecho(
        estado_derecho=estado_derecho,
        tiene_derecho=tiene_derecho,
        cumple_prestacion=cumple_prestacion,
        prestacion=s.prestacion,
        via_recomendada=via_recomendada,
        via_acceso=via_acceso,
        resumen=resumen,
        fecha_evaluacion=s.fecha_evaluacion,
        edad_actual=edad_actual,
        edad_exigida=edad_exigida,
        anios_faltantes_edad=anios_faltantes_edad,
        fecha_cumple=fecha_cumple,
        servicios=servicios_derecho,
        requisitos=tuple(requisitos),
        alternativas=alternativas,
        puede_analizar_moratoria=puede_analizar_moratoria,
        regimen_diferencial=diferencial.resultado if diferencial is not None else None,
        trazabilidad=trazabilidad,
        advertencias=tuple(advertencias),
    )
