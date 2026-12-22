import type { components } from '../../api/schema'
import { resultadosDesactualizadosPorBase, type ResultadoDesactualizado } from '../../lib/caso/estadoBase'
import type { CaseStore } from '../../lib/caso/caseStore'
import { firmaEstable } from '../../lib/casos/contenido'
import {
  borradorVacio, escenariosDesactualizados, regimenDelCaso, serieCargoDesactualizada,
  type ComparativoBorrador, type ComparativoResultado, type ComparativoSolicitud,
} from '../comparativo/comparativoDraft'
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
import { parametrosDe, type Parametros } from './parametros'
import { comparisonReport, initialReport, liquidationReport, movementReport, type WorkbookReport } from './reportData'
import { sectionTitles, type SectionKey } from './secciones'

type Retiro = components['schemas']['RetiroInvalidezResultado']
type Pension = components['schemas']['PensionResultado']
type BorradorMovilidad = Parameters<typeof resumenExcepcionesMovilidad>[0]

/** Lo que el caso tiene calculado, en el orden del expediente (DESIGN.md §16.2). */
export interface CaseFile {
  haber?: InitialCalculation
  retiro?: Retiro
  pension?: Pension
  comparativo?: ComparativoResultado
  /** Antes de abril 1995 solo hay escenario con sentencia (regla del título, T-46). */
  movilidad?: { legal?: MovementResult; judicial?: MovementResult }
  liquidacion?: LiquidationResult
  /** Origen y completitud de los cobros que respaldan la liquidación del caso. */
  serieCobros?: ResumenSerieCobros
  /** Lo cobrado con que se comparó, si se informó. */
  serieComparada?: ResumenSerieCobros
  /** Con qué se pidió cada cálculo: los parámetros del expediente técnico (E3-07). */
  solicitudes?: Partial<Record<SectionKey, unknown>>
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
  const haber = get<InitialCalculation>('haber.calculo')
  const comparativo = get<ComparativoResultado>('comparativo.resultado')
  const solicitudComparada = get<ComparativoSolicitud>('comparativo.solicitud')
  const serieComparada = comparativo?.cobrado === 'informado' && solicitudComparada?.cobrado?.length && borradorLiquidacion
    ? clasificarSerieCobros(borradorLiquidacion.cobrado, {
        soloHaber: true,
        periodosResultado: solicitudComparada.cobrado.map(({ periodo, monto }) => ({ periodo, haber_cobrado: monto })),
      })
    : undefined
  return {
    haber,
    retiro: get<Retiro>('retiro.resultado'),
    pension: get<Pension>('pension.resultado'),
    comparativo,
    serieComparada,
    solicitudes: {
      haber: haber?.request ?? get('carga.solicitud'),
      retiro: get('retiro.solicitud'),
      pension: get('pension.solicitud'),
      comparativo: solicitudComparada,
      movilidad: get('movilidad.solicitud'),
      liquidacion: get('liquidacion.solicitud'),
    },
    movilidad,
    liquidacion,
    serieCobros,
    excepcionesMovilidad,
    excepcionesLiquidacion,
  }
}

/**
 * Lo que quedó desactualizado. Al control común de las bases le suma los escenarios y la serie del cargo, que solo
 * mira Comparar escenarios: en papel no está esa pantalla para avisarlo.
 */
export function avisosDelExpediente(store: CaseStore | null): ResultadoDesactualizado[] {
  const avisos = resultadosDesactualizadosPorBase(store)
  const solicitud = store?.get<ComparativoSolicitud | undefined>('comparativo.solicitud')
  if (!store?.get('comparativo.resultado') || !solicitud || avisos.some(({ etapa }) => etapa === 'comparacion')) return avisos
  const { regimen } = regimenDelCaso(solicitud.haber_inicial, store.get<InitialCalculation | undefined>('haber.calculo')?.result)
  const motivo = escenariosDesactualizados(store.get<ComparativoBorrador | undefined>('comparativo.borrador') ?? borradorVacio, solicitud)
    ? 'Cambiaron los escenarios de la comparación.'
    : regimen && serieCargoDesactualizada(store.get<Parameters<typeof serieCargoDesactualizada>[0] | undefined>('cargo.serie') ?? [], solicitud)
      ? 'Cambió la remuneración del cargo.'
      : undefined
  return motivo ? [...avisos, { etapa: 'comparacion', titulo: 'Comparar escenarios', ruta: '/comparativo', motivo }] : avisos
}

