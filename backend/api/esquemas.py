"""Modelos de respuesta que reflejan los esquemas de contracts/openapi.yaml."""

from typing import Literal

from pydantic import BaseModel, Field

PATRON_PERIODO = r"^\d{4}-(0[1-9]|1[0-2])$"


class Salud(BaseModel):
    estado: Literal["ok", "degradado"]
    version_api: str
    version_datos: str = Field(pattern=PATRON_PERIODO)


class DetalleError(BaseModel):
    campo: str
    problema: str


class Error(BaseModel):
    codigo: str
    mensaje: str
    detalles: list[DetalleError] | None = None
