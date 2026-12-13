"""Endpoints v1 del contrato (contracts/openapi.yaml)."""

from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Path, Query, Request

from api.solicitudes import (
    ActualizacionEntrada,
    ComparativoEntrada,
    FechasDeCeseEntrada,
    HaberInicialEntrada,
    InteresesEntrada,
    LiquidacionEntrada,
    MoratoriaEntrada,
    MovilidadEntrada,
    PensionEntrada,
    RetiroInvalidezEntrada,
)
from motor import VERSION_MOTOR, DatosFaltantes, ErrorDeSolicitud, calcular_haber_inicial
from motor.actualizacion import CESES_DESDE
from motor.comparativo import Calculadora, comparar_escenarios
from motor.fechas_de_cese import Calculadora as CalculadoraFechas
from motor.fechas_de_cese import IndiceDelCese, comparar_fechas_de_cese
from motor.herramientas import actualizar_importes, calcular_intereses
from motor.liquidacion import liquidar_sentencia
from motor.moratoria import planificar_moratoria
from motor.movilidad import calcular_movilidad
from motor.pension import calcular_pension
from motor.regimenes_diferenciales import CATALOGO
from motor.retiro_invalidez import calcular_retiro_invalidez
from motor.tipos import texto_decimal
from tablas import MontosMensuales, SinDatos, TablaMontos
from tablas.garantias import TablaBonos, TablaSmvm
from tablas.montos_historicos import montos_del_mes
from tablas.periodos import sumar_meses

PATRON_PERIODO = r"^\d{4}-(0[1-9]|1[0-2])$"
SerieIndice = Literal[
    "ipc", "ripte", "salarios_indec", "isbic", "tasa_pasiva_bcra", "remuneraciones"
]

rutas = APIRouter(prefix="/v1")


def _tabla(request: Request) -> TablaMontos:
    return request.app.state.montos


def _version_datos(request: Request) -> str:
    """La versión de los datos que informa cada cálculo: la de la configuración, la misma de
    /v1/salud y de los casos guardados. Es el último mes de montos cargado, salvo que
    IUSIA_VERSION_DATOS la fije (los tests la fijan para que los ejemplos dorados no cambien
    cada vez que se suma un mes)."""
    return request.app.state.servicios.config.version_datos


def montos_a_contrato(
    fila: MontosMensuales, bonos: TablaBonos | None = None, smvm: TablaSmvm | None = None
) -> dict:
    """Esquema Montos del contrato."""
    if fila.movilidad is None or fila.ipc_referencia is None:
        raise DatosFaltantes(f"Falta la movilidad oficial de {fila.periodo}.")
    extra = {}
    bono = bonos.de(fila.periodo) if bonos is not None else None
    if bono is not None:
        extra["bono_previsional"] = {
            "monto": str(bono.maximo),
            "norma": bono.norma_maximo,
            "fuente_url": bono.fuente_url,
        }
    vigente = smvm.vigente(fila.periodo) if smvm is not None else None
    if vigente is not None:
        extra["smvm"] = {
            "monto": str(vigente.monto),
            "norma": vigente.norma,
            "fuente_url": vigente.fuente_url,
        }
    return {
        "periodo": fila.periodo,
        "movilidad": texto_decimal(fila.movilidad),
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
        **extra,
    }


@rutas.get("/montos/{periodo}", tags=["datos"], operation_id="obtenerMontos")
def obtener_montos(request: Request, periodo: Annotated[str, Path(pattern=PATRON_PERIODO)]):
    estado = request.app.state
    return montos_a_contrato(_tabla(request).de(periodo), estado.bonos, estado.smvm)


@rutas.get("/indices/{serie}", tags=["datos"], operation_id="obtenerIndice")
def obtener_indice(
    request: Request,
    serie: SerieIndice,
    desde: Annotated[str | None, Query(pattern=PATRON_PERIODO)] = None,
    hasta: Annotated[str | None, Query(pattern=PATRON_PERIODO)] = None,
):
    cargada = request.app.state.series.get(serie)
    if cargada is None:
        raise DatosFaltantes(f"La serie {serie} todavía no está cargada en el backend.")
    if desde and hasta and hasta < desde:
        raise ErrorDeSolicitud(f"hasta ({hasta}) es anterior a desde ({desde}).")
    periodos = [
        p for p in cargada.valores if (not desde or p >= desde) and (not hasta or p <= hasta)
    ]
    if not periodos:
        raise DatosFaltantes(
            f"La serie {serie} no tiene datos en el rango pedido "
            f"(cubre {cargada.primer_periodo} a {cargada.ultimo_periodo})."
        )
    puntos = []
    for periodo in periodos:
        punto = {"periodo": periodo, "valor": format(cargada.valores[periodo], "f")}
        anterior = sumar_meses(periodo, -1)
        if anterior in cargada.valores:
            variacion = cargada.variacion(anterior, periodo) * 100
            punto["variacion_mensual"] = texto_decimal(variacion)
        puntos.append(punto)
    definicion = cargada.definicion
    return {
        "serie": serie,
        "descripcion": definicion.descripcion,
        "unidad": definicion.unidad,
        "fuente": definicion.fuente,
        "fuente_url": definicion.fuente_url,
        "puntos": puntos,
    }


