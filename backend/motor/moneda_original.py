"""La moneda de cada remuneración del promedio (T-238, sigue al conversor de T-235).

Los índices con que se actualizan las remuneraciones ya están en pesos. Una de 1988 se cobró en
australes: antes de actualizarla hay que pasarla a pesos con la paridad de cada cambio de moneda. No
se redondea en el medio, porque $a 25.000 de 1984 son $ 0,0025 y al centavo darían cero. El promedio
se redondea al final, igual que con las demás.

La moneda la dice quien carga el dato. Se controla que haya regido en el mes: en junio de 1985
pueden ser dos.
"""

from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass
from decimal import Decimal

from motor.insumos import Insumo, Uso, insumo
from motor.tipos import ErrorDeSolicitud, ImporteOriginal, Remuneracion, TipoServicio
from tablas.monedas import MONEDAS, MonedaDesde, TablaMonedas, tabla_monedas

VIGENTE = "pesos"


def _mes(periodo: str) -> str:
    """ "1994-03" -> "03/1994"."""
    anio, mes = periodo.split("-")
    return f"{mes}/{anio}"


def verificar_moneda(
    periodo: str, tipo: TipoServicio, moneda: str, monedas: TablaMonedas | None = None
) -> None:
    """Rechaza una moneda que no puede ser la de la remuneración."""
    if moneda == VIGENTE:
        return
    if tipo != "dependencia":
        raise ErrorDeSolicitud(
            "La renta de referencia de un autónomo va en pesos, a valores del cese: la moneda se "
            "elige solo en relación de dependencia.",
            "moneda",
        )
    monedas = monedas or tabla_monedas()
    fila = monedas.de(moneda)
    if fila.rige_en(periodo):
        return
    del_mes = " o ".join(MONEDAS[m.moneda][1] for m in monedas.del_mes(periodo))
    raise ErrorDeSolicitud(
        f"En {_mes(periodo)} no regían los {MONEDAS[moneda][1]}"
        + (f", sino los {del_mes}" if del_mes else "")
        + ". Corregí la moneda o el mes, o cargá el importe ya pasado a pesos.",
        "moneda",
    )


def remuneracion_en_pesos(
    periodo: str,
    monto: Decimal,
    tipo: TipoServicio,
    sac: Decimal,
    moneda: str,
    monedas: TablaMonedas | None = None,
) -> Remuneracion:
    """La remuneración en pesos y sin redondear, con el importe cargado en `original`."""
    monedas = monedas or tabla_monedas()
    verificar_moneda(periodo, tipo, moneda, monedas)
    if moneda == VIGENTE:
        return Remuneracion(periodo, monto, tipo, sac)
    unidades = monedas.unidades_por_peso(moneda)
    return Remuneracion(
        periodo,
        monto / unidades,
        tipo,
        sac / unidades,
        ImporteOriginal(moneda, monto, sac, unidades),
    )


def originales_por_mes(
    remuneraciones: Iterable[Remuneracion],
) -> dict[str, tuple[ImporteOriginal, ...]]:
    """Lo cargado en cada mes que tiene alguna remuneración en una moneda anterior, por moneda."""
    por_mes: dict[str, dict[str, ImporteOriginal]] = defaultdict(dict)
    for r in remuneraciones:
        if r.tipo != "dependencia":
            continue
        suya = r.original or ImporteOriginal(VIGENTE, r.monto, r.sac, Decimal(1))
        previa = por_mes[r.periodo].get(suya.moneda)
        por_mes[r.periodo][suya.moneda] = suya if previa is None else previa + suya
    return {
        periodo: tuple(suyas[m] for m in MONEDAS if m in suyas)
        for periodo, suyas in por_mes.items()
        if set(suyas) != {VIGENTE}
    }


@dataclass(frozen=True)
class ConversionDelPromedio:
    """Las remuneraciones de un promedio que llegaron en una moneda anterior."""

    meses: int = 0
    cambios: tuple[MonedaDesde, ...] = ()
    """Los cambios que se usaron, desde el que siguió a la moneda más antigua."""
    monedas: tuple[str, ...] = ()

    @classmethod
    def de(cls, originales: Iterable[tuple[ImporteOriginal, ...]]) -> "ConversionDelPromedio":
        convertidos = [suyos for suyos in originales if suyos]
        usadas = {o.moneda for suyos in convertidos for o in suyos} - {VIGENTE}
        if not usadas:
            return cls()
        en_orden = tuple(m for m in MONEDAS if m in usadas)
        return cls(len(convertidos), tabla_monedas().cambios_desde(en_orden[0]), en_orden)

    @property
    def texto(self) -> str:
        """Parte de la fórmula que dice cuántas se convirtieron."""
        if not self.meses:
            return ""
        cuantos = "1 mes" if self.meses == 1 else f"{self.meses} meses"
        *primeras, ultima = [MONEDAS[m][1] for m in self.monedas]
        nombres = " y ".join(filter(None, (", ".join(primeras), ultima)))
        return f"; las de {cuantos} se pasaron de {nombres} a pesos, sin redondear"

    @property
    def norma(self) -> str:
        return "".join(f" · {c.norma}" for c in self.cambios)

    @property
    def insumos(self) -> tuple[Insumo, ...]:
        return paridades(self.cambios)


def paridades(cambios: Iterable[MonedaDesde]) -> tuple[Insumo, ...]:
    return insumo(
        "paridad_monetaria",
        (
            Uso(c.desde.isoformat(), c.unidades_anterior or Decimal(1), c.norma, c.fuente_url)
            for c in cambios
        ),
    )
