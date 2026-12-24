import { z } from 'zod'
import type { ProcedenciaServicio } from './certificados'
import type { components } from '../../api/schema'
import { contractDate as date, contractMoney as money, contractMonth as month, optionalNonNegativeMoney } from '../../lib/contractFields'
import type { ValidatedRegime } from './specialRegime'
import { currencyKeys, FALTA_LA_MONEDA, problemaDeMoneda, type Currency } from '../../lib/monedas'
import { zonasAustrales, type ZonaAustral } from './caseLabels'
import {
  differentialActivitySchema, differentialRegimeSchema, differentialThresholdSchema, flightCategorySchema, requiresDeclaredThresholds,
  type ActivityChoice,
} from './differentialRegime'

export type CaseRequest = components['schemas']['HaberInicialSolicitud']

export { solicitudRevisable } from '../../lib/caso/solicitudRevisable'

/** En la carga, la actividad del servicio también puede ser «Otra actividad» o estar sin elegir. */
export type ServiceInput = Omit<z.input<typeof serviceSchema>, 'actividad_diferencial'> & {
  actividad_diferencial?: ActivityChoice
  /** Solo para revisar el borrador. serviceSchema lo excluye de las solicitudes. */
  procedencia?: ProcedenciaServicio
}
export type FlightHoursInput = NonNullable<ServiceInput['horas_vuelo']>
/** En el borrador, la moneda puede estar sin elegir (`''`): en junio de 1985 hay dos. */
export type PayInput = Omit<z.input<typeof paySchema>, 'moneda'> & { moneda?: Currency | '' }
export type CaseDetails = z.input<typeof detailsSchema>

export const emptyCaseDetails: CaseDetails = {
  periodo_alta: '', fecha_cese: '', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial',
  afiliado: { sexo: '', fecha_nacimiento: '' },
}


// Las etiquetas viven aparte, sin zod, para que el marco y el inicio no carguen las reglas del formulario.
export { averageModes, benefits, criteria, serviceTypes } from './caseLabels'

const serviceType = z.enum(['dependencia', 'autonomo'], {
  message: 'Elegí relación de dependencia o autónomo.',
})

const childCount = z.string()
  .regex(/^\d+$/, 'Ingresá un número entero mayor o igual a cero.')
  .transform(Number).pipe(z.number().int().safe())
  .or(z.literal('').transform(() => undefined))

export const detailsSchema = z.object({
  periodo_alta: month,
  fecha_cese: date,
  prestacion: z.enum(['jubilacion_ordinaria', 'edad_avanzada', 'jubilacion_ley_27675']),
  criterio_actualizacion: z.enum(['oficial', 'judicial_isbic']),
  afiliado: z.object({
    sexo: z.string().pipe(z.enum(['mujer', 'varon'], { message: 'Elegí el dato que figura en el caso.' })),
    fecha_nacimiento: date,
    hijos: z.object({
      nacidos: childCount,
      adoptados: childCount,
      con_discapacidad: childCount,
      con_auh: childCount,
    }).optional(),
  }),
  /** Concurrencia de haberes (contrato T-44): se usa en el bono y en la evaluación de la PUAM. Vacío no viaja. */
  otras_prestaciones: optionalNonNegativeMoney,
  /** Zona de residencia para la bonificación de la Ley 19.485 (contrato T-67). Vacío no viaja. */
  zona_austral: z.string().optional().transform((value) => value || undefined)
    .pipe(z.enum(Object.keys(zonasAustrales) as [ZonaAustral, ...ZonaAustral[]]).optional()),
  /**
   * Solo con la jubilación de la Ley 27.675, que las exige (contrato T-133). En el borrador, la de la solicitud es la
   * misma de las ventanas diferenciales (`carga.fechaSolicitud`).
   */
  fecha_solicitud: date.optional(),
  fecha_diagnostico: date.optional(),
}).refine(
  ({ afiliado, fecha_cese }) => afiliado.fecha_nacimiento <= fecha_cese,
  { path: ['fecha_cese'], message: 'El cese debe ser igual o posterior al nacimiento.' },
).superRefine(({ prestacion, afiliado, fecha_solicitud: requested, fecha_diagnostico: diagnosed }, context) => {
  if (prestacion !== 'jubilacion_ley_27675') return
  const issue = (field: 'fecha_solicitud' | 'fecha_diagnostico', message: string) =>
    context.addIssue({ code: 'custom', path: [field], message })
  if (!requested) issue('fecha_solicitud', 'Ingresá la fecha de la solicitud.')
  else if (requested <= afiliado.fecha_nacimiento) issue('fecha_solicitud', 'La solicitud debe ser posterior al nacimiento.')
  if (!diagnosed) issue('fecha_diagnostico', 'Ingresá la fecha del diagnóstico.')
  else if (diagnosed < afiliado.fecha_nacimiento) issue('fecha_diagnostico', 'El diagnóstico no puede ser anterior al nacimiento.')
  else if (requested && diagnosed > requested) issue('fecha_diagnostico', 'El diagnóstico no puede ser posterior a la solicitud.')
})

