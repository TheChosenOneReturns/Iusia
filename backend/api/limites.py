"""Límite de intentos en memoria del proceso (429 `DEMASIADOS_INTENTOS`).

Alcanza para un solo proceso. Con varios, hará falta un almacén compartido.
"""

import math
import threading
import time
from collections import defaultdict, deque

VENTANA_MAXIMA = 24 * 3600
"""La ventana más larga que usa una regla (las invitaciones de un estudio)."""


class Limitador:
    """Solo recuerda lo que pasó: preguntar por una clave no la guarda, y lo viejo se olvida.

    Si no, un pedido ya bloqueado con un correo distinto cada vez iría llenando la memoria."""

    def __init__(self, reloj=time.monotonic):
        self._reloj = reloj
        self._intentos: dict[str, deque[float]] = defaultdict(deque)
        self._candado = threading.Lock()
        self._limpiado = reloj()

    def espera(self, clave: str, maximo: int, ventana: float) -> int | None:
        """Segundos que faltan si ya hubo `maximo` intentos en la ventana; si no, `None`."""
        with self._candado:
            intentos = self._intentos.get(clave)
            if intentos is None:
                return None
            limite = self._reloj() - ventana
            while intentos and intentos[0] <= limite:
                intentos.popleft()
            if len(intentos) >= maximo:
                return max(1, math.ceil(intentos[0] - limite))
            return None

    def registrar(self, clave: str) -> None:
        with self._candado:
            ahora = self._reloj()
            self._intentos[clave].append(ahora)
            if ahora - self._limpiado > 600:
                self._limpiado = ahora
                viejas = [
                    clave
                    for clave, intentos in self._intentos.items()
                    if not intentos or intentos[-1] <= ahora - VENTANA_MAXIMA
                ]
                for vieja in viejas:
                    del self._intentos[vieja]

    def olvidar(self, clave: str) -> None:
        with self._candado:
            self._intentos.pop(clave, None)
