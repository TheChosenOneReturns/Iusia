"""Configuración del servicio, leída de variables de entorno."""

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal

from persistencia.secretos import SCRYPT_N
from tablas import cargar_montos

VERSION_API = "1.0.0"
"""Versión del contrato que implementa el servicio (info.version de contracts/openapi.yaml)."""

ORIGENES_CORS_POR_DEFECTO = ("http://localhost:5173",)
"""Frontend local de antigravity (Vite). Pedido #18."""

RAIZ_BACKEND = Path(__file__).resolve().parents[1]
BASE_DATOS_POR_DEFECTO = RAIZ_BACKEND / "var" / "iusia.sqlite3"

Entorno = Literal["desarrollo", "produccion"]


def _origenes_cors() -> tuple[str, ...]:
    valor = os.environ.get("IUSIA_CORS_ORIGINS", "")
    origenes = tuple(o.strip() for o in valor.split(",") if o.strip())
    return origenes or ORIGENES_CORS_POR_DEFECTO


def _version_datos() -> str:
    """Último período con montos oficiales cargados en backend/data/montos_mensuales.csv."""
    return os.environ.get("IUSIA_VERSION_DATOS") or cargar_montos().ultimo_periodo


def _entorno() -> Entorno:
    valor = os.environ.get("IUSIA_ENTORNO", "desarrollo")
    if valor not in ("desarrollo", "produccion"):
        raise ValueError("IUSIA_ENTORNO tiene que ser 'desarrollo' o 'produccion'.")
    return valor


def _ruta_base_datos() -> Path:
    return Path(os.environ.get("IUSIA_BASE_DATOS") or BASE_DATOS_POR_DEFECTO)


def _url_frontend() -> str:
    return (os.environ.get("IUSIA_URL_FRONTEND") or _origenes_cors()[0]).rstrip("/")


@dataclass(frozen=True)
class Configuracion:
    version_api: str = VERSION_API
    version_datos: str = field(default_factory=_version_datos)
    origenes_cors: tuple[str, ...] = field(default_factory=_origenes_cors)
    entorno: Entorno = field(default_factory=_entorno)
    ruta_base_datos: Path = field(default_factory=_ruta_base_datos)
    clave_datos: str | None = field(default_factory=lambda: os.environ.get("IUSIA_CLAVE_DATOS"))
    """AES-256 en base64. Obligatoria en producción; en desarrollo se genera una junto a la base."""
    url_frontend: str = field(default_factory=_url_frontend)
    """Base de los enlaces que viajan por correo (verificación, recuperación e invitación)."""
    clave_firma: str | None = field(default_factory=lambda: os.environ.get("IUSIA_CLAVE_FIRMA"))
    """Semilla Ed25519 (32 bytes en base64url) que firma las constancias. Obligatoria en producción;
    en desarrollo se genera una junto a la base. Va aparte de la base y de `IUSIA_CLAVE_DATOS`."""
    commit: str | None = field(default_factory=lambda: os.environ.get("IUSIA_COMMIT") or None)
    """Commit del código que corre. Lo fija la imagen; queda en cada constancia."""
    costo_scrypt: int = SCRYPT_N
    dias_prueba: int = 30
    horas_sesion: int = 12
