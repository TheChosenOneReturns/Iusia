"""Actualización de remuneraciones y promedios (Ley 24.241 art. 24, Res. SSS 3/2021)."""

from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, replace
from datetime import date
from decimal import ROUND_HALF_UP, Context, Decimal
from typing import Protocol

from motor import criterios, formato
from motor.insumos import Insumo, Uso, insumo
from motor.moneda_original import ConversionDelPromedio, originales_por_mes
from motor.tipos import (
    CriterioActualizacion,
    ErrorDeSolicitud,
    ImporteOriginal,
    ModoPromedio,
    Remuneracion,
    texto_exacto,
    texto_monto,
)
from tablas import SinDatos, TablaMontos
from tablas.montos_historicos import TablaBasesAnteriores, TablaMontosHistoricos
from tablas.periodos import sumar_meses
from tablas.remuneraciones import (
    ANEXO_INDICE,
    DISPOSICION_INDICE,
    FIN_TRAMO_ISBIC,
    FUENTE_ISBIC,
    FUENTE_URL_INDICE,
    FUENTE_URL_ISBIC,
    IndiceRemuneraciones,
    Isbic,
    disposicion_del_periodo,
    periodo_de_cese,
)

MESES_PROMEDIO_DEPENDENCIA = 120
DOCE_DECIMALES = Decimal("0.000000000001")
"""Así se informa el coeficiente de cada mes en el detalle del promedio (T-85)."""
PRECISION_COEFICIENTE = Context(prec=40)
"""El coeficiente de 1950 tiene 17 cifras enteras: con 12 decimales pasa de las 28 de siempre."""
INICIO_TOPE_REMUNERACIONES = "1994-02"
"""Las remuneraciones anteriores al 01/02/1994 no tienen tope (Res. SSS 3/2021, ap. 4 y 5)."""
PRIMER_MES_EN_PESOS = "1992-01"
VECES_LA_BASE_MAXIMA = 100
"""Desde cuánto una remuneración ya actualizada parece cargada en la moneda de su época."""

GUIA_SIMULACION = "Usá el promedio ya actualizado (modo simulación)."


class DatosFaltantes(LookupError):
    """Faltan tablas oficiales para completar el cálculo."""


class FuenteDeActualizacion(Protocol):
    def coeficiente(
        self, periodo: str, fecha_cese: date, criterio: CriterioActualizacion
    ) -> Decimal:
        """Índice del mes de adquisición del derecho dividido por el índice del mes devengado
        (Res. SSS 3/2021, ap. 3)."""

    def base_imponible_maxima(self, periodo: str) -> Decimal:
        """Tope de la remuneración sujeta a aportes en el mes devengado (Ley 24.241 art. 9)."""


FALTAN_TABLAS = (
    "Esta fuente no tiene cargados los coeficientes de actualización de remuneraciones "
    "(disposiciones de la SSSS) ni las bases imponibles históricas."
)


class SinCoeficientesCargados:
    """Fuente vacía: obliga al modo simulación (sirve para tests y para el motor sin tablas)."""

    def coeficiente(self, periodo, fecha_cese, criterio):
        raise DatosFaltantes(f"{FALTAN_TABLAS} {GUIA_SIMULACION}")

    def base_imponible_maxima(self, periodo):
        raise DatosFaltantes(f"{FALTAN_TABLAS} {GUIA_SIMULACION}")


CESES_DESDE = date(2009, 2, 28)
"""Primer cese con los índices de la Ley 26.417 (Res. ANSES 135/2009 art. 2, Res. SSS 6/2009)."""
CESES_LEY_27426 = date(2018, 2, 28)
"""Primer cese con el índice combinado de la Ley 27.426 (Res. SSS 2-E/2018, art. 2)."""
CESES_LEY_27609 = date(2021, 2, 28)
"""Primer cese con el índice combinado de la Ley 27.609 (Res. SSS 3/2021)."""
FIN_ISBIC = FIN_TRAMO_ISBIC

FUENTE_URL_TOPE_AL_CESE = "https://www.boletinoficial.gob.ar/detalleAviso/primera/241052/20210222"


def _reglamentacion(fecha_cese: date) -> tuple[str, tuple[str, ...], tuple[str, ...]]:
    """La norma que reglamenta el promedio según el cese, con sus apartados.

    Devuelve la cita, los apartados del tope a la remuneración ya actualizada y los de los servicios
    en dependencia y como autónomo. Las reglas no cambiaron: la Res. SSS 3/2021 repite las de la
    Res. SSS 6/2009. Antes, el Decreto 679/95 topea la suma de las remuneraciones actualizadas con
    el máximo del art. 9, sin decir de qué fecha: se toma el del cese, como después (criterio).
    """
    if fecha_cese >= CESES_LEY_27609:
        return "Res. SSS 3/2021 art. 4", ("4", "5"), ("7",)
    if fecha_cese >= CESES_DESDE:
        return "Res. SSS 6/2009 art. 14", ("2", "3"), ("5",)
    return "Decreto 679/95 art. 24", ("3",), ("5",)


