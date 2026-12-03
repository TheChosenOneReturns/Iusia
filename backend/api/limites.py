"""Límite de intentos en memoria del proceso (429 `DEMASIADOS_INTENTOS`).

Alcanza para un solo proceso. Con varios, hará falta un almacén compartido.
"""

import math
import threading
import time
from collections import defaultdict, deque


class Limitador:
    def __init__(self, reloj=time.monotonic):
        self._reloj = reloj
        self._intentos: dict[str, deque[float]] = defaultdict(deque)
        self._candado = threading.Lock()

    def espera(self, clave: str, maximo: int, ventana: float) -> int | None:
        """Segundos que faltan si ya hubo `maximo` intentos en la ventana; si no, `None`."""
        with self._candado:
            intentos = self._intentos[clave]
            limite = self._reloj() - ventana
            while intentos and intentos[0] <= limite:
                intentos.popleft()
            if len(intentos) >= maximo:
                return max(1, math.ceil(intentos[0] - limite))
            return None

    def registrar(self, clave: str) -> None:
        with self._candado:
            self._intentos[clave].append(self._reloj())

    def olvidar(self, clave: str) -> None:
        with self._candado:
            self._intentos.pop(clave, None)
