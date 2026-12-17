import { z } from 'zod'
import type { components } from '../../api/schema'
import { contractDate as date, contractMoney as money, contractMonth as month, optionalNonNegativeMoney } from '../../lib/contractFields'
import type { ValidatedRegime } from './specialRegime'
import { zonasAustrales, type ZonaAustral } from './caseLabels'
import { differentialActivitySchema, differentialRegimeSchema, differentialThresholdSchema, requiresDeclaredThresholds } from './differentialRegime'

export type CaseRequest = components['schemas']['HaberInicialSolicitud']
export type ServiceInput = z.input<typeof serviceSchema>
export type PayInput = z.input<typeof paySchema>
export type CaseDetails = z.input<typeof detailsSchema>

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
  /** Concurrencia de haberes (contrato T-44): va en la raíz y solo entra en el H del bono. Vacío no viaja. */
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
}).refine(
  ({ desde, hasta }) => desde <= hasta,
  { path: ['hasta'], message: 'El fin debe ser igual o posterior al inicio.' },
).refine(
  // Los meses regularizados no acreditan tareas del régimen: la API responde 422 (contrato T-48).
  ({ moratoria, regimen_diferencial }) => !(moratoria && regimen_diferencial),
  { path: ['regimen_diferencial'], message: 'Un período por moratoria no acredita tareas del régimen diferencial.' },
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

export const paySchema = z.object({
  periodo: month,
  monto: money,
  tipo: serviceType,
  /** Parte de `monto` que es aguinaldo, como la informa el documento: la API la descuenta (contrato T-37). */
  sac: money.optional(),
})

export const servicesSchema = z.object({
  servicios: z.array(serviceSchema).min(1, 'Agregá al menos un período de servicios.'),
  /** La actividad del catálogo o, si no está, los requisitos de su norma: nunca los dos (contrato T-48). */
  actividad_diferencial: differentialActivitySchema.optional(),
  requisitos_diferenciales: differentialThresholdSchema.optional(),
  /** Solo para las ventanas de construcción y de la Ley 20.475. */
  fecha_solicitud: date.optional(),
}).superRefine(({ servicios, actividad_diferencial, requisitos_diferenciales }, context) => {
  const regimes = new Set(servicios.flatMap((row) => row.regimen_diferencial ? [row.regimen_diferencial] : []))
  const [selected] = regimes
  if (regimes.size > 1) {
    context.addIssue({ code: 'custom', path: ['servicios'], message: 'Elegí un mismo régimen para todos los servicios diferenciales.' })
    return
  }
  const declared = requisitos_diferenciales !== undefined
  const activity = actividad_diferencial !== undefined
  if (requiresDeclaredThresholds(selected) ? declared === activity : declared || (activity && !selected)) {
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
    afiliado: !differential && affiliate.sexo === 'mujer' && hijos && Object.values(hijos).some((value) => value !== undefined)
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
    ...(pay.modo === 'simulacion' ? { promedio_actualizado: pay.promedio_actualizado } : {}),
    ...(regimen !== 'general' ? { regimen, regimen_especial: special } : {}),
    ...(otherBenefits !== undefined ? { otras_prestaciones: otherBenefits } : {}),
    ...(zona ? { zona_austral: zona } : {}),
  }
}
