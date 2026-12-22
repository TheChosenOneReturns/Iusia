"""Configuración del servicio, leída de variables de entorno."""

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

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
    """En producción, sin la variable, ninguno: el frontend sale del mismo origen que la API."""
    valor = os.environ.get("IUSIA_CORS_ORIGINS", "")
    origenes = tuple(o.strip() for o in valor.split(",") if o.strip())
    if origenes or _entorno() == "produccion":
        return origenes
    return ORIGENES_CORS_POR_DEFECTO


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
    valor = os.environ.get("IUSIA_URL_FRONTEND") or next(iter(_origenes_cors()), "")
    return valor.rstrip("/")


GOOGLE_URL_AUTORIZACION = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_URL_TOKENS = "https://oauth2.googleapis.com/token"
"""Endpoints de Google para OpenID Connect (developers.google.com/identity/openid-connect)."""


def _calculos_sin_cuenta() -> bool:
    valor = os.environ.get("IUSIA_CALCULOS_SIN_CUENTA", "").strip()
    if valor not in ("", "0", "1"):
        raise ValueError("IUSIA_CALCULOS_SIN_CUENTA es '1' o nada.")
    return valor == "1"


def _entorno_o_nada(nombre: str) -> str | None:
    return os.environ.get(nombre, "").strip() or None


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
    calculos_sin_cuenta: bool = field(default_factory=_calculos_sin_cuenta)
    """Abre los cálculos a quien no ingresó. Para la demostración, que no tiene cuentas reales, y
    para las pruebas. En producción no se acepta: los cálculos son para quien tiene cuenta."""
    commit: str | None = field(default_factory=lambda: os.environ.get("IUSIA_COMMIT") or None)
    """Commit del código que corre. Lo fija la imagen; queda en cada constancia."""
    google_client_id: str | None = field(
        default_factory=lambda: _entorno_o_nada("IUSIA_GOOGLE_CLIENT_ID")
    )
    """Ingreso con Google (T-89): el ID del cliente OAuth de Google Cloud. Sin él, no hay botón."""
    google_client_secret: str | None = field(
        default_factory=lambda: _entorno_o_nada("IUSIA_GOOGLE_CLIENT_SECRET"), repr=False
    )
    """El secreto de ese cliente. Va solo en el entorno del servidor: nunca en el repositorio."""
    google_url_retorno: str | None = field(
        default_factory=lambda: _entorno_o_nada("IUSIA_GOOGLE_URL_RETORNO")
    )
    """La URI de retorno registrada en Google: `<backend>/v1/cuentas/google/retorno`."""
    google_url_autorizacion: str = field(
        default_factory=lambda: (
            _entorno_o_nada("IUSIA_GOOGLE_URL_AUTORIZACION") or GOOGLE_URL_AUTORIZACION
        )
    )
    """Solo para el Google falso de desarrollo (`python -m scripts.google_falso`)."""
    google_url_tokens: str = field(
        default_factory=lambda: _entorno_o_nada("IUSIA_GOOGLE_URL_TOKENS") or GOOGLE_URL_TOKENS
    )
    costo_scrypt: int = SCRYPT_N
    dias_prueba: int = 30
    horas_sesion: int = 12
    minutos_reingreso: int = 10
    """Una cuenta sin contraseña crea una o se da de baja solo con una sesión así de reciente."""

    @property
    def origenes_que_escriben(self) -> frozenset[str]:
        """Desde dónde se puede cambiar algo con la sesión: el propio frontend y los de CORS.

        El navegador manda `Origin` también cuando la página y la API comparten dominio.
        """
        partes = urlsplit(self.url_frontend)
        return frozenset((*self.origenes_cors, f"{partes.scheme}://{partes.netloc.lower()}"))

    @property
    def google_configurado(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret and self.google_url_retorno)

    def validar_google(self) -> None:
        """Las tres variables van juntas; en producción, todas las URL con https."""
        variables = {
            "IUSIA_GOOGLE_CLIENT_ID": self.google_client_id,
            "IUSIA_GOOGLE_CLIENT_SECRET": self.google_client_secret,
            "IUSIA_GOOGLE_URL_RETORNO": self.google_url_retorno,
        }
        faltan = [nombre for nombre, valor in variables.items() if not valor]
        if faltan and len(faltan) < len(variables):
            raise RuntimeError(
                f"Para el ingreso con Google faltan {', '.join(faltan)}. Van las tres juntas."
            )
        if not self.google_configurado or self.entorno != "produccion":
            return
        urls = (self.google_url_retorno, self.google_url_autorizacion, self.google_url_tokens)
        if not all(url.startswith("https://") for url in urls):
            raise RuntimeError(
                "En producción, IUSIA_GOOGLE_URL_RETORNO y los endpoints de Google van con https://."
            )
