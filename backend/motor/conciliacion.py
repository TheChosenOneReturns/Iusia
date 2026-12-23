"""El haber que otorgó ANSES contra el que calcula Iusia, por concepto y por mes (E2-04).

El detalle del beneficio trae la PBU, la PC, la PAP, los años, el promedio y las remuneraciones que
usó ANSES. Acá se compara cada dato con el del caso y, si el haber no da lo mismo, se dice por qué:

- en cada mes se prueba qué regla distinta da el importe del documento (sin restar el SAC, sin un
  tope, con una fila repetida). La causa se informa solo si la cuenta da ese importe;
- el haber del documento se convierte en el de Iusia cambiando un dato por vez. Lo que mueve cada
  cambio es lo que explica esa causa, y lo que la fórmula no explica queda a la vista.

Las diferencias son siempre Iusia menos el documento.
"""

from collections import Counter, defaultdict
from collections.abc import Callable, Iterable, Iterator
from dataclasses import dataclass, replace
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from motor import formato
from motor.actualizacion import (
    DOCE_DECIMALES,
    INICIO_TOPE_REMUNERACIONES,
    PRECISION_COEFICIENTE,
    DatosFaltantes,
    FuenteDeActualizacion,
    MesDelPromedio,
    base_al_cese,
)
from motor.haber_inicial import ModeloDelHaber
from motor.movilidad import nombre_de_periodo
from motor.tipos import (
    ErrorDeSolicitud,
    Paso,
    ResultadoHaberInicial,
    SolicitudHaberInicial,
    TipoServicio,
    texto_exacto,
    texto_monto,
)
from tablas.monedas import MONEDAS
from tablas.periodos import sumar_meses
from tablas.remuneraciones import periodo_de_cese

Estado = Literal["coincide", "difiere", "sin_dato"]
EstadoMes = Literal["coincide", "difiere", "solo_en_el_documento", "solo_en_el_caso"]
Causa = Literal[
    "falta_en_el_documento",
    "fuera_del_promedio",
    "falta_en_la_carga",
    "fila_repetida",
    "sac",
    "tope_mensual",
    "tope_al_cese",
    "servicios_simultaneos",
    "remuneracion",
    "coeficiente",
    "sin_identificar",
    "promedio",
    "anios_pc",
    "anios_pap",
    "pbu",
    "redondeo",
]
CLASES: tuple[TipoServicio, ...] = ("dependencia", "autonomo")

MAXIMO_MESES = 1200
MAXIMO_ANIOS = 70
MARGEN_MINIMO = Decimal("1.00")
MARGEN_RELATIVO = Decimal("0.0001")
"""Hasta $ 1,00 o el 0,01 % del importe es redondeo: el documento puede traer el coeficiente con
menos decimales que Iusia."""
MESES_PARA_BUSCAR_EL_INDICE = 24

NORMA = "Comparación de dos cuentas del mismo haber; no aplica una norma propia"
NOMBRE_CAUSA: dict[Causa, str] = {
    "falta_en_el_documento": "Meses que el documento no toma",
    "fuera_del_promedio": "Meses que Iusia deja afuera del promedio",
    "falta_en_la_carga": "Meses que faltan en el caso",
    "fila_repetida": "Meses cargados más de una vez",
    "sac": "SAC sin restar",
    "tope_mensual": "Tope de la remuneración de cada mes",
    "tope_al_cese": "Tope de la remuneración ya actualizada",
    "servicios_simultaneos": "Excedente por trabajar en dependencia y como autónomo a la vez",
    "remuneracion": "Importes distintos",
    "coeficiente": "Coeficientes de actualización distintos",
    "sin_identificar": "Meses que difieren sin una causa identificada",
    "promedio": "Promedio distinto",
    "anios_pc": "Años de la PC",
    "anios_pap": "Años de la PAP",
    "pbu": "PBU",
    "redondeo": "Redondeo",
}
ORDEN_DE_LOS_MESES: tuple[Causa, ...] = (
    "falta_en_el_documento",
    "fuera_del_promedio",
    "falta_en_la_carga",
    "fila_repetida",
    "sac",
    "tope_mensual",
    "tope_al_cese",
    "servicios_simultaneos",
    "remuneracion",
    "coeficiente",
    "sin_identificar",
    "redondeo",
)
"""Los meses que el documento no toma se suman primero: así el promedio nunca queda sin meses."""
NOMBRE_TIPO: dict[TipoServicio, str] = {
    "dependencia": "en relación de dependencia",
    "autonomo": "como autónomo",
}

AVISO_SIMULADO = (
    "El caso usa un promedio informado a mano (modo simulación): se compara el promedio entero y "
    "no mes por mes. Para ver en qué mes cambia, cargá las remuneraciones."
)
AVISO_JUDICIAL = (
    "El caso usa el criterio judicial del ISBIC y ANSES actualiza con los coeficientes oficiales: "
    "la diferencia incluye ese reclamo. Para controlar la cuenta de ANSES, usá el oficial."
)
AVISO_SIN_EXPLICACION = (
    "La diferencia del haber no se reparte por causa: con un régimen especial el haber lo fija el "
    "cargo, y con una caja profesional ANSES paga solo su parte. Se comparan los conceptos."
)
AVISO_SIN_HABER = (
    "El documento no informa el haber inicial: la diferencia no se puede repartir por causa."
)


# --- Solicitud --------------------------------------------------------------------------------


