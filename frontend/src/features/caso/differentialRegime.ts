import { z } from 'zod'
import type { components } from '../../api/schema'

export type DifferentialRegime = components['schemas']['RegimenDiferencial']
export type DifferentialActivity = components['schemas']['ActividadDiferencial']
export type ActivityDetail = components['schemas']['ActividadDiferencialDetalle']
export type FlightCategory = components['schemas']['CategoriaHorasVuelo']
type DifferentialResult = components['schemas']['RegimenDiferencialResultado']
export type ComputedActivity = components['schemas']['ActividadDiferencialComputada']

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
 * Nombre corto de cada actividad del catálogo (contratos T-48 y T-121). La revisión, el resultado y el Excel lo usan sin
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
  decreto_4257_art3: 'Aeronavegantes (Decreto 4257/68 art. 3)',
  decreto_4257_art4: 'Antártida e Islas del Atlántico Sur (Decreto 4257/68 art. 4)',
  decreto_937_74: 'Luz y Fuerza (Decreto 937/74)',
  decreto_3176_71: 'Industria del vidrio (Decreto 3176/71)',
  decreto_3555_72: 'Industria de la carne (Decreto 3555/72)',
  decreto_8746_72: 'Industria del chacinado (Decreto 8746/72)',
  decreto_4645_72: 'Telefonistas (Decreto 4645/72)',
  decreto_710_73: 'Ramal ferroviario Puerta Tastil–Socompa (Decreto 710/73)',
  decreto_1851_73: 'Señaleros ferroviarios (Decreto 1851/73)',
  decreto_2371_73: 'Telegrafistas (Decreto 2371/73)',
  decreto_1967_73: 'Policía de establecimientos navales (Decreto 1967/73)',
  decreto_6730_68: 'Personal embarcado (Decreto 6730/68)',
  decreto_182_74: 'Forja y fragua (Decreto 182/74)',
  decreto_2135_74: 'Amarradores en barcazas de empuje (Decreto 2135/74)',
  decreto_2136_74: 'Petroleros y gasíferos, en exploración o boca de pozo (Decreto 2136/74)',
  decreto_2137_74: 'Personal ferroviario (Decreto 2137/74)',
  decreto_992_75: 'Personal de ferrobarcos (Decreto 992/75)',
  decreto_1852_75: 'Dragado y balizamiento (Decreto 1852/75)',
  ley_20740_dependencia: 'Conducción de camiones, en relación de dependencia (Ley 20.740)',
  ley_20740_autonomo: 'Conducción de camiones, como autónomo (Ley 20.740)',
  decreto_14_87: 'CENARESO (Decreto 14/87)',
  ley_20475_dependencia: 'Discapacidad, en relación de dependencia (Ley 20.475)',
  ley_20475_autonomo: 'Discapacidad, como autónomo (Ley 20.475)',
  ley_20888: 'Ceguera (Ley 20.888)',
} as const satisfies Record<DifferentialActivity, string>

export const differentialActivitySchema = z.enum(Object.keys(activityLabels) as [DifferentialActivity, ...DifferentialActivity[]])

/** Nombre corto de cada función de las horas de vuelo (contrato T-139), para la revisión: la carga usa el del catálogo. */
export const flightLabels = {
  trabajo_aereo: 'Trabajo aéreo',
  instructor_inspector: 'Instructor o inspector',
  piloto_solo: 'Piloto que actúa solo',
  pilotos_alternados: 'Pilotos que se alternan',
  auxiliar: 'Auxiliar de a bordo',
} as const satisfies Record<FlightCategory, string>

export const flightCategorySchema = z.enum(Object.keys(flightLabels) as [FlightCategory, ...FlightCategory[]])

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

const sexNames = { mujer: 'mujer', varon: 'varón' } as const

/** Un requisito del régimen en años: el del sexo del caso o, si todavía no se eligió, los dos. */
function yearsBySex(varon: number, mujer: number, sex: string) {
  if (varon === mujer) return `${varon} años`
  if (sex === 'mujer' || sex === 'varon') return `${sex === 'mujer' ? mujer : varon} años (${sexNames[sex]})`
  return `${varon} años (varón) · ${mujer} (mujer)`
}

