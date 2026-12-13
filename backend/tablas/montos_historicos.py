"""Montos históricos: resoluciones de ANSES de 2009 a 2024 y bases imponibles desde 1994.

- montos_historicos.csv: una fila por resolución de ANSES de marzo 2009 a junio 2024, con el primer
  mes en que rige: haber mínimo y máximo (Ley 26.417 arts. 8 y 9), bases imponibles (Ley 24.241
  art. 9) y PBU (Ley 24.241 art. 19). Desde julio 2024 los montos están en montos_mensuales.csv.
- montos_1995_2009.csv: haber mínimo y máximo y PBU de abril 1995 (Ley 24.463) a febrero 2009, tal
  como los liquidaba ANSES: PBU de 2,5 AMPO o MOPRE ($ 200 desde 1997) y mínimos y máximos de cada
  decreto. Se combina con las bases imponibles de la tabla siguiente.
- bases_imponibles_1994_2009.csv: bases imponibles de febrero 1994 (primer tope) a febrero 2009,
  primero en AMPO (60 de máximo, 3 de mínimo), desde 1997 en MOPRE de $ 80, desde abril 2007 con la
  Ley 26.222 y en 2007-2008 por decreto.
"""

import csv
import re
from dataclasses import dataclass, field, replace
from decimal import Decimal
from pathlib import Path

from tablas.insumos import Insumo
from tablas.montos import ErrorDeTabla, MontosMensuales, SinDatos, TablaMontos
from tablas.periodos import es_periodo

CARPETA_DATOS = Path(__file__).resolve().parents[1] / "data"
ARCHIVO = "montos_historicos.csv"
ARCHIVO_BASES_ANTERIORES = "bases_imponibles_1994_2009.csv"
ARCHIVO_MONTOS_ANTERIORES = "montos_1995_2009.csv"
COLUMNAS_MONTOS_ANTERIORES = (
    "periodo",
    "haber_minimo",
    "haber_maximo",
    "pbu",
    "cita_haberes",
    "cita_pbu",
    "nota",
    "fuente_url",
)
ADVERTENCIA_ANTES_DE_2009 = (
    "Alta anterior a marzo 2009: los montos son los que liquidaba ANSES. La PBU es la de la Ley "
    "24.241 sin actualizar (2,5 AMPO o MOPRE, $ 200 desde 1997), y el resultado no incluye el "
    "suplemento por movilidad del Decreto 1199/2004 ni los aumentos de 2006 a 2008 que ANSES "
    "pagaba como complemento del haber inicial (Decreto 1346/2007 art. 1). Criterio pendiente de "
    "revisión jurídica."
)
COLUMNAS_BASES = (
    "periodo",
    "base_imponible_minima",
    "base_imponible_maxima",
    "norma",
    "fuente_url",
)
COLUMNAS = (
    "periodo",
    "haber_minimo",
    "haber_maximo",
    "base_imponible_minima",
    "base_imponible_maxima",
    "pbu",
    "norma",
    "nota",
    "fuente_url",
)
MONTOS = ("haber_minimo", "haber_maximo", "base_imponible_minima", "base_imponible_maxima", "pbu")
PATRON_MONTO = re.compile(r"^\d+\.\d{2}$")
ULTIMA_RESOLUCION_LEY_26417 = "2017-09"
"""Hasta 2017 las resoluciones fijan mínimo y máximo en los arts. 5 y 6 y la PBU en el art. 8."""


