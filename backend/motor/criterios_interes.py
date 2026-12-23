"""Tasas de interés de la calculadora y de la liquidación (esquema TasaInteres del contrato).

- `pasiva_bcra` (por defecto): tasa pasiva promedio del BCRA para uso de la justicia (Comunicado
  P 14.290), la que fijó la Corte en Spitale (2004) para las deudas previsionales. Coeficiente =
  índice a la fecha final / índice a la fecha inicial, con seis decimales; interés = monto ×
  (coeficiente − 1), al centavo.
- `arca_resarcitorio` y `arca_punitorio`: las tasas de la Ley 11.683 arts. 37 y 52, de la tabla
  de ARCA (tablas/tasas_arca.py). Son interés simple: la tasa diaria es la mensual dividida por 30
  (Res. MH 598/2019 art. 7) y cada período lleva su tasa (art. 8).

La cuenta de ARCA es la de su calculadora oficial (serviciosweb.afip.gob.ar/genericos/
calculoInteres, función `calc` de funciones_resar.js). Corren los días posteriores a la fecha
inicial, hasta la final inclusive, partidos por período de tasa. Cada tramo se mide en meses
calendario y días: si el día inicial es mayor que el final, un mes menos y los días que faltan
desde el día inicial de ese mes (recortado al último día, si no existe). El interés del tramo es
(meses + días / 30) × tasa mensual × monto / 100, al centavo, y el interés total suma los tramos.
El coeficiente que se informa es 1 + Σ (meses + días / 30) × tasa / 100, con seis decimales: con
la redondez de cada tramo, monto × (coeficiente − 1) puede diferir del interés en centavos.
"""

import calendar
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Protocol

from motor import criterios, formato
from motor.insumos import Insumo, Uso, insumo
from motor.tipos import Paso, texto_decimal
from tablas.montos import SinDatos
from tablas.tasa_pasiva import FUENTE as FUENTE_BCRA
from tablas.tasa_pasiva import FUENTE_URL as FUENTE_URL_BCRA
from tablas.tasa_pasiva import TasaPasiva
from tablas.tasas_arca import FUENTE as FUENTE_ARCA
from tablas.tasas_arca import FUENTE_URL as FUENTE_URL_ARCA
from tablas.tasas_arca import TablaTasasArca, TasaArca

PASIVA_BCRA = "pasiva_bcra"
ARCA_RESARCITORIO = "arca_resarcitorio"
ARCA_PUNITORIO = "arca_punitorio"
TASAS = (PASIVA_BCRA, ARCA_RESARCITORIO, ARCA_PUNITORIO)
DIGITOS_COEFICIENTE = Decimal("0.000001")
NORMA_SPITALE = "CSJN, Spitale (2004): tasa pasiva promedio del BCRA para las deudas previsionales"
NORMA_ARCA = {
    ARCA_RESARCITORIO: "Ley 11.683 art. 37 (intereses resarcitorios)",
    ARCA_PUNITORIO: "Ley 11.683 art. 52 (intereses punitorios)",
}
NOMBRE = {
    PASIVA_BCRA: "tasa pasiva del BCRA",
    ARCA_RESARCITORIO: "tasa de interés resarcitorio de ARCA",
    ARCA_PUNITORIO: "tasa de interés punitorio de ARCA",
}
AVISO_ARCA = (
    "Las tasas de ARCA son las de las deudas impositivas y de la seguridad social con el fisco "
    "(Ley 11.683 arts. 37 y 52). Para una deuda previsional de ANSES, la Corte fijó la tasa pasiva "
    "del BCRA (Spitale): usalas solo si la sentencia o el caso las piden. Las obligaciones en "
    "dólares o que se pagan por el monto de la categoría vigente al pago (como los aportes de "
    "autónomos) tienen otra tasa (0,83 % y 1 % mensual, art. 3 de la Res. ME 3/2024), que la API "
    "no aplica."
)


