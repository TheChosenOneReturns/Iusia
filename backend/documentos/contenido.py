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


def valor_oficial(valor: str, unidad: str) -> str:
    """El valor de una tabla oficial según la unidad de su insumo."""
    if unidad == "pesos":
        return pesos(valor)
    return f"{decimal(valor)} %" if unidad == "porcentaje" else decimal(valor)


def dia_o_mes(clave: str) -> str:
    """2026-11 → 11/2026; 2026-11-30 → 30/11/2026"""
    return "/".join(reversed(clave.split("-")))


def lapso(valor: dict) -> str:
    """El mes o el día de un valor oficial, o desde cuándo hasta cuándo rigió."""
    desde = dia_o_mes(valor["desde"])
    return f"{desde} a {dia_o_mes(valor['hasta'])}" if valor.get("hasta") else desde


def origen(insumo: dict) -> str:
    """La norma y la fuente de todos los valores de un insumo."""
    return " · ".join(t for t in (insumo.get("norma"), insumo.get("fuente")) if t)


def pasos_y_meses(respuesta: dict) -> list[tuple[str, list[dict]]]:
    """Los pasos y los meses que usaron valores oficiales, con su nombre: «Movilidad de 03/2021»."""
    pasos = [
        (p["paso"], p["insumos"]) for p in respuesta.get("trazabilidad") or [] if "insumos" in p
    ]
    return pasos + [
        (f"Movilidad de {dia_o_mes(m['periodo'])}", m["insumos"])
        for m in respuesta.get("meses") or []
        if "insumos" in m
    ]


def texto_del_insumo(insumo: dict) -> str:
    """Haber mínimo (Res. ANSES 304/2026 arts. 1 y 2). 11/2026: $ 444.158,46"""
    comun = origen(insumo)
    valores = "; ".join(
        f"{lapso(v)}: {valor_oficial(v['valor'], insumo['unidad'])}"
        + (f" ({v['norma']})" if v.get("norma") else "")
        for v in insumo["valores"]
    )
    return f"{insumo['concepto']}{f' ({comun})' if comun else ''}. {valores}"
