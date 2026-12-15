import { z } from 'zod'
import { apiClient, apiEnv } from '../../api/client'
import type { components } from '../../api/schema'
import { contractMoney, contractMonth } from '../../lib/contractFields'
import { courtIntervalSchema } from '../../lib/courtIntervals'
import { zonasAustrales, type ZonaAustral } from '../caso/caseLabels'
import { usesLimit } from '../caso/specialRegime'
import type { RegimenMovil } from './regimenMovil'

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
 * el escenario con sentencia: el legal sigue con el ejemplo de siempre. Con un régimen especial, el docente o el
 * magistrado, según cómo se mueva su haber (T-124).
 */
export function movementExample(
  tramos: MovementRequest['tramos_sentencia'] = [], zona?: MovementRequest['zona_austral'], especial?: RegimenMovil,
) {
  if (especial) return usesLimit(especial.regimen) ? 'magistrado' : 'docente'
  if (tramos.some(({ formula }) => formula === 'titulo')) return 'regla_del_titulo'
  if (tramos.some(({ formula }) => formula === 'badaro')) return 'badaro'
  if (zona && tramos.length === 0) return 'zona_austral'
  return undefined
}

async function requestMovement(body: MovementRequest): Promise<MovementResponse> {
  const example = apiEnv.mode === 'mock' ? movementExample(body.tramos_sentencia, body.zona_austral, body.regimen_especial) : undefined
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

/** Lo que se compara: con un régimen especial, la movilidad general y la del régimen; si no, la legal y la sentencia. */
export type MovementComparison = z.output<typeof movementSchema> & { regimen_especial?: RegimenMovil }

export async function compareMovement({
  tramos_sentencia, treinta_anios_efectivos, minimo_garantizado, zona_austral, regimen_especial, ...fields
}: MovementComparison) {
  // Solo viajan si hacen falta: la solicitud de siempre no cambia (contratos T-24, T-67, T-106 y T-124).
  const base: MovementRequest = {
    ...fields,
    ...(treinta_anios_efectivos ? { treinta_anios_efectivos } : {}),
    ...(minimo_garantizado ? { minimo_garantizado } : {}),
    ...(zona_austral ? { zona_austral } : {}),
  }
  const [legal, judicial] = await Promise.all([
    requestMovement(base),
    regimen_especial ? requestMovement({ ...base, regimen_especial })
      : tramos_sentencia.length > 0 ? requestMovement({ ...base, tramos_sentencia }) : undefined,
  ])
  return { legal, judicial }
}

/** ¿El segundo escenario es el de un régimen especial? Lo dice la respuesta, así también vale en un caso guardado. */
export function esDelRegimen(result: MovementResult | undefined) {
  return Boolean(result?.meses.some(({ regimen_especial }) => regimen_especial)
    || result?.criterios?.some(({ id }) => id === 'MOVILIDAD_ESPECIAL_SERIE_DEL_USUARIO'))
}

/** Cómo se llama cada escenario en el resultado, el gráfico y la planilla. */
export function nombresDeEscenarios(judicial: MovementResult | undefined) {
  return esDelRegimen(judicial)
    ? {
        legal: 'Con la movilidad general', legalCorto: 'General', legalSello: 'Para comparar',
        judicial: 'Con la movilidad del régimen', judicialCorto: 'Régimen', judicialSello: 'Régimen especial',
      }
    : {
        legal: 'Criterio legal', legalCorto: 'Legal', legalSello: 'Normativa vigente',
        judicial: 'Con tramos de sentencia', judicialCorto: 'Sentencia', judicialSello: 'Escenario sentencia',
      }
}
