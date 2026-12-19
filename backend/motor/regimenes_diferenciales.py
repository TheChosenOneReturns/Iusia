"""Regímenes diferenciales y de edad reducida (issue `criterio` #94, pedido #159).

El haber sigue las reglas generales; cambian los requisitos de edad y servicios. Cada actividad del
catálogo (`CATALOGO`) cita la norma de cada una de sus reglas:

- Construcción (Ley 26.494 arts. 1 y 3; Res. SSS 18/2009): 55 años, con la escala transitoria de los
  varones; 300 meses con aportes y 144 meses en la construcción dentro de los 180 meses calendario
  previos al cese. Sin esos 144 meses, prorrateo con los demás servicios (Res. SSS 18/2009 anexo
  ap. 4, sustituido por la Res. SSS 37/2009).
- Rural (Ley 26.727 arts. 78 y 79) y tareas penosas (Decreto 4257/68 arts. 1, 2 y 7): prorrateo
  entre servicios comunes y diferenciales, n_equiv = n_com + n_dif × N_gen / N_dif, que tiene que
  llegar a N_gen, y E = E_gen − (E_gen − E_dif) × mín(1; n_dif / N_dif).
- Aeronavegantes y Antártida (Decreto 4257/68 arts. 3 y 4): el mismo prorrateo, con el tiempo
  bonificado por las horas de vuelo o doble (motor/computo_diferencial.py). Ese tiempo vale para los
  requisitos y no suma a la PC ni a la PAP (criterio, #94).
- Discapacidad (Ley 20.475 art. 2) y ceguera (Ley 20.888 art. 1): requisitos propios sobre todos
  los servicios con aportes. En ceguera, 45 años de edad o 20 de servicios («y/o»), con servicios
  con aportes (trámite de ANSES).

Las ventanas (180 meses en construcción, 120 en la Ley 20.475) terminan en el cese o en la
solicitud (`fecha_solicitud`), la que da más meses en el régimen; con empate, el cese.

Cada actividad tiene su modalidad (`modalidad`): los servicios del régimen tienen que ser de esa
modalidad, y la moratoria no acredita trabajo diferencial (Ley 27.705 arts. 7 y 17).

En el prorrateo rural, el exceso de edad sobre la edad exigida compensa 2 a 1 los años
equivalentes que faltan (Ley 24.241 art. 19, supletoria por la Ley 26.727 art. 82; criterio del
instructivo PREV-11-32 citado en #94). Las demás normas no compensan: si no se cumplen los
requisitos del régimen, `con_regimen_general` toma los del régimen general (Ley 24.241 art. 19),
que compensan 2 años de edad excedente por 1 de servicios faltantes.

Cada día con aportes cuenta una sola vez, y un período común y diferencial simultáneo cuenta en el
régimen. Sin una actividad del catálogo, tareas penosas, discapacidad y ceguera usan la edad y los
años que declara el usuario, con prorrateo.

Acá está el caso de una sola actividad. Con más de una, `motor/varias_actividades.py`.
"""

import calendar
from dataclasses import dataclass, replace
from datetime import date, timedelta
from decimal import ROUND_CEILING, ROUND_DOWN, ROUND_HALF_UP, ROUND_UP, Decimal
from typing import get_args

from motor import criterios, formato, nombres
from motor.computo_diferencial import (
    ANIOS_GENERALES,
    CATEGORIAS_VUELO,
    DIAS_POR_MES,
    CategoriaVuelo,
    anios_equivalentes_de,
    bonificacion_por_vuelo,
    texto_dias,
)
from motor.servicios import Periodo, sumar_periodos, unir_periodos
from motor.tipos import (
    CENTAVO,
    ActividadComputada,
    ActividadDiferencial,
    ErrorDeSolicitud,
    MetodoDiferencial,
    ModalidadDiferencial,
    Paso,
    RegimenDiferencial,
    Requisito,
    ResultadoRegimenDiferencial,
    Servicio,
    Sexo,
    SolicitudHaberInicial,
    texto_decimal,
)
from tablas.actividades_diferenciales import FilaActividad, tabla_actividades_diferenciales

EDAD_GENERAL = {"mujer": 60, "varon": 65}
MESES_CONSTRUCCION = 300
VENTANA_CONSTRUCCION = 180
MINIMO_EN_VENTANA = 144
"""El 80 % de los últimos 180 meses (Ley 26.494 art. 1)."""
VENTANA_DISCAPACIDAD = 120
"""Los 10 años inmediatamente anteriores al cese (Ley 20.475 art. 2)."""
INICIO_LEY_26494 = date(2009, 5, 1)
ESCALA_CONSTRUCCION = (
    (date(2010, 5, 1), 60),
    (date(2011, 5, 1), 57),
    (date(2012, 5, 1), 56),
)
"""Ley 26.494 art. 3: edad de los varones para ceses anteriores a cada fecha; después, 55."""

FUENTE_BO = "Boletín Oficial"
URL_LEY_24241 = "https://www.argentina.gob.ar/normativa/nacional/ley-24241-639/actualizacion"
URL_LEY_26494 = "https://www.argentina.gob.ar/normativa/nacional/ley-26494-152510/texto"
URL_RES_18_2009 = (
    "https://servicios.infoleg.gob.ar/infolegInternet/anexos/150000-154999/154622/texact.htm"
)
URL_RES_37_2009 = "https://www.argentina.gob.ar/normativa/nacional/norma-160545/texto"
URL_LEY_26727 = "https://www.argentina.gob.ar/normativa/nacional/192152/texto"
URL_DECRETO_4257 = (
    "https://www.argentina.gob.ar/normativa/nacional/decreto-4257-1968-170834/actualizacion"
)
URL_HORAS_DE_VUELO = (
    "https://www.argentina.gob.ar/anac/personal-aeronautico/foliado-de-libro-de-vuelo/"
    "certificaciones-de-horas-de-vuelo"
)
URL_LEY_20475 = "https://www.argentina.gob.ar/normativa/nacional/norma-42429/texto"
URL_LEY_20888 = "https://www.argentina.gob.ar/normativa/nacional/ley-20888-109620/texto"
URL_TRAMITE_CEGUERA = (
    "https://www.argentina.gob.ar/servicio/solicitar-la-jubilacion-para-trabajadores-con-ceguera"
)
URL_LEY_27705 = "https://www.argentina.gob.ar/normativa/nacional/ley-27705-380615/texto"
URL_RES_434_2002 = "https://www.argentina.gob.ar/normativa/nacional/norma-75332/texto"
URL_RES_759_2010 = "https://www.argentina.gob.ar/normativa/nacional/norma-170524/texto"
URL_RES_897_2015 = "https://www.argentina.gob.ar/normativa/nacional/norma-252225/texto"
URL_RES_1416_2023 = "https://www.boletinoficial.gob.ar/detalleAviso/primera/298213/20231110"
NOMBRE_MODALIDAD = {"dependencia": "en relación de dependencia", "autonomo": "como autónomo"}
NORMA_MORATORIA = "Ley 27.705 arts. 7 y 17 (criterio, issue #94)"

NORMA_SUBSIDIARIA = "Res. SSS 18/2009 anexo ap. 4, sustituido por la Res. SSS 37/2009"
NORMA_VENTANA = "Ley 26.494 art. 1 · Res. SSS 18/2009 anexo ap. 4"
NORMA_INSALUBRIDAD = (
    "Decreto 4257/68 art. 1 · Res. MTEySS 434/2002 (criterio judicial: CSJN, Moyano; issue #94)"
)
CON_DECLARACION: tuple[ActividadDiferencial, ...] = ("decreto_4257_art1_b", "decreto_4257_art1_f")
"""Actividades del catálogo que dependen de una declaración de insalubridad (Decreto 4257/68
art. 1 incs. b y f). Sin actividad del catálogo, también vale con `requisitos_diferenciales`."""
AERONAVEGANTES: ActividadDiferencial = "decreto_4257_art3"
ANTARTIDA: ActividadDiferencial = "decreto_4257_art4"
NORMA_BONIFICACION = "Decreto 4257/68 art. 3"
NORMA_ANTARTIDA = "Decreto 4257/68 art. 4"