@dataclass(frozen=True)
class MesDelBeneficio:
    """Un renglón del detalle del beneficio, tal como figura."""

    periodo: str
    tipo: TipoServicio = "dependencia"
    remuneracion: Decimal | None = None
    coeficiente: Decimal | None = None
    actualizada: Decimal | None = None


@dataclass(frozen=True)
class DetalleBeneficio:
    """Lo que dice el documento de ANSES. Cada dato es opcional: se compara lo que haya."""

    periodo_alta: str | None = None
    fecha_cese: date | None = None
    haber_inicial: Decimal | None = None
    pbu: Decimal | None = None
    pc: Decimal | None = None
    pap: Decimal | None = None
    anios_pc: int | None = None
    anios_pap: int | None = None
    promedio_dependencia: Decimal | None = None
    promedio_autonomo: Decimal | None = None
    meses: tuple[MesDelBeneficio, ...] = ()

    def promedio(self, tipo: TipoServicio) -> Decimal | None:
        return self.promedio_dependencia if tipo == "dependencia" else self.promedio_autonomo


@dataclass(frozen=True)
class SolicitudConciliacion:
    haber_inicial: SolicitudHaberInicial
    detalle: DetalleBeneficio


# --- Resultado --------------------------------------------------------------------------------


@dataclass(frozen=True)
class Concepto:
    concepto: str
    nombre: str
    unidad: Literal["pesos", "anios", "periodo", "fecha"]
    informado: Decimal | int | str | date | None
    calculado: Decimal | int | str | date | None

    @property
    def estado(self) -> Estado:
        if self.informado is None or self.calculado is None:
            return "sin_dato"
        if self.unidad == "pesos":
            return "coincide" if cerca(self.calculado, self.informado) else "difiere"
        return "coincide" if self.informado == self.calculado else "difiere"

    def _texto(self, valor: Decimal | int | str | date) -> str:
        return texto_monto(valor) if self.unidad == "pesos" else str(valor)

    def a_contrato(self) -> dict:
        datos = {"concepto": self.concepto, "nombre": self.nombre, "unidad": self.unidad}
        if self.informado is not None:
            datos["informado"] = self._texto(self.informado)
        if self.calculado is not None:
            datos["calculado"] = self._texto(self.calculado)
        if self.estado != "sin_dato" and self.unidad in ("pesos", "anios"):
            datos["diferencia"] = self._texto(self.calculado - self.informado)
        return datos | {"estado": self.estado}


@dataclass(frozen=True)
class RentaDelMes:
    """Un mes como autónomo en la cuenta de Iusia."""

    renta: Decimal
    actualizada: Decimal
    """La que entra en el promedio, sin su parte del excedente."""


@dataclass(frozen=True)
class MesConciliado:
    periodo: str
    tipo: TipoServicio
    estado: EstadoMes
    informado: MesDelBeneficio | None = None
    calculado: MesDelPromedio | RentaDelMes | None = None
    causa: Causa | None = None
    detalle: str = ""
    del_documento: Decimal | None = None
    """Lo que el documento suma en el promedio por este mes."""

    @property
    def del_caso(self) -> Decimal | None:
        return None if self.calculado is None else self.calculado.actualizada

    def a_contrato(self) -> dict:
        datos = {"periodo": self.periodo, "tipo": self.tipo, "estado": self.estado}
        if self.causa is not None:
            datos |= {"causa": self.causa, "detalle": self.detalle}
        if self.informado is not None:
            datos["informado"] = _valores(
                remuneracion=self.informado.remuneracion,
                coeficiente=self.informado.coeficiente,
                actualizada=self.informado.actualizada,
            )
        if isinstance(self.calculado, MesDelPromedio):
            mes = self.calculado
            datos["calculado"] = _valores(
                remuneracion=mes.remuneracion,
                sac=mes.sac or None,
                tomada=mes.tomada,
                coeficiente=mes.coeficiente,
                actualizada=mes.actualizada,
            )
            if mes.originales:
                datos["calculado"] |= {
                    "originales": [o.a_contrato() for o in mes.originales],
                    "tomada_exacta": texto_exacto(mes.tomada),
                }
        elif self.calculado is not None:
            datos["calculado"] = _valores(
                remuneracion=self.calculado.renta, actualizada=self.calculado.actualizada
            )
        if self.del_caso is not None and self.del_documento is not None:
            datos["diferencia"] = texto_monto(
                formato.redondear(self.del_caso) - formato.redondear(self.del_documento)
            )
        return datos


def _valores(**valores: Decimal | None) -> dict:
    return {
        nombre: texto_coeficiente(valor) if nombre == "coeficiente" else texto_monto(valor)
        for nombre, valor in valores.items()
        if valor is not None
    }


def texto_coeficiente(valor: Decimal) -> str:
    """El coeficiente con hasta 12 decimales, como en el detalle del promedio."""
    if -valor.as_tuple().exponent > 12:
        valor = valor.quantize(DOCE_DECIMALES, ROUND_HALF_UP, PRECISION_COEFICIENTE)
    return format(valor, "f")


@dataclass(frozen=True)
class CausaDeDiferencia:
    causa: Causa
    importe: Decimal
    detalle: str
    tipo: TipoServicio | None = None
    periodos: tuple[str, ...] = ()

    @property
    def nombre(self) -> str:
        nombre = NOMBRE_CAUSA[self.causa]
        return f"{nombre} (autónomo)" if self.tipo == "autonomo" else nombre

    def a_contrato(self) -> dict:
        datos = {"causa": self.causa, "nombre": self.nombre}
        if self.tipo is not None:
            datos["tipo"] = self.tipo
        datos |= {"importe": texto_monto(self.importe), "detalle": self.detalle}
        if self.periodos:
            datos["periodos"] = list(self.periodos)
        return datos


