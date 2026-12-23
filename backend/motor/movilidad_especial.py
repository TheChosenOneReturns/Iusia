"""Movilidad propia de los regímenes especiales (T-124 y T-125; diseño: #342, etapa 2).

El haber de un régimen especial es el haber general (H_gen) más un suplemento hasta el haber del
régimen (`regimenes_especiales.py`). Después del alta, cada parte se mueve con su regla:

- H_gen sigue la movilidad general de cada mes (`movilidad.py`).
- El haber del régimen sigue la remuneración del cargo en actividad:
  - docente (Ley 24.016 art. 4; CSJN, *Gemelli*, 28/07/2005), investigador (Ley 22.929 art. 7) y
    docente universitario (Ley 26.508 art. 1 inc. c, que remite a la Ley 22.929): porcentaje ×
    remuneración del cargo del mes;
  - magistrado y servicio exterior: el haber del régimen del mes base × la variación porcentual de
    la remuneración del cargo desde ese mes (Ley 24.018 art. 27, Ley 22.731 art. 6, Ley 27.546 art.
    17 y Res. SSS 10/2020 anexo I pt. 9 y anexo II pt. 6). El haber conserva su relación con el
    cargo, así que el límite del alta se sigue cumpliendo y no se vuelve a aplicar.
- Suplemento del mes = máx(0; haber del régimen − H_gen del mes). Con suplemento, en docente,
  docente universitario e investigador, se descuenta la deducción del art. 9 ap. 2 de la Ley 24.463
  con el haber máximo del mes.

Es la movilidad de la ley, no la que paga ANSES a los docentes: la Ley 24.016 la mueve con el RIPDOC
(Res. SSS 30/2011 art. 5, texto de la Res. MTEySS 1567/2022) y la Ley 26.508, con el aumento
salarial acordado (Res. SSS 33/2009 art. 2, texto de la Res. MTEySS 1566/2022). Son índices
promedio del sector, no la remuneración del cargo.

No hay una tabla oficial de la remuneración de cada cargo: la serie la informa el usuario.
"""

from collections.abc import Mapping
from dataclasses import dataclass
from decimal import Decimal

from motor import criterios, formato, nombres
from motor.regimenes_especiales import (
    CON_LIMITE,
    DEFINICIONES,
    DOCENTES,
    URL_LEY_22731,
    URL_LEY_22929,
    URL_LEY_24016,
    URL_LEY_25239,
    URL_RES_6_2009,
    URL_RES_10_2020,
    deduccion_art9,
    escala_del_alta,
)
from motor.tipos import ErrorDeSolicitud, texto_monto

MAXIMO_REMUNERACIONES = 600
INICIO_LEY_27546 = "2020-04"
"""Magistrado y servicio exterior: antes regía el régimen previo, que no se modela."""
URL_LEY_26508 = "https://www.argentina.gob.ar/normativa/nacional/norma-157398/texto"
FUENTE_CARGO = "Remuneración del cargo en actividad, informada por el usuario"

NORMAS: dict[str, tuple[str, str]] = {
    "docente": ("Ley 24.016 art. 4 · CSJN, Gemelli (2005)", URL_LEY_24016),
    "docente_universitario": ("Ley 26.508 art. 1 inc. c · Ley 22.929 art. 7", URL_LEY_26508),
    "investigador": ("Ley 22.929 art. 7", URL_LEY_22929),
    "magistrado": (
        "Ley 24.018 art. 27 · Ley 27.546 art. 17 · Res. SSS 10/2020 anexo I pt. 9",
        URL_RES_10_2020,
    ),
    "servicio_exterior": (
        "Ley 22.731 art. 6 · Ley 27.546 art. 17 · Res. SSS 10/2020 anexo II pt. 6",
        URL_LEY_22731,
    ),
}
"""Norma y enlace de la movilidad del haber del régimen."""


@dataclass(frozen=True)
class MovilidadRegimenEspecial:
    """Esquema MovilidadRegimenEspecial del contrato."""

    regimen: str
    haber_general_inicial: Decimal
    """H_gen del mes base: `haber_general_otorgado` (o `haber_general`) del haber inicial."""
    remuneraciones_cargo: tuple[tuple[str, Decimal], ...]
    """(período, remuneración del cargo) de cada mes en que cambia, desde el mes base o antes."""
    haber_regimen_inicial: Decimal | None = None
    """Magistrado y servicio exterior: el haber del régimen en el mes base, con su límite."""
    deduccion: bool = True
    """False si un título de ejecución excluye la deducción del art. 9 ap. 2."""

    @property
    def con_deduccion(self) -> bool:
        """El régimen tiene la deducción del art. 9 ap. 2 (aunque un título la excluya)."""
        return DEFINICIONES[self.regimen].norma_deduccion is not None

    @property
    def proporcional(self) -> bool:
        """El haber sigue la variación porcentual del cargo, no un porcentaje del cargo."""
        return self.regimen in CON_LIMITE


