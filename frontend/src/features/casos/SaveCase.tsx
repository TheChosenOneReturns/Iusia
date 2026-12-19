import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { AnimatedAsset } from '../../components/motion/AnimatedAsset'
import { useCaseStore } from '../../lib/caso/caseStore'
import { anotarVersion, enOrden, useEstadoAutoguardado, versionVigente, type EstadoAutoguardado } from '../../lib/casos/autoguardado'
import { useSession } from '../../lib/casos/session'
import { puedeGuardar, type Caso } from '../../lib/casos/types'
import { useDialogExit } from '../../lib/useDialogExit'
import { showToast } from '../../lib/toast'
import { tramiteFor } from './caseActions'

/** Nombre del caso nuevo, en un diálogo corto: es la única pregunta que hace guardar por primera vez. */
function NameDialog({ inicial, onSave, onClose }: { inicial: string; onSave: (nombre: string) => Promise<void>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  // El nombre de la Historia Laboral, si la persona lo eligió al importarla.
  const [nombre, setNombre] = useState(inicial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { closing, requestClose } = useDialogExit(dialog, onClose)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (typeof element.showModal === 'function') {
      if (!element.open) element.showModal()
    } else {
      element.setAttribute('open', '')
    }
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!nombre.trim()) {
      setError('Escribí un nombre para encontrar el caso después.')
      return
    }
    setBusy(true)
    try {
      await onSave(nombre.trim())
      requestClose()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'No pudimos guardar el caso.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="reauth-dialog" aria-labelledby="guardar-titulo" data-closing={closing || undefined}
      onCancel={(event) => { event.preventDefault(); requestClose() }}>
      <form method="dialog" noValidate onSubmit={(event) => void submit(event)} className="grid gap-4">
        <h2 id="guardar-titulo" className="surface-heading m-0">Guardar el caso</h2>
        <label htmlFor="caso-nombre" className="grid gap-1 text-sm font-semibold text-slate-800">
          Nombre del caso
          <input id="caso-nombre" autoComplete="off" value={nombre} aria-invalid={Boolean(error)}
            aria-describedby={error ? 'caso-nombre-error' : 'caso-nombre-ayuda'}
            onChange={(event) => { setNombre(event.target.value); setError('') }}
            className="wizard-control min-h-11 rounded-md border px-3 py-2 text-base font-normal text-slate-950" />
        </label>
        <p id="caso-nombre-ayuda" className="m-0 text-xs text-slate-600">Usá una referencia interna, por ejemplo «Expediente 12». El título queda visible para tu estudio.</p>
        {error && <p id="caso-nombre-error" role="alert" className="callout-banner is-danger m-0">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="inicio-secundario" onClick={requestClose}>Cancelar</button>
          <button type="submit" className="inicio-primario" aria-disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
    </dialog>
  )
}

const hora = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' })

/** El estado del autoguardado junto a «Guardar»: qué pasó con el borrador, sin interrumpir. */
function EstadoBorrador({ estado }: { estado: EstadoAutoguardado }) {
  const texto = estado.estado === 'guardando' ? 'Guardando el borrador…'
    : estado.estado === 'guardado' ? 'Borrador guardado'
      : estado.estado === 'inactivo' ? '' : 'Borrador sin guardar'
  return (
    <span className="case-autosave" role="status" data-estado={estado.estado}
      title={estado.estado === 'guardado' ? `A las ${hora.format(estado.hora)}` : 'mensaje' in estado ? estado.mensaje : undefined}>
      {texto}
      {'mensaje' in estado && <span className="visually-hidden">. {estado.mensaje}</span>}
    </span>
  )
}

/**
 * Guardar el caso (DESIGN.md §3.7, momento F). Sin sesión, invita a ingresar volviendo a esta pantalla. Con sesión
 * guarda el caso en memoria tal como está: campos de cada pantalla, resultados y etapas.
 */
export function SaveCase() {
  const session = useSession()
  const store = useCaseStore()
  const { pathname } = useLocation()
  const [naming, setNaming] = useState(false)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const autoguardado = useEstadoAutoguardado()
  const avisado = useRef('')

  // Una pausa del autoguardado (conflicto, sesión vencida) se avisa una vez, con el motivo entero.
  useEffect(() => {
    if (autoguardado.estado !== 'pausado' || avisado.current === autoguardado.mensaje) return
    avisado.current = autoguardado.mensaje
    showToast(autoguardado.mensaje, 'error')
  }, [autoguardado])

  useEffect(() => {
    if (!saved) return
    const timer = window.setTimeout(() => setSaved(false), 1500)
    return () => window.clearTimeout(timer)
  }, [saved])

  if (!store) return null
  // Mientras carga la sesión se reserva el lugar, así el hilo no se reacomoda (CLS).
  if (session.estado === 'cargando') return <span className="case-save is-placeholder" aria-hidden="true">Ingresá para guardar</span>
  if (session.estado === 'sin-sesion') {
    return (
      <Link to={`/ingresar?volver=${encodeURIComponent(pathname)}`} className="case-save is-link">
        Ingresá para guardar
      </Link>
    )
  }

  const confirm = ({ version, id, nombre, sellos }: Caso) => {
    anotarVersion(id, version)
    session.setCasoAbierto({ id, nombre, version, sellos })
    setSaved(true)
    showToast(`Caso guardado: ${nombre}`)
  }

  async function create(nombre: string) {
    const caso = await enOrden(() => session.conSesion((repo) => repo.casos.crear({ nombre, tramite: tramiteFor(pathname), snapshot: store!.snapshot() })))
    confirm(caso)
  }

  async function save() {
    // Se avisa antes de intentar: con la suscripción vencida el servidor no guarda (402).
    if (!puedeGuardar(session.sesion)) {
      showToast('La suscripción del estudio está vencida: podés ver los casos, pero no guardar cambios.', 'error')
      return
    }
    const abierto = session.casoAbierto
    if (!abierto) {
      setNaming(true)
      return
    }
    setBusy(true)
    try {
      // En orden con el autoguardado, y con la versión que dejó: los dos escriben el mismo caso.
      const caso = await enOrden(() => session.conSesion((repo) => repo.casos.guardar(abierto.id, {
        snapshot: store!.snapshot(), version: versionVigente(abierto.id, abierto.version),
      })))
      confirm(caso)
    } catch (problem) {
      showToast(problem instanceof Error ? problem.message : 'No pudimos guardar el caso.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className="case-save" onClick={() => void save()} aria-disabled={busy || !puedeGuardar(session.sesion)}
        title={puedeGuardar(session.sesion) ? undefined : 'Con la suscripción vencida no se guardan cambios.'}>
        <AnimatedAsset name="guardado" state={saved ? 'check' : 'nube'} />
        {busy ? 'Guardando…' : session.casoAbierto ? 'Guardar' : 'Guardar caso'}
      </button>
      <EstadoBorrador estado={autoguardado} />
      {naming && <NameDialog inicial={store.get<string | undefined>('carga.nombre') ?? ''} onSave={create} onClose={() => setNaming(false)} />}
    </>
  )
}
