"""Pensión por fallecimiento (Ley 24.241, arts. 53 y 98).

El haber base es el haber del jubilado fallecido o, si estaba en actividad, la prestación de
referencia del causante (art. 97: 70 % o 50 % del ingreso base, con la fecha de fallecimiento como
fecha de invalidez), sin topes: el art. 98 ap. 2 aplica los porcentajes sobre esa prestación. Partes
sobre el haber base:

- cónyuge o conviviente: 70 % sin hijos con derecho, 50 % con hijos;
- cada hijo con derecho: 20 %; sin cónyuge ni conviviente con derecho, el 50 % se reparte en partes
  iguales entre los hijos (20 % + 50 % / n cada uno);
- si la suma supera el 100 %, todas las partes se reducen a prorrata.

Topes (#83, pedido #159): la pensión del grupo (los porcentajes, hasta el 100 %, sobre el haber
base) se acota con el haber mínimo y el máximo del alta antes del reparto (Ley 24.241 art. 125;
Ley 24.463 art. 9 inc. 3). La pensión del grupo, con o sin tope, se reparte en proporción a los
porcentajes legales y al centavo, sin perder ni sumar centavos (`formato.repartir`): el total de las
partes es siempre la pensión del grupo.

Garantías (T-45, #110): la pensión del grupo es un solo beneficio. Tiene el suplemento del art. 125
bis si el causante jubilado accedió sin moratoria o, en actividad, era aportante regular (Res. SSS
25-E/2017 art. 2 inc. g). Para el bono, los copartícipes son un único titular (art. 6 del Decreto
1432/2026). Los dos se reparten en proporción a cada parte, al centavo y sin perder centavos
(criterio: el decreto no fija el reparto). Concurrencia: con un solo beneficiario con derecho,
`otras_prestaciones` (por ejemplo, su jubilación propia) suma al H del bono; con varios, la API no
sabe cómo se imputan al grupo las otras prestaciones de cada copartícipe: el campo es un error de
la solicitud y la respuesta advierte que el bono se calculó solo con la pensión del grupo.

Zona austral (T-77): la residencia es de cada beneficiario, así que la bonificación de la Ley 19.485
va por parte, sobre su haber más su parte del suplemento (Res. SSS 25-E/2017 anexo punto 5). El
total mensual del grupo suma las bonificaciones.

Con un causante de un régimen especial, la pensión del grupo suma el suplemento hasta el porcentaje
de su ley antes del reparto (`motor/especial_en_contingencia.py`, T-137).

Ver docs/informe-tecnico-haber-jubilatorio.md, "Pensión (art. 98)". Contrato: POST /v1/pension
(T-18, #68).
"""

from dataclasses import dataclass, replace
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from motor import criterios, formato
from motor.actualizacion import FuenteDeActualizacion, SinCoeficientesCargados
from motor.analisis_haber import CriterioJudicial
from motor.especial_en_contingencia import (
    PensionEspecial,
    aviso_condicion,
    aviso_en_funciones,
    aviso_sin_funciones,
    condicion_en_funciones,
    pension_de_jubilado,
    pension_en_actividad,
    validar_en_actividad,
    validar_jubilado,
)
from motor.garantias import Garantias, garantias_del_alta
from motor.reciprocidad import AVISO_SOLO_ANSES, Prorrata, Reciprocidad, de_los_meses
from motor.retiro_invalidez import (
    AVISO_SIMULACION,
    NOMBRE_CONDICION,
    PORCENTAJE_DEL_IB,
    IngresoBase,
    paso_ingreso_base,
    reclamos_posibles,
)
from motor.servicios import edad_cumplida
from motor.tipos import (
    CriterioActualizacion,
    DatosContingencia,
    ErrorDeSolicitud,
    OtraCaja,
    Paso,
    Regimen,
    Remuneracion,
    ResultadoRegimenEspecialPension,
    dentro_de,
    texto_decimal,
    texto_monto,
)
from motor.topes import ConTopes, aplicar_topes
from motor.zona_austral import (
    AVISO_ZONA_AUSTRAL,
    BonificacionZonaAustral,
    bonificacion_zona_austral,
)
from tablas import MontosMensuales
from tablas.garantias import BonoMes, SmvmMes
from tablas.montos_historicos import MontosHistoricos

Situacion = Literal["jubilado", "en_actividad"]
TipoBeneficiario = Literal["conyuge", "conviviente", "hijo"]

EDAD_LIMITE_HIJOS = 18
ANIOS_CONVIVENCIA = 5
ANIOS_CONVIVENCIA_CON_HIJOS = 2
PARTE_PAREJA_SIN_HIJOS = Decimal(70)
PARTE_PAREJA_CON_HIJOS = Decimal(50)
PARTE_HIJO = Decimal(20)
PARTE_REPARTIDA_SIN_PAREJA = Decimal(50)
CIEN = Decimal(100)
DECIMALES_PORCENTAJE = Decimal("0.0001")

