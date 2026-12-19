import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { useCaseStore } from '../../lib/caso/caseStore'
import {
  esBorradorAutomatico,
  guardarCaso,
  revisarConflicto,
  useEsBorradorAutomatico,
  useResultadosSinGuardar,
} from '../../lib/casos/autoguardado'
import { useSession } from '../../lib/casos/session'
import { CasosError, puedeGuardar } from '../../lib/casos/types'
import { showToast } from '../../lib/toast'
import { tramiteFor } from './caseActions'

/** Lógica compartida para guardar el caso y sus resultados desde el dock inferior o desde un resultado. */
export function useSaveCaseAction() {
  const session = useSession()
  const store = useCaseStore()
  const { pathname } = useLocation()
  const [naming, setNaming] = useState(false)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const tieneResultadosSinGuardar = useResultadosSinGuardar(session.casoAbierto?.id)
  const esBorradorAuto = useEsBorradorAutomatico(session.casoAbierto?.id)
  const necesitaNombre = !session.casoAbierto || esBorradorAuto

  useEffect(() => {
    if (!saved) return
    const timer = window.setTimeout(() => setSaved(false), 1500)
    return () => window.clearTimeout(timer)
  }, [saved])

  /** Guarda y confirma. Un conflicto abre la revisión de los cambios en lugar de un error (E1-06). */
  async function guardar(nombre?: string) {
    if (!store) return
    try {
      const caso = await guardarCaso(session, store, { nombre, tramite: tramiteFor(pathname) })
      setSaved(true)
      showToast(`Caso guardado: ${caso.nombre}`)
    } catch (problem) {
      if (problem instanceof CasosError && problem.codigo === 'CONFLICTO') return revisarConflicto()
      throw problem
    }
  }

  const create = (nombre: string) => guardar(nombre)

  async function save() {
    if (!store) return
    // Se avisa antes de intentar: con la suscripción vencida el servidor no guarda (402).
    if (!puedeGuardar(session.sesion)) {
      showToast('La suscripción del estudio está vencida: podés ver los casos, pero no guardar cambios.', 'error')
      return
    }
    const abierto = session.casoAbierto
    if (!abierto || esBorradorAutomatico(abierto.id)) {
      setNaming(true)
      return
    }
    setBusy(true)
    try {
      await guardar()
    } catch (problem) {
      if (problem instanceof CasosError && problem.codigo === 'NO_ENCONTRADO') return guardarComoNuevo()
      showToast(problem instanceof Error ? problem.message : 'No pudimos guardar el caso.', 'error')
    } finally {
      setBusy(false)
    }
  }

  /** El caso abierto ya no está en el estudio: lo de la pantalla se guarda como otro. */
  function guardarComoNuevo() {
    session.setCasoAbierto(null)
    showToast('Este caso ya no está en el estudio. Ponele un nombre para guardarlo como uno nuevo.', 'info')
    setNaming(true)
  }

  return {
    session,
    store,
    pathname,
    naming,
    setNaming,
    saved,
    busy,
    save,
    create,
    guardarComoNuevo,
    necesitaNombre,
    tieneResultadosSinGuardar,
    canSave: puedeGuardar(session.sesion),
    defaultName: store?.get<string | undefined>('carga.nombre') ?? '',
  }
}
