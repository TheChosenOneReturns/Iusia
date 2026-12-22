import type { components } from '../../api/schema'
import { solicitudRevisable } from '../../features/caso/caseDraft'
import { zonasAustrales, type ZonaAustral } from '../../features/caso/caseLabels'
import { regimeLabels, type SpecialRegime } from '../../features/caso/specialRegime'
import { paseALiquidacion, regimenDelCaso, type ComparativoResultado, type HaberInicialSolicitud } from '../../features/comparativo/comparativoDraft'
import type { InitialCalculation } from '../../features/haber-inicial/initialCalculation'
import type { LiquidationDraft, LiquidationRequest } from '../../features/liquidacion/liquidationDraft'
import { esDelRegimen, type MovementComparison, type MovementResult } from '../../features/movilidad/movementDraft'
import { regimenDelResultado, regimenMovilVacio, type RegimenMovilDraft } from '../../features/movilidad/regimenMovil'
import { contractMonth } from '../contractFields'
import { handOffInterval, type CourtInterval, type CourtIntervalRow } from '../courtIntervals'
import { formatPeriodo, formatPesos } from '../format'
import type { CaseStore } from './caseStore'
import {
  mismoMonto,
  mismosTramos,
  normalizarMonto,
  normalizarTramo,
  resultadosDesactualizadosPorBase,
  useResultadosDesactualizados,
  type FuenteEtapa,
  type OrigenBase,
  type ResultadoDesactualizado,
} from './estadoBase'

export {
  mismoMonto,
  mismosTramos,
  normalizarMonto,
  resultadosDesactualizadosPorBase,
  useResultadosDesactualizados,
  type FuenteEtapa,
  type OrigenBase,
  type ResultadoDesactualizado,
}

type RetiroResultado = components['schemas']['RetiroInvalidezResultado']
type PensionResultado = components['schemas']['PensionResultado']

export interface PropuestaMovilidad {
  haber: string
  periodo_base: string
  treinta_anios_efectivos?: boolean
  zona_austral?: string
  regimen_especial?: RegimenMovilDraft
  origen: OrigenBase
}

export interface PropuestaLiquidacion {
  haber_inicial_judicial: string
  periodo_alta: string
  tramos_sentencia?: CourtInterval[]
  tope_declarado_inconstitucional?: boolean
  fecha_reclamo?: string
  fecha_liquidacion?: string
  zona_austral?: ZonaAustral | ''
  minimo_garantizado?: boolean
  regimen_especial?: RegimenMovilDraft
  origen: OrigenBase
}

export type MovilidadHandoff = {
  versionDatos?: string
  haber?: string
  periodo_base?: string
  treinta_anios_efectivos?: boolean
  zona_austral?: string
  regimen_especial?: RegimenMovilDraft
  origen?: string
  anclar?: string
}

export type LiquidacionHandoff = {
  versionDatos?: string
  haber_inicial_judicial?: string
  periodo_alta?: string
  periodo_hasta?: string
  tramos_sentencia?: CourtInterval[]
  tope_declarado_inconstitucional?: boolean
  fecha_reclamo?: string
  fecha_liquidacion?: string
  zona_austral?: ZonaAustral | ''
  minimo_garantizado?: boolean
  regimen_especial?: RegimenMovilDraft
  escenario?: string
  /** Desde una quita del comparativo: el mes que se abre al terminar el cálculo (T-197). */
  mes?: string
  /** Desde «Tengo un recibo»: abre el paso de los haberes percibidos (E2-02). No trae una base. */
  recibo?: boolean
}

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

type SavedMovement = { legal?: MovementResult; judicial?: MovementResult }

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

function esZonaAustral(valor: string | undefined): valor is ZonaAustral {
  return Boolean(valor && valor in zonasAustrales)
}

