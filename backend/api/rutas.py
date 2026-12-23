"""Endpoints v1 del contrato (contracts/openapi.yaml)."""

from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Query, Request

from api.criterios import con_criterios
from api.montos import montos_a_contrato
from api.sesion import exigir_cuenta
from api.solicitudes import (
    ActualizacionEntrada,
    ComparativoEntrada,
    ConciliacionEntrada,
    ConversionMonedaEntrada,
    DerechoEntrada,
    EncuadreEntrada,
    FechasDeCeseEntrada,
    HaberesCobradosEntrada,
    HaberInicialEntrada,
    InteresesEntrada,
    LiquidacionEntrada,
    MoratoriaEntrada,
    MovilidadEntrada,
    PensionEntrada,
    ReciboEntrada,
    RetiroInvalidezEntrada,
)
from motor import VERSION_MOTOR, DatosFaltantes, ErrorDeSolicitud, calcular_haber_inicial
from motor.actualizacion import CESES_DESDE
from motor.comparativo import Calculadora, comparar_escenarios
from motor.conciliacion import conciliar
from motor.conversion_moneda import convertir_a_pesos
from motor.criterios import registrar
from motor.derecho import evaluar_derecho
from motor.encuadre import encuadrar
from motor.fechas_de_cese import Calculadora as CalculadoraFechas
from motor.fechas_de_cese import IndiceDelCese, comparar_fechas_de_cese
from motor.garantias import garantias_del_alta
from motor.haber_inicial import modelo_del_haber
from motor.haberes_cobrados import TablasDeCobros, reconstruir_haberes
from motor.herramientas import actualizar_importes, calcular_intereses
from motor.liquidacion import liquidar_sentencia
from motor.moratoria import planificar_moratoria
from motor.movilidad import calcular_movilidad
from motor.pension import calcular_pension
from motor.recibo import leer_recibo
from motor.regimenes_diferenciales import CATALOGO
from motor.retiro_invalidez import calcular_retiro_invalidez
from motor.tipos import dentro_de, texto_decimal
from tablas import SinDatos, TablaMontos
from tablas.montos_historicos import montos_del_mes
from tablas.periodos import sumar_meses

PATRON_PERIODO = r"^\d{4}-(0[1-9]|1[0-2])$"
SerieIndice = Literal[
    "ipc", "ripte", "salarios_indec", "isbic", "tasa_pasiva_bcra", "remuneraciones"
]

NOMBRE_SERIE = {
    "ipc": "del IPC",
    "ripte": "del RIPTE",
    "salarios_indec": "de salarios del INDEC",
    "isbic": "del ISBIC",
    "tasa_pasiva_bcra": "de la tasa pasiva del BCRA",
    "remuneraciones": "del índice de remuneraciones",
}
"""Cómo se nombra cada serie en un mensaje."""

rutas = APIRouter(prefix="/v1")

calculos = APIRouter(prefix="/v1", tags=["calculos"], dependencies=[Depends(exigir_cuenta)])
"""Un cálculo nuevo va acá: así pide la cuenta sin que haya que acordarse."""


def _tabla(request: Request) -> TablaMontos:
    return request.app.state.montos


def _version_datos(request: Request) -> str:
    """La versión de los datos que informa cada cálculo: la de la configuración, la misma de
    /v1/salud y de los casos guardados. Es el último mes de montos cargado, salvo que
    IUSIA_VERSION_DATOS la fije (los tests la fijan para que los ejemplos dorados no cambien
    cada vez que se suma un mes)."""
    return request.app.state.servicios.config.version_datos


@rutas.get("/montos/{periodo}", tags=["datos"], operation_id="obtenerMontos")
def obtener_montos(request: Request, periodo: Annotated[str, Path(pattern=PATRON_PERIODO)]):
    """Los montos que rigen en el mes, desde abril 1995 hasta el último mes cargado."""
    estado = request.app.state
    try:
        fila = montos_del_mes(
            periodo, _tabla(request), estado.montos_historicos, estado.montos_anteriores
        )
    except SinDatos:
        raise DatosFaltantes(
            f"Los montos oficiales están cargados de {estado.montos_anteriores.primer_periodo} "
            f"a {_tabla(request).ultimo_periodo}; falta {periodo}."
        ) from None
    return montos_a_contrato(fila, estado.bonos, estado.smvm)


