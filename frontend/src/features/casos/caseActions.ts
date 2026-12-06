import { useCallback } from 'react'
import { useNavigate } from 'react-router'
import { caseStages, useCaseStore } from '../../lib/caso/caseStore'
import { stageInfo } from '../../lib/caso/caseThreadRoutes'
import { useSession } from '../../lib/casos/session'
import type { Caso, Tramite } from '../../lib/casos/types'
import { navigateWithTransition } from '../../lib/viewTransition'

export const tramiteLabels: Record<Tramite, string> = {
  jubilacion_ordinaria: 'Jubilación ordinaria',
  retiro_invalidez: 'Retiro por invalidez',
  pension: 'Pensión por fallecimiento',
  movilidad: 'Movilidad',
  liquidacion: 'Liquidación de sentencia',
}

/** Trámite del caso según la pantalla desde la que se guarda. */
export function tramiteFor(pathname: string): Tramite {
  if (pathname.startsWith('/retiro-invalidez')) return 'retiro_invalidez'
  if (pathname.startsWith('/pension')) return 'pension'
  return 'jubilacion_ordinaria'
}

/** Última etapa hecha del caso, para la lista y para abrirlo donde quedó. */
export function lastStage(caso: Pick<Caso, 'snapshot'>) {
  return [...caseStages].reverse().find((stage) => caso.snapshot.stages[stage])
}

/** Abre un caso guardado: reemplaza el caso en memoria y lleva a su última etapa (o a la que se pida). */
export function useOpenCase() {
  const store = useCaseStore()
  const session = useSession()
  const navigate = useNavigate()
  return useCallback((caso: Caso, destino?: string, fields?: Record<string, unknown>) => {
    store?.restore({ fields: { ...caso.snapshot.fields, ...fields }, stages: caso.snapshot.stages })
    session.setCasoAbierto({ id: caso.id, nombre: caso.nombre, version: caso.version, sellos: caso.sellos })
    const stage = lastStage(caso)
    const to = destino ?? (stage ? caso.snapshot.stages[stage]?.path ?? stageInfo[stage].path : undefined) ?? '/caso'
    navigateWithTransition((path) => void navigate(path), window.location.pathname, to)
  }, [store, session, navigate])
}
