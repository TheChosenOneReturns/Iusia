import type { components } from '../../api/schema'
import type { ResultadoDesactualizado } from '../../lib/caso/estadoBase'
import type { CaseStore } from '../../lib/caso/caseStore'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import type { MovementResult } from '../movilidad/movementDraft'
import {
  resumenExcepcionesLiquidacion,
  resumenExcepcionesMovilidad,
  type ResumenDeExcepciones,
} from '../movilidad/excepcionesCalculo'
import type { VersionSupuestos } from '../movilidad/versionesSupuestos'
import type { LiquidationDraft, LiquidationResult } from '../liquidacion/liquidationDraft'
import { clasificarSerieCobros, type ResumenSerieCobros } from '../liquidacion/serieCobros'
import { initialReport, liquidationReport, movementReport, type WorkbookReport } from './reportData'

type Retiro = components['schemas']['RetiroInvalidezResultado']
type Pension = components['schemas']['PensionResultado']
type BorradorMovilidad = Parameters<typeof resumenExcepcionesMovilidad>[0]

/** Lo que el caso tiene calculado, en el orden del expediente (DESIGN.md §16.2). */
export interface CaseFile {
  haber?: InitialCalculation
  retiro?: Retiro
  pension?: Pension
  /** Antes de abril 1995 solo hay escenario con sentencia (regla del título, T-46). */
  movilidad?: { legal?: MovementResult; judicial?: MovementResult }
  liquidacion?: LiquidationResult
  /** Origen y completitud de los cobros que respaldan la liquidación del caso. */
  serieCobros?: ResumenSerieCobros
  /** Excepciones activas aplicadas en movilidad y liquidación (E3-05). */
  excepcionesMovilidad?: ResumenDeExcepciones
  excepcionesLiquidacion?: ResumenDeExcepciones
}

export function readCaseFile(store: CaseStore | null): CaseFile {
  const get = <T,>(key: string) => (store?.has(key) ? store.get<T>(key) : undefined)
  const movilidad = get<CaseFile['movilidad']>('movilidad.resultado')
  const borradorMovilidad = get<BorradorMovilidad>('movilidad.borrador')
  const versionesMovilidad = get<VersionSupuestos<unknown>[]>('movilidad.versiones')
  const liquidacion = get<LiquidationResult>('liquidacion.resultado')
  const borradorLiquidacion = get<LiquidationDraft>('liquidacion.borrador')
  const versionesLiquidacion = get<VersionSupuestos<unknown>[]>('liquidacion.versiones')
  const serieCobros = liquidacion && borradorLiquidacion
    ? clasificarSerieCobros(borradorLiquidacion.cobrado, {
        registrar: borradorLiquidacion.registrar,
        periodosResultado: liquidacion.meses,
      })
    : undefined
  const excepcionesMovilidad = movilidad && borradorMovilidad
    ? resumenExcepcionesMovilidad(borradorMovilidad, { versiones: versionesMovilidad })
    : undefined
  const excepcionesLiquidacion = liquidacion && borradorLiquidacion
    ? resumenExcepcionesLiquidacion(borradorLiquidacion, { versiones: versionesLiquidacion })
    : undefined
  return {
    haber: get<InitialCalculation>('haber.calculo'),
    retiro: get<Retiro>('retiro.resultado'),
    pension: get<Pension>('pension.resultado'),
    movilidad,
    liquidacion,
    serieCobros,
    excepcionesMovilidad,
    excepcionesLiquidacion,
  }
}

export const sectionTitles = {
  haber: 'Haber inicial',
  retiro: 'Retiro por invalidez',
  pension: 'Pensión por fallecimiento',
  movilidad: 'Movilidad',
  liquidacion: 'Liquidación de sentencia',
} as const

export type SectionKey = keyof typeof sectionTitles

export function sectionsOf(file: CaseFile): SectionKey[] {
  return (Object.keys(sectionTitles) as SectionKey[]).filter((key) => file[key])
}

/** Versión de datos más reciente entre los resultados (texto `AAAA-MM`). */
export function dataVersionOf(file: CaseFile) {
  const versions = [
    file.haber?.result.version_datos, file.retiro?.version_datos, file.pension?.version_datos,
    (file.movilidad?.legal ?? file.movilidad?.judicial)?.version_datos, file.liquidacion?.version_datos,
  ].filter((version): version is string => Boolean(version))
  return versions.sort().at(-1)
}

const prefixes = { haber: 'Haber', movilidad: 'Movilidad', liquidacion: 'Liquidación' } as const

/** Cada resumen puede circular por separado. Mantener el aviso junto a los importes afectados. */
export function conVigencia(report: WorkbookReport, aviso?: ResultadoDesactualizado): WorkbookReport {
  if (!aviso) return report
  return {
    ...report,
    sheets: report.sheets.map((sheet) => sheet.name === 'Resumen'
      ? { ...sheet, rows: [['Resultado desactualizado', aviso.motivo], ...sheet.rows] }
      : sheet),
  }
}

/**
 * Un solo libro con las planillas de cada resultado. Excel admite nombres de hoja de hasta 31 caracteres y únicos:
 * cada hoja lleva el prefijo de su resultado. Retiro y pensión todavía no tienen planilla propia.
 */
export function caseFileWorkbook(
  file: CaseFile, mock: boolean, filename: string, avisos: readonly ResultadoDesactualizado[] = [],
): WorkbookReport {
  const parts: [keyof typeof prefixes, WorkbookReport][] = []
  if (file.haber) parts.push(['haber', initialReport(file.haber, mock)])
  if (file.movilidad) parts.push(['movilidad', movementReport(file.movilidad.legal, file.movilidad.judicial, mock)])
  if (file.liquidacion) parts.push(['liquidacion', liquidationReport(file.liquidacion, mock, file.serieCobros)])
  const used = new Set<string>()
  const sheets = parts.flatMap(([key, original]) => {
    const report = conVigencia(original, avisos.find((item) => item.etapa === key))
    return report.sheets.map((sheet) => {
      let name = `${prefixes[key]} · ${sheet.name}`.slice(0, 31)
      for (let index = 2; used.has(name); index++) name = `${name.slice(0, 28)} ${index}`
      used.add(name)
      return { ...sheet, name }
    })
  })
  return { filename, sheets }
}
