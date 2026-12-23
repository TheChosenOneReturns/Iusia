"""Operación del contrato de T-231 (#571), pendiente de T-232.

Hasta T-232 responde 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1", tags=["estudio"])


@pendientes.post("/estudio/exportacion", operation_id="exportarEstudio")
def exportar_estudio() -> None:
    raise SinDatos("La descarga de todo el estudio llega con T-232 (#571).")
