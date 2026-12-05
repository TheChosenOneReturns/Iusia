import { z } from 'zod'
import { apiClient, apiEnv } from '../../api/client'
import type { components } from '../../api/schema'
import { contractMoney, contractMonth } from '../../lib/contractFields'
import { courtIntervalSchema } from '../../lib/courtIntervals'

type MovementRequest = components['schemas']['MovilidadSolicitud']
export type MovementResult = components['schemas']['MovilidadResultado']
type MovementResponse =
  | { data: MovementResult; error?: never }
  | { data?: never; error: components['schemas']['Error'] }
export const movementSchema = z.object({
  haber: contractMoney,
  periodo_base: contractMonth,
  periodo_hasta: contractMonth,
  tramos_sentencia: z.array(courtIntervalSchema),
  treinta_anios_efectivos: z.boolean(),
}).refine(({ periodo_base, periodo_hasta }) => periodo_base <= periodo_hasta, {
  path: ['periodo_hasta'],
  message: 'El período final debe ser igual o posterior al período base.',
})

/**
 * En modo demostración, el ejemplo de Prism que corresponde a los tramos cargados (contratos T-26 y T-46). Solo para
 * el escenario con sentencia: el legal sigue con el ejemplo de siempre.
 */
export function movementExample(tramos: MovementRequest['tramos_sentencia'] = []) {
  if (tramos.some(({ formula }) => formula === 'titulo')) return 'regla_del_titulo'
  if (tramos.some(({ formula }) => formula === 'badaro')) return 'badaro'
  return undefined
}

async function requestMovement(body: MovementRequest): Promise<MovementResponse> {
  const example = apiEnv.mode === 'mock' ? movementExample(body.tramos_sentencia) : undefined
  try {
    const { data, error } = await apiClient.POST('/v1/movilidad', {
      body, ...(example ? { headers: { Prefer: 'example=' + example } } : {}),
    })
    if (data) return { data }
    if (error) return { error }
  } catch {
    // La conexión o la respuesta pueden fallar antes de recibir el error del contrato.
  }
  return {
    error: { codigo: 'CONEXION', mensaje: 'No pudimos obtener el resultado. Verificá la conexión y volvé a intentar.' },
  }
}

export async function compareMovement({ tramos_sentencia, treinta_anios_efectivos, ...fields }: z.output<typeof movementSchema>) {
  // Solo viaja si es `true`: la solicitud de siempre no cambia (contrato T-24).
  const base: MovementRequest = treinta_anios_efectivos ? { ...fields, treinta_anios_efectivos } : fields
  const [legal, judicial] = await Promise.all([
    requestMovement(base),
    tramos_sentencia.length > 0 ? requestMovement({ ...base, tramos_sentencia }) : undefined,
  ])
  return { legal, judicial }
}
