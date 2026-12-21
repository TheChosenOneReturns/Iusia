"""Requisitos de la jubilación docente (Ley 24.016): años completos o prorrateo con otros servicios.

La Ley 24.016 art. 3 pide 57 o 60 años de edad y 30 años docentes, o 25 con 10 frente a alumnos. Si
no alcanzan, son 10 o más y hay servicios de otra clase, se prorratean «en función de los límites de
antigüedad y edad requeridas para cada clase de servicios». El cómo está en el Decreto 473/92 art. 2
inc. 4 y en la Res. SSS 33/2005 art. 4 inc. 2 (texto de la Res. SSS 98/2006), que remiten al art. 16
del Decreto 8525/68 (t.o. 1975; art. 18 en el Boletín Oficial del 10/01/1969):

- inc. c: primero, la equivalencia de los servicios. Con N años docentes exigidos (25 con 10 frente
  a alumnos, o 30), cada año docente vale 30 / N años comunes y hacen falta 30.
- inc. a: después, la edad. La diferencia entre las dos edades baja en proporción a los años
  docentes: E = E_gen − (E_gen − E_doc) × docentes / N.
- inc. d: el exceso de edad que compensa servicios (2 años por 1, Ley 24.241 art. 19) se cuenta
  desde la edad que dio el prorrateo.
- inc. e: en los cómputos finales se desprecian las fracciones menores de un mes.

El prorrateo es «a los fines del otorgamiento del beneficio»: no reduce el 82 % del art. 4. La
investigación está en `docs/regimenes-especiales.md`, sección 6.1.

Si no hay con qué prorratear, o el prorrateo no alcanza, el exceso de edad compensa los años
docentes que faltan, 2 por 1 (T-185). La Ley 24.016 art. 2 remite al régimen general en lo que no
modifica, y ahí está el art. 19 de la Ley 24.241; los considerandos de la Res. SSS 98/2006 dicen
que la ley lo permite. Ejemplo: 24 años docentes con 10 frente a alumnos y 62 de edad, un varón: 2
años sobre los 60 compensan el que falta para 25.

Si hay también servicios diferenciales (T-167), la Res. SSS 98/2006 manda tener en cuenta «los
límites de edad y servicios» de cada régimen: cada actividad entra como una clase más, con su edad y
sus años. Ejemplo: 8 años comunes, 12 docentes y 10 en una mina (50 años de edad y 25 de servicios)
son 8 + 12 × 30 / 25 + 10 × 30 / 25 = 34,4 años, y a una mujer se le exigen
60 − (60 − 57) × 12 / 25 − (60 − 50) × 10 / 25 = 54 años y 6 meses.
"""

from dataclasses import dataclass
from decimal import Decimal
from fractions import Fraction

from motor import criterios, formato
from motor.computo_diferencial import Prorrateo, Tramo, prorratear, texto_fraccion
from motor.regimenes_diferenciales import (
    ANIOS_GENERALES,
    EDAD_GENERAL,
    edad_en_meses,
    tiene_diferenciales,
)
from motor.servicios import edad_cumplida, sumar_periodos, texto_tiempo, unir_periodos
from motor.tipos import (
    ErrorDeSolicitud,
    Paso,
    Requisito,
    RequisitosPropios,
    SolicitudHaberInicial,
    texto_decimal,
)
from motor.varias_actividades import ClasesDiferenciales, clases_diferenciales

EDAD_DOCENTE = {"mujer": 57, "varon": 60}
ANIOS_DOCENTE = 30
ANIOS_DOCENTE_CON_ALUMNOS = 25
ANIOS_FRENTE_A_ALUMNOS = 10
MINIMO_PARA_PRORRATEAR = 10
"""Años docentes desde los que se prorratea (Ley 24.016 art. 3); con menos, son comunes."""
MESES_COMUNES_MINIMOS = 12
"""Los años docentes llegan enteros: menos de un año de diferencia puede ser su propia fracción."""

NORMA_PRORRATEO = (
    "Ley 24.016 art. 3 · Res. SSS 33/2005 art. 4 (texto Res. SSS 98/2006) · Decreto 8525/68 "
    "art. 16 (t.o. 1975)"
)
NORMA_COMPENSACION = "Ley 24.016 art. 2 · Ley 24.241 art. 19 · Res. SSS 98/2006, considerandos"
URL_RES_98_2006 = "https://www.argentina.gob.ar/normativa/nacional/norma-120052/texto"
NORMA_BONIFICACION = (
    "Ley 24.016 art. 3, último párrafo · Res. SSS 33/2005 art. 4 (texto Res. SSS 98/2006)"
)
URL_RES_33_2005 = "https://www.argentina.gob.ar/normativa/nacional/norma-105932/actualizacion"

