"""Los errores de formato, en español y para mostrar al usuario (T-143).

Pydantic los da en inglés y con la regla interna («String should match pattern '^\\d{4}…'»). Acá se
traducen por el `type` del error; uno que no esté previsto cae en `GENERICO`.
"""

import json
import re
from collections.abc import Callable
from datetime import date

from pydantic_core import PydanticCustomError

from api.esquemas import PATRON_CORREO, PATRON_PERIODO

PATRON_MONTO = r"^-?\d+\.\d{2}$"
PATRON_MONTO_NO_NEGATIVO = r"^\d+\.\d{2}$"
PATRON_PORCENTAJE = r"^-?\d+(\.\d+)?$"
PATRON_COEFICIENTE = r"^\d+(\.\d+)?$"
PATRON_PORCENTAJE_MENSUAL = r"^\d{1,2}(\.\d{1,4})?$"
PATRON_CUIL = r"^[0-9]{11}$"

MAXIMO_CIFRAS = 26
"""Cifras de un importe antes de los centavos: con ellos son las 28 de precisión del motor."""
DEMASIADO_GRANDE = f"El importe es demasiado grande: admite hasta {MAXIMO_CIFRAS} cifras."

PRIMER_ANIO, ULTIMO_ANIO = 1900, 2100
FUERA_DE_EPOCA = f"El año tiene que estar entre {PRIMER_ANIO} y {ULTIMO_ANIO}."
NO_SE_GUARDA = "Trae un número o un carácter que no existe: no se puede guardar."

INCOHERENTE = "dato_incoherente"
ENORME = "importe_enorme"
EPOCA = "anio_imposible"
IRREPRESENTABLE = "dato_irrepresentable"
"""`type` de los errores propios: un dato bien escrito que no va con otro del mismo grupo, un
importe que no entra en la precisión del motor, un año en el que no hay nada que calcular o un
valor que JSON no admite. El problema va en su `ctx`."""
GENERICO = "El valor no es válido."
FORMATOS = {
    PATRON_MONTO: "Debe ser un importe con dos decimales, por ejemplo 1253182.22.",
    PATRON_MONTO_NO_NEGATIVO: (
        "Debe ser un importe de cero o más, con dos decimales, por ejemplo 1253182.22."
    ),
    PATRON_PERIODO: "Debe tener el formato AAAA-MM.",
    PATRON_CUIL: "Debe tener 11 números, sin guiones.",
    PATRON_PORCENTAJE: "Debe ser un porcentaje, con punto para los decimales, por ejemplo 3.45.",
    PATRON_COEFICIENTE: (
        "Debe ser un coeficiente, con punto para los decimales, por ejemplo 1.0193."
    ),
    PATRON_PORCENTAJE_MENSUAL: (
        "Debe ser un porcentaje de hasta cuatro decimales, con punto, por ejemplo 1.5."
    ),
    PATRON_CORREO: "Debe ser una dirección de correo.",
}
"""Qué se espera en cada patrón del contrato."""


def _numero(valor: object) -> str:
    """Un límite como se escribe en Argentina: 100.000, 0,5."""
    return f"{valor:,}".translate(str.maketrans(",.", ".,"))


def _cantidad(ctx: dict) -> str:
    minimo = ctx["min_length"]
    return "Falta cargar al menos uno." if minimo == 1 else f"Debe tener al menos {minimo}."


def _largo(ctx: dict) -> str:
    minimo = ctx["min_length"]
    if minimo == 1:
        return "No puede quedar vacío."
    return f"Debe tener al menos {_numero(minimo)} caracteres."


