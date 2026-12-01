import { z } from 'zod'
import type { components } from '../../api/schema'

export type DifferentialRegime = components['schemas']['RegimenDiferencial']

export const differentialLabels = {
  tareas_penosas: 'Tareas penosas o insalubres',
  construccion: 'Construcción',
  rural: 'Rural',
  discapacidad: 'Discapacidad',
  ceguera: 'Ceguera',
} as const satisfies Record<DifferentialRegime, string>

export const differentialRegimeSchema = z.enum(['tareas_penosas', 'construccion', 'rural', 'discapacidad', 'ceguera'], {
  message: 'Revisá el régimen diferencial declarado.',
})

export function requiresDeclaredThresholds(regime: DifferentialRegime | undefined) {
  return regime === 'tareas_penosas' || regime === 'discapacidad' || regime === 'ceguera'
}

const integer = z.string().trim().regex(/^\d+$/, 'Ingresá un número entero.')
  .transform(Number)

export const differentialThresholdSchema = z.object({
  edad: integer.pipe(z.number().int().min(1, 'Ingresá una edad mayor o igual a 1.')),
  anios_servicios: integer.pipe(z.number().int().min(1, 'Ingresá al menos 1 año.').max(30, 'El máximo es 30 años.')),
})

export function differentialDetails(result: components['schemas']['RegimenDiferencialResultado']) {
  return [
    ['Método', result.metodo === 'prorrateo' ? 'Prorrateo' : 'Requisitos propios'],
    ['Edad exigida (años)', result.edad_exigida],
    ['Edad de referencia general (años)', result.edad_general],
    ['Servicios exigidos en el régimen general (años)', result.anios_generales],
    ['Edad propia del régimen diferencial (años)', result.edad_regimen],
    ['Servicios exigidos en el régimen diferencial (años)', result.anios_regimen],
    ['Meses comunes', result.meses_comunes],
    ['Meses en el régimen diferencial', result.meses_en_regimen],
    ...(result.anios_equivalentes !== undefined ? [['Años equivalentes', result.anios_equivalentes]] as const : []),
  ] as const
}
