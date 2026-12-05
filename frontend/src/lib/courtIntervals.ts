import { z } from 'zod'
import type { components } from '../api/schema'
import { contractMonth } from './contractFields'

type Formula = components['schemas']['FormulaMovilidad']

/** Fórmulas que puede indicar una sentencia, en orden cronológico. */
export const courtFormulas = {
  ley_24463: 'Ley 24.463',
  badaro: 'Badaro',
  ley_26417: 'Ley 26.417',
  ley_27426: 'Ley 27.426',
  decretos_2020: 'Decretos de 2020',
  ley_27609: 'Ley 27.609',
  dnu_274_2024: 'DNU 274/2024',
} satisfies Partial<Record<Formula, string>>

/**
 * Nombre de cada fórmula que puede devolver la API. `titulo` (T-46, #105) es la regla que fija
 * la sentencia; se muestra en la evolución mensual, pero cargarla en un tramo queda para T-54 (#174).
 */
export const formulaNames = {
  legal: 'Fórmula legal',
  ...courtFormulas,
  titulo: 'Regla del título',
} satisfies Record<Formula, string>

/** Vigencia de cada fórmula, para orientar la carga (contrato T-26, #101). */
export const courtFormulaHints: Partial<Record<keyof typeof courtFormulas, string>> = {
  ley_24463: 'Fórmula legal de 04/1995 a 12/2008: sin ajustes hasta 08/2004 y después los aumentos por decreto.',
  badaro: 'CSJN, «Badaro» II (26/11/2007): solo entre 01/2002 y 12/2006, con el índice de salarios del INDEC.',
}

const badaroRange = { desde: '2002-01', hasta: '2006-12' }
const formulaKeys = Object.keys(courtFormulas) as [keyof typeof courtFormulas, ...(keyof typeof courtFormulas)[]]

export const courtIntervalSchema = z.object({
  desde: contractMonth,
  hasta: contractMonth,
  formula: z.string().pipe(z.enum(formulaKeys, {
    message: 'Elegí la fórmula indicada en la sentencia.',
  })),
}).refine(({ desde, hasta }) => desde <= hasta, {
  path: ['hasta'],
  message: 'El final del tramo debe ser igual o posterior al comienzo.',
}).superRefine(({ desde, hasta, formula }, context) => {
  if (formula !== 'badaro') return
  const message = 'Badaro rige solo entre 01/2002 y 12/2006.'
  if (desde < badaroRange.desde) context.addIssue({ code: z.ZodIssueCode.custom, path: ['desde'], message })
  if (hasta > badaroRange.hasta) context.addIssue({ code: z.ZodIssueCode.custom, path: ['hasta'], message })
})

export type CourtInterval = z.input<typeof courtIntervalSchema>
export type CourtIntervalRow = CourtInterval & { id: number }
