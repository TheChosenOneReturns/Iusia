import type { components } from '../../api/schema'

/** Las partes del expediente, en su orden (DESIGN.md §16.2). Aparte, para nombrarlas sin traer los resultados. */
export const sectionTitles = {
  haber: 'Haber inicial',
  retiro: 'Retiro por invalidez',
  pension: 'Pensión por fallecimiento',
  comparativo: 'Escenarios comparados',
  movilidad: 'Movilidad',
  liquidacion: 'Liquidación de sentencia',
} as const

export type SectionKey = keyof typeof sectionTitles

/** Cada sección, con el nombre que tiene en el contrato (`SeccionDelExpediente`, T-213). */
export const seccionDelContrato: Record<components['schemas']['SeccionDelExpediente'], SectionKey> = {
  haber_inicial: 'haber', retiro_invalidez: 'retiro', pension: 'pension', comparativo: 'comparativo', movilidad: 'movilidad', liquidacion: 'liquidacion',
}
