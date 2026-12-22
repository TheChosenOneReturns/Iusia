"""Los errores de formato, en español y para mostrar al usuario (T-143).

Pydantic los da en inglés y con la regla interna («String should match pattern '^\\d{4}…'»). Acá se
traducen por el `type` del error; uno que no esté previsto cae en `GENERICO`.
"""

from collections.abc import Callable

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

INCOHERENTE = "dato_incoherente"
ENORME = "importe_enorme"
"""`type` de los errores propios: un dato bien escrito que no va con otro del mismo grupo, o un
importe que no entra en la precisión del motor. El problema va en su `ctx`."""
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


def incoherente(campo: str, problema: str) -> PydanticCustomError:
    """Para un `model_validator`: el problema es de `campo`, no del grupo entero."""
    return PydanticCustomError(INCOHERENTE, "{problema}", {"campo": campo, "problema": problema})


def problema_de(error: dict) -> str:
    """El problema de un error de Pydantic (un elemento de `errors()`)."""
    if error["type"] in (INCOHERENTE, ENORME):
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
