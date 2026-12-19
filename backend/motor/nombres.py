"""Cómo se nombra en un mensaje cada opción de la API (T-143).

Un rechazo lo lee un abogado: dice «el régimen docente universitario», no `docente_universitario`.
"""

REGIMEN = {
    "general": "general",
    "docente": "docente",
    "docente_universitario": "docente universitario",
    "investigador": "de investigadores",
    "magistrado": "de magistrados",
    "servicio_exterior": "del Servicio Exterior",
    "tareas_penosas": "de tareas penosas",
    "construccion": "de la construcción",
    "rural": "rural",
    "discapacidad": "de discapacidad",
    "ceguera": "de ceguera",
}
"""Regímenes especiales y diferenciales, para después de «el régimen»."""


def regimen(clave: str) -> str:
    return REGIMEN.get(clave, clave)
