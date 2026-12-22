import { useSyncExternalStore } from 'react'
import type { components } from '../../api/schema'
import { solicitudRevisable } from './solicitudRevisable'
import type { ComparativoBorrador, HaberInicialSolicitud } from '../../features/comparativo/comparativoDraft'
import type { InitialCalculation } from '../../features/haber-inicial/initialCalculation'
import type { LiquidationDraft, LiquidationRequest, LiquidationResult } from '../../features/liquidacion/liquidationDraft'
import type { MovementComparison, MovementResult } from '../../features/movilidad/movementDraft'
import type { RegimenMovilDraft } from '../../features/movilidad/regimenMovil'
import type { CourtInterval, CourtIntervalRow } from '../courtIntervals'
import { useCaseStore, type CaseStore } from './caseStore'

/**
 * Detección liviana (sin `zod` ni reglas de formularios) de procedencia y resultados desactualizados por cambio de
 * base en el caso abierto (E1-05). Vive aparte de `baseDelCaso.ts` para que el marco principal (`CaseThread`) no
 * cargue `zod` ni las validaciones de cada pantalla.
 */

type RetiroResultado = components['schemas']['RetiroInvalidezResultado']
type PensionResultado = components['schemas']['PensionResultado']
type ComparativoResultado = components['schemas']['ComparativoResultado']
type ComparativoSolicitud = components['schemas']['ComparativoSolicitud']
type SavedMovement = { legal?: MovementResult; judicial?: MovementResult }

type MovilidadDraftMinimo = {
  haber: string
  periodo_base: string
  periodo_hasta: string
  tramos_sentencia: CourtIntervalRow[]
  treinta_anios_efectivos: boolean
  zona_austral?: string
  minimo_garantizado?: boolean
  especial?: RegimenMovilDraft
  origen?: OrigenBase
}

export type FuenteEtapa =
  | 'haber_inicial'
  | 'retiro_invalidez'
  | 'pension'
  | 'movilidad'
  | 'comparativo'
  | 'manual'

export interface OrigenBase {
  fuente: FuenteEtapa
  etiqueta: string
  ruta?: string
  haber: string
  periodo: string
  periodo_hasta?: string
  escenario?: string
  tramos?: number
  sinTope?: boolean
  conFechas?: boolean
  treintaAnios?: boolean
  zonaAustral?: string
  regimen?: string
  /** Si el usuario editó manualmente el haber o el período luego de importar la base. */
  modificado?: boolean
  /** Momento ISO del resultado origen cuando existía. */
  marca?: string
  versionDatos?: string
}

export interface ResultadoDesactualizado {
  etapa: 'haber' | 'comparacion' | 'movilidad' | 'liquidacion'
  titulo: string
  ruta: string
  motivo: string
}

const MONTO_REGEX = /^-?\d+(?:[.,]\d{1,2})?$/
const PERIODO_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/

export function normalizarMonto(valor?: string): string | undefined {
  if (!valor) return undefined
  const limpio = valor.trim()
  if (!MONTO_REGEX.test(limpio)) return undefined
  const [integer, cents = ''] = limpio.split(/[.,]/)
  return integer + '.' + cents.padEnd(2, '0')
}

export function mismoMonto(a?: string, b?: string): boolean {
  const na = normalizarMonto(a)
  const nb = normalizarMonto(b)
  if (!na && !nb) return (a ?? '').trim() === (b ?? '').trim()
  return na === nb
}

export function normalizarTramo(tramo: CourtInterval | CourtIntervalRow): CourtInterval {
  const ajustes = tramo.ajustes?.map(({ periodo, porcentaje }) => ({
    periodo,
    porcentaje: porcentaje.trim().replace(',', '.'),
  }))
  return {
    desde: tramo.desde,
    hasta: tramo.hasta,
    formula: tramo.formula,
    ...(tramo.indice_badaro ? { indice_badaro: tramo.indice_badaro } : {}),
    ...(tramo.norma ? { norma: tramo.norma.trim() } : {}),
    ...(tramo.fuente ? { fuente: tramo.fuente.trim() } : {}),
    ...(ajustes && ajustes.length > 0 ? { ajustes } : {}),
  }
}

export function mismosTramos(
  a?: readonly (CourtInterval | CourtIntervalRow)[],
  b?: readonly (CourtInterval | CourtIntervalRow)[],
): boolean {
  const la = (a ?? []).map(normalizarTramo)
  const lb = (b ?? []).map(normalizarTramo)
  return JSON.stringify(la) === JSON.stringify(lb)
}

