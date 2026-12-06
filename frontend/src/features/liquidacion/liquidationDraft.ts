import { z } from 'zod'
import type { components } from '../../api/schema'
import { contractDate, contractMoney, contractMonth, optionalNonNegativeMoney } from '../../lib/contractFields'
import { courtIntervalSchema, type CourtIntervalRow } from '../../lib/courtIntervals'
import { importeDePlanilla, periodoDePlanilla, readCsvRows } from '../../lib/readCsvRows'

export const paymentSchema = z.object({
  periodo: contractMonth,
  monto: contractMoney.refine(
    (value) => !value.startsWith('-') || !/[1-9]/.test(value),
    'El haber percibido debe ser mayor o igual a cero.',
  ),
  // Aparte del haber ordinario (contrato T-46): vacío no viaja; cero sí.
  suplemento: optionalNonNegativeMoney,
  subsidios: optionalNonNegativeMoney,
})

const recognizedPaymentSchema = z.object({
  periodo: contractMonth,
  monto: contractMoney.refine(
    (value) => !value.startsWith('-') && /[1-9]/.test(value),
    'El pago reconocido debe ser mayor a cero.',
  ),
  concepto: z.string().trim().min(1, 'Indicá qué se pagó: reajuste administrativo, pago parcial o acuerdo.'),
})

export type PaymentInput = z.input<typeof paymentSchema>
export type RecognizedPaymentInput = z.input<typeof recognizedPaymentSchema>
export type PaymentRow = PaymentInput & { id: number }
export type RecognizedPaymentRow = RecognizedPaymentInput & { id: number }
export type LiquidationRequest = components['schemas']['LiquidacionSolicitud']
export type LiquidationResult = components['schemas']['LiquidacionResultado']

/** Montos que se cobran aparte del haber y tienen su columna en el libro de haberes percibidos. */
export const separateAmounts = ['suplemento', 'subsidios'] as const
export type SeparateAmount = (typeof separateAmounts)[number]

/**
 * Borrador de la pantalla. Los campos de T-54 son opcionales porque un caso guardado antes no los trae.
 * `registrar` dice qué columnas aparte del haber se cargan: una columna apagada no valida ni viaja.
 */
export type LiquidationDraft = Omit<LiquidationRequest, 'cobrado' | 'tramos_sentencia' | 'pagos_reconocidos'> & {
  cobrado: PaymentRow[]
  tramos_sentencia: CourtIntervalRow[]
  registrar?: Partial<Record<SeparateAmount, boolean>>
  pagos_reconocidos?: RecognizedPaymentRow[]
}

/** La solicitud sin lo vacío: los tramos, los pagos reconocidos y `fallo_abarca_subsidios` viajan solo si hay algo. */
function toRequest({ tramos_sentencia, pagos_reconocidos, fallo_abarca_subsidios, ...body }: {
  tramos_sentencia: LiquidationRequest['tramos_sentencia'] & object
  pagos_reconocidos: LiquidationRequest['pagos_reconocidos'] & object
  fallo_abarca_subsidios: boolean
} & Omit<LiquidationRequest, 'tramos_sentencia' | 'pagos_reconocidos' | 'fallo_abarca_subsidios'>): LiquidationRequest {
  return {
    ...body,
    cobrado: body.cobrado.map((payment) => Object.fromEntries(
      Object.entries(payment).filter(([, value]) => value !== undefined),
    ) as LiquidationRequest['cobrado'][number]),
    ...(tramos_sentencia.length > 0 ? { tramos_sentencia } : {}),
    ...(fallo_abarca_subsidios ? { fallo_abarca_subsidios } : {}),
    ...(pagos_reconocidos.length > 0 ? { pagos_reconocidos } : {}),
  }
}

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
  fallo_abarca_subsidios: z.boolean(),
  pagos_reconocidos: z.array(recognizedPaymentSchema),
}).refine(({ fecha_reclamo, fecha_liquidacion }) => fecha_reclamo <= fecha_liquidacion, {
  path: ['fecha_liquidacion'],
  message: 'La fecha de liquidación debe ser igual o posterior al reclamo.',
}).superRefine(({ cobrado, pagos_reconocidos }, context) => {
  // Cada pago se descuenta de la diferencia de un mes percibido, y uno solo por mes (contrato T-46).
  const months = new Set(cobrado.map(({ periodo }) => periodo))
  const seen = new Set<string>()
  pagos_reconocidos.forEach(({ periodo }, index) => {
    const path = ['pagos_reconocidos', index, 'periodo']
    if (!months.has(periodo)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path, message: 'Ese mes no está entre los haberes percibidos.' })
    } else if (seen.has(periodo)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path, message: 'Ya hay un pago reconocido en ese mes.' })
    }
    seen.add(periodo)
  })
}).transform(toRequest)

/** Valida el borrador tal como se ve: lo que está en una columna apagada no cuenta. */
export function parseLiquidation({ registrar = {}, pagos_reconocidos = [], fallo_abarca_subsidios, ...draft }: LiquidationDraft) {
  return liquidationSchema.safeParse({
    ...draft,
    cobrado: draft.cobrado.map(({ suplemento, subsidios, ...payment }) => ({
      ...payment,
      ...(registrar.suplemento ? { suplemento } : {}),
      ...(registrar.subsidios ? { subsidios } : {}),
    })),
    fallo_abarca_subsidios: Boolean(registrar.subsidios && fallo_abarca_subsidios),
    pagos_reconocidos,
  })
}

/**
 * En modo demostración, el ejemplo de Prism que se parece a lo cargado (contrato T-46). Sin esos datos, el
 * ejemplo de siempre.
 */
export function liquidationExample(request: LiquidationRequest) {
  const indecBadaro = request.tramos_sentencia?.some(({ formula, indice_badaro }) => formula === 'badaro' && indice_badaro === 'indec')
  if (indecBadaro || request.pagos_reconocidos?.length) return 'badaro_indec'
  if (request.cobrado.some(({ suplemento }) => suplemento !== undefined)) return 'galleta'
  if (request.fallo_abarca_subsidios || request.cobrado.some(({ subsidios }) => subsidios !== undefined)) return 'ley_27426_curva_judicial'
  return undefined
}

/** Lee la planilla de haberes: `periodo` y `monto`, y si vienen, `suplemento` y `subsidios`. */
export function importPayments(text: string): PaymentInput[] {
  return readCsvRows(text, ['periodo', 'monto'], separateAmounts).map((row, index) => {
    const parsed = paymentSchema.safeParse({
      ...row,
      periodo: periodoDePlanilla(row.periodo),
      monto: importeDePlanilla(row.monto),
      ...Object.fromEntries(separateAmounts.filter((key) => row[key]).map((key) => [key, importeDePlanilla(row[key])])),
    })
    if (!parsed.success) {
      throw new Error(`Fila de haberes ${index + 1}: ${parsed.error.issues[0].message}`)
    }
    return Object.fromEntries(Object.entries(parsed.data).filter(([, value]) => value !== undefined)) as PaymentInput
  })
}
