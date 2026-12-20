import { z } from 'zod'
import { contractDate, contractMonth, optionalNonNegativeMoney } from '../../lib/contractFields'
import { optionalZonaAustral } from '../garantias/zonaAustral'
import { contingencyExample, type ContingencyFields } from './contingencyRegime'
import { incomeBaseSchema } from './incomeBase'
import { conProfesional } from '../reciprocidad/otrasCajasDraft'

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
  /** Zona de residencia (contrato T-76): suma la bonificación al cobro del mes. Vacío no viaja. */
  zona_austral: optionalZonaAustral,
}).refine(({ fecha_invalidez, afiliado }) => fecha_invalidez >= afiliado.fecha_nacimiento, {
  path: ['fecha_invalidez'], message: 'La fecha de invalidez debe ser igual o posterior al nacimiento.',
}).transform(({ otras_prestaciones, zona_austral, ...details }) => ({
  ...details,
  ...(otras_prestaciones === undefined ? {} : { otras_prestaciones }),
  ...(zona_austral ? { zona_austral } : {}),
}))

export const retiroDraftSchema = z.object({ details: retiroDetailsSchema, income: incomeBaseSchema })
  .transform(({ details, income }) => ({ ...details, ...income }))

/** Ejemplo del contrato que Prism devuelve para la solicitud (sin él, el primero). */
export function retiroExample(body: ContingencyFields & { otras_prestaciones?: string; zona_austral?: string; otras_cajas?: { caja: string }[] }) {
  const regimen = contingencyExample(body)
  if (regimen) return regimen
  if (conProfesional(body.otras_cajas)) return 'caja_profesional'
  if (body.zona_austral) return 'zona_austral'
  if (body.otras_prestaciones !== undefined) return 'con_otra_prestacion'
  return undefined
}