export function borradorMovilidadTieneDatos(draft: MovilidadDraftMinimo): boolean {
  return Boolean(
    draft.haber.trim()
    || draft.periodo_base.trim()
    || draft.periodo_hasta.trim()
    || draft.tramos_sentencia.length > 0
    || draft.treinta_anios_efectivos
    || (draft.zona_austral ?? '')
    || draft.minimo_garantizado
    || draft.especial?.regimen,
  )
}

export function borradorLiquidacionTieneDatos(draft: LiquidationDraft): boolean {
  return Boolean(
    draft.haber_inicial_judicial.trim()
    || draft.periodo_alta.trim()
    || draft.fecha_reclamo.trim()
    || draft.fecha_liquidacion.trim()
    || draft.cobrado.length > 0
    || draft.tramos_sentencia.length > 0
    || draft.tope_declarado_inconstitucional
    || draft.minimo_garantizado
    || (draft.pagos_reconocidos?.length ?? 0) > 0
    || (draft.pagos_a_cuenta?.length ?? 0) > 0
    || draft.aporte_inssjp
    || draft.zona_austral
    || (draft.tasa && draft.tasa !== 'pasiva_bcra')
    || draft.adicional?.activo
    || draft.especial?.regimen,
  )
}

function inferirFuenteDesdeEtiqueta(etiqueta?: string): { fuente: FuenteEtapa; ruta?: string; etiqueta: string } {
  const texto = (etiqueta ?? '').toLowerCase()
  if (texto.includes('retiro')) return { fuente: 'retiro_invalidez', ruta: '/retiro-invalidez', etiqueta: etiqueta ?? 'haber del retiro' }
  if (texto.includes('pensión') || texto.includes('pension')) return { fuente: 'pension', ruta: '/pension', etiqueta: etiqueta ?? 'haber base de la pensión' }
  return { fuente: 'haber_inicial', ruta: '/haber-inicial', etiqueta: etiqueta ?? 'haber inicial' }
}

export function propuestaMovilidadDesdeHandoff(handoff: MovilidadHandoff | null | undefined): PropuestaMovilidad | undefined {
  if (!handoff?.haber || !handoff.periodo_base) return undefined
  const info = inferirFuenteDesdeEtiqueta(handoff.origen)
  return {
    haber: handoff.haber,
    periodo_base: handoff.periodo_base,
    treinta_anios_efectivos: handoff.treinta_anios_efectivos,
    zona_austral: handoff.zona_austral,
    regimen_especial: handoff.regimen_especial,
    origen: {
      fuente: info.fuente,
      versionDatos: handoff.versionDatos,
      etiqueta: info.etiqueta,
      ruta: info.ruta,
      haber: handoff.haber,
      periodo: handoff.periodo_base,
      treintaAnios: handoff.treinta_anios_efectivos || undefined,
      zonaAustral: handoff.zona_austral || undefined,
      regimen: handoff.regimen_especial?.regimen || undefined,
    },
  }
}