@rutas.get("/indices/{serie}", tags=["datos"], operation_id="obtenerIndice")
def obtener_indice(
    request: Request,
    serie: SerieIndice,
    desde: Annotated[str | None, Query(pattern=PATRON_PERIODO)] = None,
    hasta: Annotated[str | None, Query(pattern=PATRON_PERIODO)] = None,
):
    cargada = request.app.state.series.get(serie)
    if cargada is None:
        raise DatosFaltantes(f"La serie {NOMBRE_SERIE[serie]} todavía no está cargada.")
    if desde and hasta and hasta < desde:
        raise ErrorDeSolicitud(
            f"El último mes ({hasta}) es anterior al primero ({desde}).", "hasta"
        )
    periodos = [
        p for p in cargada.valores if (not desde or p >= desde) and (not hasta or p <= hasta)
    ]
    if not periodos:
        raise DatosFaltantes(
            f"La serie {NOMBRE_SERIE[serie]} no tiene datos en el rango pedido "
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


@calculos.post("/haber-inicial", operation_id="calcularHaberInicial")
def calcular_haber(request: Request, solicitud: HaberInicialEntrada):
    solicitud.verificar_regimen()
    solicitud.verificar_diferencial()
    tabla = _tabla(request)
    with registrar() as usados:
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
    return con_criterios(request, resultado.a_contrato(), usados)


@calculos.post("/haber-inicial/fechas-de-cese", operation_id="compararFechasDeCese")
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
            con_alternativas=False,
            con_equivalencia=False,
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
    with registrar() as usados:
        resultado = comparar_fechas_de_cese(solicitud.al_motor(), calculadora)
    return con_criterios(request, resultado.a_contrato(), usados)


@calculos.post("/conciliacion", operation_id="conciliarConAnses")
def conciliar_con_anses(request: Request, solicitud: ConciliacionEntrada):
    """El detalle del beneficio de ANSES contra el haber del caso, por concepto y mes (E2-04)."""
    estado = request.app.state
    pedido = solicitud.al_motor()
    s = pedido.haber_inicial
    montos = montos_del_mes(
        s.periodo_alta, _tabla(request), estado.montos_historicos, estado.montos_anteriores
    )
    with registrar() as usados:
        with dentro_de("haber_inicial"):
            calculado = calcular_haber_inicial(
                s,
                montos,
                fuente=estado.fuente_actualizacion,
                version_datos=_version_datos(request),
                con_alternativas=False,
                con_equivalencia=False,
            )
            modelo = modelo_del_haber(s, montos, estado.fuente_actualizacion)
        resultado = conciliar(pedido, calculado, modelo, estado.fuente_actualizacion)
    return con_criterios(request, resultado.a_contrato(), usados)


@calculos.post("/derecho", operation_id="evaluarDerecho")
def evaluar_el_derecho(request: Request, solicitud: DerechoEntrada):
    """Evalúa edad, servicios acreditados y vías posibles antes de calcular el primer haber."""
    solicitud.verificar_diferencial()
    with registrar() as usados:
        resultado = evaluar_derecho(solicitud.al_motor())
    return con_criterios(request, resultado.a_contrato(), usados)


@calculos.post("/encuadre", operation_id="encuadrarCaso")
def encuadrar_caso(request: Request, solicitud: EncuadreEntrada):
    """Todas las vías posibles para los servicios cargados, con sus requisitos y su haber."""
    estado = request.app.state
    montos = montos_del_mes(
        solicitud.periodo_alta, _tabla(request), estado.montos_historicos, estado.montos_anteriores
    )

    def calcular(s):
        return calcular_haber_inicial(
            s,
            montos,
            fuente=estado.fuente_actualizacion,
            version_datos=_version_datos(request),
            smvm=estado.smvm.vigente(s.periodo_alta),
            bono=estado.bonos.de(s.periodo_alta),
            con_alternativas=False,
            con_equivalencia=False,
        )

    caso, datos = solicitud.al_motor()
    with registrar() as usados:
        resultado = encuadrar(caso, datos, montos, calcular)
    respuesta = resultado.a_contrato()
    for via, contrato in zip(resultado.vias, respuesta["vias"], strict=True):
        if (propia := solicitud.solicitud_de(via)) is not None:
            contrato["solicitud"] = propia
    return con_criterios(request, respuesta, usados)


@calculos.post("/retiro-invalidez", operation_id="calcularRetiroInvalidez")
def calcular_retiro(request: Request, solicitud: RetiroInvalidezEntrada):
    tabla = _tabla(request)
    with registrar() as usados:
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
    return con_criterios(request, resultado.a_contrato(), usados)


@calculos.post("/moratoria", operation_id="planificarMoratoria")
def planificar(request: Request, solicitud: MoratoriaEntrada):
    montos_de = _montos_de(request)

    def base_minima(periodo: str) -> Decimal:
        montos = montos_de(periodo)
        if montos.base_imponible_minima is None:
            raise DatosFaltantes(f"No está cargada la base imponible mínima de {periodo}.")
        return montos.base_imponible_minima

    with registrar() as usados:
        resultado = planificar_moratoria(solicitud.al_motor(), base_minima, montos_de)
    return con_criterios(request, resultado.a_contrato(), usados)


@calculos.post("/pension", operation_id="calcularPension")
def calcular_pension_por_fallecimiento(request: Request, solicitud: PensionEntrada):
    tabla = _tabla(request)
    with registrar() as usados:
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
    return con_criterios(request, resultado.a_contrato(), usados)


def _montos_de(request: Request):
    """Los montos oficiales de cada mes desde abril 1995."""
    estado, tabla = request.app.state, _tabla(request)

    def montos_de(periodo: str):
        return montos_del_mes(periodo, tabla, estado.montos_historicos, estado.montos_anteriores)

    return montos_de


def _haber_minimo(request: Request):
    """El haber mínimo de cada mes desde abril 1995, de las tablas de montos."""
    montos_de = _montos_de(request)

    def haber_minimo(periodo: str) -> Decimal:
        try:
            return montos_de(periodo).haber_minimo
        except SinDatos as falta:
            raise DatosFaltantes(f"Falta el haber mínimo de {periodo}: {falta}") from None

    return haber_minimo


@calculos.post("/movilidad", operation_id="calcularMovilidad")
def calcular_movilidad_legal(request: Request, solicitud: MovilidadEntrada):
    with registrar() as usados:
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
            minimo_garantizado=solicitud.minimo_garantizado,
            haber_minimo=_haber_minimo(request),
            regimen_especial=(
                solicitud.regimen_especial.al_motor() if solicitud.regimen_especial else None
            ),
        )
    # MovilidadResultado no tiene advertencias: el estado de cada criterio va en `criterios`.
    return con_criterios(request, resultado.a_contrato(), usados, con_advertencias=False)


