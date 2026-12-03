"""Contraseñas (scrypt) y tokens de sesión y de enlaces."""

import base64
import hashlib
import hmac
import secrets

SCRYPT_N = 2**15
"""Costo por defecto: unos 32 MiB y del orden de 0,1 s por contraseña. Los tests usan menos."""
SCRYPT_R = 8
SCRYPT_P = 1


def _b64(datos: bytes) -> str:
    return base64.b64encode(datos).decode()


def _scrypt(contrasena: str, sal: bytes, n: int, r: int, p: int) -> bytes:
    return hashlib.scrypt(
        contrasena.encode(), salt=sal, n=n, r=r, p=p, maxmem=256 * n * r + 2**20, dklen=32
    )


def hashear_contrasena(contrasena: str, n: int = SCRYPT_N) -> str:
    """`scrypt$n$r$p$sal$hash`: los parámetros viajan con el hash; subir el costo no rompe nada."""
    sal = secrets.token_bytes(16)
    derivada = _scrypt(contrasena, sal, n, SCRYPT_R, SCRYPT_P)
    return f"scrypt${n}${SCRYPT_R}${SCRYPT_P}${_b64(sal)}${_b64(derivada)}"


def verificar_contrasena(contrasena: str, guardado: str) -> bool:
    try:
        algoritmo, n, r, p, sal, derivada = guardado.split("$")
    except ValueError:
        return False
    if algoritmo != "scrypt":
        return False
    calculada = _scrypt(contrasena, base64.b64decode(sal), int(n), int(r), int(p))
    return hmac.compare_digest(calculada, base64.b64decode(derivada))


def nuevo_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    """En la base solo se guarda el hash: quien la lea no puede usar las sesiones ni los enlaces."""
    return hashlib.sha256(token.encode()).hexdigest()


def nuevo_id(prefijo: str) -> str:
    alfabeto = "abcdefghijklmnopqrstuvwxyz0123456789"
    return f"{prefijo}_" + "".join(secrets.choice(alfabeto) for _ in range(12))


def iguales(a: str, b: str) -> bool:
    return hmac.compare_digest(a.encode(), b.encode())
