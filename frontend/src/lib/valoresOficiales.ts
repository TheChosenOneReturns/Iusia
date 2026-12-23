import type { components } from '../api/schema'
import { formatDecimal, formatIsoDate, formatPeriodo, formatPesos } from './format'

/** Los valores de tablas oficiales que usó un paso (B-12), como los escriben la pantalla, el papel y las planillas. */
export type Insumo = components['schemas']['InsumoOficial']
export type ValorOficial = components['schemas']['ValorOficial']

const mesODia = (clave: string) => (clave.length === 7 ? formatPeriodo(clave) : formatIsoDate(clave))

/** El mes o el día de un valor, o desde cuándo y hasta cuándo rigió. */
export const lapso = ({ desde, hasta }: ValorOficial) => (hasta ? `${mesODia(desde)} a ${mesODia(hasta)}` : mesODia(desde))

export function importe(valor: string, unidad: Insumo['unidad']) {
  if (unidad === 'pesos') return formatPesos(valor)
  return unidad === 'porcentaje' ? `${formatDecimal(valor)} %` : formatDecimal(valor)
}

/** La norma y la fuente que valen para todos los valores del dato. */
export const origen = ({ norma, fuente }: Insumo) => [norma, fuente].filter(Boolean).join(' · ')

/** Todos los valores en un renglón: «11/2023: 37.328,43; 12/2023 a 02/2024: 46.462,02». */
export const valoresEnTexto = ({ unidad, valores }: Insumo) =>
  valores.map((v) => `${lapso(v)}: ${importe(v.valor, unidad)}${v.norma ? ` (${v.norma})` : ''}`).join('; ')
