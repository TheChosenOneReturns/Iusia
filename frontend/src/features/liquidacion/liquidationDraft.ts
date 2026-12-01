import { z } from 'zod'
import type { components } from '../../api/schema'
import { contractDate, contractMoney, contractMonth } from '../../lib/contractFields'
import { courtIntervalSchema } from '../../lib/courtIntervals'
import { readCsvRows } from '../../lib/readCsvRows'

const paymentSchema = z.object({
  periodo: contractMonth,
  monto: contractMoney.refine(
    (value) => !value.startsWith('-') || !/[1-9]/.test(value),
    'El haber percibido debe ser mayor o igual a cero.',
  ),
})

export type PaymentInput = z.input<typeof paymentSchema>
export type LiquidationRequest = components['schemas']['LiquidacionSolicitud']
export type LiquidationResult = components['schemas']['LiquidacionResultado']

export const liquidationSchema = z.object({
  periodo_alta: contractMonth,
  fecha_reclamo: contractDate,
  fecha_liquidacion: contractDate,
  haber_inicial_judicial: contractMoney.refine(
    (value) => !value.startsWith('-') && /[1-9]/.test(value),
    'El haber inicial judicial debe ser mayor a cero.',
  ),
  cobrado: z.array(paymentSchema).min(1, 'Agregá al menos un haber percibido.'),
  incluir_aguinaldo: z.boolean(),
  tope_declarado_inconstitucional: z.boolean(),
  tramos_sentencia: z.array(courtIntervalSchema),
}).refine(({ fecha_reclamo, fecha_liquidacion }) => fecha_reclamo <= fecha_liquidacion, {
  path: ['fecha_liquidacion'],
  message: 'La fecha de liquidación debe ser igual o posterior al reclamo.',
})

export function importPayments(text: string): PaymentInput[] {
  return readCsvRows(text, ['periodo', 'monto']).map((row, index) => {
    const parsed = paymentSchema.safeParse(row)
    if (!parsed.success) {
      throw new Error(`Fila de haberes ${index + 1}: ${parsed.error.issues[0].message}`)
    }
    return parsed.data
  })
}
