import { z } from 'zod'
import { apiClient } from '../../api/client'
import type { components } from '../../api/schema'
import { contractMoney, contractMonth } from '../../lib/contractFields'

type MovementRequest = components['schemas']['MovilidadSolicitud']
export type MovementResult = components['schemas']['MovilidadResultado']
type MovementResponse =
  | { data: MovementResult; error?: never }
  | { data?: never; error: components['schemas']['Error'] }
type Formula = components['schemas']['FormulaMovilidad']

export const courtFormulas = {
  ley_26417: 'Ley 26.417',
  ley_27426: 'Ley 27.426',
  decretos_2020: 'Decretos de 2020',
  ley_27609: 'Ley 27.609',
  dnu_274_2024: 'DNU 274/2024',
} satisfies Record<Exclude<Formula, 'legal'>, string>

export const formulaNames = { legal: 'Fórmula legal', ...courtFormulas }

const interval = z.object({
  desde: contractMonth,
  hasta: contractMonth,
  formula: z.string().pipe(z.enum(['ley_26417', 'ley_27426', 'decretos_2020', 'ley_27609', 'dnu_274_2024'], {
    message: 'Elegí la fórmula indicada en la sentencia.',
  })),
}).refine(({ desde, hasta }) => desde <= hasta, {
  path: ['hasta'],
  message: 'El final del tramo debe ser igual o posterior al comienzo.',
})

export type CourtInterval = z.input<typeof interval>

export const movementSchema = z.object({
  haber: contractMoney,
  periodo_base: contractMonth,
  periodo_hasta: contractMonth,
  tramos_sentencia: z.array(interval),
}).refine(({ periodo_base, periodo_hasta }) => periodo_base <= periodo_hasta, {
  path: ['periodo_hasta'],
  message: 'El período final debe ser igual o posterior al período base.',
})

async function requestMovement(body: MovementRequest): Promise<MovementResponse> {
  try {
    const { data, error } = await apiClient.POST('/v1/movilidad', { body })
    if (data) return { data }
    if (error) return { error }
  } catch {
    // La conexión o la respuesta pueden fallar antes de recibir el error del contrato.
  }
  return {
    error: { codigo: 'CONEXION', mensaje: 'No pudimos obtener el resultado. Verificá la conexión y volvé a intentar.' },
  }
}

export async function compareMovement({ tramos_sentencia, ...base }: z.output<typeof movementSchema>) {
  const [legal, judicial] = await Promise.all([
    requestMovement(base),
    tramos_sentencia.length > 0 ? requestMovement({ ...base, tramos_sentencia }) : undefined,
  ])
  return { legal, judicial }
}