function propuestaDesdePrestacionInicial(store: CaseStore): PropuestaMovilidad | undefined {
  const stages = store.getStages()
  const haberPath = stages.haber?.path
  const retiro = store.get<RetiroResultado | undefined>('retiro.resultado')
  const pension = store.get<PensionResultado | undefined>('pension.resultado')
  const calculo = store.get<InitialCalculation | undefined>('haber.calculo')
  const marca = stages.haber?.at

  const desdeRetiro = (): PropuestaMovilidad | undefined => {
    if (!retiro) return undefined
    const regimen = regimenDelResultado(retiro)
    return {
      haber: retiro.haber_inicial,
      periodo_base: retiro.periodo_alta,
      zona_austral: retiro.bonificacion_zona_austral?.zona,
      regimen_especial: regimen,
      origen: {
        fuente: 'retiro_invalidez',
        etiqueta: 'haber del retiro por invalidez',
        ruta: '/retiro-invalidez',
        haber: retiro.haber_inicial,
        periodo: retiro.periodo_alta,
        versionDatos: retiro.version_datos,
        zonaAustral: retiro.bonificacion_zona_austral?.zona,
        regimen: regimen?.regimen || undefined,
        marca,
      },
    }
  }

  const desdePension = (): PropuestaMovilidad | undefined => {
    if (!pension || pension.regimen_especial) return undefined
    return {
      haber: pension.haber_base,
      periodo_base: pension.periodo_alta,
      origen: {
        fuente: 'pension',
        etiqueta: 'haber base de la pensión',
        ruta: '/pension',
        haber: pension.haber_base,
        periodo: pension.periodo_alta,
        versionDatos: pension.version_datos,
        marca,
      },
    }
  }

  const desdeHaber = (): PropuestaMovilidad | undefined => {
    if (!calculo?.result) return undefined
    const { result } = calculo
    const regimen = regimenDelResultado(result)
    const treintaAnios = result.suplemento_smvm?.aplica ?? false
    const zona = result.bonificacion_zona_austral?.zona
    const etiqueta = calculo.criterion === 'judicial_isbic'
      ? 'haber inicial (Criterio judicial ISBIC)'
      : calculo.criterion === 'oficial'
        ? 'haber inicial (Coeficientes oficiales)'
        : 'haber inicial'
    return {
      haber: result.haber_inicial,
      periodo_base: result.periodo_alta,
      treinta_anios_efectivos: treintaAnios,
      zona_austral: zona,
      regimen_especial: regimen,
      origen: {
        fuente: 'haber_inicial',
        etiqueta,
        ruta: '/haber-inicial',
        haber: result.haber_inicial,
        periodo: result.periodo_alta,
        versionDatos: result.version_datos,
        treintaAnios: treintaAnios || undefined,
        zonaAustral: zona,
        regimen: regimen?.regimen || undefined,
        marca,
      },
    }
  }

  if (haberPath === '/retiro-invalidez') return desdeRetiro() ?? desdeHaber() ?? desdePension()
  if (haberPath === '/pension') return pension?.regimen_especial ? undefined : (desdePension() ?? desdeHaber() ?? desdeRetiro())
  return desdeHaber() ?? desdeRetiro() ?? desdePension()
}

export function propuestaMovilidadDesdeCaso(store: CaseStore | null): PropuestaMovilidad | undefined {
  if (!store) return undefined
  return propuestaDesdePrestacionInicial(store)
}

export function propuestaLiquidacionDesdeHandoff(handoff: LiquidacionHandoff | null | undefined): PropuestaLiquidacion | undefined {
  if (!handoff?.haber_inicial_judicial || !handoff.periodo_alta) return undefined
  const desdeComparativo = Boolean(handoff.fecha_liquidacion || handoff.escenario)
  const tramos = handoff.tramos_sentencia?.length ?? 0
  return {
    haber_inicial_judicial: handoff.haber_inicial_judicial,
    periodo_alta: handoff.periodo_alta,
    tramos_sentencia: handoff.tramos_sentencia,
    tope_declarado_inconstitucional: handoff.tope_declarado_inconstitucional,
    fecha_reclamo: handoff.fecha_reclamo,
    fecha_liquidacion: handoff.fecha_liquidacion,
    zona_austral: handoff.zona_austral,
    minimo_garantizado: handoff.minimo_garantizado,
    regimen_especial: handoff.regimen_especial,
    origen: {
      versionDatos: handoff.versionDatos,
      fuente: desdeComparativo ? 'comparativo' : 'movilidad',
      etiqueta: desdeComparativo
        ? (handoff.escenario ? `el escenario «${handoff.escenario}» del comparativo` : 'el escenario del comparativo')
        : 'la movilidad calculada',
      ruta: desdeComparativo ? '/comparativo' : '/movilidad',
      haber: handoff.haber_inicial_judicial,
      periodo: handoff.periodo_alta,
      periodo_hasta: handoff.periodo_hasta,
      escenario: handoff.escenario,
      tramos: tramos || undefined,
      sinTope: handoff.tope_declarado_inconstitucional || undefined,
      conFechas: Boolean(handoff.fecha_reclamo || handoff.fecha_liquidacion) || undefined,
      zonaAustral: handoff.zona_austral || undefined,
      regimen: handoff.regimen_especial?.regimen || undefined,
    },
  }
}

