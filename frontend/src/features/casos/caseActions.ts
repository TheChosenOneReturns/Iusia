import { useCallback } from 'react'
import { useNavigate } from 'react-router'
import { caseStages, useCaseStore } from '../../lib/caso/caseStore'
import { stageInfo } from '../../lib/caso/caseThreadRoutes'
import { marcarResultadosGuardados } from '../../lib/casos/autoguardado'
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

/** Pantalla de destino preferida al abrir un caso guardado: prioriza ir directo al resultado guardado. */
export function caseEntryPath(caso: Pick<Caso, 'snapshot'>) {
  const fields = caso.snapshot.fields
  if (fields['liquidacion.resultado']) return '/liquidacion'
  if (fields['movilidad.resultado']) return '/movilidad'
  if (fields['haber.calculo']) return '/haber-inicial'
  if (fields['retiro.resultado']) return '/retiro-invalidez'
  if (fields['pension.resultado']) return '/pension'
  const stage = lastStage(caso)
  return (stage ? caso.snapshot.stages[stage]?.path ?? stageInfo[stage].path : undefined) ?? '/caso'
}

/** Abre un caso guardado: reemplaza el caso en memoria y lleva directo a su resultado o última etapa. */
export function useOpenCase() {
  const store = useCaseStore()
  const session = useSession()
  const navigate = useNavigate()
  return useCallback((caso: Caso, destino?: string, fields?: Record<string, unknown>) => {
    store?.restore({ fields: { ...caso.snapshot.fields, ...fields }, stages: caso.snapshot.stages })
    marcarResultadosGuardados(caso.id, caso.snapshot)
    session.setCasoAbierto({ id: caso.id, nombre: caso.nombre, version: caso.version, sellos: caso.sellos })
    const to = destino ?? caseEntryPath(caso)
    navigateWithTransition((path) => void navigate(path), window.location.pathname, to)
  }, [store, session, navigate])
}