function mismoRegimen(a?: RegimenMovilDraft, b?: RegimenMovilDraft): boolean {
  const ra = a?.regimen ?? ''
  const rb = b?.regimen ?? ''
  if (ra !== rb) return false
  if (!ra) return true
  return (
    mismoMonto(a?.haber_general_inicial, b?.haber_general_inicial)
    && mismoMonto(a?.haber_regimen_inicial, b?.haber_regimen_inicial)
    && Boolean(a?.sin_deduccion) === Boolean(b?.sin_deduccion)
  )
}

function regimenDeSolicitudMovil(
  regimen?: MovementComparison['regimen_especial'] | LiquidationRequest['regimen_especial'],
): RegimenMovilDraft | undefined {
  if (!regimen) return undefined
  return {
    regimen: regimen.regimen,
    haber_general_inicial: regimen.haber_general_inicial,
    haber_regimen_inicial: regimen.haber_regimen_inicial ?? '',
    sin_deduccion: regimen.deduccion === false,
  }
}

function haberesValidosLigeros(draft: LiquidationDraft | undefined) {
  return (draft?.cobrado ?? []).flatMap((fila) => {
    const periodo = fila.periodo?.trim() ?? ''
    const monto = normalizarMonto(fila.monto)
    if (!PERIODO_REGEX.test(periodo) || !monto) return []
    if (monto.startsWith('-') && /[1-9]/.test(monto)) return []
    return [{ periodo, monto }]
  })
}

function mismaListaCobrado(
  a?: readonly { periodo: string; monto: string }[],
  b?: readonly { periodo: string; monto: string }[],
): boolean {
  const la = a ?? []
  const lb = b ?? []
  if (la.length !== lb.length) return false
  return la.every((fila, index) => fila.periodo === lb[index].periodo && mismoMonto(fila.monto, lb[index].monto))
}

function inicialActualLigero(store: CaseStore): { haber: string; periodo_base: string; etiqueta: string } | undefined {
  const haberPath = store.getStages().haber?.path
  const retiro = store.get<RetiroResultado | undefined>('retiro.resultado')
  const pension = store.get<PensionResultado | undefined>('pension.resultado')
  const calculo = store.get<InitialCalculation | undefined>('haber.calculo')

  const desdeRetiro = () => (retiro
    ? { haber: retiro.haber_inicial, periodo_base: retiro.periodo_alta, etiqueta: 'haber del retiro por invalidez' }
    : undefined)
  const desdePension = () => (pension && !pension.regimen_especial
    ? { haber: pension.haber_base, periodo_base: pension.periodo_alta, etiqueta: 'haber base de la pensión' }
    : undefined)
  const desdeHaber = () => {
    if (!calculo?.result) return undefined
    const etiqueta = calculo.criterion === 'judicial_isbic'
      ? 'haber inicial (Criterio judicial ISBIC)'
      : calculo.criterion === 'oficial'
        ? 'haber inicial (Coeficientes oficiales)'
        : 'haber inicial'
    return { haber: calculo.result.haber_inicial, periodo_base: calculo.result.periodo_alta, etiqueta }
  }

  if (haberPath === '/retiro-invalidez') return desdeRetiro() ?? desdeHaber() ?? desdePension()
  if (haberPath === '/pension') return pension?.regimen_especial ? undefined : (desdePension() ?? desdeHaber() ?? desdeRetiro())
  return desdeHaber() ?? desdeRetiro() ?? desdePension()
}

/**
 * Detecta qué resultados guardados en el caso quedaron desactualizados por un cambio en la base, el período
 * o los tramos de esta pantalla o de una etapa anterior. Compara contra la solicitud enviada (para evitar
 * falsos positivos con las respuestas fijas de Prism en modo demostración).
 */
