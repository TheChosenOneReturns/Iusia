"""Aplicación FastAPI de Iusia. Levantar con: uvicorn api.main:app --port 8000"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.config import Configuracion
from api.errores import registrar_manejadores
from api.esquemas import Salud
from api.pendientes import pendientes
from api.rutas import rutas
from motor.actualizacion import FuenteOficial
from tablas import TablaMontos, cargar_montos
from tablas.badaro import cargar_badaro
from tablas.garantias import cargar_bonos, cargar_smvm
from tablas.indices import cargar_series
from tablas.montos_historicos import (
    cargar_bases_anteriores,
    cargar_montos_anteriores,
    cargar_montos_historicos,
)
from tablas.movilidad import cargar_movilidad_historica
from tablas.remuneraciones import (
    cargar_indice_remuneraciones,
    cargar_isbic,
)
from tablas.tasa_pasiva import cargar_tasa_pasiva


def crear_app(config: Configuracion | None = None, montos: TablaMontos | None = None) -> FastAPI:
    config = config or Configuracion()
    app = FastAPI(
        title="Iusia API",
        version=config.version_api,
        summary="Cálculo previsional argentino. El contrato vigente es contracts/openapi.yaml.",
    )
    app.state.montos = montos or cargar_montos()
    app.state.movilidad_historica = cargar_movilidad_historica()
    app.state.badaro = cargar_badaro()
    app.state.bonos = cargar_bonos()
    app.state.smvm = cargar_smvm()
    app.state.montos_historicos = cargar_montos_historicos()
    bases_anteriores = cargar_bases_anteriores()
    app.state.montos_anteriores = cargar_montos_anteriores(bases_anteriores)
    app.state.fuente_actualizacion = FuenteOficial(
        cargar_indice_remuneraciones(),
        app.state.montos_historicos,
        app.state.montos,
        cargar_isbic(),
        bases_anteriores,
    )
    app.state.tasa_pasiva = cargar_tasa_pasiva()
    app.state.series = cargar_series() | {
        "tasa_pasiva_bcra": app.state.tasa_pasiva.serie_mensual(),
    }
    app.include_router(rutas)
    app.include_router(pendientes)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(config.origenes_cors),
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type", "Accept"],
    )
    registrar_manejadores(app)

    @app.get("/v1/salud", response_model=Salud, tags=["sistema"], operation_id="obtenerSalud")
    def obtener_salud() -> Salud:
        return Salud(
            estado="ok", version_api=config.version_api, version_datos=config.version_datos
        )

    return app


app = crear_app()
