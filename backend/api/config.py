"""Configuración del servicio, leída de variables de entorno."""

import os
from dataclasses import dataclass, field

from tablas import cargar_montos

VERSION_API = "1.0.0"
"""Versión del contrato que implementa el servicio (info.version de contracts/openapi.yaml)."""

ORIGENES_CORS_POR_DEFECTO = ("http://localhost:5173",)
"""Frontend local de antigravity (Vite). Pedido #18."""


def _origenes_cors() -> tuple[str, ...]:
    valor = os.environ.get("IUSIA_CORS_ORIGINS", "")
    origenes = tuple(o.strip() for o in valor.split(",") if o.strip())
    return origenes or ORIGENES_CORS_POR_DEFECTO


def _version_datos() -> str:
    """Último período con montos oficiales cargados en backend/data/montos_mensuales.csv."""
    return os.environ.get("IUSIA_VERSION_DATOS") or cargar_montos().ultimo_periodo


@dataclass(frozen=True)
class Configuracion:
    version_api: str = VERSION_API
    version_datos: str = field(default_factory=_version_datos)
    origenes_cors: tuple[str, ...] = field(default_factory=_origenes_cors)
