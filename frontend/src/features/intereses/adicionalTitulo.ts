import { z } from 'zod'
import type { components } from '../../api/schema'
import { contractDate } from '../../lib/contractFields'

export type AdicionalTitulo = components['schemas']['AdicionalTitulo']

/**
 * El adicional mensual que ordena una sentencia sobre la tasa pasiva (contrato T-109, issue #290), como lo escribe la
 * persona. `activo` lo prende; apagado, la solicitud no lleva `adicional_titulo`.
 */
export type AdicionalDraft = { activo: boolean; porcentaje: string; sentencia: string; desde: string }

export const adicionalVacio: AdicionalDraft = { activo: false, porcentaje: '1', sentencia: '', desde: '' }

/** El paso de la trazabilidad que la API suma con el adicional (T-110). */
export const PASO_ADICIONAL = 'Adicional que ordena la sentencia'

/** Las mismas reglas que la API: porcentaje mayor que 0 y hasta 10, con hasta cuatro decimales, y la sentencia citada. */
export const adicionalSchema = z.object({
  porcentaje: z.string().trim().transform((value) => value.replace(',', '.'))
    .pipe(z.string().regex(/^\d{1,2}(\.\d{1,4})?$/, 'Escribí el porcentaje mensual, por ejemplo 1 o 0,5.'))
    .refine((value) => /[1-9]/.test(value) && (Number(value) <= 10), 'El adicional va de más de 0 hasta 10 % por mes.'),
  sentencia: z.string().trim().min(3, 'Citá la sentencia que ordena el adicional.').max(300, 'Usá hasta 300 caracteres.'),
  desde: z.union([z.literal(''), contractDate]),
}).transform(({ porcentaje, sentencia, desde }): AdicionalTitulo => ({
  porcentaje_mensual: porcentaje, sentencia, ...(desde ? { desde } : {}),
}))

/** El borrador que viaja a validar: solo si está prendido y la tasa es la pasiva, la única que lo admite. */
export function adicionalParaValidar(adicional: AdicionalDraft | undefined, tasaPasiva: boolean) {
  if (!adicional?.activo || !tasaPasiva) return undefined
  const { porcentaje, sentencia, desde } = adicional
  return { porcentaje, sentencia, desde }
}