AVISO_DECLARADO = (
    "Régimen diferencial: el régimen de cada servicio fue declarado por el usuario; "
    "la API no verifica la actividad."
)
AVISO_EDAD_PRORRATEADA = (
    "La edad exigida se prorrateó con la misma proporción que los servicios: la fórmula está "
    "pendiente de revisión (issue #94)."
)
AVISO_REQUISITOS_DECLARADOS = (
    "La edad y los años del régimen diferencial fueron declarados por el usuario, sin una "
    "actividad del catálogo (GET /v1/regimenes-diferenciales)."
)
AVISO_SIMULTANEOS = (
    "Hay períodos simultáneos en servicios comunes y diferenciales: se contaron en el régimen "
    "diferencial (issue #94)."
)
AVISO_SUBSIDIARIA = (
    "Construcción: no hay 144 meses en la construcción dentro de los 180 meses calendario previos "
    f"al cese, así que se prorratea con los demás servicios ({NORMA_SUBSIDIARIA})."
)
AVISO_DISCAPACIDAD = (
    "Ley 20.475: la disminución de más del 33 % no se verifica. Los 10 años previos al cese o a la "
    "solicitud se toman de los servicios marcados en el régimen y tienen que cubrirlos enteros "
    "(issue #94)."
)
AVISO_CEGUERA = (
    "Ley 20.888: la ceguera y cuándo se adquirió no se verifican. Si es adquirida, se declara que "
    "fue al menos 5 años antes de llegar a los 45 años o a los 20 de servicios (art. 2) o, si fue "
    "después, que se prolonga 2 años continuos (art. 3)."
)
AVISO_COMPENSACION_RURAL = (
    "Prorrateo rural: el exceso de edad sobre la edad exigida compensa {anios} de servicios "
    "(2 × 1, Ley 24.241 art. 19), como en el ejemplo de alternancia del instructivo PREV-11-32 "
    "de ANSES citado en #94; el instructivo no se leyó en su texto oficial."
)
AVISO_POR_REGIMEN_GENERAL = (
    "No se cumplen los requisitos del régimen diferencial, pero sí los del régimen general "
    "(Ley 24.241 art. 19), con los servicios diferenciales como comunes."
)
AVISO_NI_REGIMEN_GENERAL = (
    "Tampoco se cumplen los requisitos del régimen general (Ley 24.241 art. 19), ni con la "
    "compensación por exceso de edad."
)
AVISO_INSALUBRIDAD = (
    "Insalubridad: {meses} de servicios del régimen son anteriores a la declaración de "
    "insalubridad y se computaron igual, como admitió la CSJN en Moyano. En sede administrativa "
    "pueden computarse solo desde la declaración (criterio, issue #94)."
)
AVISO_SIN_HORAS_DE_VUELO = (
    "Aeronavegantes: no se cargaron horas de vuelo, así que no hay años de bonificación "
    "(Decreto 4257/68 art. 3)."
)
AVISO_HORAS_DE_VUELO = (
    "Aeronavegantes: solo valen las horas de vuelo que certifica la autoridad aeronáutica; la API "
    "no las verifica. Los años que suman cuentan para los requisitos, no para la PC ni la PAP: el "
    "haber es el del régimen común (Decreto 4257/68 art. 6). El certificado de horas para ANSES "
    "separa las de antes y después del 30/06/1994, el corte entre la PC y la PAP: compará los años "
    "con la liquidación (criterio, issue #94)."
)
AVISO_TOPE_DE_BONIFICACION = (
    "La bonificación por horas de vuelo llegó al tope del 50 % y quedó en {dias}, como en el "
    "ejemplo de la Circular ANSeS 62/93, que se leyó en una copia no oficial. Con la letra del "
    "decreto serían {literal}, tanto como el tiempo simple (criterio, issue #94)."
)
AVISO_ANTARTIDA = (
    "Antártida e Islas del Atlántico Sur: el tiempo doble cuenta para los requisitos, también para "
    "prorratear la edad, y no suma a la PC ni a la PAP. Ninguna norma leída lo aclara (criterio, "
    "issue #94)."
)


# --- Catálogo ---------------------------------------------------------------------------------


@dataclass(frozen=True)
class Regla:
    regla: str
    norma: str
    fuente_url: str

    def a_contrato(self) -> dict:
        return {"regla": self.regla, "norma": self.norma, "fuente_url": self.fuente_url}


@dataclass(frozen=True)
class Actividad:
    """Una actividad del catálogo (esquema ActividadDiferencialDetalle)."""

    codigo: ActividadDiferencial
    regimen: RegimenDiferencial
    actividad: str
    edad_varon: int
    edad_mujer: int
    anios: int
    metodo: MetodoDiferencial
    norma: str
    fuente_url: str
    reglas: tuple[Regla, ...]
    modalidad: ModalidadDiferencial = "dependencia"
    """Modalidad de los servicios del régimen (`Servicio.tipo`), o `cualquiera`."""
    anios_mujer: int | None = None
    """Años de la mujer, si difieren de `anios` (que son los del varón)."""
    sexos: tuple[Sexo, ...] | None = None
    """Solo para estos sexos; None, para los dos."""
    contribucion: Regla | None = None
    """Contribución adicional del empleador (o aporte del autónomo), informativa."""
    prueba: tuple[Regla, ...] = ()
    """Cómo se acreditan los servicios del régimen, donde la norma lo dice."""
    norma_prorrateo: str | None = None
    """Norma que cita el prorrateo; sin ella, `norma`."""
    bonificacion: tuple[CategoriaVuelo, ...] = ()
    """Solo en aeronavegantes: las horas de vuelo que suman un año, por función."""

    def edad(self, sexo: Sexo) -> int:
        return self.edad_varon if sexo == "varon" else self.edad_mujer

    def anios_de(self, sexo: Sexo) -> int:
        return self.anios_mujer if sexo == "mujer" and self.anios_mujer else self.anios

    def a_contrato(self) -> dict:
        contrato = {
            "codigo": self.codigo,
            "regimen": self.regimen,
            "actividad": self.actividad,
            "edad_varon": self.edad_varon,
            "edad_mujer": self.edad_mujer,
            "anios_servicios": self.anios,
        }
        if self.anios_mujer is not None:
            contrato["anios_servicios_mujer"] = self.anios_mujer
        if self.sexos is not None:
            contrato["sexos"] = list(self.sexos)
        contrato |= {
            "metodo": self.metodo,
            "modalidad": self.modalidad,
            "norma": self.norma,
            "fuente_url": self.fuente_url,
            "reglas": [r.a_contrato() for r in self.reglas],
        }
        if self.contribucion is not None:
            contrato["contribucion_adicional"] = self.contribucion.a_contrato()
        if self.prueba:
            contrato["prueba"] = [r.a_contrato() for r in self.prueba]
        if self.bonificacion:
            contrato["bonificacion_horas_vuelo"] = [c.a_contrato() for c in self.bonificacion]
        return contrato


def _sin_moratoria() -> Regla:
    return Regla(
        "Los meses regularizados por moratoria no acreditan servicios en el régimen: un servicio "
        "con moratoria y régimen diferencial responde 422. Esos meses cuentan solo para el mínimo "
        "de servicios del régimen general",
        NORMA_MORATORIA,
        URL_LEY_27705,
    )


def _compensacion(norma: str = "Ley 24.241 art. 19") -> Regla:
    return Regla(
        "La norma del régimen no compensa el exceso de edad con la falta de servicios. Si no se "
        "cumplen sus requisitos, se evalúa el régimen general: 65 años (varón) o 60 (mujer) y 30 "
        "de servicios, con 2 años de edad excedente por 1 de servicios faltantes.",
        norma,
        URL_LEY_24241,
    )


PRUEBA_4257 = Regla(
    "El carácter diferencial de los servicios consta en la certificación de servicios del "
    "empleador",
    "Decreto 4257/68 art. 10",
    URL_DECRETO_4257,
)
PRORRATEO_4257 = Regla(
    "Con tareas de otra naturaleza, prorrateo de la edad y los servicios",
    "Decreto 4257/68 art. 7",
    URL_DECRETO_4257,
)
CONTRIBUCION_4257 = Regla(
    "Contribución patronal adicional de 2 puntos, que el Decreto 633/2018 restablece",
    "Decreto 4257/68 art. 9 · Decreto 633/2018 art. 1 y anexo",
    URL_DECRETO_4257,
)
PRUEBA_DECLARACION = Regla(
    "La declaración de insalubridad la dicta la administración del trabajo de la provincia o de la "
    "Ciudad de Buenos Aires donde está el establecimiento, con un dictamen técnico fundado",
    "Res. MTEySS 434/2002, texto de la Res. MTEySS 860/2002",
    URL_RES_434_2002,
)


