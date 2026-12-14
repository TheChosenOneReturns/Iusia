"""Lo que comparten el PDF y el Excel de una constancia (B-15): nombres, totales y formato.

El documento no recalcula nada: muestra la constancia tal como la selló el servidor (sus sellos, su
solicitud y su respuesta). Los importes viajan como texto decimal y acá solo se escriben en
castellano.
"""

from datetime import datetime
from decimal import Decimal

from motor import formato
from persistencia.sellos import canonico

NOMBRES = {
    "haber_inicial": "Haber inicial",
    "retiro_invalidez": "Retiro por invalidez",
    "pension": "Pensión por fallecimiento",
    "movilidad": "Movilidad",
    "liquidacion": "Liquidación de sentencia",
    "moratoria": "Plan de moratoria",
}

TOTALES: dict[str, tuple[tuple[str, ...], str]] = {
    "haber_inicial": (("haber_inicial",), "Haber inicial"),
    "retiro_invalidez": (("haber_inicial",), "Haber del retiro"),
    "pension": (("total_pensiones",), "Total de las pensiones"),
    "movilidad": (("haber_final",), "Haber final"),
    "liquidacion": (("totales", "total"), "Total de la liquidación"),
}
"""El importe que resume cada cálculo, como en la comparación de constancias. La moratoria no tiene
uno solo."""

CAMPOS_DE_SELLO = (
    "id",
    "codigo_verificacion",
    "verificacion_url",
    "calculo",
    "endpoint",
    "secuencia",
    "creada",
    "calculado_por",
    "version_motor",
    "commit",
    "version_datos",
    "huella_datos",
    "huella_solicitud",
    "huella_respuesta",
    "huella_anterior",
    "huella_registro",
    "firma",
)

ADJUNTO = "constancia.json"


def sellos(detalle: dict) -> dict:
    """La constancia sin la solicitud ni la respuesta."""
    return {k: detalle.get(k) for k in CAMPOS_DE_SELLO if k in detalle}


def adjunto(detalle: dict) -> bytes:
    """`constancia.json`: sellos, solicitud y respuesta en JSON canónico. Las huellas de los sellos
    son las de `canonico(solicitud)` y `canonico(respuesta)`."""
    return canonico(
        {
            "constancia": sellos(detalle),
            "solicitud": detalle["solicitud"],
            "respuesta": detalle["resultado"],
        }
    )


def creada(detalle: dict) -> datetime:
    return datetime.fromisoformat(detalle["creada"])


def instante(valor: str) -> str:
    """2026-12-06T11:40:00-03:00 → 06/12/2026 11:40 (hora de la constancia)."""
    momento = datetime.fromisoformat(valor)
    return f"{momento:%d/%m/%Y %H:%M}"


def leer(documento: dict, ruta: tuple[str, ...]) -> object:
    valor: object = documento
    for clave in ruta:
        if not isinstance(valor, dict):
            return None
        valor = valor.get(clave)
    return valor


def total(detalle: dict) -> tuple[str, str] | None:
    """(etiqueta, importe en pesos) del cálculo, o None si no tiene uno solo."""
    definicion = TOTALES.get(detalle["calculo"])
    if definicion is None:
        return None
    ruta, etiqueta = definicion
    valor = leer(detalle["resultado"], ruta)
    return (etiqueta, pesos(valor)) if isinstance(valor, str) else None


def pesos(valor: str) -> str:
    return formato.pesos(Decimal(valor))


def decimal(valor: str) -> str:
    return formato.decimal_coma(Decimal(valor))


def valor_del_paso(paso: dict) -> str:
    """El valor de un paso de la trazabilidad según su unidad, como lo muestra la pantalla."""
    valor, unidad = paso["valor"], paso["unidad"]
    if unidad == "pesos":
        return pesos(valor)
    if unidad == "porcentaje":
        return f"{decimal(valor)} %"
    if unidad == "anios":
        return f"{valor} años"
    if unidad == "coeficiente":
        return decimal(valor)
    return valor


def valor_del_insumo(insumo: dict) -> str:
    if insumo["unidad"] == "pesos":
        return pesos(insumo["valor"])
    if insumo["unidad"] == "porcentaje":
        return f"{decimal(insumo['valor'])} %"
    return decimal(insumo["valor"])


def origen_del_insumo(insumo: dict) -> str:
    """montos_mensuales.csv, fila 2026-11, columna pbu · Res. ANSES 304/2026 · BO 28/10/2026"""
    partes = [f"{insumo['tabla']}, fila {insumo['clave']}, columna {insumo['campo']}"]
    if insumo.get("norma"):
        partes.append(insumo["norma"])
    if insumo.get("publicado"):
        anio, mes, dia = insumo["publicado"].split("-")
        partes.append(f"Boletín Oficial del {dia}/{mes}/{anio}")
    return " · ".join(partes)


def insumos(respuesta: dict) -> list[dict]:
    """Los valores de tabla de todos los pasos (B-12), sin repetir, en el orden en que aparecen."""
    vistos: dict[tuple, dict] = {}
    for paso in respuesta.get("trazabilidad") or []:
        for insumo in paso.get("insumos") or []:
            clave = (insumo["tabla"], insumo["clave"], insumo["campo"])
            vistos.setdefault(clave, insumo)
    return list(vistos.values())