NOMBRE_TIPO = {"conyuge": "Cónyuge", "conviviente": "Conviviente", "hijo": "Hijo"}
NOMBRE_TOPE = {"minimo": "mínimo", "maximo": "máximo"}

AVISO_CONDICION = (
    "La condición de aportante {condicion} del causante fue declarada por el usuario; la API no "
    "la verifica con los servicios."
)
AVISO_DECLARADOS = (
    "La incapacidad de los hijos y la convivencia fueron declaradas por el usuario; la API no las "
    "verifica."
)
AVISO_TOPE_GRUPO = {
    "minimo": (
        "La pensión del grupo ({sin_topes}) queda debajo del haber mínimo: se reparte el mínimo "
        "de {con_tope} en proporción a los porcentajes legales."
    ),
    "maximo": (
        "La pensión del grupo ({sin_topes}) supera el haber máximo: se reparte el máximo de "
        "{con_tope} en proporción a los porcentajes legales."
    ),
}
AVISO_SIN_DERECHO = "Ningún beneficiario tiene derecho a pensión."
AVISO_CONCURRENCIA = (
    "Con varios beneficiarios con derecho, el bono se calculó solo con la pensión del grupo: "
    "la API no suma otras prestaciones de los copartícipes."
)
SIN_SUPLEMENTO = {
    "jubilado": (
        "La jubilación del causante no daba derecho al suplemento: no se informó que hubiera "
        "accedido a ella sin moratoria"
    ),
    "en_actividad": (
        "Causante aportante irregular con derecho: la Res. SSS 25-E/2017 art. 2 inc. g) cubre la "
        "pensión de un afiliado con aportes regulares"
    ),
}


@dataclass(frozen=True)
class Causante:
    situacion: Situacion
    haber: Decimal | None = None
    condicion_aportante: str | None = None
    criterio_actualizacion: CriterioActualizacion = "oficial"
    remuneraciones: tuple[Remuneracion, ...] = ()
    ingreso_base: Decimal | None = None
    accedio_sin_moratoria: bool = False
    """Jubilado: su beneficio tenía derecho al suplemento del art. 125 bis."""
    regimen: Regimen = "general"
    regimen_especial: DatosContingencia | None = None
    meses_anses: int | None = None
    """En actividad, con `otras_cajas`: los meses con aportes en ANSES (T-176)."""
    otras_cajas: tuple[OtraCaja, ...] = ()
    porcentaje_anses: Decimal | None = None
    """Jubilado que cobraba en proporción (Res. SSS 363/81): la parte de ANSES, y `haber` es esa."""

    @property
    def con_suplemento(self) -> bool:
        """Res. SSS 25-E/2017 art. 2 inc. g: la pensión de un beneficio con derecho lo conserva."""
        if self.situacion == "jubilado":
            return self.accedio_sin_moratoria
        return self.condicion_aportante == "regular"


@dataclass(frozen=True)
class Beneficiario:
    tipo: TipoBeneficiario
    etiqueta: str | None = None
    fecha_nacimiento: date | None = None
    incapacitado: bool = False
    anios_convivencia: int | None = None
    hijos_en_comun: bool = False
    zona_austral: str | None = None
    """Zona de residencia del beneficiario: su parte suma la bonificación de la Ley 19.485."""


@dataclass(frozen=True)
class SolicitudPension:
    periodo_alta: str
    fecha_fallecimiento: date
    causante: Causante
    beneficiarios: tuple[Beneficiario, ...]
    otras_prestaciones: Decimal | None = None
    """Concurrencia del único beneficiario con derecho: solo entra en el H del bono."""


@dataclass(frozen=True)
class Parte:
    indice: int
    tipo: TipoBeneficiario
    etiqueta: str | None
    tiene_derecho: bool
    detalle: str
    porcentaje_legal: Decimal
    porcentaje_aplicado: Decimal
    haber: Decimal
    formula: str
    suplemento_smvm: Decimal | None = None
    bono_previsional: Decimal | None = None
    bonificacion_zona_austral: BonificacionZonaAustral | None = None

    def a_contrato(self) -> dict:
        datos: dict = {"indice": self.indice, "tipo": self.tipo}
        if self.etiqueta is not None:
            datos["etiqueta"] = self.etiqueta
        datos |= {
            "tiene_derecho": self.tiene_derecho,
            "detalle": self.detalle,
            "porcentaje_legal": texto_porcentaje(self.porcentaje_legal),
            "porcentaje_aplicado": texto_porcentaje(self.porcentaje_aplicado),
            "haber": texto_monto(self.haber),
            "formula": self.formula,
        }
        if self.suplemento_smvm is not None:
            datos["suplemento_smvm"] = texto_monto(self.suplemento_smvm)
        if self.bono_previsional is not None:
            datos["bono_previsional"] = texto_monto(self.bono_previsional)
        if self.bonificacion_zona_austral is not None:
            datos["bonificacion_zona_austral"] = self.bonificacion_zona_austral.a_contrato()
        return datos


