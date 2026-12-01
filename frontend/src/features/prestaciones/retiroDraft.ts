import { z } from 'zod'
import { contractDate, contractMonth } from '../../lib/contractFields'
import { incomeBaseSchema } from './incomeBase'

export const retiroDetailsSchema = z.object({
  periodo_alta: contractMonth,
  fecha_invalidez: contractDate,
  porcentaje_incapacidad: z.string().trim()
    .regex(/^\d+(?:[.,]\d+)?$/, 'Ingresá un porcentaje de 0 a 100.')
    .transform((value) => value.replace(',', '.'))
    .refine((value) => Number(value) <= 100, 'Ingresá un porcentaje de 0 a 100.'),
  afiliado: z.object({
    sexo: z.enum(['mujer', 'varon'], { message: 'Seleccioná el sexo informado para el cálculo.' }),
    fecha_nacimiento: contractDate,
  }),
}).refine(({ fecha_invalidez, afiliado }) => fecha_invalidez >= afiliado.fecha_nacimiento, {
  path: ['fecha_invalidez'], message: 'La fecha de invalidez debe ser igual o posterior al nacimiento.',
})

export const retiroDraftSchema = z.object({ details: retiroDetailsSchema, income: incomeBaseSchema })
  .transform(({ details, income }) => ({ ...details, ...income }))