export function resultadosDesactualizadosPorBase(store: CaseStore | null): ResultadoDesactualizado[] {
  if (!store) return []
  const stages = store.getStages()
  const items: ResultadoDesactualizado[] = []

  const haberCalculo = store.get<InitialCalculation | undefined>('haber.calculo')
  const cargaSolicitud = store.get<HaberInicialSolicitud | undefined>('carga.solicitud')
  const reqCalculo = solicitudRevisable(haberCalculo?.request)
  const reqCarga = solicitudRevisable(cargaSolicitud)
  if (reqCalculo && reqCarga && JSON.stringify(reqCalculo) !== JSON.stringify(reqCarga)) {
    items.push({
      etapa: 'haber',
      titulo: 'Haber inicial',
      ruta: '/haber-inicial',
      motivo: 'Se modificó la carga del caso después de calcular el haber inicial.',
    })
  }

  const compRes = store.get<ComparativoResultado | undefined>('comparativo.resultado')
  const compSol = store.get<ComparativoSolicitud | undefined>('comparativo.solicitud')
  const compDraft = store.get<ComparativoBorrador | undefined>('comparativo.borrador')
  const liqDraft = store.get<LiquidationDraft | undefined>('liquidacion.borrador')
  let comparacionDesactualizada = false
  if (compRes && compSol) {
    const casoActual = reqCalculo ?? reqCarga
    let motivo: string | undefined
    if (casoActual && JSON.stringify(casoActual) !== JSON.stringify(compSol.haber_inicial)) {
      motivo = 'Cambió la solicitud del caso respecto de la que se usó al comparar escenarios.'
    } else if (compDraft && (
      (compDraft.fecha_reclamo ?? '') !== (compSol.fecha_reclamo ?? '')
      || (compDraft.fecha_liquidacion ?? '') !== (compSol.fecha_liquidacion ?? '')
    )) {
      motivo = 'Cambiaron las fechas de la comparación.'
    } else if (compDraft && (compDraft.cobrado === 'liquidacion') !== Boolean(compSol.cobrado?.length)) {
      motivo = 'Cambió el origen de lo cobrado.'
    } else if (compSol.cobrado?.length && !mismaListaCobrado(haberesValidosLigeros(liqDraft), compSol.cobrado)) {
      motivo = 'Cambiaron los haberes percibidos cargados en Liquidación.'
    }
    if (motivo) {
      comparacionDesactualizada = true
      items.push({ etapa: 'comparacion', titulo: 'Comparar escenarios', ruta: '/comparativo', motivo })
    }
  }

  const movRes = store.get<SavedMovement | undefined>('movilidad.resultado')
  const movSol = store.get<MovementComparison | undefined>('movilidad.solicitud')
  const movDraft = store.get<MovilidadDraftMinimo | undefined>('movilidad.borrador')
  const inicialActual = inicialActualLigero(store)

  let movilidadBaseCambio = false
  if (movSol) {
    const baseMovCambio = Boolean(
      movDraft && (
        !mismoMonto(movDraft.haber, movSol.haber)
        || movDraft.periodo_base !== movSol.periodo_base
        || !mismosTramos(movDraft.tramos_sentencia, movSol.tramos_sentencia)
        || !mismoRegimen(movDraft.especial, regimenDeSolicitudMovil(movSol.regimen_especial))
      ),
    )
    const otrosMovCambio = Boolean(
      movDraft && (
        movDraft.periodo_hasta !== movSol.periodo_hasta
        || Boolean(movDraft.treinta_anios_efectivos) !== Boolean(movSol.treinta_anios_efectivos)
        || (movDraft.zona_austral ?? '') !== (movSol.zona_austral ?? '')
        || Boolean(movDraft.minimo_garantizado) !== Boolean(movSol.minimo_garantizado)
      ),
    )
    if (!movRes || baseMovCambio || otrosMovCambio) {
      movilidadBaseCambio = baseMovCambio
      items.push({
        etapa: 'movilidad',
        titulo: 'Movilidad',
        ruta: '/movilidad',
        motivo: baseMovCambio
          ? 'Se cambió la base, el período base o los tramos después del último cálculo.'
          : 'Se editaron los parámetros de Movilidad después del último cálculo.',
      })
    } else if (inicialActual) {
      const fuenteMov = movDraft?.origen?.fuente
      const dependeDeInicial = fuenteMov === 'haber_inicial' || fuenteMov === 'retiro_invalidez' || fuenteMov === 'pension'
        || (!fuenteMov && Boolean(stages.haber?.at && stages.movilidad?.at && stages.haber.at > stages.movilidad.at))
      if (dependeDeInicial && (
        !mismoMonto(inicialActual.haber, movSol.haber)
        || inicialActual.periodo_base !== movSol.periodo_base
      )) {
        movilidadBaseCambio = true
        items.push({
          etapa: 'movilidad',
          titulo: 'Movilidad',
          ruta: '/movilidad',
          motivo: `Cambió la base de origen (${inicialActual.etiqueta}). Volvé a calcular Movilidad.`,
        })
      }
    }
  }

  const liqRes = store.get<LiquidationResult | undefined>('liquidacion.resultado')
  const liqSol = store.get<LiquidationRequest | undefined>('liquidacion.solicitud')
  if (liqSol) {
    const baseLiqCambio = Boolean(
      liqDraft && (
        !mismoMonto(liqDraft.haber_inicial_judicial, liqSol.haber_inicial_judicial)
        || liqDraft.periodo_alta !== liqSol.periodo_alta
        || !mismosTramos(liqDraft.tramos_sentencia, liqSol.tramos_sentencia)
        || !mismoRegimen(liqDraft.especial, regimenDeSolicitudMovil(liqSol.regimen_especial))
      ),
    )
    if (!liqRes || baseLiqCambio) {
      items.push({
        etapa: 'liquidacion',
        titulo: 'Liquidación de sentencias',
        ruta: '/liquidacion',
        motivo: baseLiqCambio
          ? 'Se cambió la base, el período de alta o los tramos después de liquidar.'
          : 'Se editaron los datos de Liquidación después del último cálculo.',
      })
    } else {
      const fuenteLiq = liqDraft?.origen?.fuente
      const dependeDeMovilidad = fuenteLiq === 'movilidad'
        || (!fuenteLiq && Boolean(movSol || movRes) && Boolean(stages.movilidad))
      if (dependeDeMovilidad) {
        const movBase = movRes?.legal ?? movRes?.judicial
        const movResDifiere = Boolean(
          movBase && (
            !mismoMonto(movBase.haber_base, liqSol.haber_inicial_judicial)
            || movBase.periodo_base !== liqSol.periodo_alta
          ),
        )
        const movDraftDifiere = Boolean(
          movBase && movDraft && (
            (movSol && !mismoMonto(movDraft.haber, movSol.haber))
            || (movSol && movDraft.periodo_base !== movSol.periodo_base)
            || (movSol && !mismosTramos(movDraft.tramos_sentencia, movSol.tramos_sentencia))
          ),
        )
        if (movilidadBaseCambio || movResDifiere || movDraftDifiere) {
          items.push({
            etapa: 'liquidacion',
            titulo: 'Liquidación de sentencias',
            ruta: '/liquidacion',
            motivo: 'Cambió la base o los tramos en Movilidad respecto de la que usó esta liquidación.',
          })
        }
      } else if (fuenteLiq === 'comparativo') {
        const nombreEscenario = liqDraft?.origen?.escenario
        const escenarioActual = compRes?.escenarios.find((e) => e.disponible && e.nombre === nombreEscenario)
        const escenarioCambio = Boolean(
          escenarioActual && (
            !mismoMonto(escenarioActual.haber_inicial, liqSol.haber_inicial_judicial)
            || (compRes && compRes.periodo_alta !== liqSol.periodo_alta)
          ),
        )
        // Una liquidación posterior puede tener fechas propias. Solo contrastar las del pase
        // si se volvió a comparar después de liquidar.
        const seVolvioAComparar = stages.comparacion?.at && stages.liquidacion?.at
          && stages.comparacion.at > stages.liquidacion.at
        const cambioElPase = seVolvioAComparar && compRes && (
          (nombreEscenario && !escenarioActual)
          || (liqDraft?.origen?.conFechas && (
            compRes.fecha_reclamo !== liqSol.fecha_reclamo
            || compRes.fecha_liquidacion !== liqSol.fecha_liquidacion
          ))
        )
        if (comparacionDesactualizada || escenarioCambio || cambioElPase) {
          items.push({
            etapa: 'liquidacion',
            titulo: 'Liquidación de sentencias',
            ruta: '/liquidacion',
            motivo: 'Cambió el escenario del comparativo del que proviene esta liquidación.',
          })
        }
      } else if (fuenteLiq === 'haber_inicial' || fuenteLiq === 'retiro_invalidez' || fuenteLiq === 'pension') {
        const haberOrigen = (() => {
          if (fuenteLiq === 'retiro_invalidez') {
            const retiro = store.get<RetiroResultado | undefined>('retiro.resultado')
            return retiro ? { haber: retiro.haber_inicial, periodo: retiro.periodo_alta } : undefined
          }
          if (fuenteLiq === 'pension') {
            const pension = store.get<PensionResultado | undefined>('pension.resultado')
            return pension ? { haber: pension.haber_base, periodo: pension.periodo_alta } : undefined
          }
          if (!haberCalculo?.result) return undefined
          const judicial = haberCalculo.criterion === 'judicial_isbic'
            ? haberCalculo.result
            : haberCalculo.comparison?.criterion === 'judicial_isbic'
              ? haberCalculo.comparison.result
              : undefined
          const elegido = judicial ?? haberCalculo.result
          return { haber: elegido.haber_inicial, periodo: elegido.periodo_alta }
        })()
        if (haberOrigen && (
          !mismoMonto(haberOrigen.haber, liqSol.haber_inicial_judicial)
          || haberOrigen.periodo !== liqSol.periodo_alta
        )) {
          items.push({
            etapa: 'liquidacion',
            titulo: 'Liquidación de sentencias',
            ruta: '/liquidacion',
            motivo: `Cambió la base de origen (${liqDraft?.origen?.etiqueta ?? 'la prestación inicial'}). Volvé a liquidar para actualizar el total.`,
          })
        }
      }
    }
  }

  return items
}