def _tareas_penosas(
    codigo: ActividadDiferencial,
    articulo: int,
    inciso: str,
    actividad: str,
    extra: str = "",
    prueba: tuple[Regla, ...] = (),
) -> Actividad:
    edad_varon, edad_mujer, anios = (55, 52, 30) if articulo == 1 else (50, 50, 25)
    norma = f"Decreto 4257/68 art. {articulo} inc. {inciso}){extra}"
    edades = (
        f"{edad_varon} años (varón) o {edad_mujer} (mujer)"
        if edad_varon != edad_mujer
        else f"{edad_varon} años"
    )
    return Actividad(
        codigo=codigo,
        regimen="tareas_penosas",
        actividad=actividad,
        edad_varon=edad_varon,
        edad_mujer=edad_mujer,
        anios=anios,
        metodo="prorrateo",
        norma=norma,
        fuente_url=URL_DECRETO_4257,
        reglas=(
            Regla(
                f"{edades} y {anios} de servicios, en tareas habituales", norma, URL_DECRETO_4257
            ),
            PRORRATEO_4257,
            Regla(
                "Tareas en relación de dependencia: los servicios del régimen como autónomo "
                "responden 422 (criterio, issue #94)",
                "Decreto 4257/68",
                URL_DECRETO_4257,
            ),
            _sin_moratoria(),
            _compensacion(),
        ),
        contribucion=CONTRIBUCION_4257,
        prueba=(PRUEBA_4257, *prueba),
        norma_prorrateo=f"{norma} y art. 7",
    )


def _con_tiempo_bonificado(
    codigo: ActividadDiferencial,
    articulo: int,
    actividad: str,
    edad: int,
    reglas: tuple[Regla, ...],
    prueba: tuple[Regla, ...] = (),
    bonificacion: tuple[CategoriaVuelo, ...] = (),
) -> Actividad:
    """Los arts. 3 y 4 del Decreto 4257/68: 30 años de servicios, con un cómputo propio."""
    norma = f"Decreto 4257/68 art. {articulo}"
    return Actividad(
        codigo=codigo,
        regimen="tareas_penosas",
        actividad=actividad,
        edad_varon=edad,
        edad_mujer=edad,
        anios=30,
        metodo="prorrateo",
        norma=norma,
        fuente_url=URL_DECRETO_4257,
        reglas=(
            Regla(f"{edad} años y 30 de servicios", norma, URL_DECRETO_4257),
            *reglas,
            PRORRATEO_4257,
            Regla(
                "El haber es el del régimen común: el tiempo bonificado no suma a la PC ni a la "
                "PAP (criterio, issue #94)",
                "Decreto 4257/68 art. 6",
                URL_DECRETO_4257,
            ),
            Regla(
                "Tareas en relación de dependencia: los servicios del régimen como autónomo "
                "responden 422",
                "Decreto 4257/68 art. 5",
                URL_DECRETO_4257,
            ),
            _sin_moratoria(),
            _compensacion(),
        ),
        contribucion=CONTRIBUCION_4257,
        prueba=(PRUEBA_4257, *prueba),
        norma_prorrateo=f"Decreto 4257/68 arts. {articulo} y 7",
        bonificacion=bonificacion,
    )


def _ley_20475(
    codigo: ActividadDiferencial, edad: int, como: str, modalidad: ModalidadDiferencial
) -> Actividad:
    return Actividad(
        codigo=codigo,
        regimen="discapacidad",
        actividad=f"Persona con una disminución de más del 33 % de su capacidad, {como}",
        edad_varon=edad,
        edad_mujer=edad,
        anios=20,
        metodo="requisitos_propios",
        norma="Ley 20.475 art. 2",
        fuente_url=URL_LEY_20475,
        reglas=(
            Regla(
                f"{edad} años de edad y 20 de servicios, {como}", "Ley 20.475 art. 2", URL_LEY_20475
            ),
            Regla(
                "Servicios en estado de disminución durante los 10 años inmediatamente anteriores "
                "al cese o a la solicitud (la ventana que da más meses)",
                "Ley 20.475 arts. 1 y 2",
                URL_LEY_20475,
            ),
            Regla(
                f"Los servicios del régimen tienen que ser {como}; con servicios en las dos "
                "modalidades, la API no decide qué edad rige (422)",
                "Ley 20.475 art. 2",
                URL_LEY_20475,
            ),
            _sin_moratoria(),
            _compensacion(),
        ),
        modalidad=modalidad,
        prueba=(
            Regla(
                "La disminución de más del 33 % de la capacidad la certifica una autoridad "
                "sanitaria oficial",
                "Ley 20.475 art. 1",
                URL_LEY_20475,
            ),
        ),
    )


# Actividades por decreto de la tabla (anexo del Decreto 633/2018 y afines): reglas que no son
# columnas de la tabla.
REGLA_AVES = Regla(
    "La Res. MTEySS 759/2010 equipara al personal de las plantas procesadoras de aves",
    "Res. MTEySS 759/2010",
    URL_RES_759_2010,
)
REGLAS_DE_TABLA: dict[str, tuple[Regla, ...]] = {
    "decreto_937_74": (
        Regla(
            "La Res. MTEySS 1416/2023 aprueba un nomenclador enunciativo de los puestos "
            "comprendidos",
            "Res. MTEySS 1416/2023",
            URL_RES_1416_2023,
        ),
    ),
    "decreto_3555_72": (REGLA_AVES,),
    "decreto_8746_72": (REGLA_AVES,),
}
PRUEBA_DE_TABLA: dict[str, tuple[Regla, ...]] = {
    "decreto_2136_74": (
        Regla(
            "Las tareas comprendidas son las que detalla la Res. MTEySS 897/2015, y el empleador "
            "consigna «servicios diferenciales» en las certificaciones de servicios y en las "
            "declaraciones juradas",
            "Res. MTEySS 897/2015",
            URL_RES_897_2015,
        ),
    ),
}


def _familia(codigo: str) -> str:
    """El código sin la modalidad: ley_20740_autonomo y ley_20740_dependencia son ley_20740."""
    return codigo.removesuffix("_dependencia").removesuffix("_autonomo")


def _limites_de_tabla(fila: FilaActividad) -> str:
    v = f"{fila.edad_varon} años y {fila.anios_varon} de servicios"
    m = f"{fila.edad_mujer} años y {fila.anios_mujer} de servicios"
    if fila.sexos == ("mujer",):
        return f"Solo mujeres: {m}"
    if fila.sexos == ("varon",):
        return f"Solo varones: {v}"
    if fila.anios_varon != fila.anios_mujer:
        return f"Varón: {v}; mujer: {m}"
    if fila.edad_varon != fila.edad_mujer:
        return (
            f"{fila.edad_varon} años (varón) o {fila.edad_mujer} (mujer) y {fila.anios_varon} de "
            "servicios"
        )
    return v


def _de_tabla(fila: FilaActividad, filas: tuple[FilaActividad, ...]) -> Actividad:
    """Una actividad de actividades_diferenciales.csv: tareas penosas, con prorrateo."""
    if fila.codigo not in get_args(ActividadDiferencial):
        raise ValueError(f"{fila.codigo} no está en ActividadDiferencial (motor/tipos.py).")
    con_hermana = any(
        f.codigo != fila.codigo and _familia(f.codigo) == _familia(fila.codigo) for f in filas
    )
    otra = NOMBRE_MODALIDAD["autonomo" if fila.modalidad == "dependencia" else "dependencia"]
    regla_modalidad = f"Servicios del régimen {NOMBRE_MODALIDAD[fila.modalidad]}"
    if con_hermana:
        regla_modalidad += f"; los prestados {otra} van con la actividad de esa modalidad"
    else:
        regla_modalidad += f": los servicios del régimen {otra} responden 422"
    if fila.sexos is not None:
        otro = "varón" if fila.sexos == ("mujer",) else "mujer"
        regla_sexos = (
            Regla(
                f"Con un afiliado {otro}, la solicitud responde 422", fila.norma, fila.fuente_url
            ),
        )
    else:
        regla_sexos = ()
    return Actividad(
        codigo=fila.codigo,
        regimen="tareas_penosas",
        actividad=fila.actividad,
        edad_varon=fila.edad_varon,
        edad_mujer=fila.edad_mujer,
        anios=fila.anios_varon,
        anios_mujer=fila.anios_mujer if fila.anios_mujer != fila.anios_varon else None,
        sexos=fila.sexos,
        metodo="prorrateo",
        norma=fila.norma,
        fuente_url=fila.fuente_url,
        modalidad=fila.modalidad,
        reglas=(
            Regla(f"{_limites_de_tabla(fila)}, en tareas habituales", fila.norma, fila.fuente_url),
            *regla_sexos,
            Regla(
                "Con tareas de otra naturaleza, prorrateo de la edad y los servicios",
                fila.norma_prorrateo,
                fila.fuente_url,
            ),
            Regla(regla_modalidad, fila.norma, fila.fuente_url),
            *REGLAS_DE_TABLA.get(fila.codigo, ()),
            _sin_moratoria(),
            _compensacion(),
        ),
        contribucion=(
            Regla(fila.contribucion, fila.contribucion_norma, fila.contribucion_url)
            if fila.contribucion
            else None
        ),
        prueba=PRUEBA_DE_TABLA.get(fila.codigo, ()),
        norma_prorrateo=fila.norma_prorrateo,
    )


