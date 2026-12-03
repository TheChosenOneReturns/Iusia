import { paySchema, serviceSchema, type PayInput, type ServiceInput } from './caseDraft'

export type DocumentLine = { page: number; text: string }
export type DocumentRow<T> = { page: number; label: string; row: T }
export type PendingDocumentRow = { page: number; label: string; reason: string }
export type HistoryDocument = {
  services: DocumentRow<ServiceInput>[]
  payments: DocumentRow<PayInput>[]
  warnings: string[]
  pending: PendingDocumentRow[]
}

type Section = 'unknown' | 'summary' | 'employment' | 'old' | 'monthly' | 'other'

const summaryTitle = /^resumen (?:de (?:la )?)?historia laboral\b/
const summaryColumns = /^razon social\b.*\bcuit\s*\/\s*cuenta\b.*\bdesde\b.*\bhasta\b/
const employment = /^(?:relacion laboral\b|razon social\b.*\bcuit\b.*\bfecha alta\b.*\bfecha baja\b)/
const old = /^(?:aportes en relacion de dependencia anteriores\b|razon social\b.*\bcuenta\b.*\bmeses trabajados\b)/
const monthlyTitle = /^aportes en relacion de dependencia posteriores\b/
const monthlyColumns = /^razon social\b.*\bcuit\b.*\bperiodo\b.*\bdias\b.*\bhoras\b.*\brem\b.*\bs a c\b/
const monthlySubcolumns = /\btotal (?:rem )?imp ss (?:rem )?reg esp\b/
const otherSection = /^(?:(?:historico de )?autonomos|monotributo(?: social\s*\/\s*efector social)?|padron unico contribuyente(?: \(puc\))?|detalle de pagos(?:\s*\/\s*transferencia)?|plan de pagos|reconocimientos provinciales)$/
const sacPending = 'Tiene aguinaldo (SAC). Verificá la remuneración imponible sin ese concepto.'
const unknownSummaryRegime = /\b(?:autonom[oa]s?|monotribut\w*|desempleo)\b/
const summaryRow = /^(.+?)\s+(?:\d{2}\s*-\s*\d{8}\s*-\s*\d|\d{6,11})\s+(\d{1,2}\s*\/\s*\d{4})\s+(\d{1,2}\s*\/\s*\d{4})$/
const summaryCandidate = /^(.+?)\s+(?:\d{2}\s*-\s*\d{8}\s*-\s*\d|\d{6,11})\s+\d{1,2}\s*\/\s*\d{4}(?:\s|$)/
const monthlyRow = /^(.+?)\s+(?:\d{2}\s*-\s*\d{8}\s*-\s*\d|\d{11})\s+(\S+(?:\s+\S+)?)\s+(\d{1,2}\s*\/\s*\d{4})\s+(\d{1,2})\s+(\d{1,4})\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)$/
const monthlyCandidate = /^(.+?)\s+(?:\d{2}\s*-\s*\d{8}\s*-\s*\d|\d{11})\s+(?:\S+\s+){0,2}(\d{1,2}\s*\/\s*\d{4})(?:\s|$)/

function normalizeWords(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[.:]/g, ' ')
    .toLowerCase().replace(/\s+/g, ' ').trim()
}

function classifySection(header: string): Section | undefined {
  if (summaryTitle.test(header) || summaryColumns.test(header)) return 'summary'
  if (employment.test(header)) return 'employment'
  if (old.test(header)) return 'old'
  if (monthlyTitle.test(header) || monthlyColumns.test(header)) return 'monthly'
  if (otherSection.test(header)) return 'other'
}

function parseMonth(value: string) {
  const [month, year] = value.split('/').map((part) => part.trim())
  const number = Number(month)
  return number >= 1 && number <= 12 && Number(year) >= 1000
    ? year + '-' + month.padStart(2, '0')
    : undefined
}