type DerechoSolicitud = components['schemas']['DerechoSolicitud']
type ServicioMinimo = Partial<DerechoSolicitud['servicios'] extends (infer S)[] | undefined ? S : never>
type AfiliadoMinimo = { sexo?: string; fecha_nacimiento?: string; hijos?: Record<string, unknown> }

/** Lo que decide el derecho de cada servicio, sin importar el orden ni de qué documento salió. */
const serviciosDelDerecho = (servicios: readonly ServicioMinimo[] = []) => servicios.map((s) => [
  s.desde, s.hasta, s.tipo, Boolean(s.con_aportes), Boolean(s.moratoria), (s.moratoria && s.regimen_moratoria) || '',
  s.regimen_diferencial ?? '', s.regimen_especial ?? '', s.caja ?? '',
].join('|')).sort().join('\n')
const hijosDelDerecho = (hijos: Record<string, unknown> | undefined) =>
  Object.entries(hijos ?? {}).filter(([, valor]) => Number(valor) > 0).map(([clave, valor]) => `${clave}:${Number(valor)}`).sort().join()

/**
 * Por qué la consulta de derecho del caso ya no vale (T-217): después de evaluarla cambiaron la persona, la fecha o
 * los servicios. Va aparte de los resultados de arriba porque no es parte de lo que se entrega. La pantalla compara
 * la solicitud entera; acá alcanza con lo que decide el derecho, sin cargar sus validaciones.
 */
