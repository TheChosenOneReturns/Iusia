import { z } from 'zod'
import type { components } from '../../api/schema'
import { contractMoney } from '../../lib/contractFields'

type Regime = components['schemas']['Regimen']

export const regimeLabels = {
  general: 'Régimen general',
  docente: 'Docente',
  docente_universitario: 'Docente universitario',
  investigador: 'Investigador',
  magistrado: 'Magistratura y Ministerio Público',
  servicio_exterior: 'Servicio Exterior',
} as const satisfies Record<Regime, string>

const years = z.string().trim().regex(/^\d+$/, 'Ingresá años completos, mayores o iguales a cero.')
  .transform(Number).pipe(z.number().int())
const optionalYears = years.or(z.literal('').transform(() => undefined))
const teachingFields = {
  remuneracion_cargo: contractMoney,
  anios_servicios_regimen: years,
  anios_frente_a_alumnos: years,
}
const averageFields = {
  promedio_remuneraciones: contractMoney,
  anios_servicios_regimen: optionalYears,
}

export const regimeSchema = z.discriminatedUnion('regimen', [
  z.object({ regimen: z.literal('general') }),
  z.object({ regimen: z.literal('docente'), ...teachingFields }),
  z.object({
    regimen: z.literal('docente_universitario'),
    ...teachingFields,
    ultimo_cese_en_regimen: z.enum(['si', 'no'], { message: 'Indicá dónde ocurrió el último cese.' })
      .transform((value) => value === 'si'),
  }),
  z.object({ regimen: z.literal('investigador'), remuneracion_cargo: contractMoney, anios_servicios_regimen: optionalYears }),
  z.object({ regimen: z.literal('magistrado'), ...averageFields }),
  z.object({ regimen: z.literal('servicio_exterior'), ...averageFields }),
]).refine(
  (value) => !('anios_frente_a_alumnos' in value) || value.anios_frente_a_alumnos <= value.anios_servicios_regimen,
  { path: ['anios_frente_a_alumnos'], message: 'Los años frente a alumnos no pueden superar los del régimen.' },
)

export const initialRegimeDraft = {
  regimen: 'general' as Regime,
  remuneracion_cargo: '',
  promedio_remuneraciones: '',
  anios_servicios_regimen: '',
  anios_frente_a_alumnos: '',
  ultimo_cese_en_regimen: '',
}

export type RegimeDraft = typeof initialRegimeDraft
export type ValidatedRegime = z.output<typeof regimeSchema>

export function usesCargo(regimen: Regime) {
  return regimen === 'docente' || regimen === 'docente_universitario' || regimen === 'investigador'
}

export function regimeAmounts(result: components['schemas']['RegimenEspecialResultado']) {
  return [
    [usesCargo(result.regimen) ? 'Remuneración del cargo al cese' : 'Promedio de las últimas 120 remuneraciones', result.base],
    ['Haber del régimen general', result.haber_general],
    ['Haber del régimen especial', result.haber_regimen],
    ['Suplemento del régimen especial', result.suplemento],
  ] as const
}
