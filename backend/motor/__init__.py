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
    "calcular_haber_inicial",
]
