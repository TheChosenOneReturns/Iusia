import { z } from 'zod'
import { contractMoney } from '../../lib/contractFields'
import { paySchema, type PayInput } from '../caso/caseDraft'

export const contributorLabels = {
  regular: 'Aportante regular',
  irregular_con_derecho: 'Aportante irregular con derecho',
} as const

const contributorSchema = z.object({
  condicion_aportante: z.enum(['regular', 'irregular_con_derecho'], { message: 'Seleccioná la condición del aportante.' }),
})

export const incomeBaseSchema = z.discriminatedUnion('mode', [
  contributorSchema.extend({
    mode: z.literal('mensual'),
    criterio_actualizacion: z.enum(['oficial', 'judicial_isbic']),
    remuneraciones: z.array(paySchema).min(1, 'Agregá al menos una remuneración.'),
  }),
  contributorSchema.extend({ mode: z.literal('simulacion'), ingreso_base: contractMoney }),
]).transform((fields) => ({
  condicion_aportante: fields.condicion_aportante,
  ...(fields.mode === 'mensual'
    ? { criterio_actualizacion: fields.criterio_actualizacion, remuneraciones: fields.remuneraciones }
    : { ingreso_base: fields.ingreso_base }),
}))

export type IncomeBaseDraft = {
  mode: 'mensual' | 'simulacion'
  condicion_aportante: '' | keyof typeof contributorLabels
  criterio_actualizacion: 'oficial' | 'judicial_isbic'
  ingreso_base: string
  remuneraciones: (PayInput & { id: number })[]
}

export const emptyIncomeBase: IncomeBaseDraft = {
  mode: 'mensual',
  condicion_aportante: '',
  criterio_actualizacion: 'oficial',
  ingreso_base: '',
  remuneraciones: [],
}
