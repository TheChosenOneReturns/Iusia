"""Cifrado en reposo del contenido de los casos (decisión del humano, 2026-12-03).

AES-256-GCM con la clave de `IUSIA_CLAVE_DATOS` (32 bytes en base64). Cada valor lleva su
propio nonce y queda atado a su lugar con datos asociados (`caso_id:campo`): un valor copiado a
otro caso o a otra etapa no se descifra.
"""

import base64
import binascii
import hashlib
import hmac
import json
import os
import zlib

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

FORMATO = b"\x01"
"""Primer byte de cada valor cifrado. Permite cambiar de algoritmo o de clave sin ambigüedad."""
COMPRIMIDO = b"\x02"
"""Lo mismo, con el JSON comprimido antes de cifrar: para lo que se guarda muchas veces (T-214)."""


class ClaveInvalida(ValueError):
    pass


def generar_clave() -> str:
    return base64.urlsafe_b64encode(AESGCM.generate_key(bit_length=256)).decode()


class Cifrador:
    def __init__(self, clave_base64: str):
        try:
            clave = base64.urlsafe_b64decode(clave_base64.strip() + "=" * (-len(clave_base64) % 4))
        except (binascii.Error, ValueError) as error:
            raise ClaveInvalida("IUSIA_CLAVE_DATOS no es base64 válido.") from error
        if len(clave) != 32:
            raise ClaveInvalida("IUSIA_CLAVE_DATOS tiene que tener 32 bytes (AES-256).")
        self._aes = AESGCM(clave)
        # Una clave aparte para los índices, derivada de la de datos: ninguna sirve para la otra.
        self._clave_indices = hmac.digest(clave, b"iusia:indices", hashlib.sha256)

    def indice(self, valor: str, lugar: str) -> str:
        """Para saber si un valor cifrado se repite sin descifrar los demás.

        El mismo valor en el mismo lugar da siempre lo mismo. No alcanza con un hash común: un CUIL
        se adivina en minutos probándolos todos. Este no se puede calcular sin la clave."""
        mensaje = json.dumps([lugar, valor]).encode()
        return hmac.new(self._clave_indices, mensaje, hashlib.sha256).hexdigest()

    def cifrar(self, valor: object, lugar: str, *, comprimir: bool = False) -> bytes:
        nonce = os.urandom(12)
        texto = json.dumps(valor, ensure_ascii=False, separators=(",", ":")).encode()
        if comprimir:
            texto = zlib.compress(texto)
        formato = COMPRIMIDO if comprimir else FORMATO
        return formato + nonce + self._aes.encrypt(nonce, texto, lugar.encode())

    def descifrar(self, cifrado: bytes, lugar: str) -> object:
        if cifrado[:1] not in (FORMATO, COMPRIMIDO):
            raise ValueError("Formato de cifrado desconocido.")
        nonce, datos = cifrado[1:13], cifrado[13:]
        try:
            texto = self._aes.decrypt(nonce, datos, lugar.encode())
        except InvalidTag as error:
            raise ValueError(f"No se pudo descifrar {lugar}: clave o lugar incorrectos.") from error
        return json.loads(zlib.decompress(texto) if cifrado[:1] == COMPRIMIDO else texto)
