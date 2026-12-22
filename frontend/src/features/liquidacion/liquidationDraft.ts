import { z } from 'zod'
import type { components } from '../../api/schema'
import { contractDate, contractMoney, contractMonth, optionalNonNegativeMoney } from '../../lib/contractFields'
import { courtIntervalSchema, type CourtIntervalRow } from '../../lib/courtIntervals'
import { importeDePlanilla, periodoDePlanilla, readCsvRows } from '../../lib/readCsvRows'
import type { OrigenBase } from '../../lib/caso/baseDelCaso'
import type { ZonaAustral } from '../caso/caseLabels'
import { optionalZonaAustral } from '../garantias/zonaAustral'
import { adicionalParaValidar, adicionalSchema, type AdicionalDraft } from '../intereses/adicionalTitulo'
import { TASAS_INTERES, TASA_POR_DEFECTO, type TasaInteres } from '../intereses/tasasInteres'
import { regimenMovilVacio, type RegimenMovilDraft } from '../movilidad/regimenMovil'
import type { ProcedenciaCobro } from './procedenciaCobros'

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

/** Pago por fecha a cuenta de la sentencia (contrato T-73): va primero a intereses y después al capital vencido. */
const paymentOnAccountSchema = z.object({
  fecha: contractDate,
  monto: contractMoney.refine(
    (value) => !value.startsWith('-') && /[1-9]/.test(value),
    'El pago a cuenta debe ser mayor a cero.',
  ),
  // Vacío no viaja: el concepto es opcional en el contrato.
  concepto: z.string().trim().max(120, 'Hasta 120 caracteres.').optional().transform((value) => value || undefined),
})

/** Máximo de pagos a cuenta que acepta la API (contrato T-73). */
export const MAX_PAGOS_A_CUENTA = 15

export const aportesInssjp = {
  general: 'General: 3 % hasta el haber mínimo y 6 % sobre lo que lo excede',
  ex_autonomo: 'Ex autónomo: 6 %',
} as const
export type AporteInssjp = keyof typeof aportesInssjp

export type PaymentInput = z.input<typeof paymentSchema>
export type RecognizedPaymentInput = z.input<typeof recognizedPaymentSchema>
export type PaymentRow = PaymentInput & { id: number; procedencia?: ProcedenciaCobro }
export type RecognizedPaymentRow = RecognizedPaymentInput & { id: number }
export type PaymentOnAccountInput = z.input<typeof paymentOnAccountSchema>
export type PaymentOnAccountRow = PaymentOnAccountInput & { id: number }
export type LiquidationRequest = components['schemas']['LiquidacionSolicitud']
export type LiquidationResult = components['schemas']['LiquidacionResultado']

/** Montos que se cobran aparte del haber y tienen su columna en el libro de haberes percibidos. */
export const separateAmounts = ['suplemento', 'subsidios'] as const
export type SeparateAmount = (typeof separateAmounts)[number]

/**
 * Borrador de la pantalla. Los campos de T-54 son opcionales porque un caso guardado antes no los trae.
 * `registrar` dice qué columnas aparte del haber se cargan: una columna apagada no valida ni viaja.
 */
export type LiquidationDraft = Omit<LiquidationRequest, 'cobrado' | 'tramos_sentencia' | 'pagos_reconocidos' | 'pagos_a_cuenta' | 'aporte_inssjp' | 'zona_austral' | 'tasa' | 'adicional_titulo' | 'regimen_especial'> & {
  cobrado: PaymentRow[]
  tramos_sentencia: CourtIntervalRow[]
  registrar?: Partial<Record<SeparateAmount, boolean>>
  pagos_reconocidos?: RecognizedPaymentRow[]
  /** T-73: opcionales porque un caso guardado antes no los trae. Vacío es «no descontar». */
  pagos_a_cuenta?: PaymentOnAccountRow[]
  aporte_inssjp?: AporteInssjp | ''
  /** T-76: la residencia del beneficiario. Vacío no viaja; un caso guardado antes no lo trae. */
  zona_austral?: ZonaAustral | ''
  /** T-100: la tasa de los intereses. La pasiva del BCRA no viaja; un caso guardado antes no la trae. */
  tasa?: TasaInteres
  /** T-109: el adicional que ordena la sentencia sobre la tasa pasiva. Apagado no viaja. */
  adicional?: AdicionalDraft
  /** T-126: la movilidad propia de un régimen especial. La serie del cargo es del caso, no de este borrador. */
  especial?: RegimenMovilDraft
  /** E1-05: procedencia de la base y período cargados. Solo para trazabilidad de pantalla; no viaja a la API. */
  origen?: OrigenBase
}