PASO_BONIFICACION = "Años docentes con la bonificación de 4 por 3"
PASO_EQUIVALENTES = "Años equivalentes (prorrateo docente)"
PASO_EDAD = "Edad exigida (prorrateo docente)"
PASO_COMPENSACION = "Compensación por exceso de edad"
PASO_EXCEDENTE = "Años que pasan de los exigidos"
REQUISITO_PRORRATEO = "Prorrateo con servicios comunes"
REQUISITO_PRORRATEO_CON_DIFERENCIALES = "Prorrateo con los demás servicios"

AVISO_PRORRATEO = (
    "Los años docentes no alcanzan solos y se prorratearon con los demás servicios (Ley 24.016 "
    "art. 3). Cambian los requisitos, no el porcentaje: el suplemento llega al 82 % entero."
)
AVISO_CON_DIFERENCIALES = (
    "Los servicios diferenciales entraron en el prorrateo docente con la edad y los años de su "
    "régimen (Res. SSS 98/2006). Ningún caso resuelto leído combina docentes, diferenciales y "
    "comunes: es un criterio pendiente de revisión (issue #88)."
)
AVISO_COMPENSACION = (
    "Prorrateo docente: el exceso de edad compensa {anios} de servicios (2 × 1). La Res. SSS "
    "98/2006 lo admite. El texto original de la Res. SSS 33/2005 lo negaba, y la circular "
    "PREV-11-51 de ANSES, hasta enero de 2016."
)
AVISO_COMPENSACION_DIRECTA = (
    "El exceso de edad compensa {anios} de servicios docentes (2 × 1). La Ley 24.016 art. 2 remite "
    "al régimen general, que lo admite (Ley 24.241 art. 19), y los considerandos de la Res. SSS "
    "98/2006 lo confirman. El texto original de la Res. SSS 33/2005 lo negaba, y la circular "
    "PREV-11-51 de ANSES, hasta enero de 2016: es un criterio pendiente de revisión (issue #15)."
)
AVISO_MORATORIA = (
    "Prorrateo docente: los meses de moratoria se contaron como servicios comunes. Ninguna norma "
    "docente leída lo dice ni lo niega."
)
AVISO_MENOS_DE_10 = (
    "Con menos de 10 años docentes no hay prorrateo: cuentan como servicios comunes del régimen "
    "general (Decreto 473/92 art. 2 inc. 4)."
)
AVISO_BONIFICACION = (
    "Escuelas muy desfavorables o de educación especial: 4 años por cada 3, solo para los "
    "requisitos docentes; no suman años a la PC ni a la PAP. La certificación de servicios tiene "
    "que decirlo con esas palabras: si nombra otra zona, ANSES pide una nota o norma del "
    "Ministerio de Educación provincial (PREV-11-53)."
)
AVISO_MINIMO_CON_BONIFICACION = (
    "Los 10 años docentes que pide el prorrateo se alcanzan solo con la bonificación de 4 por 3: "
    "ninguna norma leída aclara si vale para ese mínimo."
)
AVISO_FRENTE_CON_BONIFICACION = (
    "Los años frente a alumnos pueden llegar a 10 con la bonificación de 4 por 3. Se bonificaron "
    "solo los que seguro lo fueron: los de escuelas muy desfavorables o de educación especial que "
    "no caben en los demás años docentes."
)


@dataclass(frozen=True)
class _Servicios:
    """Los años informados y sus meses computables, con la bonificación de 4 por 3."""

    anios: int
    frente: int
    desfavorables: int

    @property
    def meses(self) -> int:
        return self.anios * 12 + self.desfavorables * 4

    @property
    def meses_frente(self) -> int:
        seguros = max(0, self.desfavorables - (self.anios - self.frente))
        return self.frente * 12 + seguros * 4

    @property
    def meses_frente_posibles(self) -> int:
        return self.frente * 12 + min(self.desfavorables, self.frente) * 4

    @property
    def exigidos(self) -> int:
        """Años docentes que pide el art. 3: 25 con 10 frente a alumnos, o 30."""
        con_alumnos = self.meses_frente >= ANIOS_FRENTE_A_ALUMNOS * 12
        return ANIOS_DOCENTE_CON_ALUMNOS if con_alumnos else ANIOS_DOCENTE

    @property
    def detalle(self) -> str:
        texto = f"{self.anios} años, {self.frente} frente a alumnos"
        if self.desfavorables:
            texto += (
                f", más {texto_tiempo(self.desfavorables * 4)} por "
                f"{texto_tiempo(self.desfavorables * 12)} "
                "en escuelas muy desfavorables o de educación especial: "
                f"{texto_tiempo(self.meses)}"
            )
        return texto


