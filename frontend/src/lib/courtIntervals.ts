import { z } from 'zod'
import type { components } from '../api/schema'
import { contractMonth } from './contractFields'

type Formula = components['schemas']['FormulaMovilidad']
type Tramo = components['schemas']['TramoMovilidad']
export type BadaroIndex = NonNullable<Tramo['indice_badaro']>

/** Fórmulas que puede indicar una sentencia, en orden cronológico, y al final la regla que fija el propio fallo. */
export const courtFormulas = {
  ley_24463: 'Ley 24.463',
  badaro: 'Badaro',
  ley_26417: 'Ley 26.417',
  ley_27426: 'Ley 27.426',
  decretos_2020: 'Decretos de 2020',
  ley_27609: 'Ley 27.609',
  dnu_274_2024: 'DNU 274/2024',
  titulo: 'Regla del título',
} satisfies Partial<Record<Formula, string>>

/** Nombre de cada fórmula que puede devolver la API. */
export const formulaNames = {
  legal: 'Fórmula legal',
  ...courtFormulas,
} satisfies Record<Formula, string>

/** Vigencia de cada fórmula, para orientar la carga (contratos T-26, #101, y T-46, #105). */
export const courtFormulaHints: Partial<Record<keyof typeof courtFormulas, string>> = {
  ley_24463: 'Fórmula legal de 04/1995 a 12/2008: sin ajustes hasta 08/2004 y después los aumentos por decreto.',
  badaro: 'CSJN, «Badaro» II (26/11/2007): solo entre 01/2002 y 12/2006, con el índice de salarios del INDEC.',
  titulo: 'Los porcentajes que fija la sentencia, cada uno en su mes. Los meses sin ajuste quedan igual.',
}

/**
 * Perfil del índice de salarios de un tramo Badaro (contrato T-46). La pauta de ANSES es la que la API supone
 * si no viaja nada: solo se manda `indice_badaro` cuando se elige el índice exacto del INDEC.
 */
export const badaroIndexes = {
  pauta_anses: 'Pauta de ANSES: índice a un decimal (88,30 %)',
  indec: 'Índice exacto del INDEC, considerando 17 (88,57 %)',
} satisfies Record<BadaroIndex, string>

export const badaroIndexHint =
  'Las dos opciones aplican la variación en enero del año siguiente. Usá la que indica la sentencia; si no dice nada, la pauta de ANSES.'

const badaroRange = { desde: '2002-01', hasta: '2006-12' }
const formulaKeys = Object.keys(courtFormulas) as [keyof typeof courtFormulas, ...(keyof typeof courtFormulas)[]]

const percentage = z.string().trim()
  .regex(/^\d+(?:[.,]\d+)?$/, 'Ingresá un porcentaje de cero o más, sin el signo %, por ejemplo 3,28.')
  .transform((value) => value.replace(',', '.'))

const adjustmentSchema = z.object({ periodo: contractMonth, porcentaje: percentage })

/** Lo que pide un tramo `titulo`: la regla y su fuente tal como se mostrarán en cada mes, y los ajustes. */
const titleRuleSchema = z.object({
  norma: z.string().trim().min(1, 'Copiá la regla que fija la sentencia, como querés verla en cada mes.'),
  fuente: z.string().trim().min(1, 'Indicá de dónde sale la regla: sentencia, fecha y considerando.'),
  ajustes: z.array(adjustmentSchema),
})

const titleAdjustmentInput = z.object({ id: z.number().optional(), periodo: z.string(), porcentaje: z.string() })

/**
 * Un tramo de sentencia. La fila guarda todos los campos aunque se cambie de fórmula (para no perder lo cargado si
 * se vuelve atrás), pero la salida es el `TramoMovilidad` del contrato: `indice_badaro` solo con Badaro y
 * `norma`, `fuente` y `ajustes` solo con la regla del título; con otra fórmula la API respondería 422.
 */
export const courtIntervalSchema = z.object({
  desde: contractMonth,
  hasta: contractMonth,
  formula: z.string().pipe(z.enum(formulaKeys, {
    message: 'Elegí la fórmula indicada en la sentencia.',
  })),
  indice_badaro: z.enum(['pauta_anses', 'indec']).optional(),
  norma: z.string().optional(),
  fuente: z.string().optional(),
  ajustes: z.array(titleAdjustmentInput).optional(),
}).refine(({ desde, hasta }) => desde <= hasta, {
  path: ['hasta'],
  message: 'El final del tramo debe ser igual o posterior al comienzo.',
}).superRefine(({ desde, hasta, formula, norma, fuente, ajustes }, context) => {
  if (formula === 'badaro') {
    const message = 'Badaro rige solo entre 01/2002 y 12/2006.'
    if (desde < badaroRange.desde || desde > badaroRange.hasta) context.addIssue({ code: z.ZodIssueCode.custom, path: ['desde'], message })
    if (hasta < badaroRange.desde || hasta > badaroRange.hasta) context.addIssue({ code: z.ZodIssueCode.custom, path: ['hasta'], message })
  }
  if (formula !== 'titulo') return
  const rule = titleRuleSchema.safeParse({ norma: norma ?? '', fuente: fuente ?? '', ajustes: ajustes ?? [] })
  if (!rule.success) rule.error.issues.forEach((issue) => context.addIssue(issue))
  const seen = new Set<string>()
  ;(ajustes ?? []).forEach(({ periodo }, index) => {
    if (!contractMonth.safeParse(periodo).success) return
    const path = ['ajustes', index, 'periodo']
    if (periodo < desde || periodo > hasta) {
      context.addIssue({ code: z.ZodIssueCode.custom, path, message: 'El ajuste debe caer dentro del tramo.' })
    } else if (seen.has(periodo)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path, message: 'Ya hay un ajuste en ese mes del tramo.' })
    }
    seen.add(periodo)
  })
}).transform(({ desde, hasta, formula, indice_badaro, norma, fuente, ajustes }): Tramo => {
  if (formula === 'badaro') return indice_badaro === 'indec' ? { desde, hasta, formula, indice_badaro } : { desde, hasta, formula }
  if (formula !== 'titulo') return { desde, hasta, formula }
  const adjustments = (ajustes ?? []).map(({ periodo, porcentaje }) => ({ periodo, porcentaje: porcentaje.trim().replace(',', '.') }))
  return {
    desde, hasta, formula, norma: norma?.trim(), fuente: fuente?.trim(),
    ...(adjustments.length > 0 ? { ajustes: adjustments } : {}),
  }
})

export type CourtInterval = z.input<typeof courtIntervalSchema>
export type CourtIntervalRow = CourtInterval & { id: number }
export type TitleAdjustment = NonNullable<CourtInterval['ajustes']>[number]

/** El tramo como lo guarda otra pantalla del recorrido: sin el id de la fila, con los campos que use su fórmula. */
export function handOffInterval(row: CourtIntervalRow): CourtInterval {
  return Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'id')) as CourtInterval
}
