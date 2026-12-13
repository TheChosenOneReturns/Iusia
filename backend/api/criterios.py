"""Criterios de interpretación en las respuestas (B-12) y el registro público."""

from fastapi import APIRouter, Request

from tablas.criterios import Criterio, RegistroDeCriterios

rutas_criterios = APIRouter(prefix="/v1")


def _registro(request: Request) -> RegistroDeCriterios:
    return request.app.state.criterios


def aviso_pendientes(pendientes: list[Criterio]) -> str:
    """La advertencia que nombra los criterios sin validar (esquema CriteriosAplicados)."""
    nombres = [f"«{c.nombre}»" for c in pendientes]
    if len(nombres) == 1:
        return (
            "Usa un criterio de interpretación que todavía no validó un previsionalista: "
            f"{nombres[0]}."
        )
    lista = f"{', '.join(nombres[:-1])} y {nombres[-1]}"
    return (
        f"Usa {len(nombres)} criterios de interpretación que todavía no validó un "
        f"previsionalista: {lista}."
    )


def con_criterios(
    request: Request, respuesta: dict, usados: set[str], *, con_advertencias: bool = True
) -> dict:
    """Suma `criterios` a la respuesta y, si tiene advertencias, el aviso de los pendientes."""
    criterios = _registro(request).ordenados(usados)
    respuesta["criterios"] = [c.a_contrato() for c in criterios]
    pendientes = [c for c in criterios if c.estado == "pendiente"]
    if con_advertencias and pendientes:
        advertencias = respuesta.get("advertencias", [])
        respuesta["advertencias"] = [*advertencias, aviso_pendientes(pendientes)]
    return respuesta


@rutas_criterios.get("/criterios", tags=["datos"], operation_id="listarCriterios")
def listar_criterios(request: Request):
    """El registro de criterios de interpretación del motor, en su orden."""
    return {"criterios": [c.a_contrato() for c in _registro(request)]}