@rutas.get("/regimenes-diferenciales", tags=["datos"], operation_id="listarRegimenesDiferenciales")
def listar_regimenes_diferenciales():
    return {"actividades": [actividad.a_contrato() for actividad in CATALOGO.values()]}


@rutas.get("/datos/manifiesto", tags=["datos"], operation_id="obtenerManifiesto")
def obtener_manifiesto(request: Request):
    """Las tablas cargadas con su huella (B-11). La de los datos es la de `/v1/salud`."""
    manifiesto = request.app.state.manifiesto
    return {
        "version_motor": VERSION_MOTOR,
        "commit": request.app.state.servicios.config.commit,
        "huella_datos": f"sha256:{manifiesto.huella}",
        "tablas": manifiesto.a_dict()["tablas"],
    }


@rutas.post("/haber-inicial", tags=["calculos"], operation_id="calcularHaberInicial")
def calcular_haber(request: Request, solicitud: HaberInicialEntrada):
    solicitud.verificar_regimen()
    solicitud.verificar_diferencial()
    tabla = _tabla(request)
    resultado = calcular_haber_inicial(
        solicitud.al_motor(),
        montos_del_mes(
            solicitud.periodo_alta,
            tabla,
            request.app.state.montos_historicos,
            request.app.state.montos_anteriores,
        ),
        fuente=request.app.state.fuente_actualizacion,
        version_datos=_version_datos(request),
        smvm=request.app.state.smvm.vigente(solicitud.periodo_alta),
        bono=request.app.state.bonos.de(solicitud.periodo_alta),
    )
    return resultado.a_contrato()


@rutas.post("/haber-inicial/fechas-de-cese", tags=["calculos"], operation_id="compararFechasDeCese")
def comparar_fechas(request: Request, solicitud: FechasDeCeseEntrada):
    """Fecha óptima de cese (T-97): el mismo caso con el cese el último día de cada mes."""
    estado = request.app.state
    tabla = _tabla(request)
    fuente = estado.fuente_actualizacion

    def haber(s):
        return calcular_haber_inicial(
            s,
            montos_del_mes(
                s.periodo_alta, tabla, estado.montos_historicos, estado.montos_anteriores
            ),
            fuente=fuente,
            version_datos=_version_datos(request),
            smvm=estado.smvm.vigente(s.periodo_alta),
            bono=estado.bonos.de(s.periodo_alta),
        )

    def movilidad(inicial, desde, hasta):
        return calcular_movilidad(
            inicial,
            desde,
            hasta,
            tabla,
            estado.movilidad_historica,
            (),
            estado.series,
            estado.badaro,
            version_datos=_version_datos(request),
        )

    def indice(fecha):
        periodo, valor, variacion = fuente.indice_del_cese(fecha)
        cita, enlace = fuente.cita_indice(fecha)
        return IndiceDelCese(periodo, valor, variacion, fuente.norma_indice(fecha), cita, enlace)

    calculadora = CalculadoraFechas(
        haber_inicial=haber,
        movilidad_legal=movilidad,
        indice=indice,
        primer_cese=CESES_DESDE,
        ultimo_cese=fuente.ultimo_cese(),
        ultimo_alta=tabla.ultimo_periodo,
        version_datos=_version_datos(request),
    )
    return comparar_fechas_de_cese(solicitud.al_motor(), calculadora).a_contrato()


@rutas.post("/retiro-invalidez", tags=["calculos"], operation_id="calcularRetiroInvalidez")
def calcular_retiro(request: Request, solicitud: RetiroInvalidezEntrada):
    tabla = _tabla(request)
    resultado = calcular_retiro_invalidez(
        solicitud.al_motor(),
        montos_del_mes(
            solicitud.periodo_alta,
            tabla,
            request.app.state.montos_historicos,
            request.app.state.montos_anteriores,
        ),
        fuente=request.app.state.fuente_actualizacion,
        version_datos=_version_datos(request),
        smvm=request.app.state.smvm.vigente(solicitud.periodo_alta),
        bono=request.app.state.bonos.de(solicitud.periodo_alta),
    )
    return resultado.a_contrato()


