"""Operación del contrato de T-190 (#505), pendiente de T-191.

Hasta T-191 responde 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1")


@pendientes.post("/conciliacion", tags=["calculos"], operation_id="conciliarConAnses")
def conciliacion() -> None:
    raise SinDatos("La comparación con el detalle del beneficio llega con T-191 (#505).")
