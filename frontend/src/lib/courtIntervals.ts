import { z } from 'zod'
import type { components } from '../api/schema'
import { contractMonth } from './contractFields'

type Formula = components['schemas']['FormulaMovilidad']

export const courtFormulas = {
  ley_26417: 'Ley 26.417',
  ley_27426: 'Ley 27.426',
  decretos_2020: 'Decretos de 2020',
  ley_27609: 'Ley 27.609',
  dnu_274_2024: 'DNU 274/2024',
} satisfies Partial<Record<Formula, string>>

export const formulaNames = {
  legal: 'Fórmula legal',
  ley_24463: 'Ley 24.463',
  badaro: 'Badaro',
  ...courtFormulas,
} satisfies Record<Formula, string>

export const courtIntervalSchema = z.object({
  desde: contractMonth,
  hasta: contractMonth,
  formula: z.string().pipe(z.enum(['ley_26417', 'ley_27426', 'decretos_2020', 'ley_27609', 'dnu_274_2024'], {
    message: 'Elegí la fórmula indicada en la sentencia.',
  })),
}).refine(({ desde, hasta }) => desde <= hasta, {
  path: ['hasta'],
  message: 'El final del tramo debe ser igual o posterior al comienzo.',
})

export type CourtInterval = z.input<typeof courtIntervalSchema>
export type CourtIntervalRow = CourtInterval & { id: number }