export const liquidacionVacia: LiquidationDraft = {
  periodo_alta: '', fecha_reclamo: '', fecha_liquidacion: '', haber_inicial_judicial: '',
  cobrado: [], tramos_sentencia: [], incluir_aguinaldo: true, tope_declarado_inconstitucional: false,
  registrar: {}, fallo_abarca_subsidios: false, pagos_reconocidos: [], pagos_a_cuenta: [], aporte_inssjp: '', zona_austral: '',
  especial: regimenMovilVacio,
}

/** El último mes que se liquida: el del último haber percibido cargado. Sin haberes, todavía no se sabe. */
export function ultimoMesPercibido(cobrado: readonly { periodo: string }[]) {
  return cobrado.reduce<string | undefined>(
    (ultimo, { periodo }) => contractMonth.safeParse(periodo).success && (!ultimo || periodo > ultimo) ? periodo : ultimo, undefined,
  )
}

/**
 * La solicitud sin lo vacío: los tramos, los pagos (reconocidos y a cuenta), `fallo_abarca_subsidios` y el aporte
 * al INSSJP viajan solo si hay algo.
 */
function toRequest({ tramos_sentencia, pagos_reconocidos, pagos_a_cuenta, aporte_inssjp, zona_austral, tasa, fallo_abarca_subsidios, minimo_garantizado, adicional_titulo, ...body }: {
  tramos_sentencia: LiquidationRequest['tramos_sentencia'] & object
  pagos_reconocidos: LiquidationRequest['pagos_reconocidos'] & object
  pagos_a_cuenta: (LiquidationRequest['pagos_a_cuenta'] & object)
  aporte_inssjp?: AporteInssjp
  zona_austral?: ZonaAustral
  tasa?: TasaInteres
  fallo_abarca_subsidios: boolean
  minimo_garantizado?: boolean
} & Omit<LiquidationRequest, 'tramos_sentencia' | 'pagos_reconocidos' | 'pagos_a_cuenta' | 'aporte_inssjp' | 'zona_austral' | 'tasa' | 'fallo_abarca_subsidios' | 'minimo_garantizado'>): LiquidationRequest {
  return {
    ...body,
    cobrado: body.cobrado.map((payment) => Object.fromEntries(
      Object.entries(payment).filter(([, value]) => value !== undefined),
    ) as LiquidationRequest['cobrado'][number]),
    ...(tramos_sentencia.length > 0 ? { tramos_sentencia } : {}),
    ...(fallo_abarca_subsidios ? { fallo_abarca_subsidios } : {}),
    ...(pagos_reconocidos.length > 0 ? { pagos_reconocidos } : {}),
    ...(pagos_a_cuenta.length > 0
      ? { pagos_a_cuenta: pagos_a_cuenta.map(({ concepto, ...pago }) => (concepto ? { ...pago, concepto } : pago)) }
      : {}),
    ...(aporte_inssjp ? { aporte_inssjp } : {}),
    ...(zona_austral ? { zona_austral } : {}),
    ...(tasa && tasa !== TASA_POR_DEFECTO ? { tasa } : {}),
    ...(adicional_titulo ? { adicional_titulo } : {}),
    ...(minimo_garantizado ? { minimo_garantizado } : {}),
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
  pagos_a_cuenta: z.array(paymentOnAccountSchema).max(MAX_PAGOS_A_CUENTA, `Hasta ${MAX_PAGOS_A_CUENTA} pagos a cuenta.`),
  aporte_inssjp: z.enum(['general', 'ex_autonomo']).optional(),
  zona_austral: optionalZonaAustral,
  tasa: z.enum(TASAS_INTERES).optional(),
  adicional_titulo: adicionalSchema.optional(),
  /** Mínimo garantizado (T-106): falso no viaja. */
  minimo_garantizado: z.boolean().optional(),
}).refine(({ fecha_reclamo, fecha_liquidacion }) => fecha_reclamo <= fecha_liquidacion, {
  path: ['fecha_liquidacion'],
  message: 'La fecha de liquidación debe ser igual o posterior al reclamo.',
}).superRefine(({ periodo_alta, fecha_liquidacion, pagos_a_cuenta }, context) => {
  // Las mismas fechas que acepta la API (contrato T-73): desde el mes del alta hasta la liquidación.
  pagos_a_cuenta.forEach(({ fecha }, index) => {
    const path = ['pagos_a_cuenta', index, 'fecha']
    if (fecha_liquidacion && fecha > fecha_liquidacion) {
      context.addIssue({ code: z.ZodIssueCode.custom, path, message: 'El pago no puede ser posterior a la fecha de liquidación.' })
    } else if (periodo_alta && fecha.slice(0, 7) < periodo_alta) {
      context.addIssue({ code: z.ZodIssueCode.custom, path, message: 'El pago no puede ser anterior al mes del alta.' })
    }
  })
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

/**
 * Valida el borrador tal como se ve: lo que está en una columna apagada no cuenta. El régimen especial se lee aparte
 * (`leerRegimenMovil`), porque la serie del cargo es del caso; con un régimen no viaja el tope inconstitucional, que
 * ahí no se aplica (contrato T-124).
 */
export function parseLiquidation(fullDraft: LiquidationDraft) {
  const {
    registrar = {}, pagos_reconocidos = [], pagos_a_cuenta = [], aporte_inssjp, zona_austral, tasa, fallo_abarca_subsidios, adicional,
    especial, ...rest
  } = fullDraft
  const draft = { ...rest }
  delete draft.origen
  return liquidationSchema.safeParse({
    ...draft,
    tope_declarado_inconstitucional: draft.tope_declarado_inconstitucional && !especial?.regimen,
    cobrado: draft.cobrado.map(({ suplemento, subsidios, ...payment }) => ({
      ...payment,
      ...(registrar.suplemento ? { suplemento } : {}),
      ...(registrar.subsidios ? { subsidios } : {}),
    })),
    fallo_abarca_subsidios: Boolean(registrar.subsidios && fallo_abarca_subsidios),
    pagos_reconocidos,
    pagos_a_cuenta,
    aporte_inssjp: aporte_inssjp || undefined,
    zona_austral: zona_austral || undefined,
    tasa,
    adicional_titulo: adicionalParaValidar(adicional, (tasa ?? TASA_POR_DEFECTO) === TASA_POR_DEFECTO),
  })
}

/**
 * En modo demostración, el ejemplo de Prism que se parece a lo cargado (contrato T-46). Sin esos datos, el
 * ejemplo de siempre.
 */
export function liquidationExample(request: LiquidationRequest) {
  if (request.regimen_especial) return 'docente'
  if (request.tasa && request.tasa !== TASA_POR_DEFECTO) return 'arca_resarcitorio'
  if (request.pagos_a_cuenta?.length || request.aporte_inssjp) return 'pagos_y_aporte_inssjp'
  if (request.zona_austral) return 'zona_austral'
  const indecBadaro = request.tramos_sentencia?.some(({ formula, indice_badaro }) => formula === 'badaro' && indice_badaro === 'indec')
  if (indecBadaro || request.pagos_reconocidos?.length) return 'badaro_indec'
  if (request.cobrado.some(({ suplemento }) => suplemento !== undefined)) return 'galleta'
  // Un haber de seis cifras en 2019 pasa el haber máximo: el ejemplo con la quita de cada mes (T-195).
  if (request.periodo_alta === '2019-12' && /^\d{6,}\./.test(request.haber_inicial_judicial)) return 'con_tope'
  if (request.fallo_abarca_subsidios || request.cobrado.some(({ subsidios }) => subsidios !== undefined)) return 'ley_27426_curva_judicial'
  return undefined
}

/**
 * Suma haberes percibidos al borrador desde otra pantalla (el comparativo, T-126): un mes que ya estaba toma el importe
 * nuevo y se ordenan por período, porque Liquidación los pide consecutivos. Las columnas que traen quedan encendidas.
 */
export function sumarHaberes(draft: LiquidationDraft, payments: readonly PaymentInput[], procedencia: ProcedenciaCobro): LiquidationDraft {
  const nuevos = new Set(payments.map(({ periodo }) => periodo))
  let id = Math.max(-1, ...draft.cobrado.map((row) => row.id))
  const cobrado = [...draft.cobrado.filter(({ periodo }) => !nuevos.has(periodo)), ...payments.map((payment) => ({ ...payment, id: ++id, procedencia }))]
    .sort((a, b) => a.periodo.localeCompare(b.periodo))
  const columnas = separateAmounts.filter((key) => payments.some((payment) => payment[key] !== undefined))
  return { ...draft, cobrado, registrar: { ...draft.registrar, ...Object.fromEntries(columnas.map((key) => [key, true])) } }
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
