"""Operación del contrato de T-169 (#464), pendiente de T-170.

Hasta T-170 responde 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1")


@pendientes.post("/encuadre", tags=["calculos"], operation_id="encuadrarCaso")
def encuadre() -> None:
    raise SinDatos("La comparación de regímenes llega con T-170 (#464).")