def _con_apartados(norma: str, apartados: tuple[str, ...]) -> str:
    *primeros, ultimo = apartados
    return f"{norma} (ap. {', '.join(primeros) + ' y ' if primeros else ''}{ultimo})"


def norma_tope_al_cese(fecha_cese: date) -> str:
    """La norma del tope a la remuneración ya actualizada, según el cese."""
    norma, tope, _ = _reglamentacion(fecha_cese)
    return _con_apartados(norma, tope)


def norma_servicios_simultaneos(fecha_cese: date) -> str:
    """La norma del cálculo con servicios en dependencia y como autónomo, según el cese."""
    norma, _, simultaneos = _reglamentacion(fecha_cese)
    return _con_apartados(norma, simultaneos)


def con_norma_del_tope(
    norma: str, fecha_cese: date, al_cese: bool = True, simultaneos: bool = False
) -> str:
    """Suma a la cita del promedio la de los topes que rigieron, sin repetir la resolución."""
    cita, del_tope, de_simultaneos = _reglamentacion(fecha_cese)
    apartados = (del_tope if al_cese else ()) + (de_simultaneos if simultaneos else ())
    if not apartados:
        return norma
    resolucion = cita.split(" art.")[0]
    if norma.endswith(resolucion):
        return norma.removesuffix(resolucion) + _con_apartados(cita, apartados)
    return f"{norma} · {_con_apartados(cita, apartados)}"


def base_al_cese(fuente: "FuenteDeActualizacion", fecha_cese: date) -> Decimal:
    """Base imponible máxima del mes en que se adquiere el derecho, el mismo del coeficiente: la
    reglamentación entiende por cesación «la fecha en que se adquiere derecho al beneficio»."""
    return fuente.base_imponible_maxima(periodo_de_cese(fecha_cese))


def marcar_tope_al_cese(fecha_cese: date) -> None:
    if fecha_cese < CESES_DESDE:
        criterios.aplicar(criterios.TOPE_AL_CESE_ANTES_DE_2009)


def texto_tope_al_cese(meses: int, base: Decimal | None) -> str:
    """Parte de la fórmula que dice en cuántos meses rigió el tope a la remuneración actualizada."""
    if not meses or base is None:
        return ""
    cuantos = "1 mes" if meses == 1 else f"{meses} meses"
    return (
        f"; en {cuantos} la remuneración actualizada se limitó a la base imponible máxima del "
        f"cese ({formato.pesos(base)})"
    )


def texto_excedente(meses: int, base: Decimal | None) -> str:
    """Parte de la fórmula que dice en cuántos meses se descontó el excedente de la suma."""
    if not meses or base is None:
        return ""
    cuantos = "1 mes" if meses == 1 else f"{meses} meses"
    return (
        f"; en {cuantos} la suma con la renta de autónomo pasó la base imponible máxima del cese "
        f"({formato.pesos(base)}) y el excedente se descontó de las dos, en proporción"
    )


def insumos_del_promedio(
    fuente: "FuenteDeActualizacion",
    fecha_cese: date,
    criterio: CriterioActualizacion,
    actualizados: list[str],
    topeados: list[str],
    con_base_del_cese: bool,
) -> tuple[Insumo, ...]:
    """Los índices de los meses `actualizados` y las bases imponibles que limitaron: la de cada mes
    de `topeados` y, si rigió algún tope a lo ya actualizado, la del cese.

    Una fuente sin tablas (la de los tests) no informa nada."""
    informar = getattr(fuente, "insumos", None)
    if informar is None:
        return ()
    bases = [*topeados, *([periodo_de_cese(fecha_cese)] if con_base_del_cese else [])]
    return informar(fecha_cese, criterio, actualizados, bases)


INICIO_MONTOS_MENSUALES = "2024-07"