_CATALOGO = (
    Actividad(
        codigo="ley_26494",
        regimen="construccion",
        actividad="Trabajador de la industria de la construcción (Ley 22.250 art. 1 inc. c)",
        edad_varon=55,
        edad_mujer=55,
        anios=25,
        metodo="requisitos_propios",
        norma="Ley 26.494 art. 1",
        fuente_url=URL_LEY_26494,
        reglas=(
            Regla(
                "55 años sin distinción de sexo y 300 meses con aportes, con el 80 % de los "
                "últimos 180 meses en la construcción",
                "Ley 26.494 art. 1",
                URL_LEY_26494,
            ),
            Regla(
                "Varones: 60 años para ceses del 01/05/2009 al 30/04/2010, 57 hasta el "
                "30/04/2011, 56 hasta el 30/04/2012 y 55 desde el 01/05/2012",
                "Ley 26.494 art. 3",
                URL_LEY_26494,
            ),
            Regla(
                "Los 180 meses son los meses calendario previos al cese o a la solicitud (la "
                "ventana que da más meses): hacen falta 144 con servicios en la construcción, y "
                "los meses sin servicios cuentan como faltantes",
                f"{NORMA_VENTANA} («12 años dentro de los últimos 15»)",
                URL_RES_18_2009,
            ),
            Regla(
                "Trabajador de la construcción en relación de dependencia",
                "Ley 26.494 art. 1 · Ley 22.250 art. 1 inc. c",
                URL_LEY_26494,
            ),
            Regla(
                "Sin esos 144 meses, o con la construcción en períodos anteriores, prorrateo con "
                "los demás servicios: 55 años y 25 de servicios para la construcción",
                NORMA_SUBSIDIARIA,
                URL_RES_37_2009,
            ),
            _sin_moratoria(),
            _compensacion(),
        ),
        contribucion=Regla(
            "Contribución patronal adicional escalonada: 2 %, 3 %, 4 % y, desde el cuarto año, 5 %",
            "Ley 26.494 art. 2",
            URL_LEY_26494,
        ),
        prueba=(
            Regla(
                "La constancia del IERIC y los registros de la UOCRA y de su obra social; como "
                "prueba supletoria, la libreta del fondo de desempleo hasta el 31/03/2009 y la "
                "credencial del IERIC después",
                "Res. SSS 18/2009",
                URL_RES_18_2009,
            ),
        ),
    ),
    Actividad(
        codigo="ley_26727",
        regimen="rural",
        actividad="Trabajador agrario (Ley 26.727)",
        edad_varon=57,
        edad_mujer=57,
        anios=25,
        metodo="prorrateo",
        norma="Ley 26.727 arts. 78 y 79",
        fuente_url=URL_LEY_26727,
        reglas=(
            Regla(
                "57 años sin distinción de sexo y 25 de servicios con aportes",
                "Ley 26.727 art. 78",
                URL_LEY_26727,
            ),
            Regla(
                "Con actividades de otra naturaleza, prorrateo en función de los límites de edad y "
                "de servicios de cada clase",
                "Ley 26.727 art. 79",
                URL_LEY_26727,
            ),
            Regla(
                "Trabajador agrario en relación de dependencia (régimen de trabajo agrario)",
                "Ley 26.727 art. 1",
                URL_LEY_26727,
            ),
            _sin_moratoria(),
            Regla(
                "El exceso de edad sobre la edad exigida, también la prorrateada, compensa los "
                "años equivalentes que faltan: 2 años de edad por 1 de servicios. Si igual no se "
                "cumplen, se evalúa el régimen general",
                "Ley 26.727 art. 82 · Ley 24.241 art. 19 (criterio: instructivo PREV-11-32, #94)",
                URL_LEY_24241,
            ),
        ),
        contribucion=Regla(
            "Contribución patronal adicional de 2 puntos", "Ley 26.727 art. 80", URL_LEY_26727
        ),
    ),
    _tareas_penosas(
        "decreto_4257_art1_a",
        1,
        "a",
        "Contacto directo con enfermos en leprosarios, salas de infecciosos o establecimientos "
        "psiquiátricos",
    ),
    _tareas_penosas(
        "decreto_4257_art1_b",
        1,
        "b",
        "Cámaras frías, en tareas declaradas insalubres",
        prueba=(PRUEBA_DECLARACION,),
    ),
    _tareas_penosas(
        "decreto_4257_art1_c",
        1,
        "c",
        "Personal ferroviario de conducción: maquinista, foguista, cambista, capataz de cambista o "
        "aspirante",
    ),
    _tareas_penosas(
        "decreto_4257_art1_d",
        1,
        "d",
        "Conductor de transporte colectivo de pasajeros en líneas regulares",
    ),
    _tareas_penosas(
        "decreto_4257_art1_e",
        1,
        "e",
        "Minería a cielo abierto, con extracción directa de productos mineros",
    ),
    _tareas_penosas(
        "decreto_4257_art1_f",
        1,
        "f",
        "Lugares o ambientes declarados insalubres por la autoridad nacional",
        prueba=(PRUEBA_DECLARACION,),
    ),
    _tareas_penosas(
        "decreto_4257_art2_a",
        2,
        "a",
        "Laminación, acería y fundición manual o semimanual, en ambientes de alta temperatura",
        ", sustituido por el Decreto 2338/69",
    ),
    _tareas_penosas("decreto_4257_art2_b", 2, "b", "Minas subterráneas"),
    _con_tiempo_bonificado(
        "decreto_4257_art3",
        3,
        "Aeronavegante: tripulación con función aeronáutica, instructores, inspectores y personal "
        "auxiliar de a bordo",
        50,
        (
            Regla(
                "Las horas de vuelo suman años de servicios: uno cada 400, 600, 620, 775 o 1.000 "
                "horas, según la función",
                "Decreto 4257/68 art. 3 incs. a) a e)",
                URL_DECRETO_4257,
            ),
            Regla(
                "La bonificación no puede pasar del 50 % del total computado, y una fracción mayor "
                "de seis meses no vale un año. El tope se calcula como en el ejemplo de la "
                "Circular ANSeS (GP) 62/93, leída en una copia no oficial (criterio, issue #94)",
                "Decreto 4257/68 art. 3",
                URL_DECRETO_4257,
            ),
        ),
        prueba=(
            Regla(
                "Las horas de vuelo valen si las certifica la autoridad aeronáutica (ANAC)",
                "Decreto 4257/68 art. 3",
                URL_HORAS_DE_VUELO,
            ),
        ),
        bonificacion=CATEGORIAS_VUELO,
    ),
    _con_tiempo_bonificado(
        "decreto_4257_art4",
        4,
        "Personal que se desempeña en la Antártida e Islas del Atlántico Sur",
        55,
        (
            Regla(
                "El tiempo de servicios se computa como doble",
                "Decreto 4257/68 art. 4",
                URL_DECRETO_4257,
            ),
        ),
    ),
    *(
        _de_tabla(fila, tabla_actividades_diferenciales())
        for fila in tabla_actividades_diferenciales()
    ),
    _ley_20475("ley_20475_dependencia", 45, "en relación de dependencia", "dependencia"),
    _ley_20475("ley_20475_autonomo", 50, "como trabajador autónomo", "autonomo"),
    Actividad(
        codigo="ley_20888",
        regimen="ceguera",
        actividad="Persona con ceguera",
        edad_varon=45,
        edad_mujer=45,
        anios=20,
        metodo="requisitos_propios",
        norma="Ley 20.888 art. 1",
        fuente_url=URL_LEY_20888,
        reglas=(
            Regla(
                "45 años de edad o 20 de servicios: la ley dice «y/o», así que alcanza con uno de "
                "los dos",
                "Ley 20.888 art. 1",
                URL_LEY_20888,
            ),
            Regla(
                "Con la edad no hace falta completar los 20 años, pero sí tener servicios con "
                "aportes; vale en relación de dependencia y como autónomo",
                "Trámite de ANSES «Solicitar la jubilación para trabajadores con ceguera»",
                URL_TRAMITE_CEGUERA,
            ),
            Regla(
                "Ceguera congénita; adquirida al menos 5 años antes de llegar a los 45 años o a "
                "los 20 de servicios (art. 2), o después, si se prolonga 2 años continuos "
                "(art. 3). La persona lo declara",
                "Ley 20.888 arts. 1 a 3",
                URL_LEY_20888,
            ),
            _sin_moratoria(),
            _compensacion(),
        ),
        modalidad="cualquiera",
    ),
)
CATALOGO: dict[str, Actividad] = {a.codigo: a for a in _CATALOGO}
POR_DEFECTO: dict[str, ActividadDiferencial] = {"construccion": "ley_26494", "rural": "ley_26727"}
"""Regímenes con requisitos fijos: la actividad del catálogo se usa aunque no llegue."""