@dataclass(frozen=True)
class ResultadoPension:
    periodo_alta: str
    fecha_fallecimiento: date
    situacion_causante: Situacion
    haber_base: Decimal
    ingreso_base: Decimal | None
    meses_computados: int | None
    partes: tuple[Parte, ...]
    porcentaje_legal_total: Decimal
    prorrata_aplicada: bool
    total_pensiones: Decimal
    haber_minimo: Decimal
    haber_maximo: Decimal
    trazabilidad: tuple[Paso, ...]
    advertencias: tuple[str, ...]
    version_datos: str
    garantias: Garantias | None = None
    """Suplemento y bono del grupo; None si ningún beneficiario tiene derecho."""
    regimen_especial: ResultadoRegimenEspecialPension | None = None
    criterios_judiciales: tuple[CriterioJudicial, ...] = ()
    reciprocidad: Reciprocidad | None = None
    parte_de_anses: Decimal | None = None
    """Con una caja profesional: el porcentaje que paga ANSES."""

    @property
    def zona_austral(self) -> Decimal:
        """Suma de las bonificaciones por zona austral de las partes."""
        return sum(
            (p.bonificacion_zona_austral.monto for p in self.partes if p.bonificacion_zona_austral),
            Decimal(0),
        )

    @property
    def total_mensual(self) -> Decimal:
        if self.garantias is None:
            return self.total_pensiones
        return self.garantias.total(self.total_pensiones) + self.zona_austral

    def a_contrato(self) -> dict:
        """Esquema PensionResultado de contracts/openapi.yaml."""
        datos: dict = {
            "periodo_alta": self.periodo_alta,
            "fecha_fallecimiento": self.fecha_fallecimiento.isoformat(),
            "situacion_causante": self.situacion_causante,
            "haber_base": texto_monto(self.haber_base),
        }
        if self.ingreso_base is not None:
            datos["ingreso_base"] = texto_monto(self.ingreso_base)
        if self.meses_computados is not None:
            datos["meses_computados"] = self.meses_computados
        return datos | {
            "beneficiarios": [p.a_contrato() for p in self.partes],
            "porcentaje_legal_total": texto_porcentaje(self.porcentaje_legal_total),
            "prorrata_aplicada": self.prorrata_aplicada,
            "total_pensiones": texto_monto(self.total_pensiones),
            **(
                {"regimen_especial": self.regimen_especial.a_contrato()}
                if self.regimen_especial is not None
                else {}
            ),
            **(
                {"reciprocidad": self.reciprocidad.a_contrato()}
                if self.reciprocidad is not None
                else {}
            ),
            **(
                {"parte_de_anses": texto_decimal(self.parte_de_anses)}
                if self.parte_de_anses is not None
                else {}
            ),
            **(
                self.garantias.a_contrato(self.total_pensiones)
                if self.garantias is not None
                else {}
            ),
            "total_mensual": texto_monto(self.total_mensual),
            **(
                {"total_zona_austral": texto_monto(self.zona_austral)}
                if any(p.bonificacion_zona_austral for p in self.partes)
                else {}
            ),
            "haber_minimo": texto_monto(self.haber_minimo),
            "haber_maximo": texto_monto(self.haber_maximo),
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
            **(
                {"criterios_judiciales": [c.a_contrato() for c in self.criterios_judiciales]}
                if self.criterios_judiciales
                else {}
            ),
        }


def _cuatro_decimales(valor: Decimal) -> Decimal:
    return valor.quantize(DECIMALES_PORCENTAJE, rounding=ROUND_HALF_UP)


def texto_porcentaje(valor: Decimal) -> str:
    """Porcentaje del contrato con hasta 4 decimales y sin ceros de más: "50", "45.4545"."""
    return format(_cuatro_decimales(valor).normalize(), "f")


def _porcentaje_coma(valor: Decimal) -> str:
    """Porcentaje para las fórmulas: "50", "36,6667"."""
    return texto_porcentaje(valor).replace(".", ",")


AVISO_JUBILADO_EN_PROPORCION = (
    "El causante cobraba una jubilación en proporción: ANSES paga la pensión sobre su parte, en el "
    "mismo porcentaje, y cada caja la suya (Res. SSS 363/81 arts. 1 y 8)."
)


