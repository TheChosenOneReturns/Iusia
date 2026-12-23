"""Conversor de monedas anteriores a pesos (T-235, guía del backend B-25).

convertido = monto / unidades de la moneda por cada peso, con la paridad que fijó la norma de cada
cambio (tablas/monedas.py). Las paridades son potencias de diez, así que el resultado es exacto. Al
centavo se redondea como dice el Decreto 2128/91 art. 5: sube la fracción que pasa de cinco décimas
de centavo y se elimina la que es igual o menor.

Cambia la unidad, no el poder de compra. No aplica la escala de conversión del Decreto 1096/85
(arts. 4 a 6), que era para las deudas a plazo: su art. 7 dejó afuera a las remuneraciones y las
prestaciones previsionales de junio de 1985.
"""

from collections.abc import Iterable
from dataclasses import dataclass
from decimal import ROUND_HALF_DOWN, Context, Decimal, localcontext

from motor import formato
from motor.actualizacion import DatosFaltantes
from motor.herramientas import validar_importes
from motor.insumos import Insumo, Uso, insumo
from motor.movilidad import nombre_de_periodo
from motor.tipos import CENTAVO, ErrorDeSolicitud, Paso, texto_monto
from tablas.monedas import MONEDAS, MonedaDesde, TablaMonedas

PRECISION = Context(prec=120)
"""El mayor importe admitido, con las trece cifras que baja la moneda más antigua, entra."""
VIGENTE = "pesos"
ANTERIOR_AL_AUSTRAL = ("pesos_moneda_nacional", "pesos_ley", "pesos_argentinos")
FUENTE = "Texto original, argentina.gob.ar/normativa"
NORMA_REDONDEO = "Decreto 2128/91 art. 5"
AVISO_CONVERSION = (
    "Cambia la unidad monetaria, no actualiza por inflación: para llevar un importe a otra fecha, "
    "usá la actualización de importes."
)
AVISO_ESCALA = (
    "De pesos argentinos a australes usa la paridad de 1.000 a 1 del Decreto 1096/85 art. 1. No "
    "aplica la escala de conversión de sus arts. 4 a 6, que era para las deudas a plazo."
)


@dataclass(frozen=True)
class ImporteAConvertir:
    monto: Decimal
    moneda: str | None = None
    periodo: str | None = None
    concepto: str | None = None


@dataclass(frozen=True)
class ImporteConvertido:
    importe: ImporteAConvertir
    moneda: str
    unidades_por_peso: Decimal

    @property
    def exacto(self) -> Decimal:
        with localcontext(PRECISION):
            return self.importe.monto / self.unidades_por_peso

    def a_contrato(self) -> dict:
        datos = {"monto": texto_monto(self.importe.monto), "moneda": self.moneda}
        if self.importe.periodo:
            datos["periodo"] = self.importe.periodo
        if self.importe.concepto:
            datos["concepto"] = self.importe.concepto
        return datos | {
            "unidades_por_peso": format(self.unidades_por_peso, "f"),
            "convertido_exacto": texto_exacto(self.exacto),
            "convertido": texto_monto(al_centavo(self.exacto)),
        }


@dataclass(frozen=True)
class ResultadoConversion:
    importes: tuple[ImporteConvertido, ...]
    trazabilidad: tuple[Paso, ...]
    advertencias: tuple[str, ...]
    version_datos: str

    def a_contrato(self) -> dict:
        """Esquema ConversionMonedaResultado de contracts/openapi.yaml."""
        total = _suma(self.importes)
        return {
            "importes": [i.a_contrato() for i in self.importes],
            "totales": {
                "convertido_exacto": texto_exacto(total),
                "convertido": texto_monto(al_centavo(total)),
            },
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
        }


def al_centavo(valor: Decimal) -> Decimal:
    """Decreto 2128/91 art. 5: $ 0,005 da $ 0,00 y $ 0,0051 da $ 0,01."""
    with localcontext(PRECISION):
        return valor.quantize(CENTAVO, rounding=ROUND_HALF_DOWN)


def texto_exacto(valor: Decimal) -> str:
    """Sin redondear, sin ceros de más y con dos decimales por lo menos: "500.00", "0.0000125"."""
    with localcontext(PRECISION):
        entero, _, decimales = format(valor.normalize(), "f").partition(".")
    return f"{entero}.{decimales.ljust(2, '0')}"


def _suma(importes: Iterable[ImporteConvertido]) -> Decimal:
    with localcontext(PRECISION):
        return sum((i.exacto for i in importes), Decimal(0))