function lastDay(period: string) {
  const [year, month] = period.split('-').map(Number)
  return period + '-' + new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function parseAmount(value: string) {
  if (/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{2}$/.test(value)) {
    return value.replaceAll('.', '').replace(',', '.')
  }
  if (/^\d+\.\d{2}$/.test(value)) return value
  return undefined
}

function isZero(amount: string) {
  return /^0+\.00$/.test(amount)
}

/** Lee las tablas identificables en la Historia Laboral de ANSES. Una fila dudosa queda fuera del caso. */
export function parseDocumentHistory(lines: readonly DocumentLine[]): HistoryDocument {
  const result: HistoryDocument = { services: [], payments: [], warnings: [], pending: [] }
  const recognized = new Set<Section>()
  let section: Section = 'unknown'
  let confirmedColumns = false


  function pending(page: number, label: string, reason: string) {
    result.pending.push({ page, label, reason })
  }

  for (const { page, text: rawText } of lines) {
    const text = rawText.replace(/[‐‑‒–—−]/g, '-').replace(/\s+/g, ' ').trim()
    if (!text) continue
    const header = normalizeWords(text)

    const identified = classifySection(header)
    if (identified) {
      if (section !== identified) confirmedColumns = false
      section = identified
      recognized.add(identified)
      if (section === 'monthly' && monthlySubcolumns.test(header)) confirmedColumns = true
      continue
    }

    if (section === 'summary') {
      const parts = text.match(summaryRow)
      if (!parts) {
        const candidate = text.match(summaryCandidate)
        if (candidate) pending(page, candidate[1], 'Fechas del resumen incompletas o ilegibles.')
        continue
      }
      const [, label, start, end] = parts
      const desde = parseMonth(start)
      const hasta = parseMonth(end)
      if (unknownSummaryRegime.test(normalizeWords(label))) {
        pending(page, label, 'El resumen no permite confirmar el tipo de servicio para este registro.')
        continue
      }
      const validated = serviceSchema.safeParse({
        desde: desde && desde + '-01',
        hasta: hasta && lastDay(hasta),
        tipo: 'dependencia',
        con_aportes: false,
      })
      if (validated.success) {
        result.services.push({ page, label, row: validated.data })
      } else {
        pending(page, label, 'Fechas del resumen inválidas o fuera de orden.')
      }
    } else if (section === 'monthly') {
      if (monthlySubcolumns.test(header)) {
        confirmedColumns = true
        continue
      }
      const parts = text.match(monthlyRow)
      if (!parts) {
        const candidate = text.match(monthlyCandidate)
        if (candidate) pending(page, candidate[1] + ' · ' + candidate[2], 'No se pudieron separar todas las columnas de la remuneración.')
        continue
      }
      const [, employer, code, period, days, , totalRaw, wageRaw, specialRaw, sacRaw] = parts
      const label = employer + ' · ' + period
      if (!confirmedColumns) {
        pending(page, label, 'Falta el encabezado que identifica la remuneración imponible.')
        continue
      }
      const amounts = [totalRaw, wageRaw, specialRaw, sacRaw].map(parseAmount)
      const [total, wage, special, sac] = amounts
      const validated = paySchema.safeParse({ periodo: parseMonth(period), monto: wage, tipo: 'dependencia' })
      if (!/^C(?: A)?$/i.test(code) || Number(days) > 31 || !total || !wage || !special || !sac || !validated.success) {
        pending(page, label, 'Período, tipo de registro o importes ilegibles o no reconocidos.')
      } else if (!isZero(sac)) {
        pending(page, label, sacPending)
      } else if (!isZero(special)) {
        pending(page, label, 'Informa remuneración de un régimen especial. Verificá qué importe corresponde al caso.')
      } else if (isZero(wage)) {
        pending(page, label, 'La remuneración imponible de Seguridad Social figura en cero.')
      } else {
        result.payments.push({ page, label, row: validated.data })
      }
    }
  }

  if (result.services.length) {
    result.warnings.push('El resumen informa meses. Para cada servicio se propusieron el primer día del mes de inicio y el último día del mes de fin. Confirmá las fechas y si hubo aportes en el paso Servicios.')
  }
  if (recognized.has('employment') || recognized.has('old')) {
    result.warnings.push('Las altas y bajas registrales y los aportes históricos anteriores a julio de 1994 se deben revisar por separado.')
  }
  if (result.payments.length) {
    result.warnings.push('Las remuneraciones propuestas provienen de la columna REM. IMP. SS. Se conservaron las filas separadas por empleador, incluso cuando coinciden en el mismo mes.')
  }
  if (recognized.has('other')) {
    result.warnings.push('Las altas, categorías y pagos de autónomos o monotributo se deben revisar por separado de las remuneraciones en relación de dependencia.')
  }
  const sacCount = result.pending.filter(({ reason }) => reason === sacPending).length
  if (sacCount) {
    result.warnings.push('Filas con aguinaldo (SAC) pendientes de verificar: ' + sacCount + '.')
  }
  if (result.pending.length) {
    result.warnings.push('Filas sin incorporar para revisión: ' + result.pending.length + '.')
  }
  if (!result.services.length && !result.payments.length) {
    result.warnings.push('No se encontraron filas compatibles. Si es una foto, probá con la página completa y los encabezados visibles.')
  }
  return result
}