def _validar(s: SolicitudPension) -> None:
    c = s.causante
    if c.situacion == "jubilado":
        if c.haber is None:
            raise ErrorDeSolicitud("Falta el haber del causante jubilado.", "causante.haber")
        sobrantes = [
            (campo, nombre)
            for campo, nombre, valor in (
                ("condicion_aportante", "la condición de aportante", c.condicion_aportante),
                ("remuneraciones", "las remuneraciones", c.remuneraciones),
                ("ingreso_base", "el ingreso base", c.ingreso_base),
            )
            if valor
        ]
        if sobrantes:
            raise ErrorDeSolicitud(
                "Con un causante jubilado no corresponde informar "
                f"{' ni '.join(nombre for _, nombre in sobrantes)}.",
                f"causante.{sobrantes[0][0]}",
            )
        if c.haber <= 0:
            raise ErrorDeSolicitud(
                "El haber del causante tiene que ser mayor que cero.", "causante.haber"
            )
    else:
        if c.haber is not None:
            raise ErrorDeSolicitud(
                "Con un causante en actividad no corresponde informar el haber.", "causante.haber"
            )
        if c.condicion_aportante not in PORCENTAJE_DEL_IB:
            raise ErrorDeSolicitud(
                "Falta la condición de aportante del causante en actividad.",
                "causante.condicion_aportante",
            )
        if c.ingreso_base is None and not c.remuneraciones:
            raise ErrorDeSolicitud(
                "Faltan las remuneraciones o el ingreso base del causante en actividad.",
                "causante.remuneraciones",
            )

    if s.otras_prestaciones is not None and s.otras_prestaciones < 0:
        raise ErrorDeSolicitud(
            "El importe de las otras prestaciones no puede ser negativo.", "otras_prestaciones"
        )
    if not s.beneficiarios:
        raise ErrorDeSolicitud("La solicitud no tiene beneficiarios.", "beneficiarios")
    parejas = [i for i, b in enumerate(s.beneficiarios) if b.tipo in ("conyuge", "conviviente")]
    if len(parejas) > 1:
        raise ErrorDeSolicitud(
            "Hay más de un cónyuge o conviviente; el reparto entre ellos no está implementado.",
            f"beneficiarios.{parejas[1]}.tipo",
        )
    for i, b in enumerate(s.beneficiarios):
        if b.tipo == "hijo" and b.fecha_nacimiento is None:
            raise ErrorDeSolicitud(
                f"Al beneficiario {i + 1}, un hijo, le falta la fecha de nacimiento.",
                f"beneficiarios.{i}.fecha_nacimiento",
            )
        if b.tipo == "conviviente" and b.anios_convivencia is None:
            raise ErrorDeSolicitud(
                f"Al beneficiario {i + 1}, conviviente, le faltan los años de convivencia.",
                f"beneficiarios.{i}.anios_convivencia",
            )


def _derecho(b: Beneficiario, fallecimiento: date) -> tuple[bool, str]:
    """Si el beneficiario tiene derecho a pensión (Ley 24.241 art. 53) y por qué."""
    if b.tipo == "conyuge":
        return True, "Cónyuge: tiene derecho a pensión."
    if b.tipo == "conviviente":
        anios = b.anios_convivencia or 0
        exigidos = ANIOS_CONVIVENCIA_CON_HIJOS if b.hijos_en_comun else ANIOS_CONVIVENCIA
        palabra = "año" if anios == 1 else "años"
        return anios >= exigidos, (
            f"{anios} {palabra} de convivencia; se exigen {ANIOS_CONVIVENCIA} "
            f"(o {ANIOS_CONVIVENCIA_CON_HIJOS} con hijos en común)."
        )
    assert b.fecha_nacimiento is not None  # lo garantiza _validar
    if b.fecha_nacimiento > fallecimiento:
        return True, (
            f"Nacido después del fallecimiento; el derecho llega hasta los {EDAD_LIMITE_HIJOS}."
        )
    edad = edad_cumplida(b.fecha_nacimiento, fallecimiento)
    if edad < EDAD_LIMITE_HIJOS:
        return (
            True,
            f"{edad} años al fallecimiento; el derecho llega hasta los {EDAD_LIMITE_HIJOS}.",
        )
    if b.incapacitado:
        return True, (
            f"{edad} años al fallecimiento, con incapacidad: tiene derecho sin límite de edad."
        )
    return False, (
        f"{edad} años al fallecimiento, sin incapacidad; el derecho llega hasta los "
        f"{EDAD_LIMITE_HIJOS}."
    )


def _datos_del_regimen(s: SolicitudPension) -> DatosContingencia | None:
    """El régimen especial que se aplica; None en el general o si el causante no estaba en
    funciones."""
    c = s.causante
    with dentro_de("causante", salvo=("periodo_alta", "fecha_fallecimiento")):
        if c.situacion == "jubilado":
            return validar_jubilado(
                c.regimen, c.regimen_especial, s.periodo_alta, s.fecha_fallecimiento
            )
        return validar_en_actividad(
            c.regimen, c.regimen_especial, s.periodo_alta, s.fecha_fallecimiento, en_retiro=False
        )