export function propuestaLiquidacionDesdeCaso(store: CaseStore | null, comparacionVencida = false): PropuestaLiquidacion | undefined {
  if (!store) return undefined
  const stages = store.getStages()
  const movRes = store.get<SavedMovement | undefined>('movilidad.resultado')
  const movSol = store.get<MovementComparison | undefined>('movilidad.solicitud')
  const movDraft = store.get<MovilidadDraftMinimo | undefined>('movilidad.borrador')
  const compRes = comparacionVencida ? undefined : store.get<ComparativoResultado | undefined>('comparativo.resultado')
  const calculo = store.get<InitialCalculation | undefined>('haber.calculo')

  const desdeMovilidad = (): PropuestaLiquidacion | undefined => {
    const base = movRes?.legal ?? movRes?.judicial
    if (!base) return undefined
    const tramos = movSol?.tramos_sentencia
      ?? (movDraft?.tramos_sentencia.length ? movDraft.tramos_sentencia.map(handOffInterval) : undefined)
    const esEspecial = esDelRegimen(movRes?.judicial)
    const regimen = esEspecial
      ? (regimenDeSolicitudMovil(movSol?.regimen_especial) ?? (movDraft?.especial?.regimen ? movDraft.especial : undefined))
      : undefined
    const zona = movSol?.zona_austral ?? (esZonaAustral(movDraft?.zona_austral) ? movDraft.zona_austral : undefined)
    const minimo = movSol?.minimo_garantizado ?? movDraft?.minimo_garantizado
    return {
      haber_inicial_judicial: base.haber_base,
      periodo_alta: base.periodo_base,
      tramos_sentencia: tramos,
      ...(zona ? { zona_austral: zona } : {}),
      ...(minimo !== undefined ? { minimo_garantizado: minimo } : {}),
      regimen_especial: regimen,
      origen: {
        fuente: 'movilidad',
        etiqueta: 'la movilidad calculada',
        ruta: '/movilidad',
        haber: base.haber_base,
        periodo: base.periodo_base,
        periodo_hasta: base.periodo_final,
        tramos: tramos?.length || undefined,
        zonaAustral: zona,
        regimen: regimen?.regimen || undefined,
        marca: stages.movilidad?.at,
        versionDatos: base.version_datos,
      },
    }
  }

  const desdeComparativo = (): PropuestaLiquidacion | undefined => {
    if (!compRes) return undefined
    const escenario = compRes.escenarios.find((e) => e.disponible && e.nombre === compRes.mayor_total)
      ?? compRes.escenarios.find((e) => e.disponible)
    if (!escenario) return undefined
    const caso = solicitudRevisable(calculo?.request)
      ?? solicitudRevisable(store.get<HaberInicialSolicitud | undefined>('carga.solicitud'))
    const { regimen } = regimenDelCaso(caso, calculo?.result)
    const pase = paseALiquidacion(compRes, escenario, { regimen, calculo })
    if (!pase) return undefined
    return {
      ...pase,
      origen: {
        fuente: 'comparativo',
        etiqueta: `el escenario «${escenario.nombre}» del comparativo`,
        ruta: '/comparativo',
        haber: pase.haber_inicial_judicial,
        periodo: pase.periodo_alta,
        periodo_hasta: compRes.periodo_hasta,
        escenario: escenario.nombre,
        tramos: pase.tramos_sentencia.length || undefined,
        sinTope: pase.tope_declarado_inconstitucional || undefined,
        conFechas: true,
        regimen: pase.regimen_especial?.regimen || undefined,
        marca: stages.comparacion?.at,
        versionDatos: compRes.version_datos,
      },
    }
  }

  const movAt = stages.movilidad?.at ?? ''
  const compAt = stages.comparacion?.at ?? ''
  if (movRes && (!compRes || movAt >= compAt)) {
    const propuesta = desdeMovilidad()
    if (propuesta) return propuesta
  }
  if (compRes) {
    const propuesta = desdeComparativo()
    if (propuesta) return propuesta
  }
  if (movRes) {
    const propuesta = desdeMovilidad()
    if (propuesta) return propuesta
  }

  const inicial = propuestaDesdePrestacionInicial(store)
  if (!inicial) return undefined
  // Si el haber inicial se comparó con ISBIC, priorizar el escenario judicial y avisarlo con claridad.
  if (inicial.origen.fuente === 'haber_inicial' && calculo) {
    const judicial = calculo.criterion === 'judicial_isbic'
      ? calculo.result
      : calculo.comparison?.criterion === 'judicial_isbic'
        ? calculo.comparison.result
        : undefined
    const elegido = judicial ?? calculo.result
    const etiqueta = judicial
      ? 'el haber inicial (Criterio judicial ISBIC)'
      : 'el haber inicial (Coeficientes oficiales — revisá si el fallo fijó otro haber inicial)'
    const regimen = regimenDelResultado(elegido)
    return {
      haber_inicial_judicial: elegido.haber_inicial,
      periodo_alta: elegido.periodo_alta,
      ...(elegido.bonificacion_zona_austral?.zona ? { zona_austral: elegido.bonificacion_zona_austral.zona } : {}),
      regimen_especial: regimen,
      origen: {
        fuente: 'haber_inicial',
        etiqueta,
        ruta: '/haber-inicial',
        haber: elegido.haber_inicial,
        periodo: elegido.periodo_alta,
        zonaAustral: elegido.bonificacion_zona_austral?.zona,
        regimen: regimen?.regimen || undefined,
        marca: stages.haber?.at,
        versionDatos: elegido.version_datos,
      },
    }
  }

  return {
    haber_inicial_judicial: inicial.haber,
    periodo_alta: inicial.periodo_base,
    ...(esZonaAustral(inicial.zona_austral) ? { zona_austral: inicial.zona_austral } : {}),
    regimen_especial: inicial.regimen_especial,
    origen: inicial.origen,
  }
}

