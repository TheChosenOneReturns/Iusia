import type { CaseStage } from './caseStore'

/** Etapas del hilo del caso, con su pantalla (DESIGN.md §3.5). */
export const stageInfo: Record<CaseStage, { label: string; path?: string; routes: readonly string[] }> = {
  carga: { label: 'Carga', path: '/caso', routes: ['/caso'] },
  haber: { label: 'Haber inicial', path: '/haber-inicial', routes: ['/haber-inicial', '/retiro-invalidez', '/pension'] },
  comparacion: { label: 'Comparación', routes: [] },
  movilidad: { label: 'Movilidad', path: '/movilidad', routes: ['/movilidad'] },
  liquidacion: { label: 'Liquidación', path: '/liquidacion', routes: ['/liquidacion'] },
  entrega: { label: 'Entrega', routes: [] },
}

/** Etapas que pueden ser «el siguiente paso»: la comparación y la entrega son opcionales. */
export const mainPath: readonly CaseStage[] = ['carga', 'haber', 'movilidad', 'liquidacion']

export const caseThreadRoutes = new Set(Object.values(stageInfo).flatMap(({ routes }) => routes))