/** El acto que declaró insalubre el lugar del servicio (contrato T-121). */
const insalubrityDeclarationSchema = z.object({
  fecha: date,
  norma: z.string().trim().min(1, 'Ingresá el acto que declaró la insalubridad.').max(200, 'Usá hasta 200 caracteres.'),
})

/** Las horas como las escribe una persona: «7.750» o «7750». Una función sin horas no viaja. */
const flightHours = z.union([z.number(), z.string()]).transform((value, context) => {
  const text = String(value).trim()
  if (text === '') return undefined
  const hours = /^(\d+|\d{1,3}(\.\d{3})+)$/.test(text) ? Number(text.replaceAll('.', '')) : undefined
  const message = hours === undefined ? 'Ingresá las horas enteras, sin minutos.'
    : hours < 1 ? 'Ingresá al menos 1 hora.'
      : hours > 100_000 ? 'El máximo es 100.000 horas.' : undefined
  if (!message) return hours
  context.addIssue({ code: 'custom', message })
  return z.NEVER
})

/** Horas de vuelo del servicio por función, solo con los aeronavegantes (contrato T-139). */
const flightHoursSchema = z.array(z.object({ categoria: flightCategorySchema, horas: flightHours })).transform((rows) => {
  const loaded = rows.flatMap(({ categoria, horas }) => horas === undefined ? [] : [{ categoria, horas }])
  return loaded.length > 0 ? loaded : undefined
})