@dataclass(frozen=True)
class MesRegimenEspecial:
    """El haber del régimen especial en un mes (esquema MesRegimenEspecial)."""

    remuneracion_cargo: Decimal
    haber_regimen: Decimal
    formula_regimen: str
    haber_general: Decimal
    suplemento: Decimal
    haber: Decimal
    """Haber general + suplemento − deducción."""
    haber_maximo: Decimal | None = None
    deduccion: Decimal | None = None
    """None en los regímenes sin la deducción del art. 9 ap. 2."""
    formula_deduccion: str | None = None
    usa_el_maximo: bool = False
    """La deducción del mes se midió contra el haber máximo (Res. SSS 6/2009)."""

    def a_contrato(self) -> dict:
        mes = {
            "remuneracion_cargo": texto_monto(self.remuneracion_cargo),
            "haber_regimen": texto_monto(self.haber_regimen),
            "haber_general": texto_monto(self.haber_general),
            "suplemento": texto_monto(self.suplemento),
        }
        if self.deduccion is not None:
            mes["haber_maximo"] = texto_monto(self.haber_maximo)
            mes["deduccion"] = texto_monto(self.deduccion)
        return mes


def _validar_serie(
    serie: tuple[tuple[str, Decimal], ...], periodo_base: str, periodo_hasta: str
) -> None:
    if not serie:
        raise ErrorDeSolicitud("Faltan las remuneraciones del cargo.", "remuneraciones_cargo")
    if len(serie) > MAXIMO_REMUNERACIONES:
        raise ErrorDeSolicitud(
            f"Se admiten hasta {MAXIMO_REMUNERACIONES} meses de remuneraciones del cargo.",
            "remuneraciones_cargo",
        )
    for i, ((anterior, _), (siguiente, _)) in enumerate(zip(serie, serie[1:], strict=False), 1):
        if siguiente <= anterior:
            raise ErrorDeSolicitud(
                "Las remuneraciones del cargo van en orden y sin meses repetidos: "
                f"{siguiente} viene después de {anterior}.",
                f"remuneraciones_cargo.{i}.periodo",
            )
    for i, (periodo, monto) in enumerate(serie):
        if monto <= 0:
            raise ErrorDeSolicitud(
                f"La remuneración del cargo de {periodo} tiene que ser mayor que cero.",
                f"remuneraciones_cargo.{i}.monto",
            )
    if serie[0][0] > periodo_base:
        raise ErrorDeSolicitud(
            f"La primera remuneración del cargo es de {serie[0][0]}: falta la vigente en el mes "
            f"base ({periodo_base}).",
            "remuneraciones_cargo.0.periodo",
        )
    if serie[-1][0] > periodo_hasta:
        raise ErrorDeSolicitud(
            f"La remuneración del cargo de {serie[-1][0]} es posterior al último mes del cálculo "
            f"({periodo_hasta}).",
            f"remuneraciones_cargo.{len(serie) - 1}.periodo",
        )


def validar_regimen_especial(
    datos: MovilidadRegimenEspecial, periodo_base: str, periodo_hasta: str
) -> None:
    """ErrorDeSolicitud (422) si los datos no sirven para la movilidad del régimen. Los campos son
    de esos datos, menos `periodo_base`, que es de la movilidad."""
    if datos.regimen not in DEFINICIONES:
        raise ErrorDeSolicitud(
            f"El régimen {nombres.regimen(datos.regimen)} no tiene movilidad propia. Los que la "
            f"tienen: {', '.join(nombres.regimen(r) for r in DEFINICIONES)}.",
            "regimen",
        )
    definicion, nombre = DEFINICIONES[datos.regimen], nombres.regimen(datos.regimen)
    desde, norma = definicion.alta_desde, definicion.norma_vigencia
    if datos.proporcional:
        desde, norma = INICIO_LEY_27546, "Ley 27.546"
    if desde is not None and periodo_base < desde:
        raise ErrorDeSolicitud(
            f"La movilidad del régimen {nombre} se calcula desde {desde} ({norma}); el mes base es "
            f"{periodo_base}.",
            "periodo_base",
        )
    if datos.haber_general_inicial <= 0:
        raise ErrorDeSolicitud(
            "El haber general del mes base tiene que ser mayor que cero.", "haber_general_inicial"
        )
    if datos.proporcional:
        if datos.haber_regimen_inicial is None:
            raise ErrorDeSolicitud(
                f"El régimen {nombre} exige el haber del régimen en el mes base: después sigue la "
                "variación de la remuneración del cargo.",
                "haber_regimen_inicial",
            )
        if datos.haber_regimen_inicial <= 0:
            raise ErrorDeSolicitud(
                "El haber del régimen en el mes base tiene que ser mayor que cero.",
                "haber_regimen_inicial",
            )
    elif datos.haber_regimen_inicial is not None:
        raise ErrorDeSolicitud(
            f"El haber del régimen en el mes base no va con el régimen {nombre}: es el "
            f"{definicion.porcentaje} % de la remuneración del cargo de cada mes.",
            "haber_regimen_inicial",
        )
    if not datos.deduccion and not datos.con_deduccion:
        raise ErrorDeSolicitud(
            f"El régimen {nombre} no tiene la deducción del art. 9 ap. 2 de la Ley 24.463: no hay "
            "nada que excluir.",
            "deduccion",
        )
    _validar_serie(datos.remuneraciones_cargo, periodo_base, periodo_hasta)


