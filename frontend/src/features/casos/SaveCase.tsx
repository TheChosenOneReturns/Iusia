import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { AnimatedAsset } from '../../components/motion/AnimatedAsset'
import { guardarYa, revisarConflicto, useEstadoAutoguardado, type EstadoAutoguardado } from '../../lib/casos/autoguardado'
import { soloLectura } from '../../lib/casos/session'
import { useDialogExit } from '../../lib/useDialogExit'
import { showToast } from '../../lib/toast'
import { navigateWithTransition } from '../../lib/viewTransition'
import { useEmpezarCaso } from './caseActions'
import { RetomarCaso } from './RetomarCaso'
import { useSaveCaseAction } from './useSaveCaseAction'

/** Nombre del caso nuevo, en un diálogo corto: es la única pregunta que hace guardar por primera vez. */
export function NameDialog({ inicial, copia, onSave, onClose }: { inicial: string; copia?: boolean; onSave: (nombre: string) => Promise<void>; onClose: () => void }) {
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
        <h2 id="guardar-titulo" className="surface-heading m-0">{copia ? 'Guardar una copia' : 'Guardar el caso'}</h2>
        <label htmlFor="caso-nombre" className="grid gap-1 text-sm font-semibold text-slate-800">
          Nombre del caso
          <input id="caso-nombre" autoComplete="off" value={nombre} aria-invalid={Boolean(error)}
            aria-describedby={error ? 'caso-nombre-error' : 'caso-nombre-ayuda'}
            onChange={(event) => { setNombre(event.target.value); setError('') }}
            className="wizard-control min-h-11 rounded-md border px-3 py-2 text-base font-normal text-slate-950" />
        </label>
        <p id="caso-nombre-ayuda" className="m-0 text-xs text-slate-600">Usá una referencia interna, por ejemplo «Expediente 12». {copia ? 'La copia la llevás vos. El caso original no cambia.' : 'Lo ve tu estudio, salvo que después reserves el caso.'}</p>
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

/** El estado del autoguardado junto a «Guardar»: qué pasó con el borrador o si falta guardar un resultado nuevo. */
function EstadoBorrador({ estado, resultadoSinGuardar }: { estado: EstadoAutoguardado; resultadoSinGuardar: boolean }) {
  if (resultadoSinGuardar && estado.estado !== 'guardando') {
    return (
      <span
        className="case-autosave"
        role="status"
        data-estado="pendiente"
        title="Hay un resultado calculado en pantalla que todavía no se guardó dentro del caso."
      >
        Resultado sin guardar
      </span>
    )
  }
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

/** Con el caso de la guía no hay qué guardar: el botón lleva a empezar uno de verdad. */
function CasoInventado() {
  const empezarCaso = useEmpezarCaso()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  return (
    <>
      <button type="button" className="case-save" onClick={() => void empezarCaso({ descartar: true }).then(() => navigateWithTransition((to) => void navigate(to), pathname, '/caso'))}>
        Empezar un caso mío
      </button>
      <span className="case-autosave">Caso de ejemplo: no se guarda</span>
    </>
  )
}

/**
 * Guardar el caso (DESIGN.md §3.7, momento F). Sin sesión, invita a ingresar volviendo a esta pantalla. Con sesión
 * guarda el caso en memoria tal como está: campos de cada pantalla, resultados y etapas.
 */
export function SaveCase() {
  const { session, store, pathname, naming, setNaming, saved, busy, save, create, soloEnCopia, necesitaNombre, tieneResultadosSinGuardar, esEjemplo, canSave, defaultName } = useSaveCaseAction()
  const autoguardado = useEstadoAutoguardado()
  const avisado = useRef('')

  /** Cada pausa tiene una salida que no pierde nada (E1-06); la suscripción se resuelve en otro lado. */
  const salidas = {
    conflicto: { label: 'Revisar cambios', onClick: revisarConflicto },
    sesion: { label: 'Volver a ingresar', onClick: () => void guardarYa({ reingresar: true }) },
    // El botón de al lado ya dice «Guardar una copia».
    borrado: undefined,
    permiso: undefined,
    suscripcion: undefined,
  }
  const salida = autoguardado.estado === 'pausado' ? salidas[autoguardado.causa] : undefined
  const ultimaSalida = useRef(salida)
  ultimaSalida.current = salida

  // Una pausa del autoguardado (conflicto, sesión vencida) se avisa una vez, con el motivo entero y cómo seguir.
  useEffect(() => {
    if (autoguardado.estado !== 'pausado') {
      if (autoguardado.estado === 'guardado') avisado.current = ''
      return
    }
    if (avisado.current === autoguardado.mensaje) return
    avisado.current = autoguardado.mensaje
    showToast(autoguardado.mensaje, 'error', ultimaSalida.current)
  }, [autoguardado])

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

  if (esEjemplo) return <CasoInventado />

  return (
    <>
      <button type="button" className="case-save" onClick={() => void save()} aria-disabled={busy || !canSave}
        data-pendiente={tieneResultadosSinGuardar || undefined}
        title={canSave ? undefined : 'Con la suscripción vencida no se guardan cambios.'}>
        <AnimatedAsset name="guardado" state={saved ? 'check' : 'nube'} />
        {busy ? 'Guardando…' : soloEnCopia ? 'Guardar una copia' : necesitaNombre ? 'Guardar caso' : 'Guardar'}
      </button>
      {soloLectura(session.casoAbierto) ? (
        <span className="case-autosave" data-estado="lectura" title={`Lo lleva ${session.casoAbierto!.responsable}. Lo que cambies se guarda en una copia.`}>
          Solo lectura<span className="visually-hidden">: lo lleva {session.casoAbierto!.responsable}. Lo que cambies se guarda en una copia.</span>
        </span>
      ) : salida ? (
        <button type="button" className="case-autosave is-accion" data-estado="pausado" title={autoguardado.estado === 'pausado' ? autoguardado.mensaje : undefined} onClick={salida.onClick}>{salida.label}</button>
      ) : <EstadoBorrador estado={autoguardado} resultadoSinGuardar={tieneResultadosSinGuardar} />}
      <RetomarCaso pathname={pathname} />
      {naming && <NameDialog inicial={defaultName} copia={soloEnCopia} onSave={create} onClose={() => setNaming(false)} />}
    </>
  )
}
