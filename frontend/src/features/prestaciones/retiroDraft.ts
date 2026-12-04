import { z } from 'zod'
import { contractDate, contractMonth, optionalNonNegativeMoney } from '../../lib/contractFields'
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
  /** Concurrencia de haberes (contrato T-44): solo entra en el H del bono. Vacío no viaja. */
  otras_prestaciones: optionalNonNegativeMoney,
}).refine(({ fecha_invalidez, afiliado }) => fecha_invalidez >= afiliado.fecha_nacimiento, {
  path: ['fecha_invalidez'], message: 'La fecha de invalidez debe ser igual o posterior al nacimiento.',
}).transform(({ otras_prestaciones, ...details }) => otras_prestaciones === undefined ? details : { ...details, otras_prestaciones })

export const retiroDraftSchema = z.object({ details: retiroDetailsSchema, income: incomeBaseSchema })
  .transform(({ details, income }) => ({ ...details, ...income }))
