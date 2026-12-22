import { caseState, type CasoResumen, type SenalCaso } from '../../lib/casos/types'

/** Un número de la actividad del estudio: una señal del servidor o el estado «desactualizado» (E4-05). */
export type Vista = SenalCaso | 'desactualizado'

/** En el orden en que se muestran: primero lo que espera algo. */
export const vistas: Record<Vista, { titulo: string; explica: string }> = {
  borrador_detenido: { titulo: 'Borradores detenidos', explica: 'No tienen resultados y no cambian desde hace siete días o más.' },
  en_revision: { titulo: 'En revisión', explica: 'Tienen pedida una revisión que todavía nadie completó.' },
  sin_entregar: { titulo: 'Sin entregar', explica: 'Tienen resultados y ninguna entrega anotada después del último. Lo que se imprimió antes de que Iusia lo anotara no cuenta.' },
  desactualizado: { titulo: 'Con datos anteriores', explica: 'Se calcularon con datos anteriores a los vigentes. Iusia no los recalcula solo.' },
  entregado: { titulo: 'Entregados en 30 días', explica: 'Tienen una entrega anotada en los últimos treinta días, aunque después se hayan recalculado.' },
}

export const esVista = (valor: string | null): valor is Vista => valor !== null && Object.hasOwn(vistas, valor)

/** La misma condición cuenta y filtra: un número no puede decir otra cosa que su lista. */
export function cumple(caso: CasoResumen, vista: Vista, vigente?: string) {
  return vista === 'desactualizado' ? caseState(caso, vigente) === vista : caso.senales.includes(vista)
}

/** Lo que dice la fila debajo del estado, para que se vea por qué está en la lista. */
export function etiquetas({ senales }: Pick<CasoResumen, 'senales'>) {
  const tiene = (senal: SenalCaso) => senales.includes(senal)
  return [
    tiene('borrador_detenido') && 'Detenido',
    tiene('en_revision') && 'En revisión',
    tiene('sin_entregar') ? (tiene('entregado') ? 'Recalculado sin entregar' : 'Sin entregar') : tiene('entregado') && 'Entregado',
  ].filter((texto) => texto !== false)
}
