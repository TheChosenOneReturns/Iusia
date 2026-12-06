"""Sellos de las constancias de cálculo (guía del backend, B-10 y B-13; contrato T-58).

- **JSON canónico:** claves ordenadas, sin espacios y en UTF-8. Los montos ya viajan como texto, así
  que no hay números con coma flotante que formatear distinto (alcanza un subconjunto de RFC 8785).
- **Huella:** `sha256:` y el SHA-256 en hexadecimal.
- **Registro:** el SHA-256 del JSON canónico de los campos de la constancia, con la huella de la
  anterior del estudio: cambiar o quitar una rompe todas las que siguen.
- **Firma:** Ed25519 sobre los 32 bytes del registro, con la clave de `IUSIA_CLAVE_FIRMA`.
- **Código de verificación:** el id en mayúsculas y 8 caracteres de un HMAC con una clave derivada
  de la de firma. Sin la clave no se pueden inventar códigos que pasen el control.
"""

import base64
import binascii
import hashlib
import hmac
import json
import os
import re

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey

HUELLA_INICIAL = "sha256:" + "0" * 64
"""`huella_anterior` de la primera constancia de un estudio."""

CAMPOS_DEL_REGISTRO = (
    "huella_anterior",
    "id",
    "secuencia",
    "calculo",
    "huella_solicitud",
    "huella_respuesta",
    "version_motor",
    "huella_datos",
    "version_datos",
    "creada",
)
"""Lo que entra en `huella_registro`, como lo describe el esquema `Constancia` del contrato."""

PREFIJO_ID = "cst_"
LARGO_ID = 12
LARGO_CONTROL = 8
ALFABETO_CONTROL = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
"""Base 32 de Crockford: sin I, L, O ni U, que se confunden al copiar a mano."""


class ClaveDeFirmaInvalida(ValueError):
    pass


def canonico(valor: object) -> bytes:
    return json.dumps(valor, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()


def huella(datos: bytes) -> str:
    return "sha256:" + hashlib.sha256(datos).hexdigest()


def digesto_del_registro(campos: dict) -> bytes:
    """Los 32 bytes que se firman. `campos` tiene que tener exactamente `CAMPOS_DEL_REGISTRO`."""
    faltan = set(CAMPOS_DEL_REGISTRO) ^ set(campos)
    if faltan:
        raise ValueError(f"El registro no tiene los campos esperados: {sorted(faltan)}.")
    return hashlib.sha256(canonico(campos)).digest()


def bytes_de_huella(valor: str) -> bytes | None:
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", valor or ""):
        return None
    return bytes.fromhex(valor.removeprefix("sha256:"))


def _b64(datos: bytes) -> str:
    return base64.urlsafe_b64encode(datos).decode().rstrip("=")


def _desde_b64(texto: str) -> bytes:
    return base64.urlsafe_b64decode(texto + "=" * (-len(texto) % 4))


def generar_clave_firma() -> str:
    """32 bytes al azar en base64url: la semilla de una clave privada Ed25519."""
    return _b64(os.urandom(32))


def contiene(objeto: object, buscado: dict) -> bool:
    """¿`buscado` está, tal cual, en `objeto` (el objeto entero o uno de sus objetos anidados)?

    Solo serializa los objetos con las mismas claves que el buscado: un resultado de liquidación con
    cientos de meses se recorre sin canonizar cada mes.
    """
    claves = set(buscado)
    objetivo = canonico(buscado)

    def recorrer(valor: object) -> bool:
        if isinstance(valor, dict):
            if set(valor) == claves and canonico(valor) == objetivo:
                return True
            return any(recorrer(v) for v in valor.values())
        if isinstance(valor, list):
            return any(recorrer(v) for v in valor)
        return False

    return recorrer(objeto)


class Sellador:
    def __init__(self, clave_base64: str):
        try:
            semilla = _desde_b64(clave_base64.strip())
        except (binascii.Error, ValueError) as error:
            raise ClaveDeFirmaInvalida("IUSIA_CLAVE_FIRMA no es base64 válido.") from error
        if len(semilla) != 32:
            raise ClaveDeFirmaInvalida("IUSIA_CLAVE_FIRMA tiene que tener 32 bytes (Ed25519).")
        self._privada = Ed25519PrivateKey.from_private_bytes(semilla)
        self._publica: Ed25519PublicKey = self._privada.public_key()
        self._clave_codigos = hmac.new(
            semilla, b"iusia:codigo-de-verificacion", hashlib.sha256
        ).digest()

    # --- Firma -----------------------------------------------------------------------------------

    def firmar(self, digesto: bytes) -> str:
        return "ed25519:" + _b64(self._privada.sign(digesto))

    def verificar(self, digesto: bytes, firma: str) -> bool:
        if not firma.startswith("ed25519:"):
            return False
        try:
            self._publica.verify(_desde_b64(firma.removeprefix("ed25519:")), digesto)
        except (InvalidSignature, binascii.Error, ValueError):
            return False
        return True

    @property
    def clave_publica(self) -> bytes:
        return self._publica.public_bytes_raw()

    def a_contrato(self) -> dict:
        """Esquema `ClavePublica`."""
        return {
            "algoritmo": "ed25519",
            "clave": _b64(self.clave_publica),
            "huella": huella(self.clave_publica),
        }

    # --- Código de verificación ------------------------------------------------------------------

    def _control(self, constancia_id: str) -> str:
        digesto = hmac.new(self._clave_codigos, constancia_id.encode(), hashlib.sha256).digest()
        numero = int.from_bytes(digesto[:5], "big")
        return "".join(
            ALFABETO_CONTROL[(numero >> (5 * i)) & 31] for i in reversed(range(LARGO_CONTROL))
        )

    def codigo(self, constancia_id: str) -> str:
        return f"{constancia_id.removeprefix(PREFIJO_ID).upper()}-{self._control(constancia_id)}"

    def id_del_codigo(self, codigo: str) -> str | None:
        """El id si el código es válido; si no, `None`. Ignora mayúsculas, espacios y guiones."""
        limpio = re.sub(r"[\s-]+", "", codigo).upper()
        if not re.fullmatch(rf"[A-Z0-9]{{{LARGO_ID + LARGO_CONTROL}}}", limpio):
            return None
        constancia_id = PREFIJO_ID + limpio[:LARGO_ID].lower()
        if not hmac.compare_digest(self._control(constancia_id), limpio[LARGO_ID:]):
            return None
        return constancia_id