@calculos.post("/liquidacion", operation_id="liquidarSentencia")
def liquidar(request: Request, solicitud: LiquidacionEntrada):
    tabla = _tabla(request)
    haber_minimo = _haber_minimo(request)

    with registrar() as usados:
        resultado = liquidar_sentencia(
            solicitud.al_motor(),
            tabla,
            request.app.state.tasa_pasiva,
            request.app.state.movilidad_historica,
            request.app.state.series,
            request.app.state.badaro,
            haber_minimo=haber_minimo,
            version_datos=_version_datos(request),
            tasas_arca=request.app.state.tasas_arca,
            montos_de=_montos_de(request),
        )
    return con_criterios(request, resultado.a_contrato(), usados)


@calculos.post("/comparativo", operation_id="compararEscenarios")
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
            con_alternativas=False,
            con_equivalencia=False,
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

    def garantias(haber, periodo, con_suplemento):
        return garantias_del_alta(
            haber,
            periodo,
            montos_del_mes(
                periodo, tabla, estado.montos_historicos, estado.montos_anteriores
            ).haber_minimo,
            estado.smvm.vigente(periodo),
            estado.bonos.de(periodo),
            aplica=con_suplemento,
        )

    calculadora = Calculadora(
        haber_inicial=haber,
        movilidad_legal=movilidad,
        liquidar=liquidar,
        garantias=garantias,
        ultimo_bono=estado.bonos.ultimo_periodo,
        ultimo_periodo=tabla.ultimo_periodo,
        ultima_fecha_tasa=estado.tasa_pasiva.ultima_fecha,
        version_datos=_version_datos(request),
    )
    with registrar() as usados:
        resultado = comparar_escenarios(solicitud.al_motor(), calculadora)
    return con_criterios(request, resultado.a_contrato(), usados)