def norma_deduccion(regimen: str, periodo: str) -> tuple[str, str]:
    """Norma y enlace de la deducción del mes, con la escala que rige en él."""
    propia = DEFINICIONES[regimen].norma_deduccion
    if escala_del_alta(periodo) == "res_sss_6_2009":
        reglamento, enlace = "Res. SSS 6/2009 art. 9", URL_RES_6_2009
    else:
        reglamento, enlace = "Ley 25.239 art. 25", URL_LEY_25239
    return f"Ley 24.463 art. 9 ap. 2 · {reglamento} · {propia}", enlace


class RegimenMovil:
    """El haber del régimen especial de cada mes, con la serie del cargo."""

    def __init__(
        self,
        datos: MovilidadRegimenEspecial,
        periodo_base: str,
        maximos: Mapping[str, Decimal],
    ) -> None:
        """`datos`, ya validados. `maximos`: el haber máximo de cada mes, para la deducción."""
        self.datos = datos
        self.porcentaje = DEFINICIONES[datos.regimen].porcentaje
        self.maximos = maximos
        self.periodo_base = periodo_base
        self.cargo_base = self.cargo(periodo_base)
        criterios.aplicar(criterios.MOVILIDAD_ESPECIAL_SERIE_DEL_USUARIO)
        criterios.aplicar(criterios.SUPLEMENTO_MENSUAL_CONTRA_HABER_GENERAL_MOVIL)
        criterios.aplicar(criterios.APORTES_DIFERENCIALES_NO_VERIFICADOS)
        if datos.regimen in DOCENTES:
            criterios.aplicar(criterios.MOVILIDAD_DOCENTE_POR_EL_CARGO)

    def cargo(self, periodo: str) -> Decimal:
        """La remuneración del cargo vigente en el mes: la última informada hasta ese mes."""
        return next(
            monto for desde, monto in reversed(self.datos.remuneraciones_cargo) if desde <= periodo
        )

    def _haber_regimen(self, cargo: Decimal) -> tuple[Decimal, str]:
        if not self.datos.proporcional:
            formula = f"{self.porcentaje} % × {formato.pesos(cargo)}"
            return formato.redondear(self.porcentaje / 100 * cargo), formula
        inicial = self.datos.haber_regimen_inicial
        formula = (
            f"{formato.pesos(inicial)} × {formato.pesos(cargo)} / {formato.pesos(self.cargo_base)} "
            f"(el cargo en {self.periodo_base})"
        )
        return formato.redondear(inicial * cargo / self.cargo_base), formula

    def _deduccion(
        self, periodo: str, total: Decimal, suplemento: Decimal
    ) -> tuple[Decimal, str, bool]:
        """La deducción del mes, su fórmula y si se midió contra el haber máximo."""
        if suplemento == 0:
            return Decimal("0.00"), "Sin suplemento no hay deducción", False
        if not self.datos.deduccion:
            return Decimal("0.00"), "La excluye el título de ejecución", False
        valor, escala, formula = deduccion_art9(total, periodo, self.maximos[periodo])
        return valor, formula, escala == "res_sss_6_2009"

    def mes(self, periodo: str, haber_general: Decimal) -> MesRegimenEspecial:
        """El mes con el haber general ya movido."""
        cargo = self.cargo(periodo)
        haber_regimen, formula = self._haber_regimen(cargo)
        suplemento = max(Decimal("0.00"), haber_regimen - haber_general)
        total = haber_general + suplemento
        if not self.datos.con_deduccion:
            return MesRegimenEspecial(
                cargo, haber_regimen, formula, haber_general, suplemento, total
            )
        deduccion, formula_deduccion, con_maximo = self._deduccion(periodo, total, suplemento)
        return MesRegimenEspecial(
            cargo,
            haber_regimen,
            formula,
            haber_general,
            suplemento,
            total - deduccion,
            self.maximos[periodo],
            deduccion,
            formula_deduccion,
            con_maximo,
        )