NORMA_DECLARADA = {
    "tareas_penosas": "Decreto 4257/68",
    "discapacidad": "Ley 20.475",
    "ceguera": "Ley 20.888",
}


@dataclass(frozen=True)
class DiferencialAplicado:
    resultado: ResultadoRegimenDiferencial
    requisitos: tuple[Requisito, ...]
    pasos: tuple[Paso, ...]
    """Van después de "Años computados" en la trazabilidad."""
    advertencias: tuple[str, ...]
    equivalencia: tuple[tuple[Servicio, ...], int] | None = None
    """Los servicios y los años del régimen para el reclamo por los años equivalentes en la PC y la
    PAP (motor/equivalencia_diferencial.py); None si no corresponde."""


# --- Períodos ---------------------------------------------------------------------------------


def meses_de(periodos: list[Periodo]) -> int:
    total = sumar_periodos(periodos)
    return total.anios * 12 + total.meses


def restar(base: list[Periodo], quitar: list[Periodo]) -> list[Periodo]:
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


def intersecar(a: list[Periodo], b: list[Periodo]) -> list[Periodo]:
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


def inicio_de_ventana(cese: date, meses: int) -> date:
    """Primer día de los `meses` meses calendario que terminan el día del cese."""
    return _restar_meses(cese + timedelta(days=1), meses)


# --- Textos -----------------------------------------------------------------------------------


def texto_anios(meses: int) -> str:
    """Años de unos meses, con hasta dos decimales y coma: "15", "15,5", "8,33"."""
    valor = (Decimal(meses) / 12).quantize(CENTAVO, ROUND_HALF_UP).normalize()
    return format(valor, "f").replace(".", ",")


def con_coma(valor: Decimal) -> str:
    return texto_decimal(valor).replace(".", ",")


def texto_edad(meses: int) -> str:
    anios, resto = divmod(meses, 12)
    if resto == 0:
        return f"{anios} años"
    return f"{anios} años y {resto} {'mes' if resto == 1 else 'meses'}"


def edad_en_meses(nacimiento: date, al: date) -> int:
    meses = (al.year - nacimiento.year) * 12 + al.month - nacimiento.month
    return meses - 1 if al.day < nacimiento.day else meses


# --- Límites ----------------------------------------------------------------------------------


def tiene_diferenciales(servicios) -> bool:
    """Si algún servicio está marcado en un régimen diferencial."""
    return any(s.regimen_diferencial for s in servicios)


def edad_construccion(sexo: Sexo, cese: date) -> int:
    """Edad de la Ley 26.494 para un cese: 55, con la escala del art. 3 para los varones."""
    if cese < INICIO_LEY_26494:
        raise ErrorDeSolicitud(
            "La Ley 26.494 rige para ceses desde el 01/05/2009: antes, los servicios en la "
            "construcción son comunes.",
            "fecha_cese",
        )
    if sexo == "varon":
        for hasta, edad in ESCALA_CONSTRUCCION:
            if cese < hasta:
                return edad
    return 55


def _detalle_edad_construccion(sexo: Sexo, cese: date, edad: int) -> str:
    if cese >= ESCALA_CONSTRUCCION[-1][0]:
        return f"se exigen {edad}, sin distinción de sexo"
    if sexo == "mujer":
        return f"se exigen {edad} (Ley 26.494 art. 3, mujeres desde el 01/05/2009)"
    desde = INICIO_LEY_26494
    for hasta, _ in ESCALA_CONSTRUCCION:
        if cese < hasta:
            break
        desde = hasta
    return (
        f"se exigen {edad} (Ley 26.494 art. 3, ceses de varones del {formato.fecha(desde)} al "
        f"{formato.fecha(hasta - timedelta(days=1))})"
    )


@dataclass(frozen=True)
class Limites:
    actividad: Actividad | None
    edad: int
    anios: int
    norma: str
    fuente: str
    fuente_url: str | None
    norma_prorrateo: str


def ruta_del_servicio(s: SolicitudHaberInicial, servicio: Servicio, dato: str) -> str:
    """La ruta de un dato de uno de los servicios de la solicitud."""
    posicion = next(i for i, x in enumerate(s.servicios) if x is servicio)
    return f"servicios.{posicion}.{dato}"


def _ruta_de_la_actividad(
    s: SolicitudHaberInicial, codigo: ActividadDiferencial, regimen: RegimenDiferencial
) -> str:
    """Dónde eligió el usuario la actividad: en el caso o en uno de los servicios."""
    if s.actividad_diferencial != codigo:
        for x in s.servicios:
            if x.actividad_diferencial == codigo and x.regimen_diferencial == regimen:
                return ruta_del_servicio(s, x, "actividad_diferencial")
    return "actividad_diferencial"


def _validar_modalidad(actividad: Actividad, servicios, pedida: SolicitudHaberInicial) -> None:
    """Los servicios del régimen tienen que ser de la modalidad de la actividad (#94)."""
    if actividad.modalidad == "cualquiera":
        return
    tipos = {x.tipo for x in servicios}
    otros = sorted(tipos - {actividad.modalidad})
    if not otros:
        return
    mensaje = (
        f"La actividad elegida ({actividad.norma}) es para servicios "
        f"{NOMBRE_MODALIDAD[actividad.modalidad]} y hay servicios del régimen "
        f"{NOMBRE_MODALIDAD[otros[0]]}"
    )
    if len(tipos) > 1:
        raise ErrorDeSolicitud(
            f"{mensaje}: con servicios del régimen en las dos modalidades, Iusia no decide qué "
            "requisitos rigen.",
            None,
        )
    if any(
        _familia(a.codigo) == _familia(actividad.codigo) and a.modalidad == otros[0]
        for a in _CATALOGO
    ):
        raise ErrorDeSolicitud(
            f"{mensaje}: corresponde la actividad de esa modalidad.",
            _ruta_de_la_actividad(pedida, actividad.codigo, actividad.regimen),
        )
    raise ErrorDeSolicitud(
        f"{mensaje}: cargalos como servicios comunes.",
        ruta_del_servicio(pedida, servicios[0], "regimen_diferencial"),
    )


