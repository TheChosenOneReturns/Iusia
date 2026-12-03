"""Aplicación FastAPI de Iusia. Levantar con: uvicorn api.main:app --port 8000"""

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from api.casos import casos
from api.config import Configuracion
from api.correo import Correo, correo_desde_entorno
from api.cuenta import cuenta
from api.cuentas import cuentas
from api.errores import registrar_manejadores
from api.esquemas import Salud
from api.estudio import estudio
from api.pendientes import pendientes
from api.rutas import rutas
from api.sesion import Servicios
from motor.actualizacion import FuenteOficial
from persistencia import Almacen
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

MAX_CUERPO = 4 * 1024 * 1024
"""Tope del cuerpo de una solicitud: un resultado guardado puede llegar a 2 MiB."""


def crear_app(
    config: Configuracion | None = None,
    montos: TablaMontos | None = None,
    correo: Correo | None = None,
) -> FastAPI:
    config = config or Configuracion()
    if config.entorno == "produccion" and not config.clave_datos:
        raise RuntimeError("En producción hace falta IUSIA_CLAVE_DATOS para cifrar los casos.")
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
    app.state.servicios = Servicios(
        config=config,
        almacen=Almacen(config.ruta_base_datos),
        correo=correo or correo_desde_entorno(config.entorno),
    )
    app.include_router(rutas)
    app.include_router(cuentas)
    app.include_router(estudio)
    app.include_router(casos)
    app.include_router(cuenta)
    app.include_router(pendientes)

    @app.middleware("http")
    async def limitar_cuerpo(request: Request, siguiente):
        largo = request.headers.get("content-length")
        if largo and largo.isdigit() and int(largo) > MAX_CUERPO:
            return JSONResponse(
                {"codigo": "SOLICITUD_INVALIDA", "mensaje": "La solicitud supera los 4 MiB."},
                status_code=422,
            )
        return await siguiente(request)

    # La cookie de sesión exige credenciales en CORS; con credenciales, los orígenes son explícitos.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(config.origenes_cors),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "Accept", "If-Match", "X-CSRF-Token"],
        expose_headers=["ETag", "Location", "Retry-After"],
    )
    registrar_manejadores(app)

    @app.get("/v1/salud", response_model=Salud, tags=["sistema"], operation_id="obtenerSalud")
    def obtener_salud() -> Salud:
        return Salud(
            estado="ok", version_api=config.version_api, version_datos=config.version_datos
        )

    return app


app = crear_app()