@dataclass(frozen=True)
class MontosHistoricos:
    periodo: str
    """Mes consultado (por ejemplo, el del alta)."""
    vigente_desde: str
    """Primer mes en que rige la resolución."""
    haber_minimo: Decimal
    haber_maximo: Decimal
    base_imponible_minima: Decimal
    base_imponible_maxima: Decimal
    pbu: Decimal
    norma: str
    nota: str
    fuente_url: str
    cita_haberes_texto: str = ""
    """Norma del mínimo y el máximo, cuando no es una resolución de ANSES (antes de 2009)."""
    cita_pbu_texto: str = ""
    advertencia: str = ""
    cita_bases_texto: str = ""
    """Norma de las bases imponibles, cuando no es la resolución de ANSES (antes de 2009)."""
    origen: dict[str, tuple[str, str]] = field(default_factory=dict)
    """Antes de 2009, por monto: el primer mes en que rige sin cambios y el enlace de la norma que
    lo fijó. Cada fila de esa época cambia uno o dos montos, y su enlace es el de esa norma."""
    archivos: dict[str, str] = field(default_factory=dict)
    """Antes de 2009, por monto, el CSV de donde sale (B-12); si falta, montos_historicos.csv."""

    @property
    def cita_haberes(self) -> str:
        return self.cita_haberes_texto or f"{self.norma} {self.articulos_haberes}"

    @property
    def cita_pbu(self) -> str:
        return self.cita_pbu_texto or f"{self.norma} {self.articulo_pbu}"

    @property
    def cita_bases(self) -> str:
        return self.cita_bases_texto or self.norma

    def origen_de(self, concepto: str) -> tuple[str, str]:
        """Primer mes en que rige el monto y enlace de su norma (desde 2009, la resolución)."""
        return self.origen.get(concepto, (self.vigente_desde, self.fuente_url))

    @property
    def articulos_haberes(self) -> str:
        """Artículos de la resolución que fijan el haber mínimo y el máximo."""
        return "arts. 5 y 6" if self.vigente_desde <= ULTIMA_RESOLUCION_LEY_26417 else "arts. 1 y 2"

    @property
    def articulo_pbu(self) -> str:
        return "art. 8" if self.vigente_desde <= ULTIMA_RESOLUCION_LEY_26417 else "art. 4"


class TablaMontosHistoricos:
    def __init__(self, filas: list[MontosHistoricos]):
        self._filas = filas

    @property
    def primer_periodo(self) -> str:
        return self._filas[0].vigente_desde

    def vigente(self, periodo: str) -> MontosHistoricos:
        """Montos que rigen en `periodo`, con `periodo` como mes consultado."""
        anteriores = [f for f in self._filas if f.vigente_desde <= periodo]
        if not anteriores:
            raise SinDatos(
                f"Los montos históricos están cargados desde {self.primer_periodo}; "
                f"falta {periodo}."
            )
        return replace(anteriores[-1], periodo=periodo)

    def __iter__(self):
        return iter(self._filas)

    def __len__(self) -> int:
        return len(self._filas)