def limites_del_regimen(
    s: SolicitudHaberInicial,
    regimen: RegimenDiferencial,
    pedida: SolicitudHaberInicial | None = None,
) -> Limites:
    """Edad y años del régimen (E_dif, N_dif), validando la solicitud.

    Con varias actividades, `s` tiene solo los servicios de una y `pedida` es la solicitud entera:
    de ahí sale la ruta del dato que hay que corregir."""
    pedida = pedida or s
    if s.prestacion != "jubilacion_ordinaria":
        raise ErrorDeSolicitud(
            "Los servicios en un régimen diferencial van con la jubilación ordinaria.", "prestacion"
        )
    if s.regimen != "general":
        raise ErrorDeSolicitud(
            "Los servicios diferenciales no se combinan con un régimen especial.", None
        )
    marcados = [x for x in s.servicios if x.regimen_diferencial]
    for x in marcados:
        if x.moratoria:
            raise ErrorDeSolicitud(
                "Un servicio por moratoria no acredita tareas en un régimen diferencial: cargalo "
                "como servicio común. Los meses regularizados cuentan solo para el mínimo de "
                f"servicios del régimen general ({NORMA_MORATORIA}).",
                ruta_del_servicio(pedida, x, "regimen_diferencial"),
            )
    declarados = s.requisitos_diferenciales
    codigo = s.actividad_diferencial or POR_DEFECTO.get(regimen)
    for x in s.servicios:
        if x.declaracion_insalubridad is None:
            continue
        declaracion = ruta_del_servicio(pedida, x, "declaracion_insalubridad")
        if x.regimen_diferencial != "tareas_penosas":
            raise ErrorDeSolicitud(
                "La declaración de insalubridad solo va en servicios de tareas penosas.",
                declaracion,
            )
        if codigo is not None and codigo not in CON_DECLARACION:
            raise ErrorDeSolicitud(
                "La declaración de insalubridad va con las actividades del Decreto 4257/68 art. 1 "
                "incs. b y f, o con la edad y los años declarados: la actividad elegida "
                f"({CATALOGO[codigo].norma}) no depende de ella.",
                declaracion,
            )
    for x in s.servicios:
        if x.horas_vuelo and (codigo != AERONAVEGANTES or not x.regimen_diferencial):
            raise ErrorDeSolicitud(
                "Las horas de vuelo solo van en servicios de aeronavegantes "
                f"({CATALOGO[AERONAVEGANTES].norma}).",
                ruta_del_servicio(pedida, x, "horas_vuelo"),
            )
    if codigo is not None:
        actividad = CATALOGO[codigo]
        if actividad.regimen != regimen:
            raise ErrorDeSolicitud(
                f"La actividad elegida ({actividad.norma}) es del régimen "
                f"{nombres.regimen(actividad.regimen)} y los servicios son del régimen "
                f"{nombres.regimen(regimen)}.",
                "actividad_diferencial",
            )
        if actividad.sexos is not None and s.afiliado.sexo not in actividad.sexos:
            para = "mujeres" if actividad.sexos == ("mujer",) else "varones"
            raise ErrorDeSolicitud(
                f"La actividad elegida es solo para {para} ({actividad.norma}).",
                _ruta_de_la_actividad(pedida, codigo, regimen),
            )
        if declarados is not None:
            if s.actividad_diferencial is None:
                raise ErrorDeSolicitud(
                    f"El régimen {nombres.regimen(regimen)} tiene la edad y los años fijos: no se "
                    "declaran.",
                    "requisitos_diferenciales",
                )
            raise ErrorDeSolicitud(
                "Con una actividad del catálogo, la edad y los años salen de su norma: no se "
                "declaran.",
                "requisitos_diferenciales",
            )
        _validar_modalidad(actividad, marcados, pedida)
        edad = (
            edad_construccion(s.afiliado.sexo, s.fecha_cese)
            if regimen == "construccion"
            else actividad.edad(s.afiliado.sexo)
        )
        return Limites(
            actividad,
            edad,
            actividad.anios_de(s.afiliado.sexo),
            actividad.norma,
            FUENTE_BO,
            actividad.fuente_url,
            actividad.norma_prorrateo or actividad.norma,
        )
    if declarados is None:
        raise ErrorDeSolicitud(
            f"El régimen {nombres.regimen(regimen)} exige elegir la actividad o declarar la edad y "
            "los años que pide.",
            "actividad_diferencial",
        )
    edad_general = EDAD_GENERAL[s.afiliado.sexo]
    if not 1 <= declarados.edad <= edad_general:
        raise ErrorDeSolicitud(
            f"La edad del régimen diferencial tiene que estar entre 1 y {edad_general}.",
            "requisitos_diferenciales.edad",
        )
    if not 1 <= declarados.anios_servicios <= ANIOS_GENERALES:
        raise ErrorDeSolicitud(
            f"Los años del régimen diferencial tienen que estar entre 1 y {ANIOS_GENERALES}.",
            "requisitos_diferenciales.anios_servicios",
        )
    return Limites(
        None,
        declarados.edad,
        declarados.anios_servicios,
        NORMA_DECLARADA[regimen],
        "Dato de entrada",
        None,
        NORMA_DECLARADA[regimen],
    )


# --- Tiempo computado --------------------------------------------------------------------------


@dataclass(frozen=True)
class TiempoComputado:
    """El tiempo de una actividad, con lo que suman las horas de vuelo o el tiempo doble."""

    dias: int
    bonificados: int | None = None
    """Solo en aeronavegantes y en la Antártida (Decreto 4257/68 arts. 3 y 4)."""
    pasos: tuple[Paso, ...] = ()

    @property
    def meses(self) -> int:
        return self.dias // DIAS_POR_MES

    @property
    def meses_bonificados(self) -> int | None:
        return None if self.bonificados is None else self.bonificados // DIAS_POR_MES

    @property
    def meses_computados(self) -> int:
        return (self.dias + (self.bonificados or 0)) // DIAS_POR_MES


def computar_tiempo(
    codigo: ActividadDiferencial | None, periodos: list[Periodo], servicios, avisos: list[str]
) -> TiempoComputado:
    """El tiempo de los `periodos` de una actividad. `servicios` son los suyos, con las horas."""
    dias = sumar_periodos(periodos).total_dias
    if codigo == AERONAVEGANTES:
        horas = [h for s in servicios for h in s.horas_vuelo]
        bonificacion = bonificacion_por_vuelo(dias, horas) if dias else None
        if bonificacion is None:
            avisos.append(AVISO_SIN_HORAS_DE_VUELO)
            return TiempoComputado(dias, 0)
        criterios.aplicar(criterios.BONIFICACION_HORAS_DE_VUELO)
        avisos.append(AVISO_HORAS_DE_VUELO)
        if bonificacion.con_tope:
            avisos.append(
                AVISO_TOPE_DE_BONIFICACION.format(
                    dias=texto_dias(bonificacion.dias),
                    literal=texto_dias(bonificacion.limite_literal),
                )
            )
        paso = Paso(
            "Bonificación por horas de vuelo",
            texto_dias(bonificacion.dias),
            "texto",
            bonificacion.formula,
            bonificacion.norma,
            FUENTE_BO,
            URL_DECRETO_4257,
        )
        return TiempoComputado(dias, bonificacion.dias, (paso,))
    if codigo == ANTARTIDA and dias:
        criterios.aplicar(criterios.ANTARTIDA_CON_SERVICIOS_COMUNES)
        avisos.append(AVISO_ANTARTIDA)
        paso = Paso(
            "Tiempo doble en la Antártida",
            texto_dias(dias * 2),
            "texto",
            f"{texto_dias(dias)} × 2",
            NORMA_ANTARTIDA,
            FUENTE_BO,
            URL_DECRETO_4257,
        )
        return TiempoComputado(dias, dias, (paso,))
    return TiempoComputado(dias, 0 if codigo == ANTARTIDA else None)


def actividad_computada(
    regimen: RegimenDiferencial, limites: Limites, tiempo: TiempoComputado
) -> ActividadComputada:
    return ActividadComputada(
        regimen=regimen,
        actividad=limites.actividad.codigo if limites.actividad else None,
        edad=limites.edad,
        anios_servicios=limites.anios,
        meses=tiempo.meses,
        meses_bonificados=tiempo.meses_bonificados,
        meses_computados=tiempo.meses_computados,
        anios_equivalentes=anios_equivalentes_de(tiempo.meses_computados, limites.anios),
    )


# --- Cálculo ----------------------------------------------------------------------------------


@dataclass(frozen=True)
class Ventana:
    desde: date
    fin: date
    meses_en: int
    referencia: str
    """«al cese» o «a la solicitud»."""
    otra: tuple[str, int] | None
    """La ventana que no se usó y sus meses en el régimen, si llegó la solicitud."""

    @property
    def periodo(self) -> str:
        return f"del {formato.fecha(self.desde)} al {formato.fecha(self.fin)}"

    def descripcion(self, meses: int) -> str:
        """«los 180 meses calendario previos al cese», con la otra ventana si la hubo."""
        texto = f"los {meses} meses calendario previos {self.referencia}"
        if self.otra is not None:
            referencia, meses_en = self.otra
            texto += f" (previos {referencia}: {meses_en})"
        return texto

    def contrato(self, meses: int) -> dict:
        return {"meses_ventana": meses, "meses_en_ventana": self.meses_en, "fin_ventana": self.fin}


@dataclass(frozen=True)
class Caso:
    """Lo que comparten los métodos: períodos, meses, edad y advertencias."""

    regimen: RegimenDiferencial
    limites: Limites
    sexo: Sexo
    cese: date
    solicitud: date | None
    e_gen: int
    todos: list[Periodo]
    en_regimen: list[Periodo]
    m_com: int
    m_dif: int
    edad_meses: int
    avisos: list[str]
    actividad_pedida: ActividadDiferencial | None
    tiempo: TiempoComputado | None = None
    """Solo con tiempo bonificado: los requisitos usan sus meses computados."""

    @property
    def m_computados(self) -> int:
        return self.tiempo.meses_computados if self.tiempo is not None else self.m_dif

    def resultado(self, metodo: MetodoDiferencial, edad_exigida: Decimal, **extra):
        if self.tiempo is not None:
            extra["actividades"] = (actividad_computada(self.regimen, self.limites, self.tiempo),)
        return ResultadoRegimenDiferencial(
            regimen=self.regimen,
            actividad=self.actividad_pedida,
            metodo=metodo,
            edad_general=self.e_gen,
            anios_generales=ANIOS_GENERALES,
            edad_regimen=self.limites.edad,
            anios_regimen=self.limites.anios,
            meses_comunes=self.m_com,
            meses_en_regimen=self.m_dif,
            edad_exigida=edad_exigida,
            **extra,
        )

    def ventana(self, meses: int) -> Ventana:
        """Los `meses` meses calendario previos al cese o a la solicitud: la ventana con más meses
        en el régimen y, con empate, la del cese (Res. SSS 18/2009; Ley 20.475 art. 2)."""
        candidatas = []
        for referencia, fin in (("al cese", self.cese), ("a la solicitud", self.solicitud)):
            if fin is None or (candidatas and fin == self.cese):
                continue
            desde = inicio_de_ventana(fin, meses)
            en = meses_de(intersecar([(desde, fin)], self.en_regimen))
            candidatas.append((referencia, desde, fin, en))
        elegida = max(candidatas, key=lambda c: c[3])  # max conserva la primera con empate
        otra = next(((c[0], c[3]) for c in candidatas if c is not elegida), None)
        referencia, desde, fin, en = elegida
        return Ventana(desde, fin, en, referencia, otra)