export const activityAge = ({ edad_varon, edad_mujer }: ActivityDetail, sex: string) => yearsBySex(edad_varon, edad_mujer, sex)
/** Carne, chacinado y telegrafistas exigen menos años a la mujer (contrato T-121). */
export const activityYears = ({ anios_servicios, anios_servicios_mujer }: ActivityDetail, sex: string) =>
  yearsBySex(anios_servicios, anios_servicios_mujer ?? anios_servicios, sex)

/** Los dos requisitos en una línea, para el selector: «55 años de edad y 30 de servicios». */
export function activityRequirements(detail: ActivityDetail, sex: string) {
  const { edad_varon, edad_mujer, anios_servicios, anios_servicios_mujer } = detail
  if (sex === 'mujer') return `${edad_mujer} años de edad y ${anios_servicios_mujer ?? anios_servicios} de servicios`
  if (sex === 'varon' || edad_varon === edad_mujer) return `${edad_varon} años de edad y ${anios_servicios} de servicios`
  return `${activityAge(detail, sex)} y ${activityYears(detail, sex)} de servicios`
}

/** Tareas penosas, discapacidad y ceguera: la carga elige la actividad del catálogo o declara los requisitos. */
export function requiresDeclaredThresholds(regime: DifferentialRegime | undefined) {
  return regime === 'tareas_penosas' || regime === 'discapacidad' || regime === 'ceguera'
}

/**
 * Las cámaras frías y los lugares insalubres se acreditan con un acto de la autoridad laboral, que puede ser posterior al
 * servicio. El servicio puede informarlo con esas actividades o con los requisitos declarados (contrato T-121).
 */
export function usesInsalubrityDeclaration(regime: DifferentialRegime | undefined, choice: ActivityChoice) {
  return regime === 'tareas_penosas'
    && (choice === 'decreto_4257_art1_b' || choice === 'decreto_4257_art1_f' || choice === manualActivity)
}

/** Solo los aeronavegantes suman años por sus horas de vuelo (Decreto 4257/68 art. 3, contrato T-139). */
export const usesFlightHours = (choice: ActivityChoice) => choice === 'decreto_4257_art3'

/** Las telefonistas del Decreto 4645/72 son solo mujeres: con otro sexo, la API responde 422 (contrato T-121). */
export const admitsSex = ({ sexos }: ActivityDetail, sex: string) => !sexos || sexos.some((value) => value === sex)
export const sexLimit = ({ sexos }: ActivityDetail) =>
  sexos?.length === 1 ? (sexos[0] === 'mujer' ? 'Solo para mujeres' : 'Solo para varones') : undefined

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

/** Con dos o más actividades prorrateadas no hay un solo régimen, y la API no lo informa (contrato T-139). */
export const differentialTitle = ({ regimen, actividades = [] }: DifferentialResult) =>
  regimen ? differentialLabels[regimen] : `${actividades.length} actividades`

/** El nombre de una actividad del detalle: sin código, la edad y los años son los que declaró el usuario. */
export const computedActivityName = ({ actividad, regimen }: ComputedActivity) =>
  actividad ? activityLabels[actividad] : `${differentialLabels[regimen]}, con requisitos declarados`

/** Lo que informa `regimen_diferencial`, en el orden en que lo muestran el resultado y el Excel. */
export function differentialDetails(result: DifferentialResult): DifferentialDetail[] {
  return [
    ...(result.actividad ? [['Actividad', activityLabels[result.actividad], 'text'] as const] : []),
    ['Método', methodLabels[result.metodo], 'text'],
    ['Requisitos aplicados', appliesGeneralRules(result) ? 'Del régimen general (Ley 24.241 art. 19)' : 'Del régimen diferencial', 'text'],
    ['Edad exigida (años)', result.edad_exigida, 'decimal'],
    ['Edad de referencia general (años)', result.edad_general, 'number'],
    ['Servicios exigidos en el régimen general (años)', result.anios_generales, 'number'],
    ...(result.edad_regimen !== undefined ? [['Edad propia del régimen diferencial (años)', result.edad_regimen, 'number'] as const] : []),
    ...(result.anios_regimen !== undefined ? [['Servicios exigidos en el régimen diferencial (años)', result.anios_regimen, 'number'] as const] : []),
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
