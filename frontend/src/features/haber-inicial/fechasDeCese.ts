import { apiClient } from '../../api/client'
import type { components } from '../../api/schema'

type Request = components['schemas']['HaberInicialSolicitud']
export type FechasDeCese = components['schemas']['FechasDeCeseResultado']
export type FechaDeCese = components['schemas']['FechaDeCese']

/**
 * La comparación de fechas de cese (T-97) necesita las remuneraciones en relación de dependencia mes a mes y el régimen
 * general: con el promedio ya actualizado, rentas de autónomos o un régimen especial, la API responde 422. Así la
 * sección no ofrece lo que no se puede calcular. No calcula nada: solo mira qué trae la solicitud.
 */
export function admiteFechasDeCese(request?: Request): request is Request {
  if (!request || request.promedio_actualizado !== undefined) return false
  if (request.regimen && request.regimen !== 'general') return false
  const remuneraciones = request.remuneraciones ?? []
  return remuneraciones.some(({ tipo }) => tipo === 'dependencia') && !remuneraciones.some(({ tipo }) => tipo === 'autonomo')
}

/** Los 12 meses que terminan en el del cese cargado, como los propone la API sin rango. */
export async function compararFechasDeCese(haber: Request) {
  // El detalle del promedio no cambia ningún importe y la comparación no lo usa.
  const haber_inicial = { ...haber, detalle_promedio: undefined }
  const { data, error } = await apiClient.POST('/v1/haber-inicial/fechas-de-cese', { body: { haber_inicial } })
  return data ? { resultado: data } : { error: error?.mensaje ?? 'El motor no devolvió la comparación.' }
}
