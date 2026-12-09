"""Ingreso con Google (contrato T-88, #259).

Hasta que llegue T-89 (#260), el servidor no tiene configurado el cliente de Google:
`listarMetodosIngreso` lo dice y el flujo responde 404 `NO_DISPONIBLE`, como manda el contrato
para un servidor sin Google.
"""

from fastapi import APIRouter

from api.errores import ErrorApi

NO_DISPONIBLE = "El ingreso con Google no está disponible en este servidor."

google = APIRouter(prefix="/v1", tags=["cuentas"])


@google.get("/cuentas/metodos", operation_id="listarMetodosIngreso")
def listar_metodos_ingreso():
    return {"contrasena": True, "google": False}


@google.get("/cuentas/google", operation_id="iniciarIngresoGoogle")
def iniciar_ingreso_google(volver: str | None = None, correo: str | None = None):
    raise ErrorApi(404, "NO_DISPONIBLE", NO_DISPONIBLE)


@google.get("/cuentas/google/retorno", operation_id="completarIngresoGoogle")
def completar_ingreso_google(
    code: str | None = None, state: str | None = None, error: str | None = None
):
    raise ErrorApi(404, "NO_DISPONIBLE", NO_DISPONIBLE)
