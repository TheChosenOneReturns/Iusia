"""Persistencia de cuentas, estudios y casos guardados (T-34, #139).

SQLite con la biblioteca estándar. El motor de cálculo no la usa: sigue siendo una librería pura.
"""

from persistencia.base import Almacen, ahora, hoy
from persistencia.cifrado import Cifrador

__all__ = ["Almacen", "Cifrador", "ahora", "hoy"]