FECHA = "Debe ser una fecha válida, con el formato AAAA-MM-DD."
ENTERO = "Debe ser un número entero."
SI_O_NO = "Debe ser sí o no."
GRUPO = "Debe ser un grupo de datos."
OPCION = "No es una de las opciones admitidas."
PROBLEMAS: dict[str, str | Callable[[dict], str]] = {
    "missing": "Falta este dato.",
    "extra_forbidden": "Este dato no se admite.",
    "date_type": FECHA,
    "date_parsing": FECHA,
    "date_from_datetime_parsing": FECHA,
    "date_from_datetime_inexact": FECHA,
    "string_pattern_mismatch": lambda ctx: FORMATOS.get(
        ctx["pattern"], "No tiene el formato esperado."
    ),
    "greater_than": lambda ctx: f"Debe ser mayor que {_numero(ctx['gt'])}.",
    "greater_than_equal": lambda ctx: f"Debe ser {_numero(ctx['ge'])} o más.",
    "less_than": lambda ctx: f"Debe ser menor que {_numero(ctx['lt'])}.",
    "less_than_equal": lambda ctx: f"Debe ser {_numero(ctx['le'])} o menos.",
    "too_short": _cantidad,
    "too_long": lambda ctx: f"Admite hasta {_numero(ctx['max_length'])}.",
    "string_too_short": _largo,
    "string_too_long": lambda ctx: f"Admite hasta {_numero(ctx['max_length'])} caracteres.",
    "literal_error": OPCION,
    "enum": OPCION,
    "string_type": "Debe ser un texto.",
    "int_type": ENTERO,
    "int_parsing": ENTERO,
    "int_parsing_size": ENTERO,
    "int_from_float": ENTERO,
    "bool_type": SI_O_NO,
    "bool_parsing": SI_O_NO,
    "list_type": "Debe ser una lista.",
    "dict_type": GRUPO,
    "model_type": GRUPO,
    "model_attributes_type": GRUPO,
    "json_invalid": "El cuerpo no es JSON válido en UTF-8.",
}


def que_entre(monto: str) -> str:
    """Un importe que el motor puede redondear al centavo. Uno más largo cortaría la cuenta."""
    if len(monto.lstrip("-0").split(".")[0]) > MAXIMO_CIFRAS:
        raise PydanticCustomError(ENORME, "{problema}", {"problema": DEMASIADO_GRANDE})
    return monto


def de_esta_epoca[T: (date, str)](valor: T) -> T:
    """Una fecha o un período con un año posible. Las cuentas mes por mes hasta el año 9999 no
    dicen nada y ocuparían el servidor; y desde el año 1 no se puede ni restar un día."""
    anio = valor.year if isinstance(valor, date) else int(valor[:4])
    if not PRIMER_ANIO <= anio <= ULTIMO_ANIO:
        raise PydanticCustomError(EPOCA, "{problema}", {"problema": FUERA_DE_EPOCA})
    return valor


def que_se_guarde(objeto: dict) -> dict:
    """Lo que viaja libre (un borrador, un resultado) tiene que volver igual. Python acepta `NaN`,
    `Infinity` y medio emoji, que no son JSON válido: se guardarían y no se podrían devolver."""
    try:
        json.dumps(objeto, allow_nan=False, ensure_ascii=False).encode()
    except (ValueError, RecursionError) as error:
        ctx = {"problema": NO_SE_GUARDA}
        raise PydanticCustomError(IRREPRESENTABLE, "{problema}", ctx) from error
    return objeto


CORTES = re.compile(r"[\x00-\x1f\x7f\x85\u2028\u2029]+")


def una_linea(texto: object) -> object:
    """Un nombre va en una línea: los saltos y los caracteres de control pasan a ser un espacio.
    Si no, romperían el asunto de un correo."""
    return CORTES.sub(" ", texto) if isinstance(texto, str) else texto


def incoherente(campo: str, problema: str) -> PydanticCustomError:
    """Para un `model_validator`: el problema es de `campo`, no del grupo entero."""
    return PydanticCustomError(INCOHERENTE, "{problema}", {"campo": campo, "problema": problema})


def problema_de(error: dict) -> str:
    """El problema de un error de Pydantic (un elemento de `errors()`)."""
    if error["type"] in (INCOHERENTE, ENORME, EPOCA, IRREPRESENTABLE):
        return error["ctx"]["problema"]
    previsto = PROBLEMAS.get(error["type"], GENERICO)
    return previsto if isinstance(previsto, str) else previsto(error.get("ctx", {}))


def campo_de(error: dict) -> str:
    """La ruta del dato, con puntos y la posición desde 0: `remuneraciones.3.monto`.

    FastAPI antepone `body`, `path` o `query`; el contrato nombra solo el dato."""
    if error["type"] == "json_invalid":
        return "solicitud"  # la ubicación es la posición del carácter, no un dato
    partes = [str(p) for p in error["loc"] if p not in ("body", "path", "query")]
    if error["type"] == INCOHERENTE:
        partes.append(error["ctx"]["campo"])
    return ".".join(partes) or "solicitud"
