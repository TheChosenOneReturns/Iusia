import { z } from 'zod'
import type { components } from '../../api/schema'

export type DifferentialRegime = components['schemas']['RegimenDiferencial']
export type DifferentialActivity = components['schemas']['ActividadDiferencial']
export type ActivityDetail = components['schemas']['ActividadDiferencialDetalle']
type DifferentialResult = components['schemas']['RegimenDiferencialResultado']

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

/**
 * Nombre corto de cada actividad del catálogo (contrato T-48). La revisión, el resultado y el Excel lo usan sin
 * consultar `GET /v1/regimenes-diferenciales`; el selector de la carga muestra la descripción del catálogo.
 */
export const activityLabels = {
  ley_26494: 'Construcción (Ley 26.494)',
  ley_26727: 'Trabajo agrario (Ley 26.727)',
  decreto_4257_art1_a: 'Enfermos en leprosarios, salas de infecciosos o psiquiátricos (Decreto 4257/68 art. 1 inc. a)',
  decreto_4257_art1_b: 'Cámaras frías (Decreto 4257/68 art. 1 inc. b)',
  decreto_4257_art1_c: 'Personal ferroviario de conducción (Decreto 4257/68 art. 1 inc. c)',
  decreto_4257_art1_d: 'Conducción de transporte colectivo de pasajeros (Decreto 4257/68 art. 1 inc. d)',
  decreto_4257_art1_e: 'Minería a cielo abierto (Decreto 4257/68 art. 1 inc. e)',
  decreto_4257_art1_f: 'Lugares declarados insalubres (Decreto 4257/68 art. 1 inc. f)',
  decreto_4257_art2_a: 'Laminación, acería y fundición (Decreto 4257/68 art. 2 inc. a)',
  decreto_4257_art2_b: 'Minas subterráneas (Decreto 4257/68 art. 2 inc. b)',
  ley_20475_dependencia: 'Discapacidad, en relación de dependencia (Ley 20.475)',
  ley_20475_autonomo: 'Discapacidad, como autónomo (Ley 20.475)',
  ley_20888: 'Ceguera (Ley 20.888)',
} as const satisfies Record<DifferentialActivity, string>

export const differentialActivitySchema = z.enum(Object.keys(activityLabels) as [DifferentialActivity, ...DifferentialActivity[]])

/** Valor del selector cuando la actividad no está en el catálogo: se cargan la edad y los años de la norma. */
export const manualActivity = 'otra'
export type ActivityChoice = DifferentialActivity | typeof manualActivity | ''

export const methodLabels = {
  prorrateo: 'Prorrateo',
  requisitos_propios: 'Requisitos propios',
  prorrateo_subsidiario: 'Prorrateo subsidiario',
} as const satisfies Record<DifferentialResult['metodo'], string>

export const catalogMethods = {
  prorrateo: 'Prorrateo con los servicios comunes',
  requisitos_propios: 'Requisitos propios, sobre todos los servicios',
} as const satisfies Record<ActivityDetail['metodo'], string>

export const modalityLabels = {
  dependencia: 'En relación de dependencia',
  autonomo: 'Como autónomo',
  cualquiera: 'En relación de dependencia o como autónomo',
} as const satisfies Record<ActivityDetail['modalidad'], string>

/** Tareas penosas, discapacidad y ceguera: la carga elige la actividad del catálogo o declara los requisitos. */
export function requiresDeclaredThresholds(regime: DifferentialRegime | undefined) {
  return regime === 'tareas_penosas' || regime === 'discapacidad' || regime === 'ceguera'
}

/** Construcción y la Ley 20.475 revisan una ventana que termina en el cese o en la solicitud (contrato T-48). */
export function usesRequestDate(regime: DifferentialRegime | undefined) {
  return regime === 'construccion' || regime === 'discapacidad'
}

const integer = z.string().trim().regex(/^\d+$/, 'Ingresá un número entero.')
  .transform(Number)

export const differentialThresholdSchema = z.object({
  edad: integer.pipe(z.number().int().min(1, 'Ingresá una edad mayor o igual a 1.')),
  anios_servicios: integer.pipe(z.number().int().min(1, 'Ingresá al menos 1 año.').max(30, 'El máximo es 30 años.')),
})

/** Los requisitos de la respuesta son los del art. 19: no se cumplían los del régimen diferencial (contrato T-48). */
export const appliesGeneralRules = (result: DifferentialResult) => result.requisitos_aplicados === 'regimen_general'

export type DifferentialDetail = readonly [label: string, value: string | number, kind: 'text' | 'number' | 'decimal' | 'date']

/** Lo que informa `regimen_diferencial`, en el orden en que lo muestran el resultado y el Excel. */
export function differentialDetails(result: DifferentialResult): DifferentialDetail[] {
  return [
    ...(result.actividad ? [['Actividad', activityLabels[result.actividad], 'text'] as const] : []),
    ['Método', methodLabels[result.metodo], 'text'],
    ['Requisitos aplicados', appliesGeneralRules(result) ? 'Del régimen general (Ley 24.241 art. 19)' : 'Del régimen diferencial', 'text'],
    ['Edad exigida (años)', result.edad_exigida, 'decimal'],
    ['Edad de referencia general (años)', result.edad_general, 'number'],
    ['Servicios exigidos en el régimen general (años)', result.anios_generales, 'number'],
    ['Edad propia del régimen diferencial (años)', result.edad_regimen, 'number'],
    ['Servicios exigidos en el régimen diferencial (años)', result.anios_regimen, 'number'],
    ['Meses comunes', result.meses_comunes, 'number'],
    ['Meses en el régimen diferencial', result.meses_en_regimen, 'number'],
    ...(result.anios_equivalentes !== undefined ? [['Años equivalentes', result.anios_equivalentes, 'decimal'] as const] : []),
    ...(result.anios_compensados !== undefined ? [['Años compensados por exceso de edad', result.anios_compensados, 'number'] as const] : []),
    ...(result.meses_ventana !== undefined ? [
      ['Meses en el régimen dentro de la ventana', `${result.meses_en_ventana ?? 0} de ${result.meses_ventana}`, 'text'] as const,
    ] : []),
    ...(result.fin_ventana ? [['Fin de la ventana', result.fin_ventana, 'date'] as const] : []),
  ]
}
