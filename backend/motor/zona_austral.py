"""Bonificación por zona austral (Ley 19.485 art. 1, texto del Decreto 1472/2008 art. 15).

El coeficiente (hoy 1,40) multiplica la jubilación o la pensión de quien reside en la zona: la
bonificación es el haber por (coeficiente − 1). Se calcula sobre el haber ya topeado y no la recorta
el haber máximo.

- Con el suplemento del art. 125 bis, el 82 % del SMVM se incrementa antes en el porcentaje de la
  zona (Res. SSS 25-E/2017, anexo punto 5): la bonificación se calcula sobre el haber más el
  suplemento.
- El bono previsional se calcula sin la bonificación (criterio): el decreto mira el haber
  previsional, y la bonificación compensa la residencia.
- Se pierde con más de 90 días corridos fuera del país (Res. ANSES 918/2024 art. 4).
"""

from dataclasses import dataclass
from decimal import Decimal

from tablas.zona_austral import ZONAS, TablaZonaAustral, tabla_zona_austral

from motor import formato
from motor.tipos import texto_decimal, texto_monto

NORMA_SUPLEMENTO = "Res. SSS 25-E/2017 anexo punto 5"
AVISO_ZONA_AUSTRAL = (
    "La bonificación por zona austral exige residir en la zona: más de 90 días corridos fuera del "
    "país la hacen perder (Res. ANSES 918/2024 art. 4). La API no la suma al haber del bono "
    "(criterio)."
)
AVISO_ZONA_RETIRO = (
    "La Ley 19.485 art. 1 (texto del Decreto 1472/2008 art. 15) nombra las jubilaciones y las "
    "pensiones; la API aplica la bonificación por zona austral también al retiro por invalidez, "
    "otra prestación del SIPA (criterio)."
)
AVISO_ZONA_LIQUIDACION = (
    "Con zona austral, `cobrado` va sin la bonificación: la API la suma a la diferencia de cada "
    "mes, también a la del aguinaldo, después de descontar el suplemento cobrado. El aporte al "
    "INSSJP se calcula sobre el haber con la bonificación (criterio). Más de 90 días corridos "
    "fuera del país la hacen perder (Res. ANSES 918/2024 art. 4)."
)


def _mes(periodo: str) -> str:
    """2004-12 → 12/2004"""
    return f"{periodo[5:]}/{periodo[:4]}"


@dataclass(frozen=True)
class BonificacionZonaAustral:
    zona: str
    coeficiente: Decimal
    base: Decimal
    """El haber más el suplemento del art. 125 bis, si lo hay."""
    monto: Decimal
    formula: str
    norma: str
    fuente_url: str

    def a_contrato(self) -> dict:
        """Esquema BonificacionZonaAustral del contrato."""
        return {
            "zona": self.zona,
            "coeficiente": texto_decimal(self.coeficiente),
            "base": texto_monto(self.base),
            "monto": texto_monto(self.monto),
            "formula": self.formula,
            "norma": self.norma,
            "fuente_url": self.fuente_url,
        }


def bonificacion_zona_austral(
    zona: str,
    periodo: str,
    haber: Decimal,
    suplemento: Decimal = Decimal(0),
    tabla: TablaZonaAustral | None = None,
) -> BonificacionZonaAustral:
    """Bonificación del mes: (haber + suplemento) × (coeficiente − 1), redondeada al centavo."""
    tabla = tabla or tabla_zona_austral()
    coeficiente, fila = tabla.coeficiente(zona, periodo)
    base = haber + suplemento
    if fila is None:
        primera = tabla.desde(zona)
        if primera is None:
            raise ValueError(f"La tabla de zona austral no tiene la zona {zona!r}.")
        return BonificacionZonaAustral(
            zona=zona,
            coeficiente=Decimal(1),
            base=base,
            monto=Decimal(0),
            formula=(
                f"{ZONAS[zona]} tiene la bonificación desde {_mes(primera.periodo)}: "
                f"en {_mes(periodo)}, todavía no."
            ),
            norma=primera.norma,
            fuente_url=primera.fuente_url,
        )
    adicional = coeficiente - 1
    monto = formato.redondear(base * adicional)
    sumandos = (
        f"({formato.pesos(haber)} + {formato.pesos(suplemento)})"
        if suplemento
        else formato.pesos(haber)
    )
    return BonificacionZonaAustral(
        zona=zona,
        coeficiente=coeficiente,
        base=base,
        monto=monto,
        formula=f"{sumandos} × {formato.decimal_coma(adicional)} = {formato.pesos(monto)}",
        norma=fila.norma + (f" · {NORMA_SUPLEMENTO}" if suplemento else ""),
        fuente_url=fila.fuente_url,
    )