@rutas.post("/moratoria", tags=["calculos"], operation_id="planificarMoratoria")
def planificar(request: Request, solicitud: MoratoriaEntrada):
    tabla = _tabla(request)

    def base_minima(periodo: str) -> Decimal:
        montos = montos_del_mes(
            periodo, tabla, request.app.state.montos_historicos, request.app.state.montos_anteriores
        )
        if montos.base_imponible_minima is None:
            raise DatosFaltantes(f"No está cargada la base imponible mínima de {periodo}.")
        return montos.base_imponible_minima

    return planificar_moratoria(solicitud.al_motor(), base_minima).a_contrato()


@rutas.post("/pension", tags=["calculos"], operation_id="calcularPension")
def calcular_pension_por_fallecimiento(request: Request, solicitud: PensionEntrada):
    tabla = _tabla(request)
    resultado = calcular_pension(
        solicitud.al_motor(),
        montos_del_mes(
            solicitud.periodo_alta,
            tabla,
            request.app.state.montos_historicos,
            request.app.state.montos_anteriores,
        ),
        fuente=request.app.state.fuente_actualizacion,
        version_datos=_version_datos(request),
        smvm=request.app.state.smvm.vigente(solicitud.periodo_alta),
        bono=request.app.state.bonos.de(solicitud.periodo_alta),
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
        tuple(t.al_motor() for t in solicitud.tramos_sentencia),
        request.app.state.series,
        request.app.state.badaro,
        bonos=request.app.state.bonos,
        smvm=request.app.state.smvm,
        treinta_anios_efectivos=solicitud.treinta_anios_efectivos,
        zona_austral=solicitud.zona_austral,
        version_datos=_version_datos(request),
    )
    return resultado.a_contrato()


@rutas.post("/liquidacion", tags=["calculos"], operation_id="liquidarSentencia")
def liquidar(request: Request, solicitud: LiquidacionEntrada):
    tabla = _tabla(request)

    def haber_minimo(periodo: str) -> Decimal:
        try:
            return montos_del_mes(
                periodo,
                tabla,
                request.app.state.montos_historicos,
                request.app.state.montos_anteriores,
            ).haber_minimo
        except SinDatos as falta:
            raise DatosFaltantes(f"Falta el haber mínimo de {periodo}: {falta}") from None

    resultado = liquidar_sentencia(
        solicitud.al_motor(),
        tabla,
        request.app.state.tasa_pasiva,
        request.app.state.movilidad_historica,
        request.app.state.series,
        request.app.state.badaro,
        haber_minimo=haber_minimo,
        version_datos=_version_datos(request),
    )
    return resultado.a_contrato()


@rutas.post("/comparativo", tags=["calculos"], operation_id="compararEscenarios")
def comparar(request: Request, solicitud: ComparativoEntrada):
    estado = request.app.state
    tabla = _tabla(request)

    def haber(s):
        return calcular_haber_inicial(
            s,
            montos_del_mes(
                s.periodo_alta, tabla, estado.montos_historicos, estado.montos_anteriores
            ),
            fuente=estado.fuente_actualizacion,
            version_datos=_version_datos(request),
            smvm=estado.smvm.vigente(s.periodo_alta),
            bono=estado.bonos.de(s.periodo_alta),
        )

    def movilidad(inicial, desde, hasta):
        return calcular_movilidad(
            inicial,
            desde,
            hasta,
            tabla,
            estado.movilidad_historica,
            (),
            estado.series,
            estado.badaro,
            version_datos=_version_datos(request),
        )

    def liquidar(s):
        return liquidar_sentencia(
            s,
            tabla,
            estado.tasa_pasiva,
            estado.movilidad_historica,
            estado.series,
            estado.badaro,
            version_datos=_version_datos(request),
        )

    calculadora = Calculadora(
        haber_inicial=haber,
        movilidad_legal=movilidad,
        liquidar=liquidar,
        ultimo_periodo=tabla.ultimo_periodo,
        ultima_fecha_tasa=estado.tasa_pasiva.ultima_fecha,
        version_datos=_version_datos(request),
    )
    return comparar_escenarios(solicitud.al_motor(), calculadora).a_contrato()


@rutas.post("/intereses", tags=["calculos"], operation_id="calcularIntereses")
def intereses(request: Request, solicitud: InteresesEntrada):
    """Calculadora de intereses (B-25): tasa pasiva del BCRA de cada importe a la liquidación."""
    resultado = calcular_intereses(
        solicitud.al_motor(), request.app.state.tasa_pasiva, _version_datos(request)
    )
    return resultado.a_contrato()


@rutas.post("/actualizacion", tags=["calculos"], operation_id="actualizarImportes")
def actualizacion(request: Request, solicitud: ActualizacionEntrada):
    """Actualizador de importes (B-25): IPC, RIPTE, ISBIC o remuneraciones hasta el destino."""
    serie = request.app.state.series[solicitud.serie]
    resultado = actualizar_importes(solicitud.al_motor(), serie, _version_datos(request))
    return resultado.a_contrato()
