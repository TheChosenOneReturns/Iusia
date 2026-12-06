"""Operaciones del contrato de T-61 (#204), pendientes de T-62 (#205).

Hasta T-62 responden 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1")


def _pendiente() -> None:
    raise SinDatos("Reproducir y comparar constancias llega con T-62 (#205).")


for ruta, metodo, operacion in (
    ("/casos/{caso_id}/constancias/{constancia_id}/reproduccion", "POST", "reproducirConstancia"),
    (
        "/casos/{caso_id}/constancias/{constancia_id}/diferencias/{comparada_id}",
        "GET",
        "compararConstancias",
    ),
):
    pendientes.add_api_route(ruta, _pendiente, methods=[metodo], operation_id=operacion)