def _haber_base(
    s: SolicitudPension,
    fuente: FuenteDeActualizacion,
    montos: MontosMensuales | MontosHistoricos,
    datos_regimen: DatosContingencia | None,
) -> tuple[Decimal, Decimal | None, IngresoBase | None, list[Paso], list[str]]:
    c = s.causante
    if c.situacion == "jubilado":
        assert c.haber is not None  # lo garantiza _validar
        haber = formato.redondear(c.haber)
        formula = "Haber del jubilado al fallecimiento"
        if datos_regimen is not None and datos_regimen.suplemento is not None:
            suplemento = formato.redondear(datos_regimen.suplemento)
            formula = (
                f"Haber {formato.pesos(haber)} + suplemento del régimen especial "
                f"{formato.pesos(suplemento)} que cobraba el jubilado al fallecer"
            )
            haber += suplemento
        paso = Paso(
            paso="Haber base",
            valor=str(haber),
            unidad="pesos",
            formula=formula,
            norma="Ley 24.241 art. 98",
            fuente="Dato de entrada",
        )
        return haber, None, None, [paso], []

    assert c.condicion_aportante is not None  # lo garantiza _validar
    with dentro_de("causante"):
        ib, del_ib, paso_ib = paso_ingreso_base(
            c.remuneraciones,
            c.ingreso_base,
            s.fecha_fallecimiento,
            c.criterio_actualizacion,
            fuente,
            momento="el fallecimiento",
        )
    proporcion = PORCENTAJE_DEL_IB[c.condicion_aportante] / CIEN
    haber = formato.redondear(proporcion * ib)
    condicion = NOMBRE_CONDICION[c.condicion_aportante]
    # Art. 98 ap. 2: los porcentajes van sobre la prestación de referencia del art. 97, sin topes;
    # el mínimo y el máximo se aplican después, a la pensión del grupo.
    paso = Paso(
        paso="Haber base",
        valor=str(haber),
        unidad="pesos",
        formula=(
            "Prestación de referencia del causante, sin topes: "
            f"{formato.decimal_coma(formato.redondear(proporcion))} × "
            f"{formato.pesos(ib)} (aportante {condicion})"
        ),
        norma="Ley 24.241 arts. 97 y 98 ap. 2",
    )
    pasos = [paso_ib, paso]
    if datos_regimen is not None:
        advertencias = [aviso_en_funciones(c.regimen, "fallecer")]
    else:
        advertencias = [AVISO_CONDICION.format(condicion=condicion)]
        if c.regimen != "general":
            advertencias.insert(0, aviso_sin_funciones(c.regimen))
    if c.ingreso_base is not None:
        advertencias.append(AVISO_SIMULACION)
    if del_ib is not None and del_ib.aviso_de_moneda:
        advertencias.append(del_ib.aviso_de_moneda)
    return haber, ib, del_ib, pasos, advertencias


def _texto_hijos(n: int) -> str:
    return "1 hijo" if n == 1 else f"{n} hijos"


def _reparto(hijos: int) -> str:
    """Parte de cada hijo sin cónyuge ni conviviente con derecho."""
    return "20 % + 50 %" if hijos == 1 else f"20 % + 50 % repartido entre {hijos} hijos"