def _valor(meses: int) -> str:
    return texto_decimal(Decimal(meses) / 12)


def _anios(meses: int) -> str:
    """Para las fórmulas: "16", "10,33"."""
    anios, resto = divmod(meses, 12)
    return formato.decimal_coma(Decimal(_valor(meses))) if resto else str(anios)


def requisitos_docente(s: SolicitudHaberInicial) -> RequisitosPropios:
    """Requisitos de la Ley 24.016 art. 3, con su trazabilidad si hubo bonificación o prorrateo."""
    datos = s.regimen_especial
    docentes = _Servicios(
        datos.anios_servicios_regimen,
        datos.anios_frente_a_alumnos,
        datos.anios_escuelas_desfavorables or 0,
    )
    pasos: list[Paso] = []
    avisos: list[str] = []
    if docentes.desfavorables:
        criterios.aplicar(criterios.BONIFICACION_DOCENTE_4_POR_3)
        avisos.append(AVISO_BONIFICACION)
        if docentes.meses_frente < ANIOS_FRENTE_A_ALUMNOS * 12 <= docentes.meses_frente_posibles:
            avisos.append(AVISO_FRENTE_CON_BONIFICACION)
        pasos.append(
            Paso(
                PASO_BONIFICACION,
                _valor(docentes.meses),
                "anios",
                f"{docentes.anios} + {docentes.desfavorables} / 3",
                NORMA_BONIFICACION,
                fuente_url=URL_RES_33_2005,
            )
        )

    alcanzan = docentes.meses >= docentes.exigidos * 12
    faltan, compensados = _compensacion(s, docentes)
    con_aportes = sumar_periodos(
        unir_periodos([(x.desde, x.hasta) for x in s.servicios if x.con_aportes])
    )
    comunes = con_aportes.anios * 12 + con_aportes.meses - docentes.anios * 12
    if not alcanzan and comunes >= MESES_COMUNES_MINIMOS:
        if docentes.meses >= MINIMO_PARA_PRORRATEAR * 12:
            if docentes.anios < MINIMO_PARA_PRORRATEAR:
                avisos.append(AVISO_MINIMO_CON_BONIFICACION)
            clases = None
            if tiene_diferenciales(s.servicios):
                clases = clases_diferenciales(s)
                comunes = _comunes_con_diferenciales(clases, docentes)
            if compensados < faltan or _alcanza_el_prorrateo(s, docentes, comunes, clases):
                return _prorrateo(s, docentes, comunes, clases, pasos, avisos)
        else:
            avisos.append(AVISO_MENOS_DE_10)

    edad = edad_cumplida(s.afiliado.fecha_nacimiento, s.fecha_cese)
    exigida = EDAD_DOCENTE[s.afiliado.sexo]
    genero = "mujer" if s.afiliado.sexo == "mujer" else "varón"
    detalle = docentes.detalle
    if compensados:
        criterios.aplicar(criterios.COMPENSACION_DOCENTE_POR_EDAD)
        avisos.append(AVISO_COMPENSACION_DIRECTA.format(anios=texto_tiempo(compensados * 12)))
        detalle += f", más {compensados} por exceso de edad"
        exceso = edad_en_meses(s.afiliado.fecha_nacimiento, s.fecha_cese) - exigida * 12
        pasos.append(
            Paso(
                PASO_COMPENSACION,
                str(compensados),
                "anios",
                f"{texto_tiempo(exceso)} de edad sobre los {exigida}: 1 año de servicios por cada "
                "2 de edad, hasta "
                + ("el año que falta" if faltan == 1 else f"los {faltan} que faltan"),
                NORMA_COMPENSACION,
                fuente_url=URL_RES_98_2006,
            )
        )
    return RequisitosPropios(
        (
            Requisito(
                "Edad",
                edad >= exigida,
                f"{edad} años al cese; se exigen {exigida} ({genero}), "
                "sin compensar con servicios.",
            ),
            Requisito(
                "Servicios docentes",
                alcanzan or compensados == faltan,
                f"{detalle}; se exigen {ANIOS_DOCENTE}, o {ANIOS_DOCENTE_CON_ALUMNOS} con "
                f"al menos {ANIOS_FRENTE_A_ALUMNOS} frente a alumnos.",
            ),
        ),
        tuple(pasos),
        tuple(avisos),
    )