def convertir_a_pesos(
    importes: tuple[ImporteAConvertir, ...], monedas: TablaMonedas, version_datos: str
) -> ResultadoConversion:
    """Cada importe en pesos, con un paso por cada cambio de moneda que usó.

    Ejemplo: A 5.000.000 de junio de 1991 son 5.000.000 / 10.000 = $ 500.
    """
    validar_importes(importes)
    convertidos = []
    fuera_de_epoca = []
    for i, importe in enumerate(importes):
        moneda = _moneda(i, importe, monedas)
        convertidos.append(ImporteConvertido(importe, moneda, monedas.unidades_por_peso(moneda)))
        if importe.periodo and not monedas.de(moneda).rige_en(importe.periodo):
            fuera_de_epoca.append((i, importe.periodo, moneda))
    primera = min((c.moneda for c in convertidos), key=list(MONEDAS).index)
    cambios = monedas.cambios_desde(primera)
    advertencias = [AVISO_CONVERSION]
    if any(c.moneda in ANTERIOR_AL_AUSTRAL for c in convertidos):
        advertencias.append(AVISO_ESCALA)
    if fuera_de_epoca:
        advertencias.append(_aviso_fuera_de_epoca(fuera_de_epoca, monedas))
    if menores := sum(c.exacto < CENTAVO for c in convertidos):
        advertencias.append(
            f"{'Un importe da' if menores == 1 else f'{menores} importes dan'} menos de un "
            "centavo: usá el valor exacto."
        )
    return ResultadoConversion(
        importes=tuple(convertidos),
        trazabilidad=(
            *(_paso_del_cambio(c) for c in cambios),
            Paso(
                paso="Importes convertidos",
                valor=texto_monto(al_centavo(_suma(convertidos))),
                unidad="pesos",
                formula=(
                    "Por importe: monto / unidades de su moneda por cada peso. El total suma los "
                    "valores exactos y se lleva al centavo: sube la fracción que pasa de cinco "
                    "décimas de centavo"
                ),
                norma=NORMA_REDONDEO,
                fuente=FUENTE,
                fuente_url=monedas.de(VIGENTE).fuente_url,
                insumos=_paridades(cambios),
            ),
        ),
        advertencias=tuple(advertencias),
        version_datos=version_datos,
    )


def _moneda(i: int, importe: ImporteAConvertir, monedas: TablaMonedas) -> str:
    """La que dice el importe o, si no la dice, la que regía en su mes."""
    del_mes = monedas.del_mes(importe.periodo) if importe.periodo else ()
    if importe.periodo and not del_mes:
        primera = next(iter(monedas))
        raise DatosFaltantes(
            f"Las monedas están cargadas desde el {formato.fecha(primera.desde)}; "
            f"{nombre_de_periodo(importe.periodo)} es anterior."
        )
    if importe.moneda:
        return importe.moneda
    if not importe.periodo:
        raise ErrorDeSolicitud(
            f"Falta la moneda o el mes del importe {i + 1}.", f"importes.{i}.moneda"
        )
    if len(del_mes) > 1:
        antes, despues = del_mes
        raise ErrorDeSolicitud(
            f"En {nombre_de_periodo(importe.periodo)} la moneda cambió el "
            f"{formato.fecha(despues.desde)}: decí si el importe {i + 1} está en "
            f"{MONEDAS[antes.moneda][1]} o en {MONEDAS[despues.moneda][1]}.",
            f"importes.{i}.moneda",
        )
    return del_mes[0].moneda


def _aviso_fuera_de_epoca(casos: list[tuple[int, str, str]], monedas: TablaMonedas) -> str:
    i, periodo, moneda = casos[0]
    fila = monedas.de(moneda)
    vigencia = (
        f"que rigen desde el {formato.fecha(fila.desde)}"
        if fila.hasta is None
        else f"que rigieron del {formato.fecha(fila.desde)} al {formato.fecha(fila.hasta)}"
    )
    detalle = (
        f"El importe {i + 1} es de {nombre_de_periodo(periodo)} y está en {MONEDAS[moneda][1]}, "
        f"{vigencia}."
    )
    if len(casos) == 1:
        return f"{detalle} Revisá su moneda."
    return f"{detalle} En total son {len(casos)} los que tienen otra moneda que la de su mes."


def _paso_del_cambio(cambio: MonedaDesde) -> Paso:
    nombres = list(MONEDAS)
    _, antes = MONEDAS[nombres[nombres.index(cambio.moneda) - 1]]
    singular, plural = MONEDAS[cambio.moneda]
    unidades = format(cambio.unidades_anterior or 1, "f")
    return Paso(
        paso=f"De {antes} a {plural}",
        valor=unidades,
        unidad="coeficiente",
        formula=(
            f"1 {singular} = {_con_miles(unidades)} {antes}, desde el {formato.fecha(cambio.desde)}"
        ),
        norma=cambio.norma,
        fuente=FUENTE,
        fuente_url=cambio.fuente_url,
        insumos=_paridades((cambio,)),
    )


def _con_miles(entero: str) -> str:
    """ "10000" -> "10.000"."""
    return f"{int(entero):,}".replace(",", ".")


def _paridades(cambios: Iterable[MonedaDesde]) -> tuple[Insumo, ...]:
    return insumo(
        "paridad_monetaria",
        (
            Uso(c.desde.isoformat(), c.unidades_anterior or Decimal(1), c.norma, c.fuente_url)
            for c in cambios
        ),
    )