export function firmaPropuestaMovilidad(p: PropuestaMovilidad): string {
  return JSON.stringify({
    fuente: p.origen.fuente,
    haber: normalizarMonto(p.haber) ?? p.haber,
    periodo_base: p.periodo_base,
    treinta: Boolean(p.treinta_anios_efectivos),
    zona: p.zona_austral ?? '',
    regimen: p.regimen_especial ?? regimenMovilVacio,
  })
}

export function firmaPropuestaLiquidacion(p: PropuestaLiquidacion): string {
  return JSON.stringify({
    fuente: p.origen.fuente,
    escenario: p.origen.escenario ?? '',
    haber: normalizarMonto(p.haber_inicial_judicial) ?? p.haber_inicial_judicial,
    periodo_alta: p.periodo_alta,
    tramos: (p.tramos_sentencia ?? []).map(normalizarTramo),
    sinTope: Boolean(p.tope_declarado_inconstitucional),
    reclamo: p.fecha_reclamo ?? '',
    liquidacion: p.fecha_liquidacion ?? '',
    zona: p.zona_austral ?? '',
    minimo: p.minimo_garantizado ?? false,
    regimen: p.regimen_especial ?? regimenMovilVacio,
  })
}

export function movilidadCoincideConPropuesta(draft: MovilidadDraftMinimo, p: PropuestaMovilidad): boolean {
  return (
    mismoMonto(draft.haber, p.haber)
    && draft.periodo_base === p.periodo_base
    && draft.treinta_anios_efectivos === (p.treinta_anios_efectivos ?? draft.treinta_anios_efectivos)
    && (draft.zona_austral ?? '') === (p.zona_austral ?? draft.zona_austral ?? '')
    && mismoRegimen(draft.especial ?? regimenMovilVacio, p.regimen_especial ?? regimenMovilVacio)
  )
}