@calculos.post("/intereses", operation_id="calcularIntereses")
def intereses(request: Request, solicitud: InteresesEntrada):
    """Calculadora de intereses (B-25): la tasa elegida, de cada importe a la liquidación."""
    with registrar() as usados:
        resultado = calcular_intereses(
            solicitud.al_motor(),
            request.app.state.tasa_pasiva,
            _version_datos(request),
            request.app.state.tasas_arca,
        )
    return con_criterios(request, resultado.a_contrato(), usados)


@calculos.post("/actualizacion", operation_id="actualizarImportes")
def actualizacion(request: Request, solicitud: ActualizacionEntrada):
    """Actualizador de importes (B-25): IPC, RIPTE, ISBIC o remuneraciones hasta el destino."""
    serie = request.app.state.series[solicitud.serie]
    with registrar() as usados:
        resultado = actualizar_importes(solicitud.al_motor(), serie, _version_datos(request))
    return con_criterios(request, resultado.a_contrato(), usados)


@calculos.post("/conversion-moneda", operation_id="convertirMoneda")
def conversion_moneda(request: Request, solicitud: ConversionMonedaEntrada):
    """Conversor de monedas (B-25): importes de monedas anteriores, en pesos."""
    with registrar() as usados:
        resultado = convertir_a_pesos(
            solicitud.al_motor(), request.app.state.monedas, _version_datos(request)
        )
    return con_criterios(request, resultado.a_contrato(), usados)


@calculos.post("/haberes-cobrados", operation_id="reconstruirHaberesCobrados")
def haberes_cobrados(request: Request, solicitud: HaberesCobradosEntrada):
    """Lo que cobró la persona mes por mes, desde los recibos que se tienen (B-19)."""
    estado = request.app.state
    with registrar() as usados:
        try:
            resultado = reconstruir_haberes(
                solicitud.al_motor(),
                solicitud.desde,
                solicitud.hasta,
                TablasDeCobros(
                    _tabla(request),
                    estado.movilidad_historica,
                    _montos_de(request),
                    estado.bonos,
                    estado.smvm,
                ),
                _version_datos(request),
                minimo_garantizado=solicitud.minimo_garantizado,
                treinta_anios_efectivos=solicitud.treinta_anios_efectivos,
            )
        except SinDatos as falta:
            raise DatosFaltantes(str(falta)) from None
    return con_criterios(request, resultado.a_contrato(), usados)


@calculos.post("/recibo", operation_id="leerRecibo")
def recibo(request: Request, solicitud: ReciboEntrada):
    """Lo cobrado en un mes, desde los renglones del recibo de ANSES (E2-02)."""
    with registrar() as usados:
        resultado = leer_recibo(solicitud.al_motor(), _version_datos(request))
    return con_criterios(request, resultado.a_contrato(), usados)
