import { z } from 'zod'
import type { components } from '../../api/schema'

export type CaseRequest = components['schemas']['HaberInicialSolicitud']
export type ServiceInput = z.input<typeof serviceSchema>
export type PayInput = z.input<typeof paySchema>
export type CaseDetails = z.input<typeof detailsSchema>

export const serviceTypes = {
  dependencia: 'Relación de dependencia',
  autonomo: 'Autónomo',
} as const

export const benefits = {
  jubilacion_ordinaria: 'Jubilación ordinaria',
  edad_avanzada: 'Prestación por edad avanzada',
} as const

export const criteria = {
  oficial: 'Coeficientes oficiales',
  judicial_isbic: 'Criterio judicial ISBIC',
} as const

const date = z.string().date('Ingresá una fecha válida.')
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Ingresá un período AAAA-MM válido.')
const money = z.string().trim()
  .regex(/^-?\d+(?:[.,]\d{1,2})?$/, 'Ingresá un importe sin separador de miles y con hasta dos decimales.')
  .transform((value) => {
    const [integer, cents = ''] = value.split(/[.,]/)
    return integer + '.' + cents.padEnd(2, '0')
  })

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
  prestacion: z.enum(['jubilacion_ordinaria', 'edad_avanzada']),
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
}).refine(
  ({ afiliado, fecha_cese }) => afiliado.fecha_nacimiento <= fecha_cese,
  { path: ['fecha_cese'], message: 'El cese debe ser igual o posterior al nacimiento.' },
)

export const serviceSchema = z.object({
  desde: date,
  hasta: date,
  tipo: serviceType,
  con_aportes: z.boolean(),
}).refine(
  ({ desde, hasta }) => desde <= hasta,
  { path: ['hasta'], message: 'El fin debe ser igual o posterior al inicio.' },
)

export const paySchema = z.object({
  periodo: month,
  monto: money,
  tipo: serviceType,
})

export const servicesSchema = z.object({
  servicios: z.array(serviceSchema).min(1, 'Agregá al menos un período de servicios.'),
})

export const payDetailsSchema = z.discriminatedUnion('modo', [
  z.object({
    modo: z.literal('mensual'),
    remuneraciones: z.array(paySchema),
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
): CaseRequest {
  const { hijos, ...affiliate } = details.afiliado
  return {
    ...details,
    afiliado: affiliate.sexo === 'mujer' && hijos && Object.values(hijos).some((value) => value !== undefined)
      ? { ...affiliate, hijos }
      : affiliate,
    servicios: services.servicios,
    ...(pay.modo === 'mensual' && pay.remuneraciones.length > 0 ? { remuneraciones: pay.remuneraciones } : {}),
    ...(pay.modo === 'simulacion' ? { promedio_actualizado: pay.promedio_actualizado } : {}),
  }
}