class FuenteOficial:
    """Índice combinado de la SSSS y bases imponibles máximas de las resoluciones de ANSES.

    El coeficiente de cada mes es el índice del mes de adquisición del derecho (el que sigue al
    cese) dividido por el índice del mes devengado (Res. SSS 2-E/2018 art. 3 y Res. SSS 3/2021).
    La serie de la Disposición SSSS 10/2026 repite sin cambios los valores de las anteriores (Res.
    ANSES 176-E/2017, Res. SSS 27/2019, 27/2020 y 3/2021), así que sirve para todos los ceses
    desde el 28/02/2009:

    - hasta 2017 sube con la movilidad de la Ley 26.417 (marzo y septiembre);
    - de 2018 a 2020, por el RIPTE del trimestre cerrado seis meses antes (Ley 27.426);
    - desde 2021, por el RIPTE del trimestre anterior (Ley 27.609).

    Con el criterio judicial (Elliff, Blanco), las remuneraciones hasta febrero 2009 se actualizan
    con el ISBIC hasta el mes de cese o hasta febrero 2009, lo que ocurra antes. Si el cese es
    posterior, desde febrero 2009 se encadena el índice oficial:

        C_m = ISBIC(02/2009) / ISBIC(m) × índice(cese) / índice(02/2009)
    """

    def __init__(
        self,
        indice: IndiceRemuneraciones,
        historicos: TablaMontosHistoricos,
        montos: TablaMontos,
        isbic: Isbic | None = None,
        bases_anteriores: TablaBasesAnteriores | None = None,
    ):
        self.indice = indice
        self.historicos = historicos
        self.montos = montos
        self.isbic = isbic
        self.bases_anteriores = bases_anteriores
        self.fuente = f"{DISPOSICION_INDICE}, anexo {ANEXO_INDICE}"
        self.fuente_url = FUENTE_URL_INDICE

    def cita_indice(self, fecha_cese: date) -> tuple[str, str]:
        """(fuente, enlace) de la disposición que rige para el cese."""
        disposicion = disposicion_del_periodo(periodo_de_cese(fecha_cese))
        return disposicion.fuente, disposicion.fuente_url

    def ultimo_cese(self) -> date:
        """Último día de cese con índice cargado: el anterior al último día del último mes."""
        anio, mes = int(self.indice.ultimo_periodo[:4]), int(self.indice.ultimo_periodo[5:])
        primero_siguiente = date(anio + mes // 12, mes % 12 + 1, 1)
        return date.fromordinal(primero_siguiente.toordinal() - 2)

    def indice_del_cese(self, fecha_cese: date) -> tuple[str, Decimal, Decimal]:
        """(mes, valor del índice, variación en % respecto del mes anterior) que toma un cese."""
        periodo, valor = self._indice_del_cese(fecha_cese)
        anterior = self.indice.valor(sumar_meses(periodo, -1))
        return periodo, valor, (valor / anterior - 1) * 100

    def _indice_del_cese(self, fecha_cese: date) -> tuple[str, Decimal]:
        if fecha_cese < CESES_DESDE:
            raise DatosFaltantes(
                f"Para ceses anteriores al {formato_fecha(CESES_DESDE)} faltan los coeficientes "
                "de la Res. ANSES 140/95 y sus empalmes. " + GUIA_SIMULACION
            )
        periodo = periodo_de_cese(fecha_cese)
        try:
            return periodo, self.indice.valor(periodo)
        except SinDatos:
            raise DatosFaltantes(
                f"El índice cargado ({DISPOSICION_INDICE}) cubre ceses hasta el "
                f"{_ultimo_cese(self.indice.ultimo_periodo)}; para un cese posterior hace falta "
                "la disposición siguiente. " + GUIA_SIMULACION
            ) from None

    def coeficiente(
        self, periodo: str, fecha_cese: date, criterio: CriterioActualizacion
    ) -> Decimal:
        if criterio == "judicial_isbic" and periodo <= FIN_ISBIC:
            criterios.aplicar(criterios.ISBIC_HASTA_FEBRERO_2009)
            return self._coeficiente_isbic(periodo, fecha_cese)
        _, indice_cese = self._indice_del_cese(fecha_cese)
        try:
            return indice_cese / self.indice.valor(periodo)
        except SinDatos as falta:
            raise DatosFaltantes(str(falta)) from None

    def _coeficiente_isbic(self, periodo: str, fecha_cese: date) -> Decimal:
        if self.isbic is None:
            raise DatosFaltantes("El criterio judicial necesita el ISBIC, que no está cargado.")
        mes_cese = f"{fecha_cese:%Y-%m}"
        try:
            tramo = self.isbic.valor(min(mes_cese, FIN_ISBIC)) / self.isbic.valor(periodo)
        except SinDatos as falta:
            raise DatosFaltantes(str(falta)) from None
        if mes_cese <= FIN_ISBIC:
            return tramo
        _, indice_cese = self._indice_del_cese(fecha_cese)
        return tramo * indice_cese / self.indice.valor(FIN_ISBIC)

    def _fila_de_bases(self, periodo: str):
        try:
            if periodo >= INICIO_MONTOS_MENSUALES:
                return self.montos.de(periodo)
            if periodo >= self.historicos.primer_periodo or self.bases_anteriores is None:
                return self.historicos.vigente(periodo)
            return self.bases_anteriores.vigente(periodo)
        except SinDatos as falta:
            raise DatosFaltantes(str(falta)) from None

    def base_imponible_maxima(self, periodo: str) -> Decimal:
        return self._fila_de_bases(periodo).base_imponible_maxima

    def insumos(
        self,
        fecha_cese: date,
        criterio: CriterioActualizacion,
        actualizados: list[str],
        bases: list[str],
    ) -> tuple[Insumo, ...]:
        """Los índices que usa `coeficiente` en esos meses y las bases imponibles pedidas."""
        con_isbic = [p for p in actualizados if criterio == "judicial_isbic" and p <= FIN_ISBIC]
        mes_cese = f"{fecha_cese:%Y-%m}"
        isbic = [*con_isbic, min(mes_cese, FIN_ISBIC)] if con_isbic else []
        oficial = [p for p in actualizados if p not in con_isbic]
        if con_isbic and mes_cese > FIN_ISBIC:
            oficial.append(FIN_ISBIC)
        if oficial:
            oficial.append(periodo_de_cese(fecha_cese))
        disposicion, enlace = self.cita_indice(fecha_cese)
        filas = [(p, self._fila_de_bases(p)) for p in bases]
        return (
            *insumo(
                "indice_remuneraciones",
                [Uso(p, self.indice.valor(p)) for p in oficial],
                self.norma_indice(fecha_cese),
                disposicion,
                enlace,
            ),
            *insumo(
                "isbic",
                [Uso(p, self.isbic.valor(p)) for p in isbic],
                "CSJN, Elliff (2009) y Blanco (2018)",
                FUENTE_ISBIC,
                FUENTE_URL_ISBIC,
            ),
            *insumo(
                "base_imponible_maxima",
                [
                    Uso(
                        p,
                        fila.base_imponible_maxima,
                        getattr(fila, "cita_bases", None) or fila.norma,
                        fila.fuente_url,
                    )
                    for p, fila in filas
                ],
            ),
        )

    def norma_indice(self, fecha_cese: date) -> str:
        if fecha_cese < CESES_DESDE:
            return "CSJN, Elliff (2009) y Blanco (2018): ISBIC hasta el cese"
        if fecha_cese < CESES_LEY_27426:
            return "Ley 26.417 art. 2 · Res. SSS 6/2009 (índices de ANSES, Res. 176-E/2017)"
        if fecha_cese < CESES_LEY_27609:
            return "Ley 27.426 art. 3 · Res. SSS 2-E/2018"
        return "Ley 27.609 art. 4 · Res. SSS 3/2021"

    def descripcion_coeficientes(self, fecha_cese: date, criterio: CriterioActualizacion) -> str:
        mes_cese = f"{fecha_cese:%Y-%m}"
        if criterio == "judicial_isbic" and mes_cese <= FIN_ISBIC:
            return (
                f"coeficiente = ISBIC de {mes_cese} / ISBIC del mes devengado, sin índice oficial "
                f"({FUENTE_ISBIC})"
            )
        periodo, indice = self._indice_del_cese(fecha_cese)
        texto = (
            f"coeficiente = índice de {periodo} ({format(indice, 'f').replace('.', ',')}) / "
            "índice del mes devengado"
        )
        if criterio == "judicial_isbic":
            texto += (
                f"; hasta {FIN_ISBIC}: ISBIC(02/2009) / ISBIC del mes × índice de {periodo} / "
                f"índice de 02/2009 ({FUENTE_ISBIC})"
            )
        return texto


def formato_fecha(valor: date) -> str:
    return valor.strftime("%d/%m/%Y")


def _ultimo_cese(ultimo_periodo: str) -> str:
    """Último día de cese cubierto: el anterior al primer día del mes siguiente al índice."""
    anio, mes = int(ultimo_periodo[:4]), int(ultimo_periodo[5:])
    primero_siguiente = date(anio + mes // 12, mes % 12 + 1, 1)
    return formato_fecha(date.fromordinal(primero_siguiente.toordinal() - 2))


@dataclass(frozen=True)
class MesDelPromedio:
    """Un mes del período del promedio de dependencia, con los valores que usa el promedio (T-85).

    Sin remuneración en relación de dependencia (`remuneracion` en None), el mes no computa.
    """

    periodo: str
    remuneracion: Decimal | None = None
    sac: Decimal = Decimal(0)
    tope: Decimal | None = None
    coeficiente: Decimal | None = None
    tope_al_cese: Decimal | None = None
    """El de la remuneración ya actualizada: la base imponible máxima del cese. Sin tope antes de
    02/1994."""
    renta_autonoma: Decimal | None = None
    """Renta de referencia del mismo mes, a valores del cese, si también aportó como autónomo."""
    empleos: tuple[Decimal, ...] = ()
    """Lo computable de cada remuneración cargada en el mes, para el reclamo de «Lohle»."""
    originales: tuple[ImporteOriginal, ...] = ()
    """Lo cargado, por moneda, si alguna remuneración llegó en una moneda anterior (T-238)."""

    @property
    def computa(self) -> bool:
        return self.remuneracion is not None

    @property
    def computable(self) -> Decimal:
        return (self.remuneracion or Decimal(0)) - self.sac

    @property
    def topeada(self) -> bool:
        return self.tope is not None and self.computable > self.tope

    @property
    def tomada(self) -> Decimal:
        return self.tope if self.topeada and self.tope is not None else self.computable

    @property
    def actualizada_sin_tope(self) -> Decimal:
        return self.tomada * (self.coeficiente or Decimal(0))

    @property
    def topeada_al_cese(self) -> bool:
        return self.tope_al_cese is not None and self.actualizada_sin_tope > self.tope_al_cese

    @property
    def actualizada_con_tope(self) -> Decimal:
        """La actualizada con el tope al cese, antes de sumarle la renta de autónomo."""
        if self.topeada_al_cese and self.tope_al_cese is not None:
            return self.tope_al_cese
        return self.actualizada_sin_tope

    def _repartir(self, actualizada: Decimal) -> tuple[Decimal, Decimal]:
        """La remuneración y la renta del mes, sin lo que su suma pasa del tope al cese.

        El excedente se descuenta de las dos en proporción (Decreto 679/95 art. 24 ap. 5 c), así que
        cada una queda en la parte del tope que le toca. Antes de 02/1994 no hay tope.
        """
        renta = self.renta_autonoma or Decimal(0)
        suma = actualizada + renta
        if not renta or self.tope_al_cese is None or suma <= self.tope_al_cese:
            return actualizada, renta
        return actualizada * self.tope_al_cese / suma, renta * self.tope_al_cese / suma

    @property
    def actualizada(self) -> Decimal:
        """Lo que entra en el promedio."""
        return self._repartir(self.actualizada_con_tope)[0]

    @property
    def renta_computada(self) -> Decimal:
        return self._repartir(self.actualizada_con_tope)[1]

    @property
    def excedente_descontado(self) -> Decimal:
        return self.actualizada_con_tope - self.actualizada

    @property
    def sin_tope_al_cese(self) -> tuple[Decimal, Decimal]:
        """La remuneración y la renta sin el tope al cese, pero con el de la suma de las dos."""
        return self._repartir(self.actualizada_sin_tope)

    @property
    def por_separado(self) -> Decimal:
        """La suma de los empleos, cada uno con sus topes, y sin el de la suma («Lohle»)."""
        coeficiente = self.coeficiente or Decimal(0)
        total = Decimal(0)
        for computable in self.empleos or (self.computable,):
            actualizada = (
                computable if self.tope is None else min(computable, self.tope)
            ) * coeficiente
            total += (
                actualizada if self.tope_al_cese is None else min(actualizada, self.tope_al_cese)
            )
        return total

    def a_contrato(self) -> dict:
        """Esquema MesDelPromedio de contracts/openapi.yaml."""
        if not self.computa:
            return {"periodo": self.periodo, "computa": False}
        datos = {
            "periodo": self.periodo,
            "computa": True,
            "remuneracion": texto_monto(self.remuneracion),
        }
        if self.originales:
            datos["originales"] = [o.a_contrato() for o in self.originales]
        if self.sac:
            datos["sac"] = texto_monto(self.sac)
        datos["computable"] = texto_monto(self.computable)
        if self.tope is not None:
            datos["tope"] = texto_monto(self.tope)
        datos["topeada"] = self.topeada
        datos["tomada"] = texto_monto(self.tomada)
        if self.originales:
            datos["tomada_exacta"] = texto_exacto(self.tomada)
        coeficiente = (self.coeficiente or Decimal(0)).quantize(
            DOCE_DECIMALES, ROUND_HALF_UP, PRECISION_COEFICIENTE
        )
        datos["coeficiente"] = format(coeficiente, "f")
        if self.topeada_al_cese:
            datos["actualizada_sin_tope"] = texto_monto(self.actualizada_sin_tope)
        if self.renta_autonoma is not None:
            datos["renta_autonoma"] = texto_monto(self.renta_autonoma)
        if self.excedente_descontado:
            datos["excedente_descontado"] = texto_monto(self.excedente_descontado)
        datos["actualizada"] = texto_monto(self.actualizada)
        return datos


@dataclass(frozen=True)
class DetallePromedio:
    """El promedio de dependencia mes por mes: hasta los últimos 120 meses con remuneración
    computable hasta el cese (DetallePromedio)."""

    desde: str
    hasta: str
    meses: tuple[MesDelPromedio, ...]
    tope_al_cese: Decimal | None = None

    @property
    def computados(self) -> tuple[MesDelPromedio, ...]:
        return tuple(m for m in self.meses if m.computa)

    @property
    def conversion(self) -> ConversionDelPromedio:
        """Las que llegaron en una moneda anterior."""
        return ConversionDelPromedio.de(m.originales for m in self.computados)

    @property
    def suma(self) -> Decimal:
        return sum((m.actualizada for m in self.computados), Decimal(0))

    @property
    def promedio(self) -> Decimal:
        return self.suma / len(self.computados)

    @property
    def meses_con_tope_al_cese(self) -> int:
        return sum(m.topeada_al_cese for m in self.computados)

    @property
    def meses_con_excedente(self) -> int:
        return sum(bool(m.excedente_descontado) for m in self.computados)

    @property
    def meses_con_tope_a_la_suma(self) -> int:
        """Meses con varios empleos, o con un empleo y una renta de autónomo, en que algún tope a la
        suma quitó algo que cada uno por separado no pierde."""
        return sum(
            m.por_separado + (m.renta_autonoma or 0) > m.actualizada + m.renta_computada
            for m in self.computados
        )

    @property
    def promedio_sin_tope_al_cese(self) -> Decimal:
        computados = self.computados
        return sum((m.sin_tope_al_cese[0] for m in computados), Decimal(0)) / len(computados)

    @property
    def promedio_por_separado(self) -> Decimal:
        computados = self.computados
        return sum((m.por_separado for m in computados), Decimal(0)) / len(computados)

    def con_rentas(self, rentas: dict[str, Decimal]) -> "DetallePromedio":
        """El detalle con la renta de autónomo de cada mes en que también aportó así."""
        return replace(
            self,
            meses=tuple(
                replace(m, renta_autonoma=rentas[m.periodo])
                if m.computa and m.periodo in rentas
                else m
                for m in self.meses
            ),
        )

    def a_contrato(self) -> dict:
        computados = self.computados
        al_cese = {}
        if self.tope_al_cese is not None:
            al_cese = {
                "tope_al_cese": texto_monto(self.tope_al_cese),
                "meses_con_tope_al_cese": self.meses_con_tope_al_cese,
            }
        if any(m.renta_autonoma is not None for m in computados):
            al_cese["meses_con_excedente"] = self.meses_con_excedente
        return {
            "desde": self.desde,
            "hasta": self.hasta,
            "meses_computados": len(computados),
            "meses_con_tope": sum(m.topeada for m in computados),
            "meses_con_sac": sum(bool(m.sac) for m in computados),
            **al_cese,
            "suma_actualizada": texto_monto(self.suma),
            "promedio": texto_monto(self.promedio),
            "meses": [m.a_contrato() for m in self.meses],
        }


@dataclass(frozen=True)
class Promedio:
    valor: Decimal
    meses: int
    desde: str
    hasta: str
    meses_con_tope: int = 0
    meses_con_sac: int = 0
    detalle: DetallePromedio | None = None
    meses_con_tope_al_cese: int = 0


def _sumar_por_periodo(remuneraciones: list[Remuneracion]) -> dict[str, Decimal]:
    # Servicios simultáneos: se suman las remuneraciones del mismo mes antes de aplicar el tope.
    por_periodo: dict[str, Decimal] = defaultdict(Decimal)
    for remuneracion in remuneraciones:
        por_periodo[remuneracion.periodo] += remuneracion.computable
    return dict(sorted(por_periodo.items()))


def _sin_remuneraciones_hasta_cese(
    remuneraciones: tuple[Remuneracion, ...], hasta_cese: str
) -> ErrorDeSolicitud:
    """Explica por qué no hay remuneraciones computables hasta el cese y qué dato revisar."""
    declarada_post: dict[str, Decimal] = defaultdict(Decimal)
    sac_post: dict[str, Decimal] = defaultdict(Decimal)
    for r in remuneraciones:
        if r.tipo == "dependencia" and r.periodo > hasta_cese:
            declarada_post[r.periodo] += r.monto
            sac_post[r.periodo] += r.sac or Decimal(0)
    posteriores = sorted(p for p in declarada_post if declarada_post[p] - sac_post[p] > 0)
    if posteriores:
        return ErrorDeSolicitud(
            f"No hay remuneraciones en relación de dependencia hasta el cese ({hasta_cese}): "
            f"la primera es de {posteriores[0]}, posterior al cese. Revisá la fecha de cese.",
            "fecha_cese",
        )
    return ErrorDeSolicitud(
        f"No hay remuneraciones en relación de dependencia hasta el cese ({hasta_cese}). "
        "Cargá las remuneraciones o calculá con el promedio ya actualizado.",
        "remuneraciones",
    )


def _sin_remuneraciones_en_ventana(
    remuneraciones: tuple[Remuneracion, ...], desde: str, hasta: str
) -> ErrorDeSolicitud:
    """Explica por qué los 120 meses calendario previos al cese quedaron vacíos."""
    declarada: dict[str, Decimal] = defaultdict(Decimal)
    sac: dict[str, Decimal] = defaultdict(Decimal)
    for r in remuneraciones:
        if r.tipo == "dependencia":
            declarada[r.periodo] += r.monto
            sac[r.periodo] += r.sac or Decimal(0)
    periodos = sorted(p for p in declarada if declarada[p] - sac[p] > 0)
    anteriores = [p for p in periodos if p < desde]
    if anteriores:
        return ErrorDeSolicitud(
            f"No hay remuneraciones en relación de dependencia entre {desde} y {hasta}, "
            f"los 120 meses calendario previos al cese: la última es de {anteriores[-1]}. "
            "Corregí la fecha de cese o elegí el modo «últimas 120 remuneraciones efectivas».",
            "fecha_cese",
        )
    if periodos:
        return ErrorDeSolicitud(
            f"No hay remuneraciones en relación de dependencia entre {desde} y {hasta}, "
            f"los 120 meses calendario previos al cese: la primera es de {periodos[0]}, "
            "posterior al cese. Revisá la fecha de cese.",
            "fecha_cese",
        )
    return ErrorDeSolicitud(
        f"No hay remuneraciones en relación de dependencia entre {desde} y {hasta}. "
        "Cargá las remuneraciones o calculá con el promedio ya actualizado.",
        "remuneraciones",
    )


def aviso_de_moneda_anterior(meses: Iterable[MesDelPromedio], base_maxima: Decimal) -> str | None:
    """Avisa si una remuneración anterior a 1992 parece estar en la moneda de su época y se cargó
    sin decirla (T-235).

    Los índices ya vienen en pesos: A 5.000.000 de 1991 son $ 500, y sin convertir dan un promedio
    10.000 veces mayor. Un sueldo en australes, actualizado, pasa entonces 100 veces la base
    imponible máxima aunque valga el 1 % de ella; en pesos, ninguno llega. Hasta 01/1994 no hay
    tope que lo frene.
    """
    raros = [
        m
        for m in meses
        if m.computa
        and m.periodo < PRIMER_MES_EN_PESOS
        and m.actualizada_sin_tope > VECES_LA_BASE_MAXIMA * base_maxima
    ]
    if not raros:
        return None
    anio, mes = raros[0].periodo.split("-")
    primero = f"{formato.pesos(raros[0].remuneracion or Decimal(0))} en {mes}/{anio}"
    cuales = (
        f"Una remuneración anterior a 1992 parece estar en la moneda de su época: {primero}. El "
        "cálculo la toma"
        if len(raros) == 1
        else f"{len(raros)} remuneraciones anteriores a 1992 parecen estar en la moneda de su "
        f"época: la primera, {primero}. El cálculo las toma"
    )
    return (
        f"{cuales} en pesos, así que el promedio sale mucho mayor. Elegí la moneda de esos "
        "importes y volvé a calcular: A 10.000 son $ 1."
    )


def _construir_detalle_promedio(
    desde: str,
    hasta: str,
    elegidos: list[str],
    declarada: dict[str, Decimal],
    sac: dict[str, Decimal],
    empleos: dict[str, list[Decimal]],
    originales: dict[str, tuple[ImporteOriginal, ...]],
    fecha_cese: date,
    fuente: FuenteDeActualizacion,
    criterio: CriterioActualizacion,
    con_vacios: bool,
) -> Promedio:
    meses = []
    if con_vacios:
        presentes = set(elegidos)
        for i in range(MESES_PROMEDIO_DEPENDENCIA):
            periodo = sumar_meses(desde, i)
            if periodo not in presentes:
                meses.append(MesDelPromedio(periodo))
                continue
            hay_tope = periodo >= INICIO_TOPE_REMUNERACIONES
            tope = fuente.base_imponible_maxima(periodo) if hay_tope else None
            meses.append(
                MesDelPromedio(
                    periodo,
                    declarada[periodo],
                    sac[periodo],
                    tope,
                    fuente.coeficiente(periodo, fecha_cese, criterio),
                )
            )
    else:
        for periodo in elegidos:
            hay_tope = periodo >= INICIO_TOPE_REMUNERACIONES
            tope = fuente.base_imponible_maxima(periodo) if hay_tope else None
            meses.append(
                MesDelPromedio(
                    periodo,
                    declarada[periodo],
                    sac[periodo],
                    tope,
                    fuente.coeficiente(periodo, fecha_cese, criterio),
                )
            )
    # La base del cese se pide solo si hay algún mes que topear: antes de 02/1994 no existe.
    al_cese = base_al_cese(fuente, fecha_cese) if any(m.tope is not None for m in meses) else None
    meses = [
        replace(
            m,
            tope_al_cese=None if m.tope is None else al_cese,
            empleos=tuple(empleos.get(m.periodo, ())),
            originales=originales.get(m.periodo, ()) if m.computa else (),
        )
        for m in meses
    ]
    detalle = DetallePromedio(desde, hasta, tuple(meses), al_cese)
    computados = detalle.computados
    con_tope = sum(m.topeada for m in computados)
    con_sac = sum(bool(m.sac) for m in computados)
    if con_sac:
        criterios.aplicar(criterios.SAC_FUERA_DEL_PROMEDIO)
    limitados = detalle.meses_con_tope_al_cese
    if limitados:
        marcar_tope_al_cese(fecha_cese)
    return Promedio(
        detalle.promedio,
        len(computados),
        desde,
        hasta,
        con_tope,
        con_sac,
        detalle,
        limitados,
    )


def promedio_dependencia(
    remuneraciones: tuple[Remuneracion, ...],
    fecha_cese: date,
    fuente: FuenteDeActualizacion,
    criterio: CriterioActualizacion,
    modo: ModoPromedio = "ultimas_120_remuneraciones",
) -> Promedio:
    """Promedio de remuneraciones en relación de dependencia (Ley 24.241 art. 24 inc. a).

    - `ultimas_120_remuneraciones`: toma hasta las últimas 120 remuneraciones computables hasta el
      mes del cese, salteando meses inactivos o sin remuneración (Decreto 679/95 art. 24 ap. 2).
    - `ultimos_10_anios_calendario`: toma la ventana fija de los 120 meses calendario previos al
      cese, excluyendo del divisor los meses vacíos.
    """
    hasta_cese = fecha_cese.strftime("%Y-%m")
    empleos: dict[str, list[Decimal]] = defaultdict(list)
    originales = originales_por_mes(remuneraciones)
    if modo == "ultimos_10_anios_calendario":
        desde = sumar_meses(hasta_cese, -(MESES_PROMEDIO_DEPENDENCIA - 1))
        declarada: dict[str, Decimal] = defaultdict(Decimal)
        sac: dict[str, Decimal] = defaultdict(Decimal)
        for remuneracion in remuneraciones:
            if remuneracion.tipo == "dependencia" and desde <= remuneracion.periodo <= hasta_cese:
                declarada[remuneracion.periodo] += remuneracion.monto
                sac[remuneracion.periodo] += remuneracion.sac or Decimal(0)
                empleos[remuneracion.periodo].append(remuneracion.computable)
        con_remuneracion = sorted(p for p in declarada if declarada[p] - sac[p] > 0)
        if not con_remuneracion:
            raise _sin_remuneraciones_en_ventana(remuneraciones, desde, hasta_cese)
        return _construir_detalle_promedio(
            desde,
            hasta_cese,
            con_remuneracion,
            declarada,
            sac,
            empleos,
            originales,
            fecha_cese,
            fuente,
            criterio,
            con_vacios=True,
        )

    # Cada mes con sus mismos valores: la suma de los empleos, el SAC informado, el tope y el
    # coeficiente. El promedio sale de este detalle, así el que se exporta (T-85) es el que se usó.
    declarada = defaultdict(Decimal)
    sac = defaultdict(Decimal)
    for remuneracion in remuneraciones:
        if remuneracion.tipo == "dependencia" and remuneracion.periodo <= hasta_cese:
            declarada[remuneracion.periodo] += remuneracion.monto
            sac[remuneracion.periodo] += remuneracion.sac or Decimal(0)
            empleos[remuneracion.periodo].append(remuneracion.computable)
    con_remuneracion = sorted(p for p in declarada if declarada[p] - sac[p] > 0)
    if not con_remuneracion:
        raise _sin_remuneraciones_hasta_cese(remuneraciones, hasta_cese)
    elegidos = con_remuneracion[-MESES_PROMEDIO_DEPENDENCIA:]
    return _construir_detalle_promedio(
        elegidos[0],
        elegidos[-1],
        elegidos,
        declarada,
        sac,
        empleos,
        originales,
        fecha_cese,
        fuente,
        criterio,
        con_vacios=False,
    )


def rentas_por_periodo(remuneraciones: tuple[Remuneracion, ...]) -> dict[str, Decimal]:
    """Las rentas de referencia como autónomo, mes a mes y a valores del cese."""
    return _sumar_por_periodo([r for r in remuneraciones if r.tipo == "autonomo"])


def promedio_autonomo(
    rentas: dict[str, Decimal], computadas: dict[str, Decimal] | None = None
) -> Promedio:
    """Promedio de las rentas de referencia de toda la vida aportada como autónomo, a valores
    vigentes al cese (Ley 24.241 art. 24 inc. b, Res. SSS 3/2021 ap. 6, CSJN Makler).

    `computadas` son las de los meses con trabajo en dependencia, ya sin su parte del excedente.
    """
    if not rentas:
        raise ErrorDeSolicitud(
            "Hay servicios autónomos pero ninguna renta de referencia.", "remuneraciones"
        )
    periodos = list(rentas)
    suma = sum((rentas | (computadas or {})).values())
    return Promedio(suma / len(rentas), len(rentas), periodos[0], periodos[-1])


def texto_sin_sac(meses: int) -> str:
    """Parte de la fórmula del promedio que dice en cuántos meses se restó el SAC informado."""
    if not meses:
        return ""
    return f"; sin el SAC informado en {'1 mes' if meses == 1 else f'{meses} meses'}"
