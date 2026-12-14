"""Operaciones del contrato de T-118 (#333), pendientes de T-119 (#334).

Hasta T-119 responden 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1")


def _pendiente() -> None:
    raise SinDatos("Los documentos de entrega llegan con T-119 (#334).")


for ruta, metodo, operacion in (
    (
        "/casos/{caso_id}/constancias/{constancia_id}/documento",
        "GET",
        "descargarDocumentoConstancia",
    ),
    ("/verificacion/{codigo}/documento", "POST", "verificarDocumento"),
):
    pendientes.add_api_route(ruta, _pendiente, methods=[metodo], operation_id=operacion)