export const serviceSchema = z.object({
  desde: date,
  hasta: date,
  tipo: serviceType,
  con_aportes: z.boolean(),
  /** Solo viaja si es `true`: así la solicitud de siempre no cambia (contrato T-24). */
  moratoria: z.literal(true).optional(),
  /** Con régimen, los meses cuentan solo para el requisito de servicios (contrato T-39). */
  regimen_moratoria: z.enum(['ley_24476', 'ley_27705']).optional(),
  regimen_diferencial: differentialRegimeSchema.optional(),
  declaracion_insalubridad: insalubrityDeclarationSchema.optional(),
  /** Solo en un caso con más de una actividad diferencial: si hay una sola, va en la solicitud (contrato T-139). */
  actividad_diferencial: differentialActivitySchema.optional(),
  horas_vuelo: flightHoursSchema.optional(),
  /** El régimen especial en el que se prestó: de acá salen sus años al comparar regímenes (contrato T-169). */
  regimen_especial: z.enum(['docente', 'docente_universitario', 'investigador', 'magistrado', 'servicio_exterior']).optional(),
  frente_a_alumnos: z.literal(true).optional(),
  escuela_desfavorable: z.literal(true).optional(),
  /** Dónde se hicieron los aportes: solo viaja si no es ANSES (contrato T-172). */
  caja: z.enum(['provincial', 'profesional']).optional(),
  caja_nombre: z.string().trim().min(1, 'Escribí el nombre de la caja o dejalo vacío.').max(80, 'El nombre de la caja puede tener hasta 80 letras.').optional(),
}).refine(
  ({ desde, hasta }) => desde <= hasta,
  { path: ['hasta'], message: 'El fin debe ser igual o posterior al inicio.' },
).refine(
  // Los meses regularizados no acreditan tareas del régimen: la API responde 422 (contrato T-48).
  ({ moratoria, regimen_diferencial }) => !(moratoria && regimen_diferencial),
  { path: ['regimen_diferencial'], message: 'Un período por moratoria no acredita tareas del régimen diferencial.' },
).refine(
  ({ moratoria, regimen_especial }) => !(moratoria && regimen_especial),
  { path: ['regimen_especial'], message: 'Un período por moratoria no acredita servicios en un régimen especial.' },
).refine(
  ({ tipo, regimen_especial }) => !regimen_especial || tipo === 'dependencia',
  { path: ['regimen_especial'], message: 'Los servicios de un régimen especial son en relación de dependencia.' },
).refine(
  ({ caja, moratoria }) => !(caja && moratoria),
  { path: ['caja'], message: 'Un período por moratoria de ANSES no es un servicio en otra caja.' },
).refine(
  ({ caja, tipo, regimen_diferencial }) => caja !== 'profesional' || (tipo === 'autonomo' && !regimen_diferencial),
  { path: ['caja'], message: 'Los servicios en una caja profesional son autónomos y sin régimen diferencial.' },
)

/** Repara borradores que guardaron el régimen después de desmarcar el período. */
export function normalizeServiceMoratoria<T extends { moratoria?: boolean; regimen_moratoria?: unknown }>(service: T): T {
  if (service.moratoria || service.regimen_moratoria === undefined) return service

  const normalized = { ...service }
  delete normalized.regimen_moratoria
  return normalized
}

/**
 * La declaración de insalubridad viaja solo si la actividad la admite y se cargó algún dato. El borrador la conserva, así
 * cambiar de actividad y volver no la borra.
 */
export function withInsalubrityDeclaration<T extends ServiceInput>(service: T, admitted: boolean): T {
  const declaration = service.declaracion_insalubridad
  if (!declaration || (admitted && service.regimen_diferencial && (declaration.fecha || declaration.norma.trim()))) return service

  const normalized = { ...service }
  delete normalized.declaracion_insalubridad
  return normalized
}

/**
 * Los datos diferenciales del servicio que viajan: los que admite su actividad. El borrador los conserva, así cambiar de
 * actividad y volver no los borra; a medio cargar o con otra actividad, la API responde 422.
 */
export function withDifferentialData<T extends ServiceInput>(service: T, { declaration = false, flightHours = false, activity }: {
  declaration?: boolean
  flightHours?: boolean
  /** La actividad del servicio, si el caso tiene más de una. */
  activity?: ActivityChoice
} = {}): T {
  const normalized = { ...withInsalubrityDeclaration(service, declaration) }
  if (!flightHours) delete normalized.horas_vuelo
  delete normalized.actividad_diferencial
  return activity ? { ...normalized, actividad_diferencial: activity } : normalized
}

export const paySchema = z.object({
  periodo: month,
  monto: money,
  tipo: serviceType,
  /** Parte de `monto` que es aguinaldo, como la informa el documento: la API la descuenta (contrato T-37). */
  sac: money.optional(),
  /** Moneda de `monto` y de `sac`, antes de 1992: la API la pasa a pesos sin redondear (contrato T-237). */
  moneda: z.enum(currencyKeys, { message: FALTA_LA_MONEDA }).optional(),
}).superRefine((fila, context) => {
  const message = problemaDeMoneda(fila)
  if (message) context.addIssue({ code: 'custom', path: ['moneda'], message })
})

