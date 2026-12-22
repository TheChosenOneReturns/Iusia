import type { components } from '../../api/schema'
import { payDetailsSchema, prepareCase, type CaseDetails, type CaseRequest, type PayInput } from '../caso/caseDraft'

type DerechoSolicitud = components['schemas']['DerechoSolicitud']
export type ViaDeJubilacion = CaseRequest['prestacion']

/** La base del haber, como está en el borrador del caso. */
export interface BaseDelHaber {
  modo: 'mensual' | 'simulacion'
  modoPromedio?: 'ultimas_120_remuneraciones' | 'ultimos_10_anios_calendario'
  promedio: string
  remuneraciones: readonly PayInput[]
}

/**
 * El mes desde el que cobra: el del día siguiente al cese. Con un cese el 31/10 es 11, y el 15/10, el mismo mes. Si para
 * ese mes todavía no hay montos oficiales y para el del cese sí, se usa el del cese.
 */
export function altaDespuesDe(cese: string, ultimoMes?: string) {
  const siguiente = new Date(`${cese}T00:00:00Z`)
  if (Number.isNaN(siguiente.getTime())) return ''
  siguiente.setUTCDate(siguiente.getUTCDate() + 1)
  const alta = siguiente.toISOString().slice(0, 7)
  const mesDelCese = cese.slice(0, 7)
  return ultimoMes && alta > ultimoMes && mesDelCese <= ultimoMes ? mesDelCese : alta
}

/**
 * La solicitud del haber para la vía que se cumple, con los mismos datos que se evaluaron y con `prepareCase`, la función
 * de la carga: así el importe de la consulta es el que da el paso siguiente. `falta` dice por qué no se puede pedir.
 */
export function prepararEstimacion({ evaluada, via, alta, datos, base, regimen }: {
  evaluada: DerechoSolicitud
  via: ViaDeJubilacion
  alta: string
  datos: Pick<CaseDetails, 'criterio_actualizacion' | 'zona_austral'>
  base: BaseDelHaber
  /** El régimen especial cargado en el caso, si hay: la consulta evalúa el general. */
  regimen?: string
}): { solicitud: CaseRequest; falta?: never } | { solicitud?: never; falta: 'regimen' | 'base' | 'incompleta' } {
  if (regimen && regimen !== 'general' && via !== 'edad_avanzada') return { falta: 'regimen' }
  if (base.modo === 'simulacion' ? !base.promedio.trim() : base.remuneraciones.length === 0) return { falta: 'base' }
  const pagos = payDetailsSchema.safeParse(base.modo === 'simulacion'
    ? { modo: 'simulacion', promedio_actualizado: base.promedio }
    : { modo: 'mensual', remuneraciones: base.remuneraciones, modo_promedio: base.modoPromedio })
  if (!pagos.success) return { falta: 'incompleta' }
  const { fecha_evaluacion: cese, afiliado, servicios = [], actividad_diferencial, requisitos_diferenciales, otras_prestaciones, fecha_diagnostico } = evaluada
  return {
    solicitud: prepareCase({
      periodo_alta: alta, fecha_cese: cese, prestacion: via, criterio_actualizacion: datos.criterio_actualizacion, afiliado,
      otras_prestaciones, zona_austral: (datos.zona_austral || undefined) as components['schemas']['ZonaAustral'] | undefined,
      ...(via === 'jubilacion_ley_27675' ? { fecha_solicitud: cese, fecha_diagnostico } : {}),
    } as Parameters<typeof prepareCase>[0], { servicios, actividad_diferencial, requisitos_diferenciales } as Parameters<typeof prepareCase>[1], pagos.data),
  }
}
