"""Endpoints v1 del contrato (contracts/openapi.yaml)."""

from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Path, Query, Request

from api.solicitudes import HaberInicialEntrada, LiquidacionEntrada, MovilidadEntrada
from motor import DatosFaltantes, calcular_haber_inicial
from motor.movilidad import Tramo, calcular_movilidad
from tablas import MontosMensuales, TablaMontos

PATRON_PERIODO = r"^\d{4}-(0[1-9]|1[0-2])$"
SerieIndice = Literal["ipc", "ripte", "salarios_indec", "isbic", "tasa_pasiva_bcra"]

rutas = APIRouter(prefix="/v1")


def _tabla(request: Request) -> TablaMontos:
    return request.app.state.montos


def montos_a_contrato(fila: MontosMensuales) -> dict:
    """Esquema Montos del contrato."""
    if fila.movilidad is None or fila.ipc_referencia is None:
        raise DatosFaltantes(f"Falta la movilidad oficial de {fila.periodo}.")
    return {
        "periodo": fila.periodo,
        "movilidad": f"{fila.movilidad:.2f}",
        "ipc_referencia": fila.ipc_referencia,
        "haber_minimo": str(fila.haber_minimo),
        "haber_maximo": str(fila.haber_maximo),
        "pbu": str(fila.pbu),
        "puam": str(fila.puam),
        "base_imponible_minima": str(fila.base_imponible_minima),
        "base_imponible_maxima": str(fila.base_imponible_maxima),
        "norma": fila.norma,
        "fuente": f"Boletín Oficial, {fila.publicacion_bo:%d/%m/%Y}",
        "fuente_url": fila.fuente_url,
    }


@rutas.get("/montos/{periodo}", tags=["datos"], operation_id="obtenerMontos")
def obtener_montos(request: Request, periodo: Annotated[str, Path(pattern=PATRON_PERIODO)]):
    return montos_a_contrato(_tabla(request).de(periodo))


@rutas.get("/indices/{serie}", tags=["datos"], operation_id="obtenerIndice")
def obtener_indice(
    serie: SerieIndice,
    desde: Annotated[str | None, Query(pattern=PATRON_PERIODO)] = None,
    hasta: Annotated[str | None, Query(pattern=PATRON_PERIODO)] = None,
):
    raise DatosFaltantes(f"La serie {serie} todavía no está cargada en el backend.")


@rutas.post("/haber-inicial", tags=["calculos"], operation_id="calcularHaberInicial")
def calcular_haber(request: Request, solicitud: HaberInicialEntrada):
    tabla = _tabla(request)
    resultado = calcular_haber_inicial(
        solicitud.al_motor(),
        tabla.de(solicitud.periodo_alta),
        version_datos=tabla.ultimo_periodo,
    )
    return resultado.a_contrato()


@rutas.post("/movilidad", tags=["calculos"], operation_id="calcularMovilidad")
def calcular_movilidad_legal(request: Request, solicitud: MovilidadEntrada):
    resultado = calcular_movilidad(
        Decimal(solicitud.haber),
        solicitud.periodo_base,
        solicitud.periodo_hasta,
        _tabla(request),
        request.app.state.movilidad_historica,
        tuple(Tramo(t.desde, t.hasta, t.formula) for t in solicitud.tramos_sentencia),
    )
    return resultado.a_contrato()


@rutas.post("/liquidacion", tags=["calculos"], operation_id="liquidarSentencia")
def liquidar_sentencia(solicitud: LiquidacionEntrada):
    raise DatosFaltantes(
        "La liquidación de sentencias todavía no está disponible: necesita las fórmulas de "
        "movilidad históricas (T-05) y la serie de tasa pasiva del BCRA."
    )
