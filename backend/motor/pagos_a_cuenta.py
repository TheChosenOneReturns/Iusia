"""Pagos a cuenta y aporte al INSSJP en la liquidación de una sentencia.

Pagos a cuenta (Código Civil y Comercial, arts. 900 a 903): un pago que ANSES hizo en una fecha,
sin decir a qué lo imputa, va primero a los intereses devengados hasta ese día (art. 903) y el resto
al capital de las diferencias vencidas. Como todas devengan la misma tasa, son igualmente onerosas y
el pago se reparte a prorrata (art. 902 inc. b). Los intereses no se capitalizan (art. 770): los
que quedan sin pagar no generan intereses, y el capital que queda sigue devengando desde la fecha
del pago. Lo que excede la deuda vencida se aplica a las diferencias que vencen después, en su
vencimiento.

Aporte al INSSJP (Ley 19.032 art. 8, texto según la Ley 25.615 art. 6): ANSES lo descuenta de los
haberes (art. 9), así que también de las diferencias que paga la sentencia.
- Inc. a: 3 % hasta el haber mínimo y 6 % sobre lo que lo excede, sobre los haberes, incluido el
  haber complementario.
- Inc. b: 6 % para los beneficiarios ex autónomos.
El aporte de una diferencia es el aporte del haber con la diferencia menos el del haber cobrado:
así la parte que pasa el haber mínimo paga el 6 %. En el aguinaldo, el haber mínimo se toma en
proporción (la mitad, por los meses del semestre), como el aguinaldo de quien cobra el mínimo.
"""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from motor import formato
from motor.tipos import texto_monto

APORTE_GENERAL = "general"
APORTE_EX_AUTONOMO = "ex_autonomo"
REGIMENES_APORTE = (APORTE_GENERAL, APORTE_EX_AUTONOMO)
TASA_HASTA_MINIMO = Decimal("0.03")
TASA_EXCEDENTE = Decimal("0.06")
TASA_EX_AUTONOMO = Decimal("0.06")
NORMA_INSSJP = {
    APORTE_GENERAL: "Ley 19.032 art. 8 inc. a y art. 9 (texto según la Ley 25.615 art. 6)",
    APORTE_EX_AUTONOMO: "Ley 19.032 art. 8 inc. b y art. 9 (texto según la Ley 25.615 art. 6)",
}
FUENTE_INSSJP = "Ley 19.032, texto actualizado (Biblioteca Electrónica de ARCA)"
FUENTE_URL_INSSJP = "https://biblioteca.afip.gob.ar/dcp/LEY_C_019032_1971_05_13"
NORMA_PAGOS = "Código Civil y Comercial arts. 902 inc. b, 903 y 770"
FUENTE_PAGOS = "Ley 26.994, Código Civil y Comercial de la Nación (InfoLEG)"
FUENTE_URL_PAGOS = (
    "https://servicios.infoleg.gob.ar/infolegInternet/anexos/235000-239999/235975/norma.htm"
)
MAXIMO_PAGOS = 15
DIGITOS_COEFICIENTE = Decimal("0.000001")


@dataclass(frozen=True)
class PagoACuenta:
    """Importe que ANSES pagó en una fecha a cuenta de la sentencia, sin imputarlo a un mes."""

    fecha: date
    monto: Decimal
    concepto: str | None = None


def aporte(monto: Decimal, minimo: Decimal, regimen: str) -> Decimal:
    """Aporte sin redondear sobre un haber (o un aguinaldo, con su mínimo proporcional)."""
    if regimen == APORTE_EX_AUTONOMO:
        return monto * TASA_EX_AUTONOMO
    return TASA_HASTA_MINIMO * min(monto, minimo) + TASA_EXCEDENTE * max(Decimal(0), monto - minimo)


def aporte_de_la_diferencia(
    regimen: str,
    haber_cobrado: Decimal,
    diferencia: Decimal,
    diferencia_mensual: Decimal,
    minimo: Decimal,
    proporcion_semestre: Decimal,
) -> Decimal:
    """Aporte de la diferencia de un mes, redondeado al centavo.

    La diferencia se toma primero como haber del mes, hasta la diferencia mensual, y el resto como
    aguinaldo. Ejemplo con mínimo 100: cobrado 90 y diferencia 20 (sin aguinaldo) dan
    3 % × 10 + 6 % × 10 = 0,90.
    """
    mensual = min(diferencia, diferencia_mensual)
    sac = diferencia - mensual
    total = aporte(haber_cobrado + mensual, minimo, regimen) - aporte(
        haber_cobrado, minimo, regimen
    )
    if sac > 0:
        minimo_sac = minimo / 2 * proporcion_semestre
        sac_cobrado = haber_cobrado / 2 * proporcion_semestre
        total += aporte(sac_cobrado + sac, minimo_sac, regimen) - aporte(
            sac_cobrado, minimo_sac, regimen
        )
    return formato.redondear(total)


@dataclass(frozen=True)
class PagoImputado:
    fecha: date
    monto: Decimal
    concepto: str | None
    intereses_a_la_fecha: Decimal
    """Intereses devengados y no pagados el día del pago, antes de imputarlo."""
    a_intereses: Decimal
    a_capital: Decimal
    excedente: Decimal
    """Lo que supera la deuda vencida ese día; se aplica a las diferencias que vencen después."""
    capital_pendiente: Decimal
    intereses_pendientes: Decimal

    def a_contrato(self) -> dict:
        pago = {"fecha": self.fecha.isoformat(), "monto": texto_monto(self.monto)}
        if self.concepto:
            pago["concepto"] = self.concepto
        pago |= {
            "intereses_a_la_fecha": texto_monto(self.intereses_a_la_fecha),
            "a_intereses": texto_monto(self.a_intereses),
            "a_capital": texto_monto(self.a_capital),
        }
        if self.excedente > 0:
            pago["excedente"] = texto_monto(self.excedente)
        return pago | {
            "capital_pendiente": texto_monto(self.capital_pendiente),
            "intereses_pendientes": texto_monto(self.intereses_pendientes),
        }