def _coeficiente(valor: Decimal) -> Decimal:
    return valor.quantize(DIGITOS_COEFICIENTE, rounding=ROUND_HALF_UP)


class Tasa(Protocol):
    clave: str

    def verificar(self, desde: date, hasta: date) -> None:
        """Responde SinDatos si la tasa no cubre los días entre las dos fechas."""

    def coeficiente(self, desde: date, hasta: date) -> Decimal:
        """Capital más intereses por peso, de `desde` a `hasta`, con seis decimales."""

    def interes(self, monto: Decimal, desde: date, hasta: date) -> Decimal:
        """Interés de `monto` de `desde` a `hasta`, al centavo."""

    def insumos(self, fechas: Iterable[date], hasta: date) -> tuple[Insumo, ...]:
        """Los valores de la tabla que usa el interés de cada una de las `fechas` a `hasta`."""


@dataclass(frozen=True)
class TasaPasivaBcra:
    tabla: TasaPasiva
    clave: str = PASIVA_BCRA

    def verificar(self, desde: date, hasta: date) -> None:
        self.tabla.indice(desde)
        self.tabla.indice(hasta)

    def coeficiente(self, desde: date, hasta: date) -> Decimal:
        return _coeficiente(self.tabla.indice(hasta) / self.tabla.indice(desde))

    def interes(self, monto: Decimal, desde: date, hasta: date) -> Decimal:
        return formato.redondear(monto * (self.coeficiente(desde, hasta) - 1))

    def insumos(self, fechas: Iterable[date], hasta: date) -> tuple[Insumo, ...]:
        """El índice de cada fecha y el del final."""
        usos = [Uso(f.isoformat(), self.tabla.indice(f)) for f in (*fechas, hasta)]
        return insumo("tasa_pasiva_bcra", usos, fuente=FUENTE_BCRA, fuente_url=FUENTE_URL_BCRA)


def sumar_meses_a_fecha(fecha: date, meses: int) -> date:
    """La misma fecha `meses` después, con el día recortado al último del mes si no existe."""
    total = fecha.year * 12 + fecha.month - 1 + meses
    anio, mes = divmod(total, 12)
    dia = min(fecha.day, calendar.monthrange(anio, mes + 1)[1])
    return date(anio, mes + 1, dia)


def meses_y_dias(desde: date, hasta: date) -> tuple[int, int]:
    """Meses calendario y días de `desde` a `hasta`, como `difFecha` de la calculadora de ARCA.

    Del 31/01 al 01/03/2025 da 1 mes y 1 día (31/01 + 1 mes = 28/02); del 15/01 al 20/03, 2
    meses y 5 días.
    """
    meses = (hasta.year - desde.year) * 12 + hasta.month - desde.month
    if desde.day > hasta.day:
        meses -= 1
        return meses, (hasta - sumar_meses_a_fecha(desde, meses)).days
    return meses, hasta.day - desde.day


@dataclass(frozen=True)
class TramoArca:
    desde: date
    """Último día sin interés del tramo: corren los días posteriores."""
    hasta: date
    meses: int
    dias: int
    tasa: Decimal
    fila: TasaArca

    @property
    def fraccion(self) -> Decimal:
        """Meses del tramo, con los días como fracción de 30."""
        return self.meses + Decimal(self.dias) / 30