/** Los avisos que van en el documento: los de las secciones que trae y los de un resultado que se pidió y no está. */
export function avisosDeLasSecciones(store: CaseStore | null, secciones: readonly SectionKey[]) {
  return avisosDelExpediente(store).filter(({ etapa }) => {
    if (etapa === 'haber') return secciones.includes('haber') || Boolean(store?.get('haber.calculo'))
    if (etapa === 'movilidad') return secciones.includes('movilidad') || Boolean(store?.get('movilidad.solicitud'))
    if (etapa === 'comparacion') return secciones.includes('comparativo')
    if (etapa === 'liquidacion') return secciones.includes('liquidacion') || Boolean(store?.get('liquidacion.solicitud'))
    return false
  })
}

/** Lo que ya está mes por mes en otra tabla del expediente, o no dice nada del cálculo. */
const FUERA_DE_PARAMETROS: Record<SectionKey, readonly string[]> = {
  haber: ['remuneraciones', 'detalle_promedio'],
  retiro: [],
  pension: [],
  comparativo: ['haber_inicial', 'cobrado'],
  movilidad: [],
  liquidacion: ['cobrado'],
}

/** Los parámetros de un resultado. Los del caso comparado van aparte solo si no son los del haber inicial. */
export function parametrosDeSeccion(key: SectionKey, { solicitudes }: CaseFile): { propios: Parametros; caso?: Parametros } {
  const solicitud = solicitudes?.[key]
  const propios = parametrosDe(solicitud, FUERA_DE_PARAMETROS[key])
  if (key !== 'comparativo') return { propios }
  const caso = (solicitud as ComparativoSolicitud | undefined)?.haber_inicial
  if (!caso || firmaEstable(caso) === firmaEstable(solicitudes?.haber)) return { propios }
  return { propios, caso: parametrosDe(caso, FUERA_DE_PARAMETROS.haber) }
}

export { sectionTitles, type SectionKey }

export function sectionsOf(file: CaseFile): SectionKey[] {
  return (Object.keys(sectionTitles) as SectionKey[]).filter((key) => file[key])
}

/** Versión de datos más reciente entre los resultados (texto `AAAA-MM`). */
export function dataVersionOf(file: CaseFile) {
  const versions = [
    file.haber?.result.version_datos, file.retiro?.version_datos, file.pension?.version_datos, file.comparativo?.version_datos,
    (file.movilidad?.legal ?? file.movilidad?.judicial)?.version_datos, file.liquidacion?.version_datos,
  ].filter((version): version is string => Boolean(version))
  return versions.sort().at(-1)
}

const prefixes = { haber: 'Haber', comparativo: 'Escenarios', movilidad: 'Movilidad', liquidacion: 'Liquidación' } as const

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
  if (file.comparativo) parts.push(['comparativo', comparisonReport(file.comparativo, mock, file.serieComparada)])
  if (file.movilidad) parts.push(['movilidad', movementReport(file.movilidad.legal, file.movilidad.judicial, mock)])
  if (file.liquidacion) parts.push(['liquidacion', liquidationReport(file.liquidacion, mock, file.serieCobros)])
  const used = new Set<string>()
  const sheets = parts.flatMap(([key, original]) => {
    const report = conVigencia(original, avisos.find(({ etapa }) => etapa === (key === 'comparativo' ? 'comparacion' : key)))
    return report.sheets.map((sheet) => {
      let name = `${prefixes[key]} · ${sheet.name}`.slice(0, 31)
      for (let index = 2; used.has(name); index++) name = `${name.slice(0, 28)} ${index}`
      used.add(name)
      return { ...sheet, name }
    })
  })
  const parametros = sectionsOf(file).flatMap((key) => {
    const { propios, caso } = parametrosDeSeccion(key, file)
    return [propios, ...(caso ? [caso] : [])].flatMap(({ datos, tablas }) => [
      ...datos.map(({ nombre, valor }) => [sectionTitles[key], nombre, valor]),
      ...tablas.flatMap(({ nombre, columnas, filas }) => filas.map((fila, i) => [
        sectionTitles[key], `${nombre} › ${i + 1}.º`, columnas.flatMap((columna, j) => (fila[j] ? [`${columna}: ${fila[j]}`] : [])).join(' · '),
      ])),
    ])
  })
  if (parametros.length > 0) sheets.push({ name: 'Parámetros', headers: ['Resultado', 'Dato', 'Valor'], widths: [28, 46, 100], rows: parametros })
  return { filename, sheets }
}