@dataclass(frozen=True)
class Imputacion:
    pagos: tuple[PagoImputado, ...]
    total_pagado: Decimal
    intereses_devengados: Decimal
    """Todos los intereses devengados hasta la liquidación: los pagados y los pendientes."""
    capital_pendiente: Decimal
    intereses_pendientes: Decimal
    excedente: Decimal
    """Lo que los pagos superan a toda la deuda a la fecha de liquidación."""

    @property
    def saldo(self) -> Decimal:
        return self.capital_pendiente + self.intereses_pendientes

    def a_contrato(self) -> dict:
        imputacion = {
            "pagos": [p.a_contrato() for p in self.pagos],
            "intereses_devengados": texto_monto(self.intereses_devengados),
            "capital_pendiente": texto_monto(self.capital_pendiente),
            "intereses_pendientes": texto_monto(self.intereses_pendientes),
            "saldo": texto_monto(self.saldo),
        }
        if self.excedente > 0:
            imputacion["excedente"] = texto_monto(self.excedente)
        return imputacion


class _Deuda:
    """La diferencia de un mes: vence el último día del mes y devenga desde `desde`."""

    def __init__(self, vence: date, capital: Decimal):
        self.vence = vence
        self.capital = capital
        self.desde = vence
        self.activa = False


def _prorrata(deudas: list[_Deuda], monto: Decimal) -> None:
    """Resta `monto` del capital de `deudas` en proporción; el último absorbe el redondeo."""
    total = sum((d.capital for d in deudas), Decimal(0))
    resto = monto
    for i, deuda in enumerate(deudas):
        parte = resto if i == len(deudas) - 1 else formato.redondear(monto * deuda.capital / total)
        parte = min(parte, deuda.capital)
        deuda.capital -= parte
        resto -= parte


def imputar_pagos(
    diferencias: list[tuple[date, Decimal]],
    pagos: tuple[PagoACuenta, ...],
    fecha_liquidacion: date,
    indice: Callable[[date], Decimal],
) -> Imputacion:
    """Imputa los pagos a cuenta a las diferencias (vencimiento, capital) de los meses que se pagan.

    Sin pagos, los intereses devengados son la suma de los intereses de cada mes de la
    liquidación: los mismos coeficientes, sobre el mismo capital.
    """
    deudas = [_Deuda(vence, capital) for vence, capital in sorted(diferencias) if capital > 0]
    pendientes = Decimal(0)
    devengados = Decimal(0)
    credito = Decimal(0)

    def coeficiente(desde: date, hasta: date) -> Decimal:
        return (indice(hasta) / indice(desde)).quantize(DIGITOS_COEFICIENTE, rounding=ROUND_HALF_UP)

    def devengar(hasta: date) -> list[_Deuda]:
        nonlocal pendientes, devengados, credito
        vencidas = []
        for deuda in deudas:
            if deuda.vence > hasta:
                break
            if not deuda.activa:
                deuda.activa = True
                aplicado = min(credito, deuda.capital)
                deuda.capital -= aplicado
                credito -= aplicado
            if deuda.capital > 0 and deuda.desde < hasta:
                interes = formato.redondear(deuda.capital * (coeficiente(deuda.desde, hasta) - 1))
                pendientes += interes
                devengados += interes
            deuda.desde = hasta
            vencidas.append(deuda)
        return [d for d in vencidas if d.capital > 0]

    imputados = []
    for pago in sorted(pagos, key=lambda p: p.fecha):
        vencidas = devengar(pago.fecha)
        a_la_fecha = pendientes
        a_intereses = min(pago.monto, pendientes)
        pendientes -= a_intereses
        resto = pago.monto - a_intereses
        capital_vencido = sum((d.capital for d in vencidas), Decimal(0))
        a_capital = min(resto, capital_vencido)
        if a_capital > 0:
            _prorrata(vencidas, a_capital)
        excedente = resto - a_capital
        credito += excedente
        imputados.append(
            PagoImputado(
                fecha=pago.fecha,
                monto=pago.monto,
                concepto=pago.concepto,
                intereses_a_la_fecha=a_la_fecha,
                a_intereses=a_intereses,
                a_capital=a_capital,
                excedente=excedente,
                capital_pendiente=max(
                    Decimal(0), sum((d.capital for d in deudas), Decimal(0)) - credito
                ),
                intereses_pendientes=pendientes,
            )
        )

    devengar(fecha_liquidacion)
    # Un crédito que sobró cuando ya no quedaba capital paga los intereses pendientes (art. 903).
    a_intereses = min(credito, pendientes)
    pendientes -= a_intereses
    credito -= a_intereses
    return Imputacion(
        pagos=tuple(imputados),
        total_pagado=sum((p.monto for p in pagos), Decimal(0)),
        intereses_devengados=devengados,
        capital_pendiente=sum((d.capital for d in deudas), Decimal(0)),
        intereses_pendientes=pendientes,
        excedente=credito,
    )