def aplicar_regimen_diferencial(
    s: SolicitudHaberInicial,
    regimen: RegimenDiferencial,
    pedida: SolicitudHaberInicial | None = None,
) -> DiferencialAplicado:
    """Requisitos de edad y servicios con servicios diferenciales, y su trazabilidad. `pedida` es la
    solicitud como llegó, si `s` la cambió (ver `limites_del_regimen`)."""
    limites = limites_del_regimen(s, regimen, pedida)
    con_aportes = [x for x in s.servicios if x.con_aportes]
    todos = unir_periodos([(x.desde, x.hasta) for x in con_aportes])
    en_regimen = unir_periodos([(x.desde, x.hasta) for x in con_aportes if x.regimen_diferencial])
    solo_comunes = unir_periodos(
        [(x.desde, x.hasta) for x in con_aportes if not x.regimen_diferencial]
    )
    comunes = restar(todos, en_regimen)

    if any(x.moratoria for x in con_aportes):
        criterios.aplicar(criterios.MORATORIA_SIN_TAREAS_DIFERENCIALES)
    avisos = [AVISO_DECLARADO]
    if intersecar(solo_comunes, en_regimen):
        avisos.append(AVISO_SIMULTANEOS)
    if limites.actividad is None:
        avisos.append(AVISO_REQUISITOS_DECLARADOS)
    paso_insalubridad = anteriores_a_la_declaracion(con_aportes, avisos)
    codigo = limites.actividad.codigo if limites.actividad else None
    tiempo = (
        computar_tiempo(codigo, en_regimen, con_aportes, avisos)
        if codigo in (AERONAVEGANTES, ANTARTIDA)
        else None
    )
    caso = Caso(
        regimen=regimen,
        limites=limites,
        sexo=s.afiliado.sexo,
        cese=s.fecha_cese,
        solicitud=s.fecha_solicitud,
        e_gen=EDAD_GENERAL[s.afiliado.sexo],
        todos=todos,
        en_regimen=en_regimen,
        m_com=meses_de(comunes),
        m_dif=meses_de(en_regimen),
        edad_meses=edad_en_meses(s.afiliado.fecha_nacimiento, s.fecha_cese),
        avisos=avisos,
        actividad_pedida=s.actividad_diferencial,
        tiempo=tiempo,
    )
    if regimen == "construccion":
        return requisitos_de_la_construccion(caso)
    if limites.actividad is not None and limites.actividad.metodo == "requisitos_propios":
        return _requisitos_propios(caso)
    aplicado = _prorrateo(
        caso,
        f"Ley 24.241 art. 19 · {limites.norma_prorrateo}",
        "prorrateo",
        tiempo.pasos if tiempo is not None else (),
    )
    if regimen == "tareas_penosas":
        aplicado = replace(aplicado, equivalencia=(s.servicios, limites.anios))
    if paso_insalubridad is None:
        return aplicado
    return replace(aplicado, pasos=(paso_insalubridad, *aplicado.pasos))


def anteriores_a_la_declaracion(servicios, avisos: list[str]) -> Paso | None:
    """Meses del régimen anteriores a la declaración de insalubridad de su servicio: se computan
    igual (CSJN, Moyano; criterio INSALUBRIDAD_ANTERIOR_A_LA_DECLARACION, issue #94)."""
    anteriores = []
    for x in servicios:
        declaracion = x.declaracion_insalubridad
        if declaracion is None or x.desde >= declaracion.fecha:
            continue
        hasta = min(x.hasta, declaracion.fecha - timedelta(days=1))
        anteriores.append((x.desde, hasta, declaracion))
    if not anteriores:
        return None
    criterios.aplicar(criterios.INSALUBRIDAD_ANTERIOR_A_LA_DECLARACION)
    meses = meses_de(unir_periodos([(desde, hasta) for desde, hasta, _ in anteriores]))
    texto = f"{meses} {'mes' if meses == 1 else 'meses'}"
    avisos.append(AVISO_INSALUBRIDAD.format(meses=texto))
    tramos = "; ".join(
        f"del {formato.fecha(desde)} al {formato.fecha(hasta)}, antes de la declaración del "
        f"{formato.fecha(d.fecha)} ({d.norma})"
        for desde, hasta, d in anteriores
    )
    return Paso(
        "Servicios anteriores a la declaración de insalubridad",
        texto,
        "texto",
        f"Servicios {tramos}: se computan en el régimen",
        NORMA_INSALUBRIDAD,
        FUENTE_BO,
        URL_RES_434_2002,
    )


