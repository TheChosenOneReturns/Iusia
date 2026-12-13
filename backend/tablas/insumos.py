"""Insumos de un paso (B-12): de qué tabla, qué fila y qué columna salió cada valor que usó.

Los arma `tablas/` al leer: el motor pide el insumo a la fila o a la serie que ya tiene, sin conocer
los archivos. Así cada número de la trazabilidad se puede buscar en `backend/data/` y en la norma
que lo publicó.
"""

from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Literal

UnidadInsumo = Literal["pesos", "coeficiente", "porcentaje"]


@dataclass(frozen=True)
class Insumo:
    concepto: str
    """Qué es, para mostrar: «PBU», «Haber mínimo», «Índice del mes siguiente al cese»."""
    valor: Decimal
    unidad: UnidadInsumo
    tabla: str
    """El CSV de `backend/data/`."""
    clave: str
    """El valor de la primera columna de la fila: un período (AAAA-MM) o una fecha."""
    campo: str
    """La columna del CSV."""
    norma: str = ""
    fuente_url: str = ""
    publicado: date | None = None
    """Fecha de publicación en el Boletín Oficial, si la tabla la guarda."""

    def a_contrato(self) -> dict:
        """Esquema Insumo de contracts/openapi.yaml."""
        datos: dict = {
            "concepto": self.concepto,
            "valor": format(self.valor, "f"),
            "unidad": self.unidad,
            "tabla": self.tabla,
            "clave": self.clave,
            "campo": self.campo,
        }
        if self.norma:
            datos["norma"] = self.norma
        if self.fuente_url:
            datos["fuente_url"] = self.fuente_url
        if self.publicado is not None:
            datos["publicado"] = self.publicado.isoformat()
        return datos
