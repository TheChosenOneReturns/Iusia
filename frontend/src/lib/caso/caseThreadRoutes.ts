import type { CaseStage } from './caseStore'

/** Etapas del hilo del caso, con su pantalla (DESIGN.md §3.5). */
export const stageInfo: Record<CaseStage, { label: string; path?: string; routes: readonly string[] }> = {
  carga: { label: 'Carga', path: '/caso', routes: ['/caso'] },
  haber: { label: 'Haber inicial', path: '/haber-inicial', routes: ['/haber-inicial', '/conciliacion', '/retiro-invalidez', '/pension'] },
  comparacion: { label: 'Comparación', routes: ['/comparativo'] },
  movilidad: { label: 'Movilidad', path: '/movilidad', routes: ['/movilidad'] },
  liquidacion: { label: 'Liquidación', path: '/liquidacion', routes: ['/liquidacion'] },
  entrega: { label: 'Entrega', routes: [] },
}

/** Etapas que pueden ser «el siguiente paso»: la comparación y la entrega son opcionales. */
export const mainPath: readonly CaseStage[] = ['carga', 'haber', 'movilidad', 'liquidacion']

export const caseThreadRoutes = new Set(Object.values(stageInfo).flatMap(({ routes }) => routes))

/** Las prestaciones con formulario propio: no pasan por la carga ni por la comparación de criterios. */
const benefitLabels: Record<string, string> = {
  '/retiro-invalidez': 'Retiro por invalidez',
  '/pension': 'Pensión',
}

/**
 * Las etapas que tienen sentido en esta pantalla y cómo se llaman (DESIGN.md §9.3). En retiro y pensión, la etapa
 * del haber toma el nombre de la prestación y no se muestran la carga ni la comparación.
 */
export function threadStages(pathname: string, haberPath?: string): { stage: CaseStage; label: string }[] {
  const benefit = benefitLabels[pathname]
  const stages: readonly CaseStage[] = benefit ? ['haber', 'movilidad', 'liquidacion', 'entrega'] : Object.keys(stageInfo) as CaseStage[]
  return stages.map((stage) => ({
    stage,
    label: stage === 'haber' ? (benefit ?? benefitLabels[haberPath ?? ''] ?? stageInfo.haber.label) : stageInfo[stage].label,
  }))
}
