"""Operación del contrato de T-240 (#583), pendiente de T-241.

Hasta T-241 responde 404 `SIN_DATOS`, como las operaciones nuevas antes de su backend.
"""

from fastapi import APIRouter, Depends

from api.sesion import exigir_cuenta
from tablas import SinDatos

pendientes = APIRouter(prefix="/v1", tags=["calculos"], dependencies=[Depends(exigir_cuenta)])


@pendientes.post("/haberes-cobrados", operation_id="reconstruirHaberesCobrados")
def reconstruir_haberes_cobrados() -> None:
    raise SinDatos("Lo cobrado desde los recibos llega con T-241 (#583).")
