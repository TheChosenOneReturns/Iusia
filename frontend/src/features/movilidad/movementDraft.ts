import { z } from 'zod'
import { apiClient, apiEnv } from '../../api/client'
import type { components } from '../../api/schema'
import { contractMoney, contractMonth } from '../../lib/contractFields'
import { courtIntervalSchema } from '../../lib/courtIntervals'
import { zonasAustrales, type ZonaAustral } from '../caso/caseLabels'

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
  /** Mínimo garantizado (T-106): un borrador anterior no lo tiene. Falso no viaja. */
  minimo_garantizado: z.boolean().optional(),
  /** Zona austral (T-67): cada mes informa la bonificación. Vacío no viaja. */
  zona_austral: z.string().optional().transform((value) => value || undefined)
    .pipe(z.enum(Object.keys(zonasAustrales) as [ZonaAustral, ...ZonaAustral[]]).optional()),
}).refine(({ periodo_base, periodo_hasta }) => periodo_base <= periodo_hasta, {
  path: ['periodo_hasta'],
  message: 'El período final debe ser igual o posterior al período base.',
})

/**
 * En modo demostración, el ejemplo de Prism que corresponde a los tramos cargados (contratos T-26 y T-46). Solo para
 * el escenario con sentencia: el legal sigue con el ejemplo de siempre.
 */
export function movementExample(tramos: MovementRequest['tramos_sentencia'] = [], zona?: MovementRequest['zona_austral']) {
  if (tramos.some(({ formula }) => formula === 'titulo')) return 'regla_del_titulo'
  if (tramos.some(({ formula }) => formula === 'badaro')) return 'badaro'
  if (zona && tramos.length === 0) return 'zona_austral'
  return undefined
}

async function requestMovement(body: MovementRequest): Promise<MovementResponse> {
  const example = apiEnv.mode === 'mock' ? movementExample(body.tramos_sentencia, body.zona_austral) : undefined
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

export async function compareMovement({ tramos_sentencia, treinta_anios_efectivos, minimo_garantizado, zona_austral, ...fields }: z.output<typeof movementSchema>) {
  // Solo viajan si hacen falta: la solicitud de siempre no cambia (contratos T-24, T-67 y T-106).
  const base: MovementRequest = {
    ...fields,
    ...(treinta_anios_efectivos ? { treinta_anios_efectivos } : {}),
    ...(minimo_garantizado ? { minimo_garantizado } : {}),
    ...(zona_austral ? { zona_austral } : {}),
  }
  const [legal, judicial] = await Promise.all([
    requestMovement(base),
    tramos_sentencia.length > 0 ? requestMovement({ ...base, tramos_sentencia }) : undefined,
  ])
  return { legal, judicial }
}
