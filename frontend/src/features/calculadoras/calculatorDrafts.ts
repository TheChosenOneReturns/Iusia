import { z } from 'zod'
import type { components } from '../../api/schema'
import { contractDate, contractMoney, contractMonth } from '../../lib/contractFields'
import { fechaDePlanilla, importeDePlanilla, periodoDePlanilla, readCsvRows } from '../../lib/readCsvRows'
import { adicionalParaValidar, adicionalSchema, type AdicionalDraft } from '../intereses/adicionalTitulo'
import { currencyKeys, monedaDePlanilla, type Currency } from '../../lib/monedas'
import { TASAS_INTERES, TASA_POR_DEFECTO, type TasaInteres } from '../intereses/tasasInteres'

export type InterestRequest = components['schemas']['InteresesSolicitud']
export type InterestResult = components['schemas']['InteresesResultado']
export type UpdateRequest = components['schemas']['ActualizacionSolicitud']
export type UpdateResult = components['schemas']['ActualizacionResultado']
export type UpdateSeries = UpdateRequest['serie']
export type CurrencyRequest = components['schemas']['ConversionMonedaSolicitud']
export type CurrencyResult = components['schemas']['ConversionMonedaResultado']

/** El máximo de importes por solicitud que acepta la API (contrato T-79). */
export const MAX_IMPORTES = 600

/**
 * Las series del actualizador y su cobertura, como las sirve `GET /v1/indices/{serie}`. `sello` es el nombre corto que
 * entra en el anillo del resultado.
 */
export const updateSeries: Record<UpdateSeries, { label: string; sello: string; help: string }> = {
  ipc: { label: 'IPC del INDEC', sello: 'IPC del INDEC', help: 'Precios al consumidor, desde diciembre 2016.' },
  ripte: { label: 'RIPTE', sello: 'RIPTE', help: 'Remuneración imponible promedio de los trabajadores estables.' },
  salarios_indec: {
    label: 'Índice de salarios del INDEC', sello: 'Salarios del INDEC',
    help: 'Todos los salarios, registrados y no registrados, desde octubre 2016.',
  },
  salarios_indec_2001: {
    label: 'Índice de salarios del INDEC, 2001 a 2015', sello: 'Salarios del INDEC',
    help: 'De octubre 2001 a octubre 2015. Es el índice de Badaro: para mover un haber, usá un tramo Badaro en Movilidad.',
  },
  isbic: { label: 'ISBIC', sello: 'ISBIC', help: 'Salarios básicos de la industria y la construcción, de 1988 a agosto 2015.' },
  remuneraciones: {
    label: 'Índice de remuneraciones (SSSS)', sello: 'Remuneraciones',
    help: 'El que actualiza las remuneraciones del haber inicial, desde enero 1970. No topea: el haber inicial también aplica la base imponible máxima.',
  },
}

/** Las series en el orden del formulario. */
export const offeredUpdateSeries = [
  'ipc', 'ripte', 'salarios_indec', 'salarios_indec_2001', 'isbic', 'remuneraciones',
] as const satisfies readonly UpdateSeries[]

/** El ejemplo del contrato para la demostración. Las series sin uno propio muestran el del IPC. */
export function updateExample(serie: UpdateSeries): string | undefined {
  if (serie === 'remuneraciones') return 'remuneraciones'
  return serie === 'salarios_indec' || serie === 'salarios_indec_2001' ? 'salarios_2001' : undefined
}

export type CurrencyRow = { id: number; periodo: string; moneda: Currency | ''; monto: string; concepto?: string }
export type InterestRow = { id: number; fecha: string; monto: string; concepto?: string }
export type UpdateRow = { id: number; periodo: string; monto: string; concepto?: string }

const positiveMoney = contractMoney.refine((value) => !value.startsWith('-') && /[1-9]/.test(value), 'El importe debe ser mayor a cero.')
const concept = z.string().trim().max(120, 'Usá hasta 120 caracteres.').optional().transform((value) => value || undefined)
const rows = <T extends z.ZodTypeAny>(row: T) =>
  z.array(row).min(1, 'Agregá al menos un importe.').max(MAX_IMPORTES, `Hasta ${MAX_IMPORTES} importes.`)

const withoutEmpty = <T extends { concepto?: string }>({ concepto, ...row }: T) => (concepto ? { ...row, concepto } : row)

export const interestSchema = z.object({
  fecha_liquidacion: contractDate,
  tasa: z.enum(TASAS_INTERES).default(TASA_POR_DEFECTO),
  importes: rows(z.object({ fecha: contractDate, monto: positiveMoney, concepto: concept })),
  adicional_titulo: adicionalSchema.optional(),
}).superRefine(({ fecha_liquidacion, importes }, context) => {
  // La misma regla que la API (contrato T-79): ningún importe posterior a la liquidación.
  importes.forEach(({ fecha }, index) => {
    if (fecha_liquidacion && fecha > fecha_liquidacion) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['importes', index, 'fecha'], message: 'La fecha no puede ser posterior a la de liquidación.' })
    }
  })
}).transform(({ fecha_liquidacion, tasa, importes, adicional_titulo }): InterestRequest => ({
  fecha_liquidacion, tasa, importes: importes.map(withoutEmpty), ...(adicional_titulo ? { adicional_titulo } : {}),
}))

