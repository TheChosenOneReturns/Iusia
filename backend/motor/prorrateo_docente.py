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
"""

from dataclasses import dataclass
from decimal import Decimal

from motor import criterios, formato
from motor.regimenes_diferenciales import ANIOS_GENERALES, EDAD_GENERAL, edad_en_meses
from motor.servicios import edad_cumplida, sumar_periodos, unir_periodos
from motor.tipos import (
    Paso,
    Requisito,
    RequisitosPropios,
    SolicitudHaberInicial,
    texto_decimal,
)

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
NORMA_BONIFICACION = (
    "Ley 24.016 art. 3, último párrafo · Res. SSS 33/2005 art. 4 (texto Res. SSS 98/2006)"
)
URL_RES_33_2005 = "https://www.argentina.gob.ar/normativa/nacional/norma-105932/actualizacion"

PASO_BONIFICACION = "Años docentes con la bonificación de 4 por 3"
PASO_EQUIVALENTES = "Años equivalentes (prorrateo docente)"
PASO_EDAD = "Edad exigida (prorrateo docente)"
PASO_COMPENSACION = "Compensación por exceso de edad"
REQUISITO_PRORRATEO = "Prorrateo con servicios comunes"

AVISO_PRORRATEO = (
    "Los años docentes no alcanzan solos y se prorratearon con los demás servicios (Ley 24.016 "
    "art. 3). Cambian los requisitos, no el porcentaje: el suplemento llega al 82 % entero."
)
AVISO_COMPENSACION = (
    "Prorrateo docente: el exceso de edad compensa {anios} de servicios (2 × 1). La Res. SSS "
    "98/2006 lo admite. El texto original de la Res. SSS 33/2005 lo negaba, y la circular "
    "PREV-11-51 de ANSES, hasta enero de 2016."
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
                f", más {_tiempo(self.desfavorables * 4)} por {_tiempo(self.desfavorables * 12)} "
                "en escuelas muy desfavorables o de educación especial: "
                f"{_tiempo(self.meses)}"
            )
        return texto


def _valor(meses: int) -> str:
    return texto_decimal(Decimal(meses) / 12)


def _anios(meses: int) -> str:
    """Para las fórmulas: "16", "10,33"."""
    anios, resto = divmod(meses, 12)
    return formato.decimal_coma(Decimal(_valor(meses))) if resto else str(anios)


def _tiempo(meses: int) -> str:
    """Para los textos: "1 año", "58 años y 2 meses", "4 meses"."""
    anios, resto = divmod(meses, 12)
    partes = []
    if anios or not resto:
        partes.append("1 año" if anios == 1 else f"{anios} años")
    if resto:
        partes.append("1 mes" if resto == 1 else f"{resto} meses")
    return " y ".join(partes)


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
    con_aportes = sumar_periodos(
        unir_periodos([(x.desde, x.hasta) for x in s.servicios if x.con_aportes])
    )
    comunes = con_aportes.anios * 12 + con_aportes.meses - docentes.anios * 12
    if not alcanzan and comunes >= MESES_COMUNES_MINIMOS:
        if docentes.meses >= MINIMO_PARA_PRORRATEAR * 12:
            if docentes.anios < MINIMO_PARA_PRORRATEAR:
                avisos.append(AVISO_MINIMO_CON_BONIFICACION)
            return _prorrateo(s, docentes, comunes, pasos, avisos)
        avisos.append(AVISO_MENOS_DE_10)

    edad = edad_cumplida(s.afiliado.fecha_nacimiento, s.fecha_cese)
    exigida = EDAD_DOCENTE[s.afiliado.sexo]
    genero = "mujer" if s.afiliado.sexo == "mujer" else "varón"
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
                alcanzan,
                f"{docentes.detalle}; se exigen {ANIOS_DOCENTE}, o {ANIOS_DOCENTE_CON_ALUMNOS} con "
                f"al menos {ANIOS_FRENTE_A_ALUMNOS} frente a alumnos.",
            ),
        ),
        tuple(pasos),
        tuple(avisos),
    )


def _prorrateo(
    s: SolicitudHaberInicial,
    docentes: _Servicios,
    comunes: int,
    pasos: list[Paso],
    avisos: list[str],
) -> RequisitosPropios:
    criterios.aplicar(criterios.PRORRATEO_DOCENTE_MIXTO)
    avisos.append(AVISO_PRORRATEO)
    if any(x.moratoria and x.con_aportes for x in s.servicios):
        avisos.append(AVISO_MORATORIA)
    n = docentes.exigidos
    e_gen, e_doc = EDAD_GENERAL[s.afiliado.sexo], EDAD_DOCENTE[s.afiliado.sexo]

    # Inc. c: años equivalentes a los 30 del régimen general. Inc. e: sin las fracciones de mes.
    equivalentes = comunes + docentes.meses * ANIOS_GENERALES // n
    sin_fraccion = ", sin la fracción de mes"
    exactos = docentes.meses * ANIOS_GENERALES % n == 0
    cuenta_servicios = f"{_anios(comunes)} comunes + {_anios(docentes.meses)} docentes"
    if n != ANIOS_GENERALES:
        cuenta_servicios += f" × {ANIOS_GENERALES} / {n}"
    cuenta_servicios += f" = {_tiempo(equivalentes)}"

    # Inc. a: la edad baja en proporción a los años docentes.
    exigida, sobra = divmod(e_gen * 12 * n - (e_gen - e_doc) * docentes.meses, n)
    cuenta_edad = f"{e_gen} − ({e_gen} − {e_doc}) × {_anios(docentes.meses)} / {n}"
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
        Paso(
            PASO_EDAD,
            _valor(exigida),
            "anios",
            f"{cuenta_edad} = {_tiempo(exigida)}" + (sin_fraccion if sobra else ""),
            NORMA_PRORRATEO,
            fuente_url=URL_RES_33_2005,
        ),
    ]
    detalle = f"{cuenta_servicios} equivalentes"
    if compensados:
        avisos.append(AVISO_COMPENSACION.format(anios=_tiempo(compensados * 12)))
        detalle += f", más {compensados} por exceso de edad"
        pasos.append(
            Paso(
                PASO_COMPENSACION,
                str(compensados),
                "anios",
                f"{_tiempo(edad - exigida)} de edad sobre los exigidos: 1 año de servicios "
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
                f"{_tiempo(edad)} al cese; se exigen {_tiempo(exigida)} por el "
                f"prorrateo: {cuenta_edad}" + (f"{sin_fraccion}." if sobra else "."),
            ),
            Requisito(
                "Servicios docentes",
                True,
                f"{docentes.detalle}. No llegan a {n}; para prorratear se exigen "
                f"{MINIMO_PARA_PRORRATEAR}.",
            ),
            Requisito(
                REQUISITO_PRORRATEO,
                equivalentes + compensados * 12 >= ANIOS_GENERALES * 12,
                f"{detalle}; se exigen {ANIOS_GENERALES}.",
            ),
        ),
        tuple(pasos),
        tuple(avisos),
    )