export function liquidacionCoincideConPropuesta(draft: LiquidationDraft, p: PropuestaLiquidacion): boolean {
  return (
    mismoMonto(draft.haber_inicial_judicial, p.haber_inicial_judicial)
    && draft.periodo_alta === p.periodo_alta
    && (p.tramos_sentencia === undefined || mismosTramos(draft.tramos_sentencia, p.tramos_sentencia))
    && (p.tope_declarado_inconstitucional === undefined || draft.tope_declarado_inconstitucional === p.tope_declarado_inconstitucional)
    && (!p.fecha_reclamo || draft.fecha_reclamo === p.fecha_reclamo)
    && (!p.fecha_liquidacion || draft.fecha_liquidacion === p.fecha_liquidacion)
    && (p.zona_austral === undefined || (draft.zona_austral ?? '') === p.zona_austral)
    && (p.minimo_garantizado === undefined || Boolean(draft.minimo_garantizado) === p.minimo_garantizado)
    && mismoRegimen(draft.especial ?? regimenMovilVacio, p.regimen_especial ?? regimenMovilVacio)
  )
}

function formatoHaberSeguro(valor?: string): string | undefined {
  const norm = normalizarMonto(valor)
  return norm ? formatPesos(norm) : valor?.trim() || undefined
}

function formatoPeriodoSeguro(valor?: string): string | undefined {
  if (!valor) return undefined
  return contractMonth.safeParse(valor).success ? formatPeriodo(valor) : valor.trim() || undefined
}

export function resumenBorradorMovilidad(draft: MovilidadDraftMinimo): string {
  const partes: string[] = []
  const haber = formatoHaberSeguro(draft.haber)
  if (haber) partes.push(`haber ${haber}`)
  const base = formatoPeriodoSeguro(draft.periodo_base)
  const hasta = formatoPeriodoSeguro(draft.periodo_hasta)
  if (base && hasta) partes.push(`de ${base} a ${hasta}`)
  else if (base) partes.push(`base ${base}`)
  else if (hasta) partes.push(`hasta ${hasta}`)
  if (draft.tramos_sentencia.length > 0) {
    partes.push(`${draft.tramos_sentencia.length} ${draft.tramos_sentencia.length === 1 ? 'tramo de sentencia' : 'tramos de sentencia'}`)
  }
  if (draft.especial?.regimen) {
    partes.push(`régimen ${regimeLabels[draft.especial.regimen as SpecialRegime].toLowerCase()}`)
  }
  return partes.length > 0 ? partes.join(' · ') : 'datos en curso'
}

export function resumenBorradorLiquidacion(draft: LiquidationDraft): string {
  const partes: string[] = []
  const haber = formatoHaberSeguro(draft.haber_inicial_judicial)
  if (haber) partes.push(`haber ${haber}`)
  const alta = formatoPeriodoSeguro(draft.periodo_alta)
  if (alta) partes.push(`alta ${alta}`)
  if (draft.cobrado.length > 0) {
    partes.push(`${draft.cobrado.length} ${draft.cobrado.length === 1 ? 'haber percibido' : 'haberes percibidos'}`)
  }
  if (draft.tramos_sentencia.length > 0) {
    partes.push(`${draft.tramos_sentencia.length} ${draft.tramos_sentencia.length === 1 ? 'tramo de sentencia' : 'tramos de sentencia'}`)
  }
  if (draft.especial?.regimen) {
    partes.push(`régimen ${regimeLabels[draft.especial.regimen as SpecialRegime].toLowerCase()}`)
  }
  return partes.length > 0 ? partes.join(' · ') : 'datos en curso'
}