def calcular_pension(
    s: SolicitudPension,
    montos: MontosMensuales | MontosHistoricos,
    fuente: FuenteDeActualizacion | None = None,
    version_datos: str | None = None,
    smvm: SmvmMes | None = None,
    bono: BonoMes | None = None,
) -> ResultadoPension:
    """Calcula la pensión por fallecimiento y la parte de cada beneficiario.

    `montos` son los valores oficiales del período de alta: su haber mínimo y su máximo acotan la
    pensión del grupo antes del reparto, que conserva el total al centavo. `fuente` provee el índice
    y las bases imponibles para el IB de un causante en actividad. Con el `smvm` y el `bono` del
    alta suma las garantías del grupo.
    """
    if montos.periodo != s.periodo_alta:
        raise ErrorDeSolicitud(
            f"Los montos son de {montos.periodo} y el alta es en {s.periodo_alta}.", "periodo_alta"
        )
    _validar(s)
    datos_regimen = _datos_del_regimen(s)
    aviso_regularidad = None
    if datos_regimen is not None and s.causante.situacion == "en_actividad":
        declarada = s.causante.condicion_aportante
        aviso_regularidad = aviso_condicion(s.causante.regimen, declarada)
        regular = condicion_en_funciones(s.causante.regimen, declarada)
        s = replace(s, causante=replace(s.causante, condicion_aportante=regular))
    haber_base, ib, del_ib, pasos, advertencias = _haber_base(
        s, fuente or SinCoeficientesCargados(), montos, datos_regimen
    )
    haber_base, reciprocidad, de_anses = _parte_de_anses(s, haber_base, pasos, advertencias)
    if aviso_regularidad is not None:
        advertencias.insert(1, aviso_regularidad)

    derechos = [_derecho(b, s.fecha_fallecimiento) for b in s.beneficiarios]
    pareja = next(
        ((b, ok) for b, (ok, _) in zip(s.beneficiarios, derechos, strict=True) if b.tipo != "hijo"),
        None,
    )
    pareja_con_derecho = pareja is not None and pareja[1]
    hijos = sum(
        1 for b, (ok, _) in zip(s.beneficiarios, derechos, strict=True) if b.tipo == "hijo" and ok
    )

    parte_pareja = PARTE_PAREJA_CON_HIJOS if hijos else PARTE_PAREJA_SIN_HIJOS
    parte_hijo = (
        PARTE_HIJO
        if pareja_con_derecho
        else PARTE_HIJO + (PARTE_REPARTIDA_SIN_PAREJA / hijos if hijos else 0)
    )
    legales = [
        (parte_pareja if b.tipo != "hijo" else parte_hijo) if ok else Decimal(0)
        for b, (ok, _) in zip(s.beneficiarios, derechos, strict=True)
    ]
    total_legal = sum(legales, Decimal(0))
    prorrata = total_legal > CIEN
    divisor = total_legal if prorrata else CIEN
    porcentaje_grupo = min(total_legal, CIEN)
    del_grupo_sin_topes = formato.redondear(haber_base * porcentaje_grupo / CIEN)
    grupo = (
        de_anses.topes(del_grupo_sin_topes, montos, "Pensión del grupo")
        if de_anses is not None
        else aplicar_topes(del_grupo_sin_topes, montos, "")
    )
    sin_topes, a_repartir, tope = grupo.sin_topes, grupo.haber, grupo.tope
    especial = None
    if datos_regimen is not None and total_legal > 0:
        with dentro_de("causante"):
            especial = _pension_especial(s, datos_regimen, haber_base, porcentaje_grupo, montos)
        sin_topes, a_repartir, tope = especial.sin_topes, especial.total, especial.tope
    con_tope = total_legal > 0 and tope != "ninguno"
    if con_tope:
        criterios.aplicar(criterios.TOPES_EN_RETIRO_Y_PENSION)
    del_grupo = f"con el haber {NOMBRE_TOPE[tope]}" if con_tope else None
    if especial is not None and del_grupo is None:
        del_grupo = especial.del_grupo
    importes = formato.repartir(a_repartir, legales)

    partes = []
    for indice, (b, (ok, detalle), legal) in enumerate(
        zip(s.beneficiarios, derechos, legales, strict=True)
    ):
        if not ok:
            partes.append(
                Parte(
                    indice,
                    b.tipo,
                    b.etiqueta,
                    False,
                    detalle,
                    Decimal(0),
                    Decimal(0),
                    Decimal("0.00"),
                    "Sin derecho",
                )
            )
            continue
        aplicado = legal * CIEN / divisor
        formula = f"{_porcentaje_coma(legal)} %"
        if b.tipo == "hijo" and not pareja_con_derecho:
            formula += f" ({_reparto(hijos)})"
        haber = importes[indice]
        if del_grupo is not None:
            formula += f" / {_porcentaje_coma(total_legal)} % × {formato.pesos(a_repartir)}"
            formula += f" (pensión del grupo {del_grupo})"
        else:
            if prorrata:
                formula += f" × 100 / {_porcentaje_coma(total_legal)}"
            formula += f" × {formato.pesos(haber_base)}"
        partes.append(
            Parte(indice, b.tipo, b.etiqueta, True, detalle, legal, aplicado, haber, formula)
        )
    total = sum((p.haber for p in partes), Decimal("0.00"))

    # Trazabilidad de los porcentajes y del total.
    componentes = []
    if pareja_con_derecho:
        con_hijos = "con hijos con derecho" if hijos else "sin hijos con derecho"
        componentes.append(
            f"{NOMBRE_TIPO[pareja[0].tipo]} {_porcentaje_coma(parte_pareja)} % ({con_hijos})"
        )
    if hijos:
        if pareja_con_derecho:
            componentes.append(f"{_texto_hijos(hijos)} × 20 %")
        else:
            componentes.append(
                f"{_texto_hijos(hijos)} × {_porcentaje_coma(parte_hijo)} % ({_reparto(hijos)})"
            )
    pasos.append(
        Paso(
            paso="Porcentajes legales",
            valor=texto_porcentaje(total_legal),
            unidad="porcentaje",
            formula=" + ".join(componentes) or "Ningún beneficiario tiene derecho",
            norma="Ley 24.241 arts. 53 y 98",
        )
    )
    if prorrata:
        pasos.append(
            Paso(
                paso="Prorrata",
                valor="100",
                unidad="porcentaje",
                formula=(
                    f"La suma ({_porcentaje_coma(total_legal)} %) supera el 100 % del haber "
                    f"base: cada parte × 100 / {_porcentaje_coma(total_legal)}"
                ),
                norma="Ley 24.241 art. 98",
            )
        )
    if especial is not None:
        pasos.extend(especial.pasos)
        advertencias.extend(especial.advertencias)
    elif total_legal > 0:
        pasos.append(
            replace(
                grupo.paso,
                paso="Pensión del grupo con topes",
                formula=(
                    f"{_porcentaje_coma(porcentaje_grupo)} % × {formato.pesos(haber_base)} = "
                    f"{formato.pesos(grupo.sin_topes)}; {grupo.paso.formula}"
                ),
                norma=f"Ley 24.241 art. 98 · {grupo.paso.norma}",
            )
        )
    con_derecho = sum(1 for p in partes if p.tiene_derecho)
    if con_derecho == 0:
        formula_total = "Ninguna parte con derecho"
    elif con_derecho == 1:
        formula_total = "Una parte con derecho: la pensión del grupo"
    else:
        formula_total = (
            f"Suma de las {con_derecho} partes con derecho: la pensión del grupo repartida al "
            "centavo; los centavos del redondeo van a las partes con mayor resto"
        )
    pasos.append(
        Paso("Total de pensiones", str(total), "pesos", formula_total, "Ley 24.241 art. 98")
    )

    if aviso := getattr(montos, "advertencia", ""):
        criterios.aplicar(criterios.MONTOS_DEL_ALTA_ANSES_1995_2009)
        advertencias.append(aviso)
    advertencias.append(AVISO_DECLARADOS)
    if con_tope:
        advertencias.append(
            AVISO_TOPE_GRUPO[tope].format(
                sin_topes=formato.pesos(sin_topes), con_tope=formato.pesos(a_repartir)
            )
        )
    if con_derecho == 0:
        advertencias.append(AVISO_SIN_DERECHO)
    if s.otras_prestaciones is not None and con_derecho > 1:
        raise ErrorDeSolicitud(
            f"Las otras prestaciones van solo con un beneficiario con derecho y hay {con_derecho}: "
            "Iusia no sabe cómo se imputan al grupo las de cada copartícipe.",
            "otras_prestaciones",
        )

    garantias = None
    if de_anses is not None:
        # Ninguna norma leída dice cómo van el suplemento y el bono en un haber en proporción.
        smvm = bono = None
    if con_derecho:
        garantias = garantias_del_alta(
            total,
            s.periodo_alta,
            montos.haber_minimo,
            smvm,
            bono,
            aplica=s.causante.con_suplemento,
            motivo=SIN_SUPLEMENTO[s.causante.situacion],
            otras_prestaciones=s.otras_prestaciones or Decimal(0),
        )
        partes = _con_garantias(partes, garantias)
        if garantias.bono is not None and con_derecho > 1:
            advertencias.append(AVISO_CONCURRENCIA)
        partes = _con_zona_austral(partes, s.beneficiarios, s.periodo_alta)
        if any(p.bonificacion_zona_austral for p in partes):
            advertencias.append(AVISO_ZONA_AUSTRAL)
            if garantias.bono is not None:
                criterios.aplicar(criterios.BONO_SIN_ZONA_AUSTRAL)

    return ResultadoPension(
        periodo_alta=s.periodo_alta,
        fecha_fallecimiento=s.fecha_fallecimiento,
        situacion_causante=s.causante.situacion,
        haber_base=haber_base,
        ingreso_base=ib,
        meses_computados=del_ib.meses if del_ib is not None else None,
        partes=tuple(partes),
        porcentaje_legal_total=total_legal,
        prorrata_aplicada=prorrata,
        total_pensiones=total,
        haber_minimo=montos.haber_minimo,
        haber_maximo=montos.haber_maximo,
        trazabilidad=tuple(pasos),
        advertencias=tuple(advertencias),
        version_datos=version_datos or montos.periodo,
        garantias=garantias,
        regimen_especial=especial.resultado if especial is not None else None,
        criterios_judiciales=_reclamos(s, del_ib, porcentaje_grupo, grupo, montos)
        if especial is None and con_derecho and de_anses is None
        else (),
        reciprocidad=reciprocidad,
        parte_de_anses=de_anses.porcentaje if de_anses is not None else None,
    )


