"""Esquema Montos del contrato: los montos oficiales que rigen en un mes, desde abril 1995.

Cada mes toma la tabla que lo cubre (`tablas.montos_historicos.montos_del_mes`):
- desde julio 2024, la resolución mensual de ANSES (montos_mensuales.csv), con la movilidad del mes;
- de marzo 2009 a junio 2024, la resolución de ANSES vigente (montos_historicos.csv);
- de abril 1995 a febrero 2009, los montos que liquidaba ANSES (montos_1995_2009.csv), con las bases
  imponibles de su propia tabla (bases_imponibles_1994_2009.csv).

Cada monto lleva la norma que lo fija, su enlace y el primer mes en que rige (`normas`).
"""

from urllib.parse import urlparse

from motor.formato import redondear
from motor.puam import INICIO_PUAM, PROPORCION_PUAM
from motor.tipos import texto_decimal
from tablas import MontosMensuales
from tablas.garantias import TablaBonos, TablaSmvm
from tablas.montos_historicos import MontosHistoricos

NORMA_PUAM_ANTERIOR = "Ley 27.260 art. 14: 80 % del haber mínimo"
"""La PUAM antes de las resoluciones mensuales: el 80 % del haber mínimo del mes, redondeado al
centavo, como la calcula el haber inicial en `alternativas`."""
FUENTE_URL_PUAM_ANTERIOR = "https://biblioteca.arca.gob.ar/dcp/LEY_C_027260_2016_06_29"

SITIOS = {
    "www.boletinoficial.gob.ar": "Boletín Oficial",
    "www.argentina.gob.ar": "argentina.gob.ar",
    "biblioteca.afip.gob.ar": "Biblioteca Electrónica de ARCA",
    "biblioteca.arca.gob.ar": "Biblioteca Electrónica de ARCA",
}


def sitio_de(url: str) -> str:
    """Dónde se leyó la norma, según el enlace: un sitio oficial o una copia del texto."""
    sitio = urlparse(url).netloc
    if sitio in SITIOS:
        return SITIOS[sitio]
    return f"Copia del texto ({sitio.removeprefix('www.')})"


def _norma(norma: str, fuente_url: str, vigente_desde: str) -> dict:
    return {"norma": norma, "fuente_url": fuente_url, "vigente_desde": vigente_desde}


def _mensuales(fila: MontosMensuales) -> dict:
    """Desde julio 2024: todo sale de la resolución mensual, que rige solo ese mes."""
    cita = _norma(fila.norma, fila.fuente_url, fila.periodo)
    cuerpo = {"periodo": fila.periodo}
    if fila.movilidad is not None and fila.ipc_referencia is not None:
        cuerpo["movilidad"] = texto_decimal(fila.movilidad)
        cuerpo["ipc_referencia"] = fila.ipc_referencia
    cuerpo |= {
        "haber_minimo": str(fila.haber_minimo),
        "haber_maximo": str(fila.haber_maximo),
        "pbu": str(fila.pbu),
        "puam": str(fila.puam),
        "base_imponible_minima": str(fila.base_imponible_minima),
        "base_imponible_maxima": str(fila.base_imponible_maxima),
        "norma": fila.norma,
        "fuente": f"Boletín Oficial, {fila.publicacion_bo:%d/%m/%Y}",
        "fuente_url": fila.fuente_url,
        "normas": {
            concepto: cita
            for concepto in (
                "haber_minimo",
                "haber_maximo",
                "pbu",
                "puam",
                "base_imponible_minima",
                "base_imponible_maxima",
            )
        },
    }
    return cuerpo


def _historicos(fila: MontosHistoricos) -> dict:
    """De abril 1995 a junio 2024: la resolución vigente y, antes de 2009, una norma por monto."""

    def cita(concepto: str, norma: str) -> dict:
        desde, fuente_url = fila.origen_de(concepto)
        return _norma(norma, fuente_url, desde)

    cuerpo = {
        "periodo": fila.periodo,
        "haber_minimo": str(fila.haber_minimo),
        "haber_maximo": str(fila.haber_maximo),
        "pbu": str(fila.pbu),
    }
    normas = {
        "haber_minimo": cita("haber_minimo", fila.cita_haberes),
        "haber_maximo": cita("haber_maximo", fila.cita_haberes),
        "pbu": cita("pbu", fila.cita_pbu),
    }
    if fila.periodo >= INICIO_PUAM:
        desde_minimo, _ = fila.origen_de("haber_minimo")
        cuerpo["puam"] = str(redondear(PROPORCION_PUAM * fila.haber_minimo))
        normas["puam"] = _norma(
            NORMA_PUAM_ANTERIOR, FUENTE_URL_PUAM_ANTERIOR, max(desde_minimo, INICIO_PUAM)
        )
    cuerpo |= {
        "base_imponible_minima": str(fila.base_imponible_minima),
        "base_imponible_maxima": str(fila.base_imponible_maxima),
        # Antes de 2009, `norma` nombra el mínimo y el máximo: el enlace es el de la del mínimo,
        # no el de la fila, que puede ser el de la PBU (por ejemplo, la de 1997-04).
        "norma": fila.norma,
        "fuente": sitio_de(normas["haber_minimo"]["fuente_url"]),
        "fuente_url": normas["haber_minimo"]["fuente_url"],
        "normas": normas
        | {
            "base_imponible_minima": cita("base_imponible_minima", fila.cita_bases),
            "base_imponible_maxima": cita("base_imponible_maxima", fila.cita_bases),
        },
    }
    if fila.nota:
        cuerpo["notas"] = [fila.nota]
    return cuerpo


def montos_a_contrato(
    fila: MontosMensuales | MontosHistoricos,
    bonos: TablaBonos | None = None,
    smvm: TablaSmvm | None = None,
) -> dict:
    """Esquema Montos del contrato, con el bono y el SMVM del mes si están cargados."""
    cuerpo = _mensuales(fila) if isinstance(fila, MontosMensuales) else _historicos(fila)
    bono = bonos.de(fila.periodo) if bonos is not None else None
    if bono is not None:
        cuerpo["bono_previsional"] = {
            "monto": str(bono.maximo),
            "norma": bono.norma_maximo,
            "fuente_url": bono.fuente_url,
        }
    vigente = smvm.vigente(fila.periodo) if smvm is not None else None
    if vigente is not None:
        cuerpo["smvm"] = {
            "monto": str(vigente.monto),
            "norma": vigente.norma,
            "fuente_url": vigente.fuente_url,
        }
    return cuerpo
