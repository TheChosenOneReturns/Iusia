/**
 * Utilidades puras de presentación para montos en pesos, fechas ISO y períodos.
 *
 * REGLA DE DOMINIO (AGENTS.md):
 * Este módulo NUNCA realiza cálculos previsionales ni aritmética sobre montos.
 * Cuando recibe un Decimal serializado como string ("1253182.22"), formatea
 * parte entera y centavos como texto para evitar imprecisiones IEEE-754.
 */

const DECIMAL_STRING_PATTERN = /^(-)?(\d+)(?:\.(\d+))?$/
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const PERIODO_PATTERN = /^(\d{4})-(\d{2})$/

const numberFormatter = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function groupThousands(digits: string): string {
  const normalized = digits.replace(/^0+(?=\d)/, '')
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** «1 mes», «3 meses»: la cantidad con la palabra que le toca. */
export const contar = (cantidad: number, uno: string, varios: string) => `${cantidad} ${cantidad === 1 ? uno : varios}`

export function formatPesos(amount: string | number): string {
  if (typeof amount === 'string') {
    const trimmed = amount.trim()
    const match = DECIMAL_STRING_PATTERN.exec(trimmed)
    if (match) {
      const sign = match[1] ? '-' : ''
      const integerPart = groupThousands(match[2])
      const rawFraction = match[3] ?? ''
      const fractionPart = (rawFraction + '00').slice(0, 2)
      return `${sign}$ ${integerPart},${fractionPart}`
    }
  }

  if (typeof amount === 'number' && Number.isFinite(amount)) {
    const sign = amount < 0 ? '-' : ''
    return `${sign}$ ${numberFormatter.format(Math.abs(amount))}`
  }

  return 'Indeterminado'
}

export function formatIsoDate(isoDate: string): string {
  const match = ISO_DATE_PATTERN.exec(isoDate.trim())
  if (!match) {
    return isoDate
  }
  const [, year, month, day] = match
  return `${day}/${month}/${year}`
}

export function formatPeriodo(periodo: string): string {
  const match = PERIODO_PATTERN.exec(periodo.trim())
  if (!match) {
    return periodo
  }
  const [, year, month] = match
  return `${month}/${year}`
}

/**
 * Un `Decimal` del contrato como texto argentino, con todos sus decimales: «2022244.09» → «2.022.244,09». Para
 * índices y coeficientes, que no se redondean a centavos. Si no es un decimal, lo devuelve como llegó.
 */
export function formatDecimal(value: string): string {
  const match = DECIMAL_STRING_PATTERN.exec(value.trim())
  if (!match) return value
  const [, sign = '', integer, fraction] = match
  return `${sign}${groupThousands(integer)}${fraction ? `,${fraction}` : ''}`
}

const NOMBRES_DE_MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** «octubre de 2026», para leer; en las tablas y en lo que se copia va `formatPeriodo`. */
export function formatMesLargo(periodo: string): string {
  const [anio, mes] = periodo.split('-')
  const nombre = NOMBRES_DE_MESES[Number(mes) - 1]
  return anio && nombre ? `${nombre} de ${anio}` : periodo
}
