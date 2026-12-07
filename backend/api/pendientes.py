"""Operaciones del contrato de T-58 (#196), pendientes de T-59 (#197).

Hasta T-59 responden 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter

from tablas import SinDatos

pendientes = APIRouter(prefix="/v1")


def _pendiente() -> None:
    raise SinDatos("Las constancias y el manifiesto llegan con T-59 (#197).")


for ruta, metodo, operacion in (
    ("/datos/manifiesto", "GET", "obtenerManifiesto"),
    ("/casos/{caso_id}/constancias", "GET", "listarConstancias"),
    ("/casos/{caso_id}/constancias", "POST", "emitirConstancia"),
    ("/casos/{caso_id}/constancias/{constancia_id}", "GET", "obtenerConstancia"),
    ("/constancias/clave-publica", "GET", "obtenerClavePublica"),
    ("/verificacion/{codigo}", "GET", "verificarConstancia"),
):
    pendientes.add_api_route(ruta, _pendiente, methods=[metodo], operation_id=operacion)
