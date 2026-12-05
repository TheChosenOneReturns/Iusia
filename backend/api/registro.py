"""Registro operativo en JSON: una línea por evento, lista para un agregador de logs.

uvicorn solo configura sus propios registros, así que sin esto las líneas de `iusia.acceso` y
`iusia.datos` (nivel INFO) no se verían. El acceso de uvicorn se apaga en producción
(`--no-access-log`): registra la IP y la consulta completa, y el de Iusia ya cubre cada solicitud
sin datos personales.
"""

import json
import logging
from datetime import datetime

from persistencia.base import ZONA_ARGENTINA

REGISTROS_OPERATIVOS = ("iusia.acceso", "iusia.datos")


class FormatoJson(logging.Formatter):
    """Agrega `ts`, `nivel` y `registro` al JSON del mensaje; un texto suelto va en `mensaje`."""

    def format(self, record: logging.LogRecord) -> str:
        base = {
            "ts": datetime.fromtimestamp(record.created, ZONA_ARGENTINA).isoformat(
                timespec="milliseconds"
            ),
            "nivel": record.levelname.lower(),
            "registro": record.name,
        }
        mensaje = record.getMessage()
        try:
            datos = json.loads(mensaje)
        except ValueError:
            datos = None
        if not isinstance(datos, dict):
            datos = {"mensaje": mensaje}
        if record.exc_info:
            datos["traza"] = self.formatException(record.exc_info)
        return json.dumps(base | datos, ensure_ascii=False)


def configurar_registro(nivel: int = logging.INFO) -> None:
    """Idempotente: llamarla dos veces no duplica las líneas."""
    for nombre in REGISTROS_OPERATIVOS:
        registro = logging.getLogger(nombre)
        if not any(isinstance(m.formatter, FormatoJson) for m in registro.handlers):
            manejador = logging.StreamHandler()
            manejador.setFormatter(FormatoJson())
            registro.addHandler(manejador)
        registro.setLevel(nivel)