@dataclass(frozen=True)
class TasaDeArca:
    tabla: TablaTasasArca
    clave: str

    @property
    def tipo(self) -> str:
        return "resarcitorio" if self.clave == ARCA_RESARCITORIO else "punitorio"

    @property
    def nombre_tasa(self) -> str:
        """«Tasa resarcitoria de ARCA» o «Tasa punitoria de ARCA»."""
        return f"Tasa {self.tipo[:-1]}a de ARCA"

    @property
    def nombre_intereses(self) -> str:
        """«Intereses resarcitorios de ARCA» o «Intereses punitorios de ARCA»."""
        return f"Intereses {self.tipo}s de ARCA"

    def verificar(self, desde: date, hasta: date) -> None:
        primer_dia = self.tabla.primera_fecha - timedelta(days=1)
        if desde < primer_dia:
            primera = formato.fecha(self.tabla.primera_fecha)
            raise SinDatos(
                f"Las tasas de ARCA están cargadas desde el {primera} (el régimen actual de su "
                f"tabla); falta el {formato.fecha(desde)}."
            )

    def tramos(self, desde: date, hasta: date) -> list[TramoArca]:
        """Los tramos de tasa entre las dos fechas; corren los días posteriores a `desde`."""
        self.verificar(desde, hasta)
        tramos = []
        if hasta <= desde:
            return tramos
        for fila in self.tabla.vigentes(desde + timedelta(days=1), hasta):
            inicio = max(desde, fila.desde - timedelta(days=1))
            fin = hasta if fila.hasta is None else min(hasta, fila.hasta)
            if fin <= inicio:
                continue
            meses, dias = meses_y_dias(inicio, fin)
            tramos.append(TramoArca(inicio, fin, meses, dias, fila.tasa(self.tipo), fila))
        return tramos

    def coeficiente(self, desde: date, hasta: date) -> Decimal:
        suma = sum((t.fraccion * t.tasa for t in self.tramos(desde, hasta)), Decimal(0))
        return _coeficiente(1 + suma / 100)

    def interes(self, monto: Decimal, desde: date, hasta: date) -> Decimal:
        return sum(
            (
                formato.redondear(t.fraccion * t.tasa * monto / 100)
                for t in self.tramos(desde, hasta)
            ),
            Decimal(0),
        )

    def insumos(self, fechas: Iterable[date], hasta: date) -> tuple[Insumo, ...]:
        """La tasa de cada período entre la primera fecha y el final."""
        primera = min((*fechas, hasta))
        filas = self.tabla.vigentes(min(primera + timedelta(days=1), hasta), hasta)
        return insumo(
            "tasa_arca",
            [
                Uso(
                    f.desde.isoformat(),
                    f.tasa(self.tipo),
                    f.norma,
                    f.fuente_url,
                    min(f.hasta or hasta, hasta).isoformat(),
                )
                for f in filas
            ],
            fuente=FUENTE_ARCA,
        )


@dataclass(frozen=True)
class AdicionalDelTitulo:
    """Un porcentaje mensual simple que una sentencia suma a la tasa pasiva (issue #290).

    No es un criterio de Iusia: no tiene fuente legal propia y se aplica solo porque lo ordena el
    título que cita `sentencia`. Corre desde la fecha de cada importe o desde `desde`, la que sea
    posterior, hasta la liquidación, con los días en proporción (mes calendario + días / 30, como
    `meses_y_dias`).
    """

    porcentaje_mensual: Decimal
    sentencia: str
    desde: date | None = None

    def meses(self, desde: date, hasta: date) -> Decimal:
        inicio = max(desde, self.desde) if self.desde is not None else desde
        if inicio >= hasta:
            return Decimal(0)
        meses, dias = meses_y_dias(inicio, hasta)
        return Decimal(meses) + Decimal(dias) / 30


AVISO_ADICIONAL = (
    "El adicional mensual no tiene fuente legal propia: se suma porque lo ordena la sentencia "
    "citada ({sentencia}). Para las deudas previsionales, la Corte fijó la tasa pasiva del BCRA "
    "(Spitale, Fallos 327:3721), y la Cámara Federal de Córdoba, Sala B, revocó un 1 % mensual "
    "así por falta de fundamentación y de fuente legal (Wortley, 11/12/2018). Verificá que el "
    "título esté firme y desde qué fecha lo fija."
)


