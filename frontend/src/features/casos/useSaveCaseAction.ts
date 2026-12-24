import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { useCaseField, useCaseStore } from '../../lib/caso/caseStore'
import {
  esBorradorAutomatico,
  guardarCaso,
  revisarConflicto,
  useEsBorradorAutomatico,
  useResultadosSinGuardar,
  useSoloEnCopia,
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
  /** El caso de ejemplo de la guía no se guarda: ni solo ni a mano. */
  const [esEjemplo] = useCaseField<boolean | undefined>('carga.ejemplo', undefined)
  const tieneResultadosSinGuardar = useResultadosSinGuardar(session.casoAbierto?.id)
  const esBorradorAuto = useEsBorradorAutomatico(session.casoAbierto?.id)
  // Sin permiso para cambiarlo, o si ya no está, lo de la pantalla va a una copia (E4-02).
  const soloEnCopia = useSoloEnCopia(session.casoAbierto)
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
      const caso = await guardarCaso(session, store, { nombre, tramite: tramiteFor(pathname), aparte: soloEnCopia })
      setSaved(true)
      showToast(`Caso guardado: ${caso.nombre}${soloEnCopia && caso.reservado ? '. Es reservado: lo ven vos y el titular.' : ''}`)
    } catch (problem) {
      if (problem instanceof CasosError && problem.codigo === 'CONFLICTO') return revisarConflicto()
      throw problem
    }
  }

  const create = (nombre: string) => guardar(nombre)

  async function save() {
    if (!store || esEjemplo) return
    // Se avisa antes de intentar: con la suscripción vencida el servidor no guarda (402).
    if (!puedeGuardar(session.sesion)) {
      showToast('La suscripción del estudio está vencida: podés ver los casos, pero no guardar cambios.', 'error')
      return
    }
    const abierto = session.casoAbierto
    if (!abierto || soloEnCopia || esBorradorAutomatico(abierto.id)) {
      setNaming(true)
      return
    }
    setBusy(true)
    try {
      await guardar()
    } catch (problem) {
      // Le quitaron el acceso o el caso no está más: el estado ya lo dice, y lo que queda es guardar una copia.
      if (problem instanceof CasosError && (problem.codigo === 'NO_ENCONTRADO' || problem.codigo === 'SIN_PERMISO')) return setNaming(true)
      showToast(problem instanceof Error ? problem.message : 'No pudimos guardar el caso.', 'error')
    } finally {
      setBusy(false)
    }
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
    soloEnCopia,
    necesitaNombre,
    tieneResultadosSinGuardar,
    esEjemplo: Boolean(esEjemplo),
    canSave: puedeGuardar(session.sesion),
    defaultName: soloEnCopia ? `${session.casoAbierto!.nombre} (copia)` : store?.get<string | undefined>('carga.nombre') ?? '',
  }
}
