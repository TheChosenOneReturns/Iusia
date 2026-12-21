"""Motor de cálculo previsional: librería pura, sin HTTP ni base de datos.

Recibe el caso y las tablas, y devuelve el resultado con la trazabilidad de cada paso.
"""

from motor.actualizacion import DatosFaltantes, FuenteDeActualizacion
from motor.haber_inicial import calcular_haber_inicial
from motor.tipos import (
    Afiliado,
    ErrorDeSolicitud,
    Hijos,
    Remuneracion,
    ResultadoHaberInicial,
    Servicio,
    SolicitudHaberInicial,
)

VERSION_MOTOR = "1.16.0"
"""Versión semántica del motor (guía del backend, B-11). Sube la menor cuando cambia un resultado
y la mayor cuando cambia la forma de una respuesta; los arreglos que no cambian números, la de
parche. Va en `/v1/salud`, en el encabezado `X-Iusia-Motor` de cada cálculo y en cada constancia."""

__all__ = [
    "Afiliado",
    "DatosFaltantes",
    "ErrorDeSolicitud",
    "FuenteDeActualizacion",
    "Hijos",
    "Remuneracion",
    "ResultadoHaberInicial",
    "Servicio",
    "SolicitudHaberInicial",
    "VERSION_MOTOR",
    "calcular_haber_inicial",
]