export const servicesSchema = z.object({
  servicios: z.array(serviceSchema).min(1, 'Agregá al menos un período de servicios.'),
  /** La actividad del catálogo o, si no está, los requisitos de su norma: nunca los dos (contrato T-48). */
  actividad_diferencial: differentialActivitySchema.optional(),
  requisitos_diferenciales: differentialThresholdSchema.optional(),
  /** Solo para las ventanas de construcción y de la Ley 20.475. */
  fecha_solicitud: date.optional(),
}).superRefine(({ servicios, actividad_diferencial, requisitos_diferenciales }, context) => {
  const differential = servicios.filter((row) => row.regimen_diferencial)
  // Los servicios que no traen su actividad toman la de la solicitud o los requisitos declarados, que valen para un solo
  // régimen. Construcción y rural tienen una sola actividad, y la API la aplica sola (contrato T-139).
  const pending = new Set(differential
    .filter((row) => requiresDeclaredThresholds(row.regimen_diferencial) && !row.actividad_diferencial)
    .map((row) => row.regimen_diferencial))
  const declared = requisitos_diferenciales !== undefined
  const activity = actividad_diferencial !== undefined
  if (pending.size > 0 ? pending.size > 1 || declared === activity : declared || (activity && differential.length === 0)) {
    context.addIssue({ code: 'custom', path: ['servicios'], message: 'Revisá los requisitos declarados para el régimen diferencial.' })
  }
})

export const payDetailsSchema = z.discriminatedUnion('modo', [
  z.object({
    modo: z.literal('mensual'),
    remuneraciones: z.array(paySchema),
    modo_promedio: z.enum(['ultimas_120_remuneraciones', 'ultimos_10_anios_calendario']).optional(),
  }),
  z.object({
    modo: z.literal('simulacion'),
    promedio_actualizado: money,
    /** El de las rentas, con servicios en dependencia y como autónomo (contrato T-218). Vacío no viaja. */
    promedio_autonomo: optionalNonNegativeMoney,
  }),
])

export function prepareCase(
  details: z.output<typeof detailsSchema>,
  services: z.output<typeof servicesSchema>,
  pay: z.output<typeof payDetailsSchema>,
  specialRegime?: ValidatedRegime,
): CaseRequest {
  const { otras_prestaciones: otherBenefits, zona_austral: zona, ...caseDetails } = details
  const { hijos, ...affiliate } = details.afiliado
  const { regimen, ...special } = specialRegime ?? { regimen: 'general' as const }
  const differential = services.servicios.some((row) => row.regimen_diferencial)
  return {
    ...caseDetails,
    afiliado: (!differential || caseDetails.prestacion === 'jubilacion_ley_27675') && affiliate.sexo === 'mujer' && hijos && Object.values(hijos).some((value) => value !== undefined)
      ? { ...affiliate, hijos }
      : affiliate,
    servicios: services.servicios.map(normalizeServiceMoratoria),
    ...(services.actividad_diferencial ? { actividad_diferencial: services.actividad_diferencial } : {}),
    ...(services.requisitos_diferenciales ? { requisitos_diferenciales: services.requisitos_diferenciales } : {}),
    ...(services.fecha_solicitud ? { fecha_solicitud: services.fecha_solicitud } : {}),
    // Con remuneraciones, pide el promedio mes por mes para exportar los 120 meses (contrato T-85).
    ...(pay.modo === 'mensual' && pay.remuneraciones.length > 0 ? {
      remuneraciones: pay.remuneraciones,
      detalle_promedio: true,
      ...(pay.modo_promedio === 'ultimos_10_anios_calendario' ? { modo_promedio: pay.modo_promedio } : {}),
    } : {}),
    ...(pay.modo === 'simulacion' ? {
      promedio_actualizado: pay.promedio_actualizado,
      ...(pay.promedio_autonomo !== undefined ? { promedio_autonomo: pay.promedio_autonomo } : {}),
    } : {}),
    ...(regimen !== 'general' ? { regimen, regimen_especial: special } : {}),
    ...(otherBenefits !== undefined ? { otras_prestaciones: otherBenefits } : {}),
    ...(zona ? { zona_austral: zona } : {}),
  }
}
