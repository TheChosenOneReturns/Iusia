import { useCallback } from 'react'
import { useNavigate } from 'react-router'
import { caseStages, useCaseStore } from '../../lib/caso/caseStore'
import { stageInfo } from '../../lib/caso/caseThreadRoutes'
import { aAbierto, actualizarPermisos, enOrden, guardarYa, loPendiente, seguirCaso, versionVigente } from '../../lib/casos/autoguardado'
import { antesDeDejarElCaso } from '../../lib/casos/salida'
import { soloLectura, useSession } from '../../lib/casos/session'
import type { Caso, ClienteCitado, Tramite } from '../../lib/casos/types'
import { showToast } from '../../lib/toast'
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
  // Después de la consulta de derecho se siguió con la carga: se retoma ahí (T-217).
  if (stage === 'derecho' && Number(fields['carga.paso'] ?? 0) >= 2) return '/caso'
  return (stage ? caso.snapshot.stages[stage]?.path ?? stageInfo[stage].path : undefined) ?? '/caso'
}

/**
 * Abre un caso guardado: reemplaza el caso en memoria y lleva directo a su resultado o última etapa. Antes guarda lo
 * pendiente del que estaba abierto (E1-06). Si es el mismo caso, sigue con lo que hay en pantalla, que es lo más
 * nuevo, salvo que otra sesión haya guardado después y acá no falte guardar nada.
 */
export function useOpenCase() {
  const store = useCaseStore()
  const session = useSession()
  const navigate = useNavigate()
  return useCallback(async (caso: Caso, destino?: string, fields?: Record<string, unknown>) => {
    const abierto = session.casoAbierto
    let reemplazar = abierto?.id !== caso.id
    if (reemplazar) {
      if (!(await antesDeDejarElCaso())) return
    } else {
      await guardarYa()
      const { borrador, resultados } = loPendiente()
      reemplazar = !borrador && !resultados && caso.version > versionVigente(caso.id, abierto!.version)
    }
    if (reemplazar) {
      store?.restore({ fields: { ...caso.snapshot.fields, ...fields }, stages: caso.snapshot.stages })
      seguirCaso(caso)
      session.setCasoAbierto(aAbierto(caso))
    } else {
      // Es el mismo caso, pero mientras tanto pudieron dar o quitar un acceso (E4-02).
      actualizarPermisos(session, caso)
      if (fields) store?.load(fields)
    }
    if (soloLectura(caso)) showToast(`Solo lectura: lo lleva ${caso.responsable.nombre}. Lo que cambies se guarda en una copia.`, 'info')
    const to = destino ?? caseEntryPath(caso)
    navigateWithTransition((path) => void navigate(path), window.location.pathname, to)
  }, [store, session, navigate])
}

/**
 * Vacía la carga para empezar otro caso, después de guardar lo pendiente. Con `descartar`, la persona ya dijo que no
 * quiere guardarlo. Con `cliente`, el caso que se guarde queda a su nombre. Devuelve `false` si prefirió quedarse.
 */
export function useEmpezarCaso() {
  const store = useCaseStore()
  const session = useSession()
  return useCallback(async ({ descartar = false, cliente }: { descartar?: boolean; cliente?: ClienteCitado } = {}) => {
    if (!descartar && !(await antesDeDejarElCaso())) return false
    // Después de cualquier guardado en curso, así no vuelve a abrir el anterior.
    await enOrden(async () => {
      store?.restore({ fields: cliente ? { 'carga.cliente': cliente } : {}, stages: {} }, { enPantalla: true })
      session.setCasoAbierto(null)
    })
    return true
  }, [store, session])
}
