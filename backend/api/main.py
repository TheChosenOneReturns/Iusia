"""Aplicación FastAPI de Iusia. Levantar con: uvicorn api.main:app --port 8000"""

import json
import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from api.accesos import accesos
from api.casos import casos
from api.clientes import clientes
from api.config import Configuracion
from api.constancias import constancias
from api.correo import Correo, correo_desde_entorno
from api.criterios import rutas_criterios
from api.cuenta import cuenta
from api.cuentas import cuentas
from api.entregas import entregas
from api.errores import registrar_manejadores
from api.esquemas import Salud
from api.estudio import estudio
from api.exportacion import exportacion
from api.google import google
from api.observabilidad import Observabilidad
from api.pendientes import pendientes
from api.registro import configurar_registro
from api.rutas import calculos, rutas
from api.sesion import Servicios
from api.tareas import tareas
from motor import VERSION_MOTOR
from motor.actualizacion import FuenteOficial
from persistencia import Almacen
from tablas import TablaMontos, cargar_montos
from tablas.badaro import cargar_badaro
from tablas.criterios import cargar_criterios
from tablas.frescura import estado_general, evaluar_frescura
from tablas.garantias import cargar_bonos, cargar_smvm
from tablas.indices import cargar_series
from tablas.manifiesto import generar_manifiesto
from tablas.monedas import cargar_monedas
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
from tablas.tasas_arca import cargar_tasas_arca

RUTAS_DE_CALCULO = frozenset(
    f"/v1/{ruta}"
    for ruta in (
        "haber-inicial",
        "conciliacion",
        "encuadre",
        "retiro-invalidez",
        "pension",
        "movilidad",
        "liquidacion",
        "moratoria",
        "intereses",
        "actualizacion",
        "conversion-moneda",
        "recibo",
    )
)
"""Los cálculos que informan con qué motor y qué datos calcularon (B-11)."""

MAX_CUERPO = 4 * 1024 * 1024
"""Tope del cuerpo de una solicitud: un resultado guardado puede llegar a 2 MiB."""

registro_datos = logging.getLogger("iusia.datos")


def crear_app(
    config: Configuracion | None = None,
    montos: TablaMontos | None = None,
    correo: Correo | None = None,
) -> FastAPI:
    config = config or Configuracion()
    if config.entorno == "produccion" and not config.clave_datos:
        raise RuntimeError("En producción hace falta IUSIA_CLAVE_DATOS para cifrar los casos.")
    if config.entorno == "produccion" and not config.url_frontend.startswith("https://"):
        raise RuntimeError(
            "En producción IUSIA_URL_FRONTEND tiene que empezar con https://: los enlaces de "
            "verificación, recuperación e invitación apuntan ahí."
        )
    if config.entorno == "produccion" and not config.clave_firma:
        raise RuntimeError(
            "En producción hace falta IUSIA_CLAVE_FIRMA para firmar las constancias de cálculo."
        )
    if config.entorno == "produccion" and config.calculos_sin_cuenta:
        raise RuntimeError(
            "En producción los cálculos son para quien tiene cuenta: "
            "sacá IUSIA_CALCULOS_SIN_CUENTA."
        )
    config.validar_google()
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
    isbic = cargar_isbic()
    indice_remuneraciones = cargar_indice_remuneraciones()
    app.state.fuente_actualizacion = FuenteOficial(
        indice_remuneraciones,
        app.state.montos_historicos,
        app.state.montos,
        isbic,
        bases_anteriores,
    )
    app.state.tasa_pasiva = cargar_tasa_pasiva()
    app.state.tasas_arca = cargar_tasas_arca()
    app.state.monedas = cargar_monedas()
    app.state.series = cargar_series() | {
        "tasa_pasiva_bcra": app.state.tasa_pasiva.serie_mensual(),
        "isbic": isbic.serie(),
        "remuneraciones": indice_remuneraciones.serie(),
    }
    app.state.criterios = cargar_criterios()
    app.state.manifiesto = generar_manifiesto()
    registro_datos.info(
        json.dumps(
            {
                "evento": "datos_cargados",
                "huella": app.state.manifiesto.huella,
                "hasta": {t.archivo: t.hasta for t in app.state.manifiesto.tablas},
            },
            ensure_ascii=False,
        )
    )
    app.state.servicios = Servicios(
        config=config,
        almacen=Almacen(config.ruta_base_datos),
        correo=correo or correo_desde_entorno(config.entorno),
    )
    if config.entorno == "produccion":
        app.state.servicios.almacen.preparar()
    app.include_router(rutas)
    app.include_router(calculos)
    app.include_router(pendientes)
    app.include_router(rutas_criterios)
    app.include_router(cuentas)
    app.include_router(google)
    app.include_router(estudio)
    app.include_router(exportacion)
    app.include_router(clientes)
    app.include_router(casos)
    app.include_router(accesos)
    app.include_router(tareas)
    app.include_router(entregas)
    app.include_router(cuenta)
    app.include_router(constancias)

    @app.middleware("http")
    async def limitar_cuerpo(request: Request, siguiente):
        largo = request.headers.get("content-length")
        if largo and largo.isdigit() and int(largo) > MAX_CUERPO:
            return JSONResponse(
                {"codigo": "SOLICITUD_INVALIDA", "mensaje": "La solicitud supera los 4 MiB."},
                status_code=422,
            )
        return await siguiente(request)

    huella_datos = f"sha256:{app.state.manifiesto.huella}"

    @app.middleware("http")
    async def informar_versiones(request: Request, siguiente):
        respuesta = await siguiente(request)
        if request.method == "POST" and request.url.path in RUTAS_DE_CALCULO:
            respuesta.headers["X-Iusia-Motor"] = VERSION_MOTOR
            respuesta.headers["X-Iusia-Datos"] = huella_datos
        return respuesta

    # La cookie de sesión exige credenciales en CORS; con credenciales, los orígenes son explícitos.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(config.origenes_cors),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "Accept", "If-Match", "X-CSRF-Token", "X-Request-ID"],
        expose_headers=[
            "ETag",
            "Location",
            "Retry-After",
            "X-Request-ID",
            "X-Iusia-Motor",
            "X-Iusia-Datos",
            # El documento de una constancia (B-15): el nombre del archivo y su huella.
            "Content-Disposition",
            "X-Iusia-Huella",
        ],
    )
    # Afuera de todo: registra también las respuestas de CORS y del tope de cuerpo.
    app.add_middleware(Observabilidad)
    registrar_manejadores(app)

    @app.get("/v1/salud", response_model=Salud, tags=["sistema"], operation_id="obtenerSalud")
    def obtener_salud() -> Salud:
        """`degradado` si alguna tabla venció (tablas/frescura.py): calcula con datos viejos."""
        frescuras = evaluar_frescura(app.state.manifiesto, app.state.servicios.hoy())
        estado = "degradado" if estado_general(frescuras) == "vencido" else "ok"
        return Salud(
            estado=estado,
            version_api=config.version_api,
            version_datos=config.version_datos,
            version_motor=VERSION_MOTOR,
            huella_datos=f"sha256:{app.state.manifiesto.huella}",
        )

    return app


configurar_registro()
app = crear_app()