@dataclass(frozen=True)
class Explicacion:
    """La diferencia del haber repartida: las causas y lo que queda sin explicar la suman exacta."""

    haber_informado: Decimal
    haber_calculado: Decimal
    causas: tuple[CausaDeDiferencia, ...]
    sin_explicar: Decimal
    notas: tuple[str, ...] = ()

    @property
    def diferencia(self) -> Decimal:
        return self.haber_calculado - self.haber_informado

    def a_contrato(self) -> dict:
        return {
            "haber_informado": texto_monto(self.haber_informado),
            "haber_calculado": texto_monto(self.haber_calculado),
            "diferencia": texto_monto(self.diferencia),
            "causas": [c.a_contrato() for c in self.causas],
            "sin_explicar": texto_monto(self.sin_explicar),
            "notas": list(self.notas),
        }


@dataclass(frozen=True)
class Control:
    """Si los datos del documento cierran entre sí. Si no, suele ser un error de carga."""

    control: Literal["haber", "promedio", "meses"]
    nombre: str
    coincide: bool
    detalle: str
    periodos: tuple[str, ...] = ()

    def a_contrato(self) -> dict:
        datos = {
            "control": self.control,
            "nombre": self.nombre,
            "coincide": self.coincide,
            "detalle": self.detalle,
        }
        if self.periodos:
            datos["periodos"] = list(self.periodos)
        return datos


@dataclass(frozen=True)
class ResultadoConciliacion:
    periodo_alta: str
    origen_promedio: Literal["reconstruido", "simulado"]
    conceptos: tuple[Concepto, ...]
    meses: tuple[MesConciliado, ...]
    controles: tuple[Control, ...]
    explicacion: Explicacion | None
    pasos: tuple[Paso, ...]
    advertencias: tuple[str, ...]
    version_datos: str

    @property
    def coincide(self) -> bool:
        return all(c.estado != "difiere" for c in self.conceptos) and all(
            m.estado == "coincide" for m in self.meses
        )

    def a_contrato(self) -> dict:
        datos = {
            "periodo_alta": self.periodo_alta,
            "estado": "coincide" if self.coincide else "difiere",
            "origen_promedio": self.origen_promedio,
            "conceptos": [c.a_contrato() for c in self.conceptos],
        }
        if self.explicacion is not None:
            datos["explicacion"] = self.explicacion.a_contrato()
        if self.meses:
            cuenta = Counter(m.estado for m in self.meses)
            datos["resumen_meses"] = {
                "coinciden": cuenta["coincide"],
                "difieren": cuenta["difiere"],
                "solo_en_el_documento": cuenta["solo_en_el_documento"],
                "solo_en_el_caso": cuenta["solo_en_el_caso"],
            }
            distintos = [m.periodo for m in self.meses if m.estado != "coincide"]
            if distintos:
                datos["primera_diferencia"] = min(distintos)
            datos["meses"] = [m.a_contrato() for m in self.meses]
        return datos | {
            "controles_del_documento": [c.a_contrato() for c in self.controles],
            "trazabilidad": [p.a_contrato() for p in self.pasos],
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
        }


# --- Textos y márgenes ------------------------------------------------------------------------


def cerca(calculado: Decimal, informado: Decimal) -> bool:
    """Si dos importes difieren solo por el redondeo."""
    return abs(calculado - informado) <= max(MARGEN_MINIMO, abs(informado) * MARGEN_RELATIVO)


def _alguno(valores: Iterable[Decimal | None], informado: Decimal) -> bool:
    return any(cerca(v, informado) for v in valores if v is not None)


def _es_la_remuneracion(mes: MesDelPromedio, informada: Decimal) -> bool:
    """Si el documento trae la remuneración del caso: en pesos o en la moneda en que se cargó."""
    en_su_moneda = [o.remuneracion for o in mes.originales] if len(mes.originales) == 1 else []
    return _alguno((mes.tomada, mes.computable, mes.remuneracion, *en_su_moneda), informada)


def _remuneracion_del_caso(mes: MesDelPromedio) -> str:
    """ "$ 1.200,00" o, si llegó en una moneda anterior, "3.500,00 australes"."""
    if not mes.originales:
        return formato.pesos(mes.tomada)
    return " y ".join(
        f"{formato.pesos(o.remuneracion - o.sac).removeprefix('$ ')} {MONEDAS[o.moneda][1]}"
        for o in mes.originales
    )


def _periodos(periodos: Iterable[str]) -> str:
    """ "mayo 2019", "mayo 2019 y julio 2019" o "12 meses, de mayo 2019 a abril 2020"."""
    lista = sorted(periodos)
    if len(lista) > 3:
        primero, ultimo = nombre_de_periodo(lista[0]), nombre_de_periodo(lista[-1])
        return f"{len(lista)} meses, de {primero} a {ultimo}"
    nombres = [nombre_de_periodo(p) for p in lista]
    return nombres[0] if len(nombres) == 1 else f"{', '.join(nombres[:-1])} y {nombres[-1]}"


def _anios(cantidad: int) -> str:
    return "1 año" if cantidad == 1 else f"{cantidad} años"