def _parte_de_anses(
    s: SolicitudPension, haber_base: Decimal, pasos: list[Paso], advertencias: list[str]
) -> tuple[Decimal, Reciprocidad | None, Prorrata | None]:
    """Con otra caja, el haber base que corresponde a ANSES (T-176). El de un jubilado que cobraba
    en proporción ya es la parte de ANSES; en actividad, se reparte la prestación de referencia."""
    c = s.causante
    if c.porcentaje_anses is not None:
        criterios.aplicar(criterios.PRORRATA_EN_INVALIDEZ_Y_PENSION)
        advertencias += [AVISO_JUBILADO_EN_PROPORCION, AVISO_SOLO_ANSES]
        return haber_base, None, Prorrata.del_porcentaje(c.porcentaje_anses)
    if not c.otras_cajas:
        return haber_base, None, None
    reciprocidad = de_los_meses(c.meses_anses or 0, c.otras_cajas)
    pasos.append(reciprocidad.paso)
    advertencias.extend(reciprocidad.advertencias)
    if reciprocidad.otorga == "otra_caja" and reciprocidad.prorrata is None:
        advertencias.append(f"ANSES no otorga la pensión. {reciprocidad.explicacion}")
    if (prorrata := reciprocidad.prorrata) is None:
        return haber_base, reciprocidad, None
    parte = prorrata.de(haber_base)
    pasos += [
        prorrata.paso(),
        Paso(
            paso="Haber base (parte de ANSES)",
            valor=str(parte),
            unidad="pesos",
            formula=f"{formato.pesos(haber_base)} × {prorrata.cuenta}",
            norma=reciprocidad.norma,
            fuente_url=reciprocidad.fuente_url,
        ),
    ]
    return parte, reciprocidad, prorrata


