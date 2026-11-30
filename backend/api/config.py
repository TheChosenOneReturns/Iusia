"""Configuración del servicio, leída de variables de entorno."""

import os
from dataclasses import dataclass, field

VERSION_API = "1.0.0"
"""Versión del contrato que implementa el servicio (info.version de contracts/openapi.yaml)."""

ORIGENES_CORS_POR_DEFECTO = ("http://localhost:5173",)
"""Frontend local de antigravity (Vite). Pedido #18."""


def _origenes_cors() -> tuple[str, ...]:
    valor = os.environ.get("IUSIA_CORS_ORIGINS", "")
    origenes = tuple(o.strip() for o in valor.split(",") if o.strip())
    return origenes or ORIGENES_CORS_POR_DEFECTO


@dataclass(frozen=True)
class Configuracion:
    version_api: str = VERSION_API
    # Último período con montos oficiales cargados. Lo reemplazan las tablas de T-03.
    version_datos: str = field(
        default_factory=lambda: os.environ.get("IUSIA_VERSION_DATOS", "2026-11")
    )
    origenes_cors: tuple[str, ...] = field(default_factory=_origenes_cors)