def _corto(coeficiente: Decimal) -> str:
    """El coeficiente con seis decimales, para leerlo."""
    return formato.decimal_coma(coeficiente.quantize(Decimal("0.000001"), ROUND_HALF_UP))


# --- Mes por mes ------------------------------------------------------------------------------


def _juntar(filas: list[MesDelBeneficio]) -> MesDelBeneficio:
    """Las filas de un mismo mes, sumadas: el documento puede traer una por empleo."""
    if len(filas) == 1:
        return filas[0]

    def suma(valores: list[Decimal | None]) -> Decimal | None:
        return None if None in valores else sum(valores, Decimal(0))

    coeficientes = {f.coeficiente for f in filas}
    return MesDelBeneficio(
        filas[0].periodo,
        filas[0].tipo,
        suma([f.remuneracion for f in filas]),
        coeficientes.pop() if len(coeficientes) == 1 else None,
        suma([f.actualizada for f in filas]),
    )


class _Meses:
    """Los meses de una clase de servicio en las dos cuentas."""

    def __init__(
        self,
        tipo: TipoServicio,
        s: SolicitudHaberInicial,
        modelo: ModeloDelHaber,
        filas: tuple[MesDelBeneficio, ...],
        fuente: FuenteDeActualizacion,
    ):
        self.tipo = tipo
        self.s = s
        self.fuente = fuente
        self.filas: dict[str, list[MesDelBeneficio]] = defaultdict(list)
        for fila in filas:
            if fila.tipo == tipo:
                self.filas[fila.periodo].append(fila)
        self.cargadas: dict[str, list[Decimal]] = defaultdict(list)
        for r in s.remuneraciones:
            if r.tipo == tipo:
                self.cargadas[r.periodo].append(r.monto)
        self.caso: dict[str, MesDelPromedio | RentaDelMes] = {}
        if tipo == "autonomo":
            self.caso |= {
                p: RentaDelMes(renta, modelo.computadas[p]) for p, renta in modelo.rentas.items()
            }
        elif modelo.detalle is not None:
            self.caso |= {m.periodo: m for m in modelo.detalle.computados}
        # Si el documento no trae ningún mes de esta clase, no hay nada que comparar.
        periodos = sorted({*self.filas, *self.caso}) if self.filas else []
        self.meses = tuple(self._mes(periodo) for periodo in periodos)

    def con_topes(self, periodo: str, remuneracion: Decimal, coeficiente: Decimal) -> Decimal:
        """Una remuneración llevada al cese con los topes de Iusia."""
        if periodo < INICIO_TOPE_REMUNERACIONES:
            return remuneracion * coeficiente
        tomada = min(remuneracion, self.fuente.base_imponible_maxima(periodo))
        return min(tomada * coeficiente, base_al_cese(self.fuente, self.s.fecha_cese))

    def _coeficiente(self, periodo: str, fecha_cese: date) -> Decimal:
        return self.fuente.coeficiente(periodo, fecha_cese, self.s.criterio_actualizacion)

    def _del_documento(self, mes: MesDelBeneficio) -> Decimal | None:
        """Lo que el documento suma en el promedio por el mes.

        Sin la remuneración actualizada se la calcula con las reglas de Iusia: así lo que difiere es
        solo lo que el documento sí trae. Si faltan las tablas de ese mes, no se sabe.
        """
        if mes.actualizada is not None or mes.remuneracion is None:
            return mes.actualizada
        if self.tipo == "autonomo":
            return mes.remuneracion
        propio = self.caso.get(mes.periodo)
        if (
            isinstance(propio, MesDelPromedio)
            and mes.coeficiente is None
            and _es_la_remuneracion(propio, mes.remuneracion)
        ):
            return propio.actualizada
        try:
            coeficiente = mes.coeficiente or self._coeficiente(mes.periodo, self.s.fecha_cese)
            return self.con_topes(mes.periodo, mes.remuneracion, coeficiente)
        except DatosFaltantes:
            return None

    def _mes(self, periodo: str) -> MesConciliado:
        calculado = self.caso.get(periodo)
        if periodo not in self.filas:
            return MesConciliado(
                periodo,
                self.tipo,
                "solo_en_el_caso",
                calculado=calculado,
                causa="falta_en_el_documento",
                detalle="El documento no toma este mes.",
            )
        informado = _juntar(self.filas[periodo])
        del_documento = self._del_documento(informado)
        mes = MesConciliado(
            periodo, self.tipo, "coincide", informado, calculado, del_documento=del_documento
        )
        if calculado is None or del_documento is None:
            cargado = periodo in self.cargadas
            return replace(
                mes,
                estado="solo_en_el_documento",
                causa="fuera_del_promedio" if cargado else "falta_en_la_carga",
                detalle=(
                    "El documento lo toma. Está cargado en el caso, pero queda fuera de los meses "
                    "del promedio de Iusia."
                    if cargado
                    else "El documento lo toma y el caso no tiene un importe de ese mes."
                ),
            )
        if cerca(calculado.actualizada, del_documento):
            return mes
        causa, detalle = (
            self._causa_dependencia(calculado, informado, del_documento)
            if isinstance(calculado, MesDelPromedio)
            else self._causa_autonomo(calculado, informado, del_documento)
        )
        return replace(mes, estado="difiere", causa=causa, detalle=detalle)

    def _repetida(
        self, periodo: str, con_una_de: Callable[[int], Decimal], del_documento: Decimal
    ) -> tuple[Causa, str] | None:
        """Una fila de más: las del mes son iguales y con una sola las dos cuentas coinciden."""

        def repetidas(filas: list) -> int:
            return len(filas) if len(filas) > 1 and len(set(filas)) == 1 else 0

        veces = repetidas(self.cargadas.get(periodo, []))
        if veces and cerca(con_una_de(veces), del_documento):
            return (
                "fila_repetida",
                f"El caso tiene {veces} filas iguales de este mes y el documento cuenta una. Si no "
                "son dos empleos, quitá la que sobra.",
            )
        veces = repetidas(self.filas[periodo])
        if veces and cerca(con_una_de(1), del_documento / veces):
            return (
                "fila_repetida",
                f"El documento trae {veces} filas iguales de este mes y el caso, una.",
            )
        return None

    def _causa_dependencia(
        self, mes: MesDelPromedio, informado: MesDelBeneficio, del_documento: Decimal
    ) -> tuple[Causa, str]:
        """Prueba qué regla distinta da el importe del documento; si ninguna, qué dato cambia."""
        coeficiente = mes.coeficiente or Decimal(0)
        remuneracion = mes.remuneracion or Decimal(0)
        tope, tope_al_cese = mes.tope or Decimal(0), mes.tope_al_cese or Decimal(0)
        sin_topes = mes.computable * coeficiente

        def con_una_de(filas: int) -> Decimal:
            una = replace(mes, remuneracion=remuneracion / filas, sac=mes.sac / filas)
            return una.actualizada

        if repetida := self._repetida(mes.periodo, con_una_de, del_documento):
            return repetida
        pruebas: tuple[tuple[bool, Decimal, Causa, str], ...] = (
            (
                bool(mes.sac),
                replace(mes, sac=Decimal(0)).actualizada,
                "sac",
                f"El importe del documento sale sin restar el SAC de {formato.pesos(mes.sac)}.",
            ),
            (
                mes.topeada_al_cese,
                mes.actualizada_sin_tope,
                "tope_al_cese",
                "El importe del documento sale sin limitar la remuneración ya actualizada a "
                f"{formato.pesos(tope_al_cese)}, la base imponible máxima del cese.",
            ),
            (
                mes.topeada,
                min(sin_topes, tope_al_cese),
                "tope_mensual",
                "El importe del documento sale sin la base imponible máxima del mes, "
                f"{formato.pesos(tope)}.",
            ),
            (
                mes.topeada,
                sin_topes,
                "tope_mensual",
                "El importe del documento sale sin ningún tope: ni la base imponible máxima del "
                "mes ni la del cese.",
            ),
            (
                bool(mes.excedente_descontado),
                mes.actualizada_con_tope,
                "servicios_simultaneos",
                "El importe del documento sale sin descontar el excedente por la renta de autónomo "
                "del mismo mes.",
            ),
        )
        for corresponde, alternativa, causa, detalle in pruebas:
            if corresponde and cerca(alternativa, del_documento):
                return causa, detalle
        if informado.remuneracion is None:
            return (
                "sin_identificar",
                "El documento no trae la remuneración del mes: no se puede saber si cambia el "
                "importe o el coeficiente.",
            )
        if not _es_la_remuneracion(mes, informado.remuneracion):
            return (
                "remuneracion",
                f"La remuneración es {formato.pesos(informado.remuneracion)} en el documento y "
                f"{_remuneracion_del_caso(mes)} en el caso.",
            )
        suyo = informado.coeficiente or del_documento / mes.tomada
        return (
            "coeficiente",
            f"El coeficiente es {_corto(suyo)} en el documento y {_corto(coeficiente)} en Iusia.",
        )

    def _causa_autonomo(
        self, mes: RentaDelMes, informado: MesDelBeneficio, del_documento: Decimal
    ) -> tuple[Causa, str]:
        if repetida := self._repetida(informado.periodo, lambda n: mes.renta / n, del_documento):
            return repetida
        if mes.renta != mes.actualizada and cerca(mes.renta, del_documento):
            return (
                "servicios_simultaneos",
                "El importe del documento sale sin descontar el excedente por la remuneración en "
                "relación de dependencia del mismo mes.",
            )
        suya = del_documento if informado.remuneracion is None else informado.remuneracion
        return (
            "remuneracion",
            f"La renta es {formato.pesos(suya)} en el documento y {formato.pesos(mes.renta)} en el "
            "caso.",
        )

    @property
    def promedio_del_documento(self) -> Decimal | None:
        """El promedio que dan los meses del documento, si se conocen todos."""
        suyos = [m.del_documento for m in self.meses if m.informado is not None]
        return sum(suyos, Decimal(0)) / len(suyos) if suyos and None not in suyos else None

    def recorrido(self) -> Iterator[tuple[Causa, tuple[str, ...], Decimal, Decimal]]:
        """(causa, meses, promedio antes, promedio después) hasta llegar al promedio de Iusia.

        Primero se suman los meses que el documento no toma, después salen los que toma de más y al
        final cada mes de las dos cuentas pasa a valer lo de Iusia.
        """
        actual = {m.periodo: m.del_documento for m in self.meses if m.informado is not None}
        por_causa: dict[Causa, list[MesConciliado]] = defaultdict(list)
        for m in self.meses:
            por_causa[m.causa or "redondeo"].append(m)

        def promedio() -> Decimal:
            return sum(actual.values(), Decimal(0)) / len(actual)

        for causa in ORDEN_DE_LOS_MESES:
            if not (suyos := por_causa.get(causa)):
                continue
            antes = promedio()
            for m in suyos:
                if m.del_caso is None:
                    del actual[m.periodo]
                else:
                    actual[m.periodo] = m.del_caso
            yield causa, tuple(m.periodo for m in suyos), antes, promedio()

    def indice_del_documento(self) -> str:
        """De qué mes es el índice del documento, si sus coeficientes son los de otro cese.

        En un cese distinto todos los coeficientes cambian en la misma proporción. Alcanza con la
        mitad de los meses: en los demás puede haber regido un tope.
        """
        razones = []
        for m in self.meses:
            if m.causa == "coeficiente" and isinstance(m.calculado, MesDelPromedio):
                suyo = m.informado.coeficiente or m.del_documento / m.calculado.tomada
                razones.append((suyo / m.calculado.coeficiente, m.periodo))
        if not razones:
            return ""
        razon, periodo = sorted(razones)[len(razones) // 2]
        iguales = sum(abs(r - razon) <= 2 * MARGEN_RELATIVO for r, _ in razones)
        if 2 * iguales < len(razones):
            return ""
        del_cese = periodo_de_cese(self.s.fecha_cese)
        for meses in range(1, MESES_PARA_BUSCAR_EL_INDICE + 1):
            for otro in (sumar_meses(del_cese, -meses), sumar_meses(del_cese, meses)):
                primero = date(int(otro[:4]), int(otro[5:]), 1)
                try:
                    suyo = self._coeficiente(periodo, date.fromordinal(primero.toordinal() - 1))
                except DatosFaltantes:
                    continue
                propio = self._coeficiente(periodo, self.s.fecha_cese)
                if abs(suyo / propio - razon) <= 2 * MARGEN_RELATIVO:
                    return (
                        f" Son los coeficientes de {nombre_de_periodo(otro)} y no los de "
                        f"{nombre_de_periodo(del_cese)}: conviene revisar la fecha de cese."
                    )
        return ""


# --- El haber, de una cuenta a la otra --------------------------------------------------------


class _Recorrido:
    """Convierte el haber del documento en el de Iusia cambiando un dato por vez.

    Parte de la fórmula de Iusia con los datos del documento: lo que ese haber difiere del informado
    es lo que queda sin explicar. Un dato que el documento no trae vale lo mismo que en el caso, así
    que su diferencia, si la hay, también queda ahí.
    """

    def __init__(
        self,
        d: DetalleBeneficio,
        r: ResultadoHaberInicial,
        modelo: ModeloDelHaber,
        clases: dict[TipoServicio, _Meses],
    ):
        self.d, self.r, self.modelo, self.clases = d, r, modelo, clases
        self.informados: dict[TipoServicio, Decimal] = {}
        for tipo in modelo.promedios:
            informado = d.promedio(tipo)
            if informado is None:
                informado = clases[tipo].promedio_del_documento
            if informado is not None:
                self.informados[tipo] = informado
        self.promedios = modelo.promedios | self.informados
        self.pbu = r.pbu if d.pbu is None else d.pbu
        self.anios_pc = r.anios_pc if d.anios_pc is None else d.anios_pc
        self.anios_pap = r.anios_pap if d.anios_pap is None else d.anios_pap
        self.partida = self._partes()
        self.haber = self.partida.haber
        self.causas: list[CausaDeDiferencia] = []
        self.redondeo = Decimal(0)

    def _partes(self):
        return self.modelo.con(self.promedios, self.pbu, self.anios_pc, self.anios_pap)

    def _sumar(
        self,
        causa: Causa,
        detalle: str = "",
        tipo: TipoServicio | None = None,
        periodos: tuple[str, ...] = (),
    ) -> None:
        """Anota lo que movió el haber el último cambio."""
        nuevo = self._partes().haber
        importe, self.haber = nuevo - self.haber, nuevo
        if causa == "redondeo":
            self.redondeo += importe
        else:
            self.causas.append(CausaDeDiferencia(causa, importe, detalle, tipo, periodos))

    def _cambiar_promedio(self, tipo: TipoServicio) -> None:
        propio, informado = self.modelo.promedios[tipo], self.informados[tipo]
        meses = self.clases[tipo]
        de_sus_meses = meses.promedio_del_documento
        if not meses.caso or de_sus_meses is None or not cerca(de_sus_meses, informado):
            self.promedios[tipo] = propio
            self._sumar(
                "redondeo" if cerca(propio, informado) else "promedio",
                f"El promedio {NOMBRE_TIPO[tipo]} es {formato.pesos(informado)} en el documento y "
                f"{formato.pesos(propio)} en Iusia.",
                tipo,
            )
            return
        self.promedios[tipo] = de_sus_meses
        self._sumar("redondeo")
        for causa, periodos, antes, despues in meses.recorrido():
            self.promedios[tipo] = despues
            cuales = _periodos(periodos)
            detalle = (
                f"{cuales[0].upper()}{cuales[1:]}. El promedio pasa de {formato.pesos(antes)} a "
                f"{formato.pesos(despues)}."
            )
            if causa == "coeficiente":
                detalle += meses.indice_del_documento()
            self._sumar(causa, detalle, tipo, periodos)

    def explicar(self) -> Explicacion:
        d, r = self.d, self.r
        for tipo in self.informados:
            self._cambiar_promedio(tipo)
        if self.anios_pc != r.anios_pc:
            suyos, self.anios_pc = self.anios_pc, r.anios_pc
            self._sumar(
                "anios_pc",
                f"{_anios(suyos)} en el documento y {_anios(r.anios_pc)} en Iusia, antes de julio "
                "de 1994.",
            )
        if self.anios_pap != r.anios_pap:
            suyos, self.anios_pap = self.anios_pap, r.anios_pap
            self._sumar(
                "anios_pap",
                f"{_anios(suyos)} en el documento y {_anios(r.anios_pap)} en Iusia, desde julio de "
                "1994.",
            )
        if self.pbu != r.pbu:
            suya, self.pbu = self.pbu, r.pbu
            self._sumar(
                "redondeo" if cerca(r.pbu, suya) else "pbu",
                f"{formato.pesos(suya)} en el documento y {formato.pesos(r.pbu)} en Iusia.",
            )
        if self.redondeo:
            detalle = "Diferencias de hasta $ 1,00 o el 0,01 % de cada importe."
            self.causas.append(CausaDeDiferencia("redondeo", self.redondeo, detalle))
        return Explicacion(
            haber_informado=d.haber_inicial,
            haber_calculado=r.haber_inicial,
            causas=tuple(self.causas),
            sin_explicar=self.partida.haber - d.haber_inicial,
            notas=self._notas(),
        )

    def _notas(self) -> tuple[str, ...]:
        """Qué parte del documento no sale de sus propios datos con la fórmula de la ley."""
        notas = []
        for nombre, suya, con_sus_datos in (
            ("PC", self.d.pc, self.partida.pc),
            ("PAP", self.d.pap, self.partida.pap),
        ):
            if suya is None or cerca(con_sus_datos, suya):
                continue
            if self.informados:
                notas.append(
                    f"La {nombre} del documento es {formato.pesos(suya)} y con su promedio y sus "
                    f"años da {formato.pesos(con_sus_datos)}."
                )
            else:
                notas.append(
                    f"La {nombre} es {formato.pesos(suya)} en el documento y "
                    f"{formato.pesos(con_sus_datos)} en Iusia. Sin el promedio ni los meses del "
                    "documento no se puede saber por qué."
                )
        return tuple(notas)


# --- Controles del documento ------------------------------------------------------------------


def _control_del_haber(d: DetalleBeneficio, modelo: ModeloDelHaber) -> Control | None:
    partes = (d.pbu, d.pc, d.pap)
    if not modelo.completo or d.haber_inicial is None or None in partes:
        return None
    suma = sum(partes, Decimal(0))
    esperado = min(modelo.montos.haber_maximo, max(modelo.montos.haber_minimo, suma))
    topes = f", que con los topes del mes es {formato.pesos(esperado)}" * (esperado != suma)
    return Control(
        "haber",
        "La PBU, la PC y la PAP dan el haber",
        cerca(esperado, d.haber_inicial),
        f"Suman {formato.pesos(suma)}{topes}. El documento dice {formato.pesos(d.haber_inicial)}.",
    )


def _control_del_promedio(d: DetalleBeneficio, meses: _Meses) -> Control | None:
    propio, informado = meses.promedio_del_documento, d.promedio(meses.tipo)
    if propio is None or informado is None:
        return None
    cantidad = len(meses.filas)
    return Control(
        "promedio",
        f"Los meses {NOMBRE_TIPO[meses.tipo]} dan el promedio",
        cerca(propio, informado),
        f"{'1 mes' if cantidad == 1 else f'{cantidad} meses'} con un promedio de "
        f"{formato.pesos(propio)}. El documento dice {formato.pesos(informado)}.",
    )


def _control_de_los_meses(d: DetalleBeneficio, meses: _Meses) -> Control | None:
    completas = [
        f
        for f in d.meses
        if f.tipo == "dependencia" and None not in (f.remuneracion, f.coeficiente, f.actualizada)
    ]
    if not completas:
        return None

    def da(f: MesDelBeneficio) -> bool:
        if cerca(f.remuneracion * f.coeficiente, f.actualizada):
            return True
        try:
            con_topes = meses.con_topes(f.periodo, f.remuneracion, f.coeficiente)
        except DatosFaltantes:
            return False
        return cerca(con_topes, f.actualizada)

    no_dan = tuple(sorted({f.periodo for f in completas if not da(f)}))
    cuantos = "el mes" if len(completas) == 1 else f"los {len(completas)} meses"
    return Control(
        "meses",
        "La remuneración por el coeficiente da la actualizada",
        not no_dan,
        f"No da en {_periodos(no_dan)}. Puede ser un dato mal leído, o que el documento muestre la "
        "remuneración con el SAC."
        if no_dan
        else f"Da en {cuantos} con los tres datos.",
        no_dan,
    )


# --- Conciliación -----------------------------------------------------------------------------


def _conceptos(
    d: DetalleBeneficio, r: ResultadoHaberInicial, modelo: ModeloDelHaber, cese: date
) -> tuple[Concepto, ...]:
    def promedio(tipo: TipoServicio) -> Decimal | None:
        propio = modelo.promedios.get(tipo)
        return None if propio is None else formato.redondear(propio)

    conceptos = (
        Concepto("haber_inicial", "Haber inicial", "pesos", d.haber_inicial, r.haber_inicial),
        Concepto("pbu", "PBU", "pesos", d.pbu, r.pbu),
        Concepto("pc", "PC", "pesos", d.pc, r.pc),
        Concepto("pap", "PAP", "pesos", d.pap, r.pap),
        Concepto("anios_pc", "Años de la PC", "anios", d.anios_pc, r.anios_pc),
        Concepto("anios_pap", "Años de la PAP", "anios", d.anios_pap, r.anios_pap),
        Concepto(
            "promedio_dependencia",
            "Promedio de remuneraciones",
            "pesos",
            d.promedio_dependencia,
            promedio("dependencia"),
        ),
        Concepto(
            "promedio_autonomo",
            "Promedio de rentas de autónomo",
            "pesos",
            d.promedio_autonomo,
            promedio("autonomo"),
        ),
        Concepto("periodo_alta", "Mes de alta", "periodo", d.periodo_alta, r.periodo_alta),
        Concepto("fecha_cese", "Fecha de cese", "fecha", d.fecha_cese, cese),
    )
    return tuple(c for c in conceptos if c.informado is not None or c.calculado is not None)


def _avisos(
    s: SolicitudHaberInicial,
    d: DetalleBeneficio,
    modelo: ModeloDelHaber,
    clases: dict[TipoServicio, _Meses],
) -> tuple[str, ...]:
    avisos = []
    if s.promedio_actualizado is not None:
        avisos.append(AVISO_SIMULADO)
    if s.criterio_actualizacion == "judicial_isbic":
        avisos.append(AVISO_JUDICIAL)
    if d.fecha_cese is not None and d.fecha_cese != s.fecha_cese:
        avisos.append(
            f"El documento dice que el cese fue el {formato.fecha(d.fecha_cese)} y el caso, el "
            f"{formato.fecha(s.fecha_cese)}. El cese fija los coeficientes y los meses del "
            "promedio: revisalo antes de mirar las demás diferencias."
        )
    if d.periodo_alta is not None and d.periodo_alta != s.periodo_alta:
        avisos.append(
            f"El documento dice que el alta es de {nombre_de_periodo(d.periodo_alta)} y el caso, "
            f"de {nombre_de_periodo(s.periodo_alta)}. El alta fija la PBU, el mínimo y el máximo."
        )
    for tipo, meses in clases.items():
        propio, informado = meses.promedio_del_documento, d.promedio(tipo)
        if propio is not None and informado is not None and not cerca(propio, informado):
            avisos.append(
                f"Los meses {NOMBRE_TIPO[tipo]} del documento no dan su promedio: puede faltar una "
                "página. La diferencia del promedio va entera, sin repartirla por mes."
            )
        if informado is None and any(m.estado == "solo_en_el_caso" for m in meses.meses):
            avisos.append(
                f"Sin el promedio {NOMBRE_TIPO[tipo]} del documento no se puede controlar que "
                "estén todos sus meses: los que figuran como faltantes pueden ser de una página "
                "que no se cargó."
            )
    if not modelo.completo:
        avisos.append(AVISO_SIN_EXPLICACION)
    elif d.haber_inicial is None:
        avisos.append(AVISO_SIN_HABER)
    return tuple(avisos)


def _pasos(e: Explicacion) -> tuple[Paso, ...]:
    def paso(nombre: str, importe: Decimal, formula: str, fuente: str | None = None) -> Paso:
        return Paso(nombre, texto_monto(importe), "pesos", formula, NORMA, fuente)

    pasos = [
        paso(
            "Haber del documento",
            e.haber_informado,
            "Informado en el detalle del beneficio",
            "Dato de entrada",
        )
    ]
    if e.sin_explicar:
        pasos.append(
            paso(
                "Sin explicar",
                e.sin_explicar,
                "Haber con la fórmula de la ley y los datos del documento − haber del documento",
            )
        )
    pasos += [paso(c.nombre, c.importe, c.detalle) for c in e.causas]
    pasos.append(
        paso("Haber de Iusia", e.haber_calculado, "Haber del documento + los pasos anteriores")
    )
    return tuple(pasos)


def conciliar(
    solicitud: SolicitudConciliacion,
    calculado: ResultadoHaberInicial,
    modelo: ModeloDelHaber,
    fuente: FuenteDeActualizacion,
) -> ResultadoConciliacion:
    """Compara el detalle del beneficio con el haber ya calculado del caso."""
    s, d = solicitud.haber_inicial, solicitud.detalle
    if d == DetalleBeneficio():
        raise ErrorDeSolicitud(
            "Cargá al menos un dato del detalle del beneficio para comparar.", "detalle_beneficio"
        )
    simulado = s.promedio_actualizado is not None
    clases = {tipo: _Meses(tipo, s, modelo, d.meses, fuente) for tipo in CLASES}
    explicacion = None
    if modelo.completo and d.haber_inicial is not None:
        explicacion = _Recorrido(d, calculado, modelo, clases).explicar()
    controles = (
        _control_del_haber(d, modelo),
        *(_control_del_promedio(d, meses) for meses in clases.values()),
        _control_de_los_meses(d, clases["dependencia"]),
    )
    return ResultadoConciliacion(
        periodo_alta=s.periodo_alta,
        origen_promedio="simulado" if simulado else "reconstruido",
        conceptos=_conceptos(d, calculado, modelo, s.fecha_cese),
        # Con un promedio cargado a mano no hay meses del caso para comparar.
        meses=() if simulado else tuple(m for c in clases.values() for m in c.meses),
        controles=tuple(c for c in controles if c is not None),
        explicacion=explicacion,
        pasos=_pasos(explicacion) if explicacion is not None else (),
        advertencias=_avisos(s, d, modelo, clases),
        version_datos=calculado.version_datos,
    )
