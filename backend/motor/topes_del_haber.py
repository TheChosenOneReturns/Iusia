"""Los cinco topes del haber inicial, medidos en una alternativa (T-196).

Cuatro limitan la cuenta antes de sumar: los 35 años y el art. 26, en la PC, y los dos del promedio
(la remuneración ya actualizada y la suma de los trabajos de un mes). El quinto, el haber máximo,
acota el resultado. Cada uno se mide sacándolo y dejando los demás, igual que en los reclamos
posibles (motor/analisis_haber.py), así que los efectos de dos topes no se suman.

La medida depende de la alternativa: si la sentencia invalida el haber máximo, un tope de la PC que
no se notaba pasa a bajar el haber.
"""

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from tablas import MontosMensuales
from tablas.montos_historicos import MontosHistoricos

from motor import formato
from motor.analisis_haber import PORCENTAJE, UMBRAL_RAPISARDA, porcentaje
from motor.tipos import texto_decimal, texto_monto

Tope = Literal[
    "anios_pc", "pc", "remuneracion_actualizada", "servicios_simultaneos", "haber_maximo"
]
Situacion = Literal["aplicado", "sin_efecto", "invalidado", "no_rige"]

EN_LA_PC = ("anios_pc", "pc")
SIN_PC = (
    "La PC es cero porque no hay años con aportes anteriores al 01/07/1994: no hay un importe "
    "sobre el cual calcular un porcentaje."
)


@dataclass(frozen=True)
class Limitacion:
    """Un tope que limitó su cuenta."""

    tope: Tope
    haber_general: Decimal
    """PBU + PC + PAP sin este tope y con los demás, antes del haber mínimo y el máximo."""
    base: Decimal | None = None
    limite: Decimal | None = None
    """La PC sin este tope y con él. Los topes del promedio se miden sobre el haber."""
    periodo: str | None = None
    meses: int | None = None


@dataclass(frozen=True)
class NoRige:
    tope: Tope
    motivo: str


@dataclass(frozen=True)
class TopeMedido:
    tope: Tope
    situacion: Situacion
    motivo: str | None = None
    base: Decimal | None = None
    limite: Decimal | None = None
    efecto_en_haber: Decimal | None = None
    periodo: str | None = None
    meses: int | None = None

    @property
    def componente(self) -> Literal["pc", "haber"]:
        return "pc" if self.tope in EN_LA_PC else "haber"

    @property
    def quita(self) -> Decimal | None:
        """Sin redondear, como en los reclamos: el umbral se mira sobre el valor exacto."""
        if self.base is None or self.limite is None or self.base <= 0:
            return None
        return porcentaje(self.base - self.limite, self.base)

    @property
    def alcanza_umbral(self) -> bool | None:
        if self.quita is None:
            return None
        if self.tope == "haber_maximo":
            return self.quita >= UMBRAL_RAPISARDA
        if self.tope == "remuneracion_actualizada":
            return self.quita > UMBRAL_RAPISARDA
        return None

    def a_contrato(self) -> dict:
        """Esquema TopeDelHaber de contracts/openapi.yaml."""
        datos: dict = {
            "tope": self.tope,
            "componente": self.componente,
            "situacion": self.situacion,
        }
        if self.base is not None and self.limite is not None:
            datos |= {
                "base": texto_monto(self.base),
                "limite": texto_monto(self.limite),
                "perdida": texto_monto(self.base - self.limite),
            }
        if self.quita is not None:
            datos["porcentaje"] = texto_decimal(
                self.quita.quantize(PORCENTAJE, rounding=ROUND_HALF_UP)
            )
        if self.efecto_en_haber is not None:
            datos["efecto_en_haber"] = texto_monto(self.efecto_en_haber)
        for campo in ("alcanza_umbral", "periodo", "meses", "motivo"):
            valor = getattr(self, campo)
            if valor is not None:
                datos[campo] = valor
        return datos


@dataclass(frozen=True)
class TopesDelHaber:
    """Lo que hace falta para medir los topes de un haber inicial con el haber máximo o sin él."""

    haber_general: Decimal
    """PBU + PC + PAP, con los topes de la cuenta y antes del mínimo y el máximo."""
    montos: MontosMensuales | MontosHistoricos
    periodo_alta: str
    de_la_cuenta: tuple[Limitacion | NoRige, ...]
    """Los cuatro topes que limitan la cuenta, en el orden del contrato."""

    def limitacion(self, tope: Tope) -> Limitacion | None:
        return next(
            (x for x in self.de_la_cuenta if x.tope == tope and isinstance(x, Limitacion)), None
        )

    def haber(self, haber_general: Decimal | None = None, con_maximo: bool = True) -> Decimal:
        """El haber inicial que sale de esa suma, entre el mínimo y el máximo."""
        suma = self.haber_general if haber_general is None else haber_general
        haber = max(self.montos.haber_minimo, suma)
        return min(self.montos.haber_maximo, haber) if con_maximo else haber

    def medir(self, con_maximo: bool = True) -> tuple[TopeMedido, ...]:
        """Los cinco topes en una alternativa que aplica el haber máximo o que lo invalida."""
        return (
            *(self._de_la_cuenta(x, con_maximo) for x in self.de_la_cuenta),
            self._haber_maximo(con_maximo),
        )

    def _de_la_cuenta(self, x: Limitacion | NoRige, con_maximo: bool) -> TopeMedido:
        if isinstance(x, NoRige):
            return TopeMedido(x.tope, "no_rige", x.motivo)
        haber = self.haber(con_maximo=con_maximo)
        # Con dos trabajos a la vez, sacar el tope al cese reparte distinto la suma, que sigue
        # limitada, y el haber puede bajar unos pesos: ahí el tope no quita nada.
        sin_el_tope = max(haber, self.haber(x.haber_general, con_maximo))
        efecto = sin_el_tope - haber
        limite = haber if x.limite is None else x.limite
        return TopeMedido(
            x.tope,
            "aplicado" if efecto else "sin_efecto",
            motivo=None if efecto else self._por_que_no_cambia(haber),
            base=max(limite, sin_el_tope if x.base is None else x.base),
            limite=limite,
            efecto_en_haber=efecto,
            periodo=x.periodo,
            meses=x.meses,
        )

    def _por_que_no_cambia(self, haber: Decimal) -> str:
        if haber == self.montos.haber_maximo:
            quien = "el haber máximo"
        elif haber == self.montos.haber_minimo:
            quien = "el haber mínimo"
        else:
            quien = "otro tope"
        return f"Limitó la cuenta, pero el haber inicial no sube sin este tope: lo fija {quien}."

    def _haber_maximo(self, con_maximo: bool) -> TopeMedido:
        maximo = self.montos.haber_maximo
        if self.haber_general <= maximo:
            return TopeMedido(
                "haber_maximo",
                "no_rige",
                f"El haber ({formato.pesos(self.haber(con_maximo=False))}) no supera el haber "
                f"máximo ({formato.pesos(maximo)}).",
            )
        return TopeMedido(
            "haber_maximo",
            "aplicado" if con_maximo else "invalidado",
            motivo=None
            if con_maximo
            else "Esta alternativa lo invalida: el haber inicial no lo lleva.",
            base=self.haber_general,
            limite=maximo,
            efecto_en_haber=self.haber_general - maximo if con_maximo else Decimal(0),
            periodo=self.periodo_alta,
        )