@dataclass(frozen=True)
class TasaPasivaConAdicional:
    """La tasa pasiva del BCRA más el adicional mensual que ordena el título."""

    base: TasaPasivaBcra
    adicional: AdicionalDelTitulo
    clave: str = PASIVA_BCRA

    def verificar(self, desde: date, hasta: date) -> None:
        self.base.verificar(desde, hasta)

    def coeficiente(self, desde: date, hasta: date) -> Decimal:
        pasiva = self.base.tabla.indice(hasta) / self.base.tabla.indice(desde)
        extra = self.adicional.porcentaje_mensual * self.adicional.meses(desde, hasta) / 100
        return _coeficiente(pasiva + extra)

    def interes(self, monto: Decimal, desde: date, hasta: date) -> Decimal:
        return formato.redondear(monto * (self.coeficiente(desde, hasta) - 1))

    def insumos(self, fechas: Iterable[date], hasta: date) -> tuple[Insumo, ...]:
        """Los de la tasa pasiva: el adicional lo fija la sentencia, no una tabla."""
        return self.base.insumos(fechas, hasta)


def paso_del_adicional(
    adicional: AdicionalDelTitulo, cada: str = "la fecha de cada importe"
) -> Paso:
    """El adicional mensual que ordena el título (issue #290), con la sentencia como norma."""
    inicio = (
        f"desde el {formato.fecha(adicional.desde)} o {cada}, la posterior"
        if adicional.desde is not None
        else f"desde {cada}"
    )
    return Paso(
        paso="Adicional que ordena la sentencia",
        valor=texto_decimal(adicional.porcentaje_mensual),
        unidad="porcentaje",
        formula=(
            f"Coeficiente = índice a la liquidación / índice a la fecha + "
            f"{formato.decimal_coma(adicional.porcentaje_mensual)} % × (meses + días / 30), "
            f"{inicio}; simple, sin capitalizar"
        ),
        norma=adicional.sentencia,
    )


def tasa_de_interes(
    clave: str,
    pasiva: TasaPasiva,
    arca: TablaTasasArca | None,
    adicional: AdicionalDelTitulo | None = None,
) -> Tasa:
    if adicional is not None:
        if clave != PASIVA_BCRA:
            raise ValueError("El adicional del título va solo con la tasa pasiva del BCRA.")
        criterios.aplicar(criterios.TASA_PASIVA_BCRA)
        criterios.aplicar(criterios.ADICIONAL_DE_LA_SENTENCIA)
        return TasaPasivaConAdicional(TasaPasivaBcra(pasiva), adicional)
    if clave == PASIVA_BCRA:
        criterios.aplicar(criterios.TASA_PASIVA_BCRA)
        return TasaPasivaBcra(pasiva)
    if clave in NORMA_ARCA:
        if arca is None:
            raise SinDatos("Faltan las tasas de ARCA.")
        criterios.aplicar(criterios.TASAS_DE_ARCA)
        return TasaDeArca(arca, clave)
    raise ValueError(f"Tasa desconocida: {clave}.")


def normas_aplicadas(tasa: TasaDeArca, desde: date, hasta: date) -> str:
    """Las normas de los períodos de tasa entre dos fechas, sin repetir y en orden."""
    normas: list[str] = []
    for fila in tasa.tabla.vigentes(desde + timedelta(days=1), hasta):
        if fila.norma not in normas:
            normas.append(fila.norma)
    return "; ".join(normas)


__all__ = [
    "AVISO_ADICIONAL",
    "AdicionalDelTitulo",
    "paso_del_adicional",
    "TasaPasivaConAdicional",
    "ARCA_PUNITORIO",
    "ARCA_RESARCITORIO",
    "AVISO_ARCA",
    "FUENTE_ARCA",
    "FUENTE_URL_ARCA",
    "NOMBRE",
    "NORMA_ARCA",
    "NORMA_SPITALE",
    "PASIVA_BCRA",
    "TASAS",
    "Tasa",
    "TasaDeArca",
    "TasaPasivaBcra",
    "meses_y_dias",
    "normas_aplicadas",
    "tasa_de_interes",
]
