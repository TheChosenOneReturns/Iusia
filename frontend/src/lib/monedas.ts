import type { components } from '../api/schema'
import { formatDecimal, formatPeriodo, formatPesos } from './format'
import { claveDePlanilla } from './readCsvRows'

export type Currency = components['schemas']['Moneda']
type ImporteOriginal = components['schemas']['ImporteOriginal']

interface CurrencyInfo {
  name: string
  when: string
  /** Va delante del importe: «A 3.500,00». */
  symbol: string
  /** El primer y el último mes en que rigió. Junio de 1985 tiene dos monedas. */
  from: string
  to: string
  /** Cómo la escribe una planilla. */
  aliases: readonly string[]
}

/** Las monedas del contrato T-234, de la más reciente a la más antigua. */
export const currencies: Record<Currency, CurrencyInfo> = {
  australes: { name: 'australes', when: '1985 a 1991', symbol: 'A', from: '1985-06', to: '1991-12', aliases: ['australes', 'austral', 'a', '₳'] },
  pesos_argentinos: { name: 'pesos argentinos', when: '1983 a 1985', symbol: '$a', from: '1983-06', to: '1985-06', aliases: ['pesos_argentinos', 'peso_argentino', '$a'] },
  pesos_ley: { name: 'pesos ley', when: '1970 a 1983', symbol: '$ ley', from: '1970-01', to: '1983-05', aliases: ['pesos_ley', 'peso_ley', '$_ley', '$ley', 'pesos_ley_18.188'] },
  pesos_moneda_nacional: { name: 'pesos moneda nacional', when: 'hasta 1969', symbol: 'm$n', from: '1881-11', to: '1969-12', aliases: ['pesos_moneda_nacional', 'peso_moneda_nacional', 'm$n'] },
  pesos: { name: 'pesos', when: 'desde 1992', symbol: '$', from: '1992-01', to: '9999-12', aliases: ['pesos', 'peso', '$'] },
}

/**
 * El aviso del haber cuando una remuneración anterior a 1992 parece cargada en la moneda de su época (T-235). La API lo
 * manda entre las advertencias; con el importe mal, tiene que verse sin abrir nada.
 */
export const avisoDeMonedaAnterior = (advertencias: readonly string[]) =>
  advertencias.find((aviso) => aviso.includes('en la moneda de su época'))

export const currencyKeys = Object.keys(currencies) as [Currency, ...Currency[]]

/** «Pesos argentinos». */
export const nombreDeMoneda = (moneda: Currency) => currencies[moneda].name[0].toUpperCase() + currencies[moneda].name.slice(1)

/** Las opciones del formulario, con los años a la vista. `''` es la moneda del mes, y la pone la API. */
export const currencyLabels = Object.fromEntries(currencyKeys.map((key) =>
  [key, `${nombreDeMoneda(key)} (${currencies[key].when})`])) as Record<Currency | '', string>

/** La moneda como la escribe una planilla. Vacía, `''`. */
export function monedaDePlanilla(value: string): Currency | '' {
  const clave = claveDePlanilla(value)
  if (!clave) return ''
  const moneda = currencyKeys.find((key) => currencies[key].aliases.includes(clave))
  if (!moneda) throw new Error(`No reconocemos la moneda «${value.trim()}». Usá ${currencyKeys.map((key) => currencies[key].name).join(', ')}.`)
  return moneda
}

/** «A 3.500,00»: un importe con el signo de su moneda. */
export function formatEnMoneda(monto: string, moneda: Currency | '' = 'pesos') {
  return formatPesos(monto).replace('$', () => currencies[moneda || 'pesos'].symbol)
}

/** Lo que se cargó en un mes, tal como llegó: «A 150,00 + $a 80.000,00». */
export const formatOriginales = (originales: readonly ImporteOriginal[]) =>
  originales.map(({ remuneracion, moneda }) => formatEnMoneda(remuneracion, moneda)).join(' + ')

/** Un valor en pesos sin redondear, con todos sus decimales: «$ 0,0027». */
export const formatPesosExacto = (valor: string) => `$ ${formatDecimal(valor)}`

// --- La moneda de cada remuneración (T-239) ---

/** El único mes con dos monedas: hasta el 14 pesos argentinos y desde el 15 australes. */
export const FALTA_LA_MONEDA = 'Elegí la moneda: en junio de 1985 cambió el día 15.'

const esMes = (periodo: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)

/** Una fila del libro de remuneraciones, con lo que importa para su moneda. */
export interface FilaConMoneda {
  periodo: string
  tipo?: string
  /** Sin el campo, pesos. `''` es una moneda que falta elegir. */
  moneda?: Currency | ''
}

/** Las monedas que rigieron algún día del mes, de la más antigua a la más reciente. */
export const monedasDelMes = (periodo: string) =>
  currencyKeys.filter((key) => currencies[key].from <= periodo && periodo <= currencies[key].to).reverse()

/** Si la fila puede estar en una moneda anterior. La renta de un autónomo ya va a valores del cese. */
export const llevaMoneda = ({ periodo, tipo }: FilaConMoneda) => tipo !== 'autonomo' && esMes(periodo) && periodo < '1992-01'

/** La del mes o `''` si hay que elegir entre dos. */
function monedaDelMes(periodo: string): Currency | '' {
  const [moneda, ...otras] = monedasDelMes(periodo)
  return otras.length > 0 || !moneda ? '' : moneda
}

/**
 * Suma la moneda a un cambio del mes o del tipo de una fila. Una fila nueva toma la de su mes; una que ya estaba en
 * pesos sigue en pesos, porque su importe se cargó así. Desde 1992 no va.
 */
export function conSuMoneda<T extends FilaConMoneda>(fila: T, cambio: Partial<T>): Partial<T> {
  if ('moneda' in cambio || !('periodo' in cambio || 'tipo' in cambio)) return cambio
  const nueva = { ...fila, ...cambio }
  if (!llevaMoneda(nueva)) return fila.moneda === undefined ? cambio : { ...cambio, moneda: undefined }
  const sigue = fila.moneda === 'pesos' || (fila.moneda ? monedasDelMes(nueva.periodo).includes(fila.moneda) : fila.moneda === undefined && llevaMoneda(fila))
  return sigue ? cambio : { ...cambio, moneda: monedaDelMes(nueva.periodo) }
}

/** Las que van en pesos sin que nadie lo haya dicho: un borrador anterior o una planilla sin esa columna. */
export const sinDecirSuMoneda = (fila: FilaConMoneda) => llevaMoneda(fila) && fila.moneda === undefined

/** Les pone a esas filas la moneda de su mes. */
export const enLaMonedaDeSuMes = <T extends FilaConMoneda>(filas: readonly T[]): T[] =>
  filas.map((fila) => sinDecirSuMoneda(fila) ? { ...fila, moneda: monedaDelMes(fila.periodo) } : fila)

/** El problema de la moneda de una fila, si tiene. */
export function problemaDeMoneda(fila: FilaConMoneda): string | undefined {
  if (fila.moneda === undefined || fila.moneda === 'pesos') return undefined
  if (fila.moneda === '') return FALTA_LA_MONEDA
  if (fila.tipo === 'autonomo') return 'La renta de un autónomo va en pesos, a valores del cese.'
  if (!esMes(fila.periodo) || monedasDelMes(fila.periodo).includes(fila.moneda)) return undefined
  return `En ${formatPeriodo(fila.periodo)} no regían los ${currencies[fila.moneda].name}.`
}