def _prorrateo(
    caso: Caso,
    norma: str,
    metodo: MetodoDiferencial,
    pasos_previos: tuple[Paso, ...] = (),
    fuente_url: str | None = None,
    **extra,
) -> DiferencialAplicado:
    """Prorrateo entre servicios comunes y del régimen (informe técnico; Ley 26.727 art. 79)."""
    e_gen, e_dif, n_dif = caso.e_gen, caso.limites.edad, caso.limites.anios
    m_com, m_dif, edad_meses = caso.m_com, caso.m_computados, caso.edad_meses
    criterios.aplicar(criterios.EDAD_PRORRATEADA)
    fuente_url = fuente_url or caso.limites.fuente_url
    anios_dif = Decimal(m_dif) / 12
    proporcion = min(Decimal(1), anios_dif / n_dif)
    edad_exacta = e_gen - (e_gen - e_dif) * proporcion
    equivalentes = (Decimal(m_com) + Decimal(m_dif) * ANIOS_GENERALES / n_dif) / 12
    # Se informan sin pasarse del valor exacto que decide el requisito: los años hacia abajo y la
    # edad hacia arriba.
    anios_equivalentes = equivalentes.quantize(CENTAVO, ROUND_DOWN)
    edad_exigida = edad_exacta.quantize(CENTAVO, ROUND_UP)

    computados = " computados" if caso.tiempo is not None else ""
    en_el_regimen = f"{texto_anios(m_dif)} años{computados} en el régimen"
    formula_servicios = (
        f"{texto_anios(m_com)} años comunes + {en_el_regimen} × {ANIOS_GENERALES} / {n_dif}"
    )
    if proporcion < 1:
        formula_edad = f"{e_gen} − ({e_gen} − {e_dif}) × {texto_anios(m_dif)} / {n_dif}"
        detalle_edad = (
            f"{texto_edad(edad_meses)} al cese; se exigen {con_coma(edad_exigida)} por el "
            f"prorrateo: {formula_edad}."
        )
        if proporcion > 0:
            caso.avisos.append(AVISO_EDAD_PRORRATEADA)
    else:
        formula_edad = f"{e_dif}: {en_el_regimen} cubren los {n_dif} exigidos"
        detalle_edad = (
            f"{texto_edad(edad_meses)} al cese; se exigen {e_dif} del régimen: {en_el_regimen} "
            f"cubren los {n_dif} exigidos."
        )

    # Rural: el exceso sobre la edad exigida (también la prorrateada) compensa 2 × 1 los años
    # equivalentes que faltan (Ley 26.727 art. 82 · Ley 24.241 art. 19; criterio, #94).
    exceso = Decimal(edad_meses) - edad_exacta * 12
    compensados: int | None = None
    pasos_compensacion: tuple[Paso, ...] = ()
    detalle_servicios = f"{formula_servicios} = {con_coma(anios_equivalentes)} años equivalentes"
    if caso.regimen == "rural" and equivalentes < ANIOS_GENERALES and exceso >= 0:
        faltan = int((ANIOS_GENERALES - equivalentes).to_integral_value(ROUND_CEILING))
        compensados = min(int(exceso // 24), faltan)
        exceso_anios = con_coma((exceso / 12).quantize(CENTAVO, ROUND_DOWN))
        detalle_servicios += f", más {compensados} por exceso de edad"
        pasos_compensacion = (
            Paso(
                "Compensación por exceso de edad",
                texto_decimal(Decimal(compensados)),
                "anios",
                f"{exceso_anios} años de edad sobre los {con_coma(edad_exigida)} exigidos: 1 año "
                "de servicios por cada 2 de edad, hasta "
                + ("el año que falta" if faltan == 1 else f"los {faltan} que faltan"),
                "Ley 26.727 art. 82 · Ley 24.241 art. 19",
                FUENTE_BO,
                URL_LEY_24241,
            ),
        )
        if compensados:
            caso.avisos.append(
                AVISO_COMPENSACION_RURAL.format(
                    anios=f"{compensados} {'año' if compensados == 1 else 'años'}"
                )
            )
    requisitos = (
        Requisito("Edad", exceso >= 0, detalle_edad),
        Requisito(
            "Servicios con aportes",
            equivalentes + (compensados or 0) >= ANIOS_GENERALES,
            f"{detalle_servicios}; se exigen {ANIOS_GENERALES}.",
        ),
    )
    fuente = caso.limites.fuente
    pasos = (
        *pasos_previos,
        Paso(
            "Años equivalentes (prorrateo)",
            texto_decimal(anios_equivalentes),
            "anios",
            formula_servicios,
            norma,
            fuente,
            fuente_url,
        ),
        Paso(
            "Edad exigida (prorrateo)",
            texto_decimal(edad_exigida),
            "anios",
            formula_edad,
            norma,
            fuente,
            fuente_url,
        ),
        *pasos_compensacion,
    )
    return DiferencialAplicado(
        resultado=caso.resultado(
            metodo,
            edad_exigida,
            anios_equivalentes=anios_equivalentes,
            anios_compensados=compensados,
            **extra,
        ),
        requisitos=requisitos,
        pasos=pasos,
        advertencias=tuple(caso.avisos),
    )


def ventana_de_la_construccion(caso: Caso) -> tuple[Ventana, Paso]:
    """Los meses en la construcción dentro de los últimos 180 (Ley 26.494 art. 1)."""
    criterios.aplicar(criterios.CONSTRUCCION_144_DE_180)
    v = caso.ventana(VENTANA_CONSTRUCCION)
    paso = Paso(
        "Servicios en la construcción",
        f"{v.meses_en} de {VENTANA_CONSTRUCCION} meses",
        "texto",
        f"Meses con servicios en la construcción {v.periodo}, "
        f"{v.descripcion(VENTANA_CONSTRUCCION)}; se exigen {MINIMO_EN_VENTANA} (80 %)",
        NORMA_VENTANA,
        FUENTE_BO,
        URL_RES_18_2009,
    )
    return v, paso


def requisitos_de_la_construccion(caso: Caso) -> DiferencialAplicado:
    """Ley 26.494 art. 1; sin los 144 meses, la regla subsidiaria de la Res. SSS 18/2009."""
    e_dif = caso.limites.edad
    m_total = meses_de(caso.todos)
    v, paso_ventana = ventana_de_la_construccion(caso)
    en_ventana = v.meses_en
    ventana = v.contrato(VENTANA_CONSTRUCCION)
    if en_ventana < MINIMO_EN_VENTANA:
        caso.avisos.append(AVISO_SUBSIDIARIA)
        return _prorrateo(
            caso,
            f"Ley 24.241 art. 19 · {NORMA_SUBSIDIARIA}",
            "prorrateo_subsidiario",
            (paso_ventana,),
            URL_RES_37_2009,
            **ventana,
        )

    requisitos = (
        Requisito(
            "Edad",
            caso.edad_meses >= e_dif * 12,
            f"{texto_edad(caso.edad_meses)} al cese; "
            f"{_detalle_edad_construccion(caso.sexo, caso.cese, e_dif)}.",
        ),
        Requisito(
            "Servicios con aportes",
            m_total >= MESES_CONSTRUCCION,
            f"{m_total} meses; se exigen {MESES_CONSTRUCCION}.",
        ),
        Requisito(
            "Servicios en la construcción",
            True,
            f"{en_ventana} de {v.descripcion(VENTANA_CONSTRUCCION)} ({v.periodo}); se exigen "
            f"{MINIMO_EN_VENTANA} (80 %).",
        ),
    )
    return DiferencialAplicado(
        resultado=caso.resultado("requisitos_propios", Decimal(e_dif), **ventana),
        requisitos=requisitos,
        pasos=(paso_ventana,),
        advertencias=tuple(caso.avisos),
    )


def _requisitos_propios(caso: Caso) -> DiferencialAplicado:
    """Ley 20.475 art. 2 y Ley 20.888 art. 1: edad y servicios totales, sin prorrateo."""
    actividad = caso.limites.actividad
    e_dif, n_dif = caso.limites.edad, caso.limites.anios
    m_total = meses_de(caso.todos)
    edad = f"{texto_edad(caso.edad_meses)} al cese"
    if caso.regimen == "ceguera":
        # Ley 20.888 art. 1: «y/o». Con la edad, alcanza con tener servicios con aportes (trámite).
        criterios.aplicar(criterios.CEGUERA_EDAD_O_SERVICIOS)
        limites = f"{e_dif} años de edad o {n_dif} de servicios"
        requisitos = [
            Requisito(
                "Edad o servicios",
                caso.edad_meses >= e_dif * 12 or m_total >= n_dif * 12,
                f"{edad} y {m_total} meses de servicios; se exigen {e_dif} años de edad o "
                f"{n_dif * 12} meses ({n_dif} años) de servicios ({actividad.norma}).",
            ),
            Requisito(
                "Servicios con aportes",
                m_total > 0,
                f"{m_total} meses; con la edad no hace falta completar los {n_dif} años, pero sí "
                "tener servicios con aportes (trámite de ANSES).",
            ),
        ]
    else:
        limites = f"{e_dif} años de edad y {n_dif} de servicios"
        requisitos = [
            Requisito(
                "Edad",
                caso.edad_meses >= e_dif * 12,
                f"{edad}; se exigen {e_dif} ({actividad.norma}).",
            ),
            Requisito(
                "Servicios con aportes",
                m_total >= n_dif * 12,
                f"{m_total} meses; se exigen {n_dif * 12} ({n_dif} años).",
            ),
        ]
    pasos = [
        Paso(
            "Límites del régimen",
            limites,
            "texto",
            f"{actividad.actividad}: requisitos propios, sin prorrateo",
            actividad.norma,
            FUENTE_BO,
            actividad.fuente_url,
        )
    ]
    extra = {}
    if caso.regimen == "discapacidad":
        v = caso.ventana(VENTANA_DISCAPACIDAD)
        requisitos.append(
            Requisito(
                "Servicios en estado de disminución",
                v.meses_en >= VENTANA_DISCAPACIDAD,
                f"{v.meses_en} de {v.descripcion(VENTANA_DISCAPACIDAD)} ({v.periodo}) en el "
                f"régimen; se exigen los {VENTANA_DISCAPACIDAD}.",
            )
        )
        pasos.append(
            Paso(
                "Servicios en estado de disminución",
                f"{v.meses_en} de {VENTANA_DISCAPACIDAD} meses",
                "texto",
                f"Meses con servicios en el régimen {v.periodo}, los 10 años inmediatamente "
                f"anteriores {v.referencia}",
                "Ley 20.475 arts. 1 y 2",
                FUENTE_BO,
                URL_LEY_20475,
            )
        )
        extra = v.contrato(VENTANA_DISCAPACIDAD)
        caso.avisos.append(AVISO_DISCAPACIDAD)
    else:
        caso.avisos.append(AVISO_CEGUERA)
    return DiferencialAplicado(
        resultado=caso.resultado("requisitos_propios", Decimal(e_dif), **extra),
        requisitos=tuple(requisitos),
        pasos=tuple(pasos),
        advertencias=tuple(caso.avisos),
    )


def con_regimen_general(
    aplicado: DiferencialAplicado, generales: list[Requisito]
) -> tuple[tuple[Requisito, ...], DiferencialAplicado]:
    """Si no se cumplen los requisitos del régimen, los del régimen general (Ley 24.241 art. 19).

    Cualquier afiliado puede jubilarse con los requisitos generales, que compensan 2 años de edad
    excedente por 1 de servicios faltantes; los servicios diferenciales cuentan como comunes.
    """
    if all(r.cumple for r in aplicado.requisitos):
        return aplicado.requisitos, aplicado
    cumple = all(r.cumple for r in generales)
    paso = Paso(
        "Requisitos del régimen general",
        "cumple" if cumple else "no cumple",
        "texto",
        "Con los servicios diferenciales como comunes. "
        + " ".join(f"{r.requisito}: {r.detalle}" for r in generales),
        "Ley 24.241 art. 19",
        FUENTE_BO,
        URL_LEY_24241,
    )
    pasos = (*aplicado.pasos, paso)
    if not cumple:
        return aplicado.requisitos, replace(
            aplicado,
            pasos=pasos,
            advertencias=(*aplicado.advertencias, AVISO_NI_REGIMEN_GENERAL),
        )
    return tuple(generales), replace(
        aplicado,
        resultado=replace(aplicado.resultado, requisitos_aplicados="regimen_general"),
        pasos=pasos,
        advertencias=(*aplicado.advertencias, AVISO_POR_REGIMEN_GENERAL),
    )
