"""Evaluación previa del derecho a jubilarse (sin depender de montos ni remuneraciones)."""

from dataclasses import dataclass, replace
from datetime import date
from decimal import ROUND_CEILING, Decimal

from motor import formato, ley_27675, puam
from motor.analisis_haber import (
    FUENTE_URL_LEY_24241,
    NORMA_EDAD_AVANZADA,
    NORMA_ORDINARIA,
)
from motor.garantias import ViaAcceso
from motor.haber_inicial import (
    ANIOS_SERVICIO,
    ANIOS_SERVICIO_EDAD_AVANZADA,
    AVISO_DIFERENCIALES_COMUNES,
    EDAD_AVANZADA,
    EDAD_JUBILACION,
    _via_acceso,
    requisitos_del_general,
    reune_los_de_anses,
)
from motor.reciprocidad import con_la_caja, repartir_entre_cajas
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

NORMA_DERECHO_GENERAL = "Ley 24.241 arts. 19, 22 bis y 38 · Decreto 475/2021"
NOMBRE_PRESTACION = {
    "jubilacion_ordinaria": "jubilación ordinaria",
    "edad_avanzada": "prestación por edad avanzada",
    ley_27675.PRESTACION: "jubilación especial de la Ley 27.675",
    "puam": puam.NOMBRE_PUAM,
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
    otras_prestaciones: Decimal | None = None
    """Lo que declara cobrar de otras prestaciones; `None` si la solicitud no lo dice."""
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
    a_confirmar: tuple[str, ...] = ()
    """Las condiciones de `via_recomendada` que la API no puede comprobar (#404)."""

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
        if self.a_confirmar:
            datos["a_confirmar"] = list(self.a_confirmar)
        if self.fecha_cumple is not None:
            datos["fecha_cumple_edad"] = self.fecha_cumple.isoformat()
        if self.regimen_diferencial is not None:
            datos["regimen_diferencial"] = self.regimen_diferencial.a_contrato()
        return datos


def _alternativa_puam(s: SolicitudDerecho) -> AlternativaDerecho:
    control = puam.controlar(
        s.afiliado.fecha_nacimiento,
        s.fecha_evaluacion,
        s.otras_prestaciones,
        vigente=s.fecha_evaluacion >= puam.VIGENCIA_PUAM,
        que="la fecha evaluada",
    )
    return AlternativaDerecho(
        prestacion="puam",
        requisitos=control.requisitos,
        a_confirmar=control.a_confirmar,
        notas=(
            "Paga el 80 % del haber mínimo vigente y se actualiza con la movilidad (Ley 27.260 "
            "art. 14).",
            "No genera derecho a pensión: es personalísima (art. 15 inc. a).",
        ),
        norma=puam.NORMA_PUAM,
        fuente_url=puam.FUENTE_URL_PUAM,
    )


def _alternativas(
    s: SolicitudDerecho,
    cargada: SolicitudHaberInicial,
    cumple_prestacion: bool,
    con_diferencial: bool,
) -> tuple[AlternativaDerecho, ...]:
    otras = {
        "edad_avanzada": ("jubilacion_ordinaria",),
        ley_27675.PRESTACION: ("jubilacion_ordinaria", "edad_avanzada"),
    }.get(s.prestacion, ("edad_avanzada",))
    evaluadas: list[AlternativaDerecho] = []
    # Con los límites de un régimen diferencial cumplidos, la edad avanzada no agrega nada.
    if not (con_diferencial and cumple_prestacion):
        for otra in otras:
            try:
                # Cada vía decide qué hace con los servicios de otra caja.
                contada, reciprocidad = repartir_entre_cajas(
                    replace(cargada, prestacion=otra, fecha_diagnostico=None), reune_los_de_anses
                )
                propios, _ = requisitos_del_general(contada, computar(contada.servicios))
                reqs = tuple(con_la_caja(propios, reciprocidad))
            except ErrorDeSolicitud:
                # Los límites diferenciales pueden rechazar un dato que la prestación no mira.
                continue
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

    anios_pc = computo.pc.anios
    anios_pap = computo.pap.anios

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
    if s.otras_prestaciones is not None and s.otras_prestaciones < 0:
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
    # Los servicios que cuentan para la ley de ANSES, y qué caja otorga (T-173).
    cargada = sintetica
    sintetica, reciprocidad = repartir_entre_cajas(cargada, reune_los_de_anses)
    s = replace(s, servicios=sintetica.servicios)

    computo = computar(s.servicios)
    con_aportes = [(sv.desde, sv.hasta) for sv in s.servicios if sv.con_aportes]
    duracion_total = sumar_periodos(unir_periodos(con_aportes))
    meses_con_aportes = duracion_total.anios * 12 + duracion_total.meses

    requisitos, diferencial = requisitos_del_general(sintetica, computo)
    cumple_los_de_anses = all(r.cumple for r in requisitos)
    requisitos = con_la_caja(requisitos, reciprocidad)
    otorga_otra = cumple_los_de_anses and not all(r.cumple for r in requisitos)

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
    alternativas = _alternativas(s, cargada, cumple_prestacion, diferencial is not None)

    # Si el beneficio lo otorga otra caja, una alternativa de ANSES no es lo que corresponde.
    alternativa = next((alt for alt in alternativas if alt.disponible and not otorga_otra), None)
    a_confirmar: tuple[str, ...] = ()
    paso_final = {"norma": NORMA_DERECHO_GENERAL}
    if cumple_prestacion:
        estado_derecho = "cumple"
        tiene_derecho = True
        via_recomendada: str | None = s.prestacion
        resumen = (
            f"Cumple los requisitos de {NOMBRE_PRESTACION[s.prestacion]} "
            f"al {formato.fecha(s.fecha_evaluacion)}."
        )
    elif alternativa is not None:
        estado_derecho = "solo_alternativa"
        tiene_derecho = True
        via_recomendada = alternativa.prestacion
        a_confirmar = alternativa.a_confirmar
        paso_final = {"norma": alternativa.norma, "fuente_url": alternativa.fuente_url}
        pedida = (
            f"No cumple los requisitos de la {NOMBRE_PRESTACION[s.prestacion]} "
            f"al {formato.fecha(s.fecha_evaluacion)}"
        )
        resumen = (
            f"{pedida}. Queda la {NOMBRE_PRESTACION[via_recomendada]}, sin confirmar: tiene la "
            "edad, y falta verificar la residencia, las otras prestaciones, el desempleo, el "
            "trabajo y la evaluación de ANSES."
            if a_confirmar
            else f"{pedida}, pero sí los de la {NOMBRE_PRESTACION[via_recomendada]}."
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
        resumen = (
            f"ANSES no otorga la {NOMBRE_PRESTACION[s.prestacion]}. {reciprocidad.explicacion}"
            if otorga_otra
            else f"Aún no tiene derecho a {NOMBRE_PRESTACION[s.prestacion]}: {detalle_falta}."
        )

    puede_analizar_moratoria = (not cumple_prestacion) and servicios_derecho.meses_faltantes > 0

    advertencias: list[str] = []
    if diferencial is not None:
        advertencias.extend(diferencial.advertencias)
    elif tiene_diferenciales(s.servicios):
        advertencias.append(AVISO_DIFERENCIALES_COMUNES)
    if s.prestacion == ley_27675.PRESTACION:
        advertencias.extend(ley_27675.avisos(sintetica, computo))
    if reciprocidad is not None:
        advertencias.extend(reciprocidad.advertencias)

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
        *([reciprocidad.paso] if reciprocidad is not None else []),
        Paso(
            paso="Evaluación final del derecho",
            valor={
                "cumple": "cumple",
                "solo_alternativa": (
                    "alternativa a confirmar" if a_confirmar else "solo alternativa"
                ),
                "sin_derecho": "sin derecho",
            }[estado_derecho],
            unidad="texto",
            formula=resumen,
            **paso_final,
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
        a_confirmar=a_confirmar,
    )
