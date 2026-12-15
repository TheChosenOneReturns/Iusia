import type { CasoResumen } from './types'

export const DIAS_RETENCION_PAPELERA = 10
export const MS_RETENCION_PAPELERA = DIAS_RETENCION_PAPELERA * 24 * 60 * 60 * 1000

/** Marca de tiempo de referencia para calcular la retención de un caso en la papelera. */
export function fechaReferenciaPapelera(caso: Pick<CasoResumen, 'modificado' | 'eliminadoEn'>): string {
  return caso.eliminadoEn ?? caso.modificado
}

/** Indica si un caso en papelera superó los 10 días sin actividad y debe eliminarse automáticamente. */
export function estaVencidoEnPapelera(
  caso: Pick<CasoResumen, 'modificado' | 'eliminadoEn'>,
  ahora = Date.now(),
): boolean {
  const ts = new Date(fechaReferenciaPapelera(caso)).getTime()
  return Number.isFinite(ts) && ahora - ts > MS_RETENCION_PAPELERA
}

/** Días restantes (0 a 10) antes de que el caso se borre automáticamente de la papelera. */
export function diasRestantesPapelera(
  caso: Pick<CasoResumen, 'modificado' | 'eliminadoEn'>,
  ahora = Date.now(),
): number {
  const ts = new Date(fechaReferenciaPapelera(caso)).getTime()
  if (!Number.isFinite(ts)) return DIAS_RETENCION_PAPELERA
  return Math.max(0, Math.ceil((ts + MS_RETENCION_PAPELERA - ahora) / 86_400_000))
}

/** Texto legible para mostrar en la tabla de papelera cuántos días quedan antes del borrado definitivo. */
export function etiquetaVencimientoPapelera(
  caso: Pick<CasoResumen, 'modificado' | 'eliminadoEn'>,
  ahora = Date.now(),
): string {
  const dias = diasRestantesPapelera(caso, ahora)
  if (dias === 0) return 'Se borra hoy'
  if (dias === 1) return 'Se borra en 1 día'
  return `Se borra en ${dias} días`
}