def _compensacion(s: SolicitudHaberInicial, docentes: _Servicios) -> tuple[int, int]:
    """Los años docentes que faltan y los que compensa el exceso sobre la edad docente (T-185). Con
    menos de 10 no compensa: son servicios comunes (Decreto 473/92 art. 2 inc. 4)."""
    faltan = max(0, -(-(docentes.exigidos * 12 - docentes.meses) // 12))
    if docentes.meses < MINIMO_PARA_PRORRATEAR * 12:
        return faltan, 0
    exceso = (
        edad_en_meses(s.afiliado.fecha_nacimiento, s.fecha_cese)
        - EDAD_DOCENTE[s.afiliado.sexo] * 12
    )
    return faltan, min(faltan, max(0, exceso) // 24)


def _alcanza_el_prorrateo(
    s: SolicitudHaberInicial,
    docentes: _Servicios,
    comunes: int,
    clases: ClasesDiferenciales | None,
) -> bool:
    """Si el prorrateo cumple solo. Se prueba aparte: no marca criterios ni deja pasos."""
    with criterios.registrar(aislado=True):
        prueba = _prorrateo(s, docentes, comunes, clases, [], [])
    return all(r.cumple for r in prueba.requisitos)


def _comunes_con_diferenciales(clases: ClasesDiferenciales, docentes: _Servicios) -> int:
    """Los meses que no son docentes ni diferenciales. Los años docentes llegan enteros: si por
    menos de un año no entran, es su redondeo; si no, hay períodos contados dos veces."""
    comunes = clases.meses_fuera - docentes.anios * 12
    if comunes <= -MESES_COMUNES_MINIMOS:
        raise ErrorDeSolicitud(
            "Los años docentes y los servicios diferenciales suman más que los servicios con "
            "aportes. Un período simultáneo cuenta una sola vez: informá como docentes solo los "
            "años que no coinciden con los diferenciales.",
            "regimen_especial.anios_servicios_regimen",
        )
    return max(0, comunes)


def _cuenta_de_la_edad(
    e_gen: int, clases: list[tuple[int, int]], cuenta: Prorrateo
) -> tuple[str, bool]:
    """«60 − (60 − 57) × 12 / 25 − (60 − 50) × 10 / 25», y si la cuenta da meses enteros. `clases`
    son la edad y los años que exige cada régimen."""
    texto, exacta = str(e_gen), Fraction(e_gen * 12)
    for (edad, anios), tiempo in zip(clases, cuenta.considerados, strict=True):
        if tiempo and edad != e_gen:
            meses = tiempo * 12
            suyos = _anios(int(meses)) if meses.denominator == 1 else texto_fraccion(tiempo)
            texto += f" − ({e_gen} − {edad}) × {suyos} / {anios}"
            exacta -= (e_gen - edad) * meses / anios
    return texto, exacta == cuenta.edad_meses


def _prorrateo(
    s: SolicitudHaberInicial,
    docentes: _Servicios,
    comunes: int,
    clases: ClasesDiferenciales | None,
    pasos: list[Paso],
    avisos: list[str],
) -> RequisitosPropios:
    criterios.aplicar(criterios.PRORRATEO_DOCENTE_MIXTO)
    avisos.append(AVISO_PRORRATEO)
    actividades = clases.actividades if clases is not None else ()
    if clases is not None:
        avisos.extend(clases.avisos)
        pasos += clases.pasos
    if actividades:
        criterios.aplicar(criterios.PRORRATEO_DOCENTE_CON_DIFERENCIALES)
        avisos.append(AVISO_CON_DIFERENCIALES)
    if any(x.moratoria and x.con_aportes for x in s.servicios):
        avisos.append(AVISO_MORATORIA)
    n = docentes.exigidos
    e_gen, e_doc = EDAD_GENERAL[s.afiliado.sexo], EDAD_DOCENTE[s.afiliado.sexo]

    # Inc. c: años equivalentes a los 30 del régimen general. Inc. e: sin las fracciones de mes.
    cuenta = prorratear(
        [Tramo(e_doc, n, docentes.meses), *(a.tramo for a in actividades)], comunes, e_gen
    )
    equivalentes = int(cuenta.equivalentes * 12)
    sin_fraccion = ", sin la fracción de mes"
    exactos = cuenta.equivalentes * 12 == equivalentes
    sumandos = [f"{_anios(comunes)} comunes"] if comunes or not actividades else []
    sumandos.append(f"{_anios(docentes.meses)} docentes" + _a_30(n))
    sumandos += [
        f"{_anios(a.tiempo.meses_computados)} diferenciales" + _a_30(a.limites.anios)
        for a in actividades
    ]
    cuenta_servicios = f"{' + '.join(sumandos)} = {texto_tiempo(equivalentes)}"

    # Inc. a: la edad baja en proporción a los años de cada régimen.
    exigida = cuenta.edad_meses
    cuenta_edad, sin_sobra = _cuenta_de_la_edad(
        e_gen, [(e_doc, n), *((a.limites.edad, a.limites.anios) for a in actividades)], cuenta
    )
    edad = edad_en_meses(s.afiliado.fecha_nacimiento, s.fecha_cese)

    # Inc. d y Ley 24.241 art. 19: 2 años de edad sobre la prorrateada compensan 1 de servicios.
    faltan = -(-(ANIOS_GENERALES * 12 - equivalentes) // 12)
    compensados = min(max(0, edad - exigida) // 24, max(0, faltan))

    pasos += [
        Paso(
            PASO_EQUIVALENTES,
            _valor(equivalentes),
            "anios",
            cuenta_servicios + ("" if exactos else sin_fraccion),
            NORMA_PRORRATEO,
            fuente_url=URL_RES_33_2005,
        ),
        *_paso_del_excedente(docentes, actividades, cuenta),
        Paso(
            PASO_EDAD,
            _valor(exigida),
            "anios",
            f"{cuenta_edad} = {texto_tiempo(exigida)}" + ("" if sin_sobra else sin_fraccion),
            NORMA_PRORRATEO,
            fuente_url=URL_RES_33_2005,
        ),
    ]
    detalle = f"{cuenta_servicios} equivalentes"
    if compensados:
        avisos.append(AVISO_COMPENSACION.format(anios=texto_tiempo(compensados * 12)))
        detalle += f", más {compensados} por exceso de edad"
        pasos.append(
            Paso(
                PASO_COMPENSACION,
                str(compensados),
                "anios",
                f"{texto_tiempo(edad - exigida)} de edad sobre los exigidos: 1 año de servicios "
                f"por cada 2 de edad, hasta "
                + ("el año que falta" if faltan == 1 else f"los {faltan} que faltan"),
                f"Ley 24.241 art. 19 · {NORMA_PRORRATEO}",
                fuente_url=URL_RES_33_2005,
            )
        )
    return RequisitosPropios(
        (
            Requisito(
                "Edad",
                edad >= exigida,
                f"{texto_tiempo(edad)} al cese; se exigen {texto_tiempo(exigida)} por el "
                f"prorrateo: {cuenta_edad}" + ("." if sin_sobra else f"{sin_fraccion}."),
            ),
            Requisito(
                "Servicios docentes",
                True,
                f"{docentes.detalle}. No llegan a {n}; para prorratear se exigen "
                f"{MINIMO_PARA_PRORRATEAR}.",
            ),
            Requisito(
                REQUISITO_PRORRATEO_CON_DIFERENCIALES if actividades else REQUISITO_PRORRATEO,
                equivalentes + compensados * 12 >= ANIOS_GENERALES * 12,
                f"{detalle}; se exigen {ANIOS_GENERALES}.",
            ),
        ),
        tuple(pasos),
        tuple(avisos),
    )


def _a_30(anios: int) -> str:
    """El factor que lleva los años de un régimen a los 30 del general."""
    return "" if anios == ANIOS_GENERALES else f" × {ANIOS_GENERALES} / {anios}"


def _paso_del_excedente(docentes: _Servicios, actividades, cuenta: Prorrateo) -> tuple[Paso, ...]:
    """Con diferenciales, los años que pasan de 30 pueden salir también de ellos o de los docentes
    (Decreto 8525/68 art. 16 incs. a y c), y la edad baja menos."""
    computados = [docentes.meses, *(a.tiempo.meses_computados for a in actividades)]
    if all(
        Fraction(meses, 12) == anios
        for meses, anios in zip(computados, cuenta.considerados, strict=True)
    ):
        return ()
    quedan = [f"{texto_fraccion(cuenta.considerados[0])} docentes"] + [
        f"{texto_fraccion(anios)} de {a.nombre[0].lower()}{a.nombre[1:]}"
        for a, anios in zip(actividades, cuenta.considerados[1:], strict=True)
    ]
    sobran = int(cuenta.excedente * 12)
    return (
        Paso(
            PASO_EXCEDENTE,
            _valor(sobran),
            "anios",
            f"{texto_fraccion(cuenta.equivalentes)} − {ANIOS_GENERALES}. Para la edad se "
            "descuentan de los servicios comunes y después del régimen que exige más años y más "
            f"edad. Quedan {'; '.join(quedan)}",
            NORMA_PRORRATEO,
            fuente_url=URL_RES_33_2005,
        ),
    )