def cargar_montos_historicos(carpeta: Path = CARPETA_DATOS) -> TablaMontosHistoricos:
    filas = []
    with open(carpeta / ARCHIVO, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != COLUMNAS:
            raise ErrorDeTabla(f"{ARCHIVO}: las columnas deben ser {', '.join(COLUMNAS)}.")
        for linea, fila in enumerate(lector, start=2):
            if not es_periodo(fila["periodo"]):
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: período inválido.")
            if not all(PATRON_MONTO.match(fila[c]) for c in MONTOS):
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: los montos llevan dos decimales.")
            valores = {c: Decimal(fila[c]) for c in MONTOS}
            if valores["haber_minimo"] >= valores["haber_maximo"]:
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: el haber mínimo supera al máximo.")
            if valores["base_imponible_minima"] >= valores["base_imponible_maxima"]:
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: la base mínima supera a la máxima.")
            if not fila["norma"].strip() or not fila["fuente_url"].startswith("https://"):
                raise ErrorDeTabla(f"{ARCHIVO}, línea {linea}: faltan la norma o el enlace.")
            filas.append(
                MontosHistoricos(
                    periodo=fila["periodo"],
                    vigente_desde=fila["periodo"],
                    norma=fila["norma"].strip(),
                    nota=fila["nota"].strip(),
                    fuente_url=fila["fuente_url"],
                    **valores,
                )
            )
    periodos = [f.vigente_desde for f in filas]
    if not filas or periodos != sorted(set(periodos)):
        raise ErrorDeTabla(f"{ARCHIVO}: los períodos van ordenados y sin repetir.")
    return TablaMontosHistoricos(filas)


@dataclass(frozen=True)
class BaseImponibleAnterior:
    vigente_desde: str
    base_imponible_minima: Decimal | None
    """None en febrero y marzo 1994, antes de que existiera la base mínima."""
    base_imponible_maxima: Decimal
    norma: str
    fuente_url: str


class TablaBasesAnteriores:
    def __init__(self, filas: list[BaseImponibleAnterior]):
        self._filas = filas

    def vigente(self, periodo: str) -> BaseImponibleAnterior:
        anteriores = [f for f in self._filas if f.vigente_desde <= periodo]
        if not anteriores:
            raise SinDatos(
                f"No hay tope de remuneraciones antes de {self._filas[0].vigente_desde}; "
                f"{periodo} no se topea."
            )
        return anteriores[-1]

    def __iter__(self):
        return iter(self._filas)

    def __len__(self) -> int:
        return len(self._filas)


def cargar_bases_anteriores(carpeta: Path = CARPETA_DATOS) -> TablaBasesAnteriores:
    filas = []
    with open(carpeta / ARCHIVO_BASES_ANTERIORES, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != COLUMNAS_BASES:
            raise ErrorDeTabla(f"{ARCHIVO_BASES_ANTERIORES}: columnas {', '.join(COLUMNAS_BASES)}.")
        for linea, fila in enumerate(lector, start=2):
            minima, maxima = fila["base_imponible_minima"], fila["base_imponible_maxima"]
            if not es_periodo(fila["periodo"]) or not PATRON_MONTO.match(maxima):
                raise ErrorDeTabla(f"{ARCHIVO_BASES_ANTERIORES}, línea {linea}: período o máxima.")
            if minima and not PATRON_MONTO.match(minima):
                raise ErrorDeTabla(f"{ARCHIVO_BASES_ANTERIORES}, línea {linea}: base mínima.")
            if not fila["norma"].strip() or not fila["fuente_url"].startswith("https://"):
                raise ErrorDeTabla(f"{ARCHIVO_BASES_ANTERIORES}, línea {linea}: norma o enlace.")
            filas.append(
                BaseImponibleAnterior(
                    vigente_desde=fila["periodo"],
                    base_imponible_minima=Decimal(minima) if minima else None,
                    base_imponible_maxima=Decimal(maxima),
                    norma=fila["norma"].strip(),
                    fuente_url=fila["fuente_url"],
                )
            )
    periodos = [f.vigente_desde for f in filas]
    if not filas or periodos != sorted(set(periodos)):
        raise ErrorDeTabla(f"{ARCHIVO_BASES_ANTERIORES}: períodos ordenados y sin repetir.")
    return TablaBasesAnteriores(filas)


def _origen(anteriores: list[dict], columna: str) -> tuple[str, str]:
    """La fila más antigua del tramo en que `columna` no cambia hasta la última: su mes y su enlace.
    Por ejemplo, el máximo de $ 3.100 rige desde abril 1995 (Ley 24.463) aunque las filas de 2003 a
    2005 cambien el mínimo."""
    valor = anteriores[-1][columna]
    inicio = anteriores[-1]
    for anterior in reversed(anteriores[:-1]):
        if anterior[columna] != valor:
            break
        inicio = anterior
    return inicio["periodo"], inicio["fuente_url"]


class TablaMontosAnteriores:
    """Montos de abril 1995 a febrero 2009, con las bases imponibles de la misma época."""

    def __init__(self, filas: list[dict], bases: TablaBasesAnteriores):
        self._filas = filas
        self._bases = bases

    @property
    def primer_periodo(self) -> str:
        return self._filas[0]["periodo"]

    def vigente(self, periodo: str) -> MontosHistoricos:
        anteriores = [f for f in self._filas if f["periodo"] <= periodo]
        if not anteriores:
            raise SinDatos(
                f"Los montos del alta están cargados desde {self.primer_periodo} (Ley 24.463); "
                f"falta {periodo}."
            )
        fila = anteriores[-1]
        base = self._bases.vigente(periodo)
        origen = {c: _origen(anteriores, c) for c in ("haber_minimo", "haber_maximo", "pbu")}
        origen["base_imponible_minima"] = origen["base_imponible_maxima"] = (
            base.vigente_desde,
            base.fuente_url,
        )
        return MontosHistoricos(
            periodo=periodo,
            vigente_desde=fila["periodo"],
            haber_minimo=Decimal(fila["haber_minimo"]),
            haber_maximo=Decimal(fila["haber_maximo"]),
            base_imponible_minima=base.base_imponible_minima or Decimal(0),
            base_imponible_maxima=base.base_imponible_maxima,
            pbu=Decimal(fila["pbu"]),
            norma=fila["cita_haberes"],
            nota=fila["nota"],
            fuente_url=fila["fuente_url"],
            cita_haberes_texto=fila["cita_haberes"],
            cita_pbu_texto=fila["cita_pbu"],
            advertencia=ADVERTENCIA_ANTES_DE_2009,
            cita_bases_texto=base.norma,
            origen=origen,
            archivos={
                "haber_minimo": ARCHIVO_MONTOS_ANTERIORES,
                "haber_maximo": ARCHIVO_MONTOS_ANTERIORES,
                "pbu": ARCHIVO_MONTOS_ANTERIORES,
                "base_imponible_minima": ARCHIVO_BASES_ANTERIORES,
                "base_imponible_maxima": ARCHIVO_BASES_ANTERIORES,
            },
        )

    def __iter__(self):
        return iter(self.vigente(f["periodo"]) for f in self._filas)

    def __len__(self) -> int:
        return len(self._filas)


def cargar_montos_anteriores(
    bases: TablaBasesAnteriores, carpeta: Path = CARPETA_DATOS
) -> TablaMontosAnteriores:
    filas = []
    with open(carpeta / ARCHIVO_MONTOS_ANTERIORES, encoding="utf-8", newline="") as archivo:
        lector = csv.DictReader(archivo)
        if tuple(lector.fieldnames or ()) != COLUMNAS_MONTOS_ANTERIORES:
            raise ErrorDeTabla(f"{ARCHIVO_MONTOS_ANTERIORES}: columnas inesperadas.")
        for linea, fila in enumerate(lector, start=2):
            montos = (fila["haber_minimo"], fila["haber_maximo"], fila["pbu"])
            if not es_periodo(fila["periodo"]) or not all(PATRON_MONTO.match(x) for x in montos):
                raise ErrorDeTabla(f"{ARCHIVO_MONTOS_ANTERIORES}, línea {linea}: período o montos.")
            if Decimal(fila["haber_minimo"]) >= Decimal(fila["haber_maximo"]):
                raise ErrorDeTabla(f"{ARCHIVO_MONTOS_ANTERIORES}, línea {linea}: mínimo > máximo.")
            if not (fila["cita_haberes"].strip() and fila["cita_pbu"].strip()):
                raise ErrorDeTabla(
                    f"{ARCHIVO_MONTOS_ANTERIORES}, línea {linea}: faltan las normas."
                )
            if not fila["fuente_url"].startswith("https://"):
                raise ErrorDeTabla(f"{ARCHIVO_MONTOS_ANTERIORES}, línea {linea}: falta el enlace.")
            filas.append(fila)
    periodos = [f["periodo"] for f in filas]
    if not filas or periodos != sorted(set(periodos)):
        raise ErrorDeTabla(f"{ARCHIVO_MONTOS_ANTERIORES}: períodos ordenados y sin repetir.")
    return TablaMontosAnteriores(filas, bases)


CONCEPTOS = {
    "haber_minimo": "Haber mínimo",
    "haber_maximo": "Haber máximo",
    "base_imponible_minima": "Base imponible mínima",
    "base_imponible_maxima": "Base imponible máxima",
    "pbu": "PBU",
}


def insumo_de_montos(montos: MontosMensuales | MontosHistoricos, campo: str) -> Insumo:
    """Un monto del mes como insumo de un paso (B-12): el CSV, la fila y la norma que lo fijó."""
    concepto = CONCEPTOS[campo]
    valor = getattr(montos, campo)
    if isinstance(montos, MontosMensuales):
        return Insumo(
            concepto=concepto,
            valor=valor,
            unidad="pesos",
            tabla="montos_mensuales.csv",
            clave=montos.periodo,
            campo=campo,
            norma=montos.norma,
            fuente_url=montos.fuente_url,
            publicado=montos.publicacion_bo,
        )
    clave, enlace = montos.origen_de(campo)
    if campo == "pbu":
        norma = montos.cita_pbu
    elif campo.startswith("base_imponible"):
        norma = montos.cita_bases
    else:
        norma = montos.cita_haberes
    return Insumo(
        concepto=concepto,
        valor=valor,
        unidad="pesos",
        tabla=montos.archivos.get(campo, ARCHIVO),
        clave=clave,
        campo=campo,
        norma=norma,
        fuente_url=enlace,
    )


def montos_del_mes(
    periodo: str,
    montos: TablaMontos,
    historicos: TablaMontosHistoricos,
    anteriores: TablaMontosAnteriores | None = None,
) -> MontosMensuales | MontosHistoricos:
    """Montos oficiales de un mes: mensual desde julio 2024, por resolución desde marzo 2009 y,
    antes, los de 1995 a 2009."""
    if periodo >= montos.primer_periodo:
        return montos.de(periodo)
    if periodo >= historicos.primer_periodo or anteriores is None:
        return historicos.vigente(periodo)
    return anteriores.vigente(periodo)
