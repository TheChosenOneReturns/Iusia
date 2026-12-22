"""Operación del contrato de T-213 (#545), pendiente de T-214.

Hasta T-214 responde 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend, y ninguna
entrega es recuperable: el servidor todavía no guarda la copia.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1", tags=["entregas"])


@pendientes.get("/casos/{caso_id}/entregas/{entrega_id}", operation_id="obtenerEntrega")
def obtener_entrega(caso_id: str, entrega_id: str) -> None:
    raise SinDatos("Abrir una entrega llega con T-214 (#545).")