def _reclamos(
    s: SolicitudPension,
    del_ib: IngresoBase | None,
    porcentaje_grupo: Decimal,
    grupo: ConTopes,
    montos: MontosMensuales | MontosHistoricos,
) -> tuple[CriterioJudicial, ...]:
    """La pensión del grupo sin cada tope cuestionado que rigió (T-161).

    Los del promedio solo rigen con el causante en actividad, que es el caso de «Lohle»; el del
    haber máximo, también con un jubilado.
    """

    def pension_del_grupo(ingreso_base: Decimal) -> Decimal:
        proporcion = PORCENTAJE_DEL_IB[s.causante.condicion_aportante] / CIEN
        base = formato.redondear(proporcion * ingreso_base)
        return aplicar_topes(formato.redondear(base * porcentaje_grupo / CIEN), montos, "").haber

    return reclamos_posibles(
        del_ib,
        pension_del_grupo,
        grupo.haber,
        grupo.sin_topes,
        grupo.tope,
        montos.haber_maximo,
        s.fecha_fallecimiento,
        "el fallecimiento",
    )


def _pension_especial(
    s: SolicitudPension,
    datos: DatosContingencia,
    haber_base: Decimal,
    porcentaje_grupo: Decimal,
    montos: MontosMensuales | MontosHistoricos,
) -> PensionEspecial:
    c = s.causante
    if c.situacion == "jubilado":
        haber = formato.redondear(c.haber)
        return pension_de_jubilado(
            c.regimen, datos, s.periodo_alta, haber, porcentaje_grupo, montos
        )
    return pension_en_actividad(
        c.regimen,
        datos,
        s.periodo_alta,
        s.fecha_fallecimiento,
        haber_base,
        porcentaje_grupo,
        montos,
    )


def _con_garantias(partes: list[Parte], garantias: Garantias) -> list[Parte]:
    """La parte del suplemento y del bono del grupo de cada beneficiario, en proporción a su haber
    (criterio) y al centavo: las partes suman el suplemento y el bono del grupo."""
    haberes = [p.haber for p in partes]
    cambios: list[dict] = [{} for _ in partes]
    montos = [g.monto for g in (garantias.suplemento, garantias.bono) if g is not None]
    if any(montos) and sum(1 for h in haberes if h > 0) > 1:
        criterios.aplicar(criterios.REPARTO_DE_GARANTIAS_EN_PENSION)
    for campo, garantia in (
        ("suplemento_smvm", garantias.suplemento),
        ("bono_previsional", garantias.bono),
    ):
        if garantia is not None:
            for cambio, monto in zip(
                cambios, formato.repartir(garantia.monto, haberes), strict=True
            ):
                cambio[campo] = monto
    return [replace(p, **c) for p, c in zip(partes, cambios, strict=True)]


def _con_zona_austral(
    partes: list[Parte], beneficiarios: tuple[Beneficiario, ...], periodo: str
) -> list[Parte]:
    """La bonificación de cada parte con derecho cuyo beneficiario reside en la zona austral."""
    con_zona = []
    for p in partes:
        zona = beneficiarios[p.indice].zona_austral
        if zona is not None and p.tiene_derecho and p.haber > 0:
            suplemento = p.suplemento_smvm or Decimal(0)
            p = replace(
                p,
                bonificacion_zona_austral=bonificacion_zona_austral(
                    zona, periodo, p.haber, suplemento
                ),
            )
        con_zona.append(p)
    return con_zona
