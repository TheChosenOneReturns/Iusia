import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { useCaseStore } from '../../lib/caso/caseStore'
import {
  anotarVersion,
  enOrden,
  esBorradorAutomatico,
  marcarCasoNombrado,
  marcarResultadosGuardados,
  useEsBorradorAutomatico,
  useResultadosSinGuardar,
  versionVigente,
} from '../../lib/casos/autoguardado'
import { useSession } from '../../lib/casos/session'
import { puedeGuardar, type Caso } from '../../lib/casos/types'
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

  const confirm = ({ version, id, nombre, sellos }: Caso) => {
    anotarVersion(id, version)
    marcarCasoNombrado(id)
    if (store) marcarResultadosGuardados(id, store.snapshot())
    session.setCasoAbierto({ id, nombre, version, sellos })
    setSaved(true)
    showToast(`Caso guardado: ${nombre}`)
  }

  async function create(nombre: string) {
    if (!store) return
    const abierto = session.casoAbierto
    const caso = await enOrden(() => session.conSesion((repo) => (
      abierto && esBorradorAutomatico(abierto.id)
        ? repo.casos.guardar(abierto.id, {
            snapshot: store.snapshot(),
            version: versionVigente(abierto.id, abierto.version),
            nombre,
          })
        : repo.casos.crear({ nombre, tramite: tramiteFor(pathname), snapshot: store.snapshot() })
    )))
    confirm(caso)
  }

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
      // En orden con el autoguardado, y con la versión que dejó: los dos escriben el mismo caso.
      const caso = await enOrden(() => session.conSesion((repo) => repo.casos.guardar(abierto.id, {
        snapshot: store.snapshot(), version: versionVigente(abierto.id, abierto.version),
      })))
      confirm(caso)
    } catch (problem) {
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
    necesitaNombre,
    tieneResultadosSinGuardar,
    canSave: puedeGuardar(session.sesion),
    defaultName: store?.get<string | undefined>('carga.nombre') ?? '',
  }
}