export const updateSchema = z.object({
  serie: z.enum(offeredUpdateSeries, { message: 'Elegí la serie.' }),
  periodo_destino: contractMonth,
  importes: rows(z.object({ periodo: contractMonth, monto: positiveMoney, concepto: concept })),
}).transform(({ serie, periodo_destino, importes }): UpdateRequest => ({
  serie, periodo_destino, importes: importes.map(withoutEmpty),
}))

export const currencySchema = z.object({
  importes: rows(z.object({
    periodo: z.union([z.literal(''), contractMonth]), moneda: z.enum(currencyKeys).or(z.literal('')), monto: positiveMoney, concepto: concept,
  }).superRefine(({ periodo, moneda }, context) => {
    // La misma regla que la API (contrato T-234): el mes, la moneda o los dos.
    if (!periodo && !moneda) context.addIssue({ code: z.ZodIssueCode.custom, path: ['periodo'], message: 'Ingresá el mes o elegí la moneda.' })
  })),
}).transform(({ importes }): CurrencyRequest => ({
  importes: importes.map(({ periodo, moneda, ...row }) => ({
    ...withoutEmpty(row), ...(periodo ? { periodo } : {}), ...(moneda ? { moneda } : {}),
  })),
}))

const withoutId = <T extends { id: number }>(row: T): Omit<T, 'id'> => {
  const copy: Partial<T> = { ...row }
  delete copy.id
  return copy as Omit<T, 'id'>
}

/**
 * `tasa` falta en un borrador guardado antes de T-100: vale la tasa pasiva, como entonces. El adicional de la sentencia
 * (T-109) viaja solo prendido y con la tasa pasiva.
 */
export function parseInterest(draft: {
  fecha_liquidacion: string; tasa?: TasaInteres; importes: InterestRow[]; adicional?: AdicionalDraft
}) {
  const tasa = draft.tasa ?? TASA_POR_DEFECTO
  return interestSchema.safeParse({
    fecha_liquidacion: draft.fecha_liquidacion, tasa, importes: draft.importes.map(withoutId),
    adicional_titulo: adicionalParaValidar(draft.adicional, tasa === TASA_POR_DEFECTO),
  })
}

/** En modo demostración, Prism devuelve el ejemplo de la tasa de ARCA o el del adicional (contratos T-100 y T-109). */
export function interestExample(request: InterestRequest) {
  if (request.adicional_titulo) return 'adicional_titulo'
  return request.tasa && request.tasa !== TASA_POR_DEFECTO ? 'arca_resarcitorio' : undefined
}

export function parseUpdate(draft: { serie: UpdateSeries | ''; periodo_destino: string; importes: UpdateRow[] }) {
  return updateSchema.safeParse({ ...draft, importes: draft.importes.map(withoutId) })
}

export function parseCurrency(draft: { importes: CurrencyRow[] }) {
  return currencySchema.safeParse({ importes: draft.importes.map(withoutId) })
}

/** Lee una planilla de importes con fecha: `fecha`, `monto` y, si viene, `concepto`. */
export function importInterestRows(text: string) {
  return readCsvRows(text, ['fecha', 'monto'], ['concepto']).map((row) => ({
    fecha: fechaDePlanilla(row.fecha), monto: importeDePlanilla(row.monto), concepto: row.concepto?.trim() || '',
  }))
}

/** Lee una planilla de importes por mes: `periodo`, `monto` y, si viene, `concepto`. */
export function importUpdateRows(text: string) {
  return readCsvRows(text, ['periodo', 'monto'], ['concepto']).map((row) => ({
    periodo: periodoDePlanilla(row.periodo), monto: importeDePlanilla(row.monto), concepto: row.concepto?.trim() || '',
  }))
}

/** Lee una planilla de importes viejos: `periodo`, `monto` y, si vienen, `concepto` y `moneda`. */
export function importCurrencyRows(text: string): Omit<CurrencyRow, 'id'>[] {
  return readCsvRows(text, ['periodo', 'monto'], ['concepto', 'moneda']).map((row) => ({
    periodo: periodoDePlanilla(row.periodo), monto: importeDePlanilla(row.monto), concepto: row.concepto?.trim() || '',
    moneda: monedaDePlanilla(row.moneda ?? ''),
  }))
}

/** Errores de zod por ruta: `importes.2.monto`. */
export function issuesByPath(issues: z.ZodIssue[]) {
  return Object.fromEntries(issues.map(({ path, message }) => [path.join('.'), message]))
}

/** Agrega las filas leídas de la planilla; si la primera fila está vacía, la reemplaza. */
export function appendRows<Row extends { id: number; monto: string }>(rows: Row[], added: Omit<Row, 'id'>[]) {
  const kept = rows.length === 1 && !rows[0].monto ? [] : rows
  let next = Math.max(-1, ...kept.map(({ id }) => id)) + 1
  return [...kept, ...added.map((row) => ({ ...row, id: next++ }) as Row)].slice(0, MAX_IMPORTES)
}