export function derechoDesactualizado(store: CaseStore | null): string | undefined {
  const evaluada = store?.get<DerechoSolicitud | undefined>('derecho.solicitud')
  if (!store || !evaluada || !store.get('derecho.resultado')) return undefined
  const afiliado = store.get<{ afiliado?: AfiliadoMinimo } | undefined>('carga.datos')?.afiliado
  const servicios = store.get<ServicioMinimo[] | undefined>('carga.servicios')
  // Los años por hijos no viajan con servicios diferenciales: ahí no son un cambio.
  const conHijos = afiliado?.sexo === 'mujer' && !servicios?.some((s) => s.regimen_diferencial)
  if (afiliado?.sexo !== evaluada.afiliado.sexo || afiliado?.fecha_nacimiento !== evaluada.afiliado.fecha_nacimiento
    || (conHijos && hijosDelDerecho(afiliado?.hijos) !== hijosDelDerecho(evaluada.afiliado.hijos))) {
    return 'cambiaron los datos de la persona después de evaluarlo'
  }
  if (serviciosDelDerecho(servicios) !== serviciosDelDerecho(evaluada.servicios)) return 'cambiaron los servicios después de evaluarlo'
  const fecha = store.get<string | undefined>('derecho.fecha')
  return fecha && fecha !== evaluada.fecha_evaluacion ? 'cambió la fecha después de evaluarlo' : undefined
}

const sinSuscripcion = () => () => undefined
const versionCero = () => 0
const sinDesactualizados: ResultadoDesactualizado[] = []

let cacheStore: CaseStore | null = null
let cacheVersion = -1
let cacheResultado: ResultadoDesactualizado[] = sinDesactualizados

/** Hook reactivo: devuelve los resultados desactualizados por cambio de base en el caso abierto. */
export function useResultadosDesactualizados(): ResultadoDesactualizado[] {
  const store = useCaseStore()
  useSyncExternalStore(store?.subscribe ?? sinSuscripcion, store?.getVersion ?? versionCero, store?.getVersion ?? versionCero)
  if (!store) return sinDesactualizados
  const version = store.getVersion()
  if (cacheStore === store && cacheVersion === version) return cacheResultado
  cacheStore = store
  cacheVersion = version
  cacheResultado = resultadosDesactualizadosPorBase(store)
  return cacheResultado
}
