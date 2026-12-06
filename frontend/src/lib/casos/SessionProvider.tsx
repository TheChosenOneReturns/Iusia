import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { KeyRound } from 'lucide-react'
import { useDialogExit } from '../useDialogExit'
import { crearRepositorio, casosModo } from '.'
import { CasosError, type Repositorio, type Sesion } from './types'
import { SessionContext, type CasoAbierto, type SessionValue } from './session'

type Pendiente = { resolve: () => void; reject: (error: unknown) => void }

/** Diálogo de reingreso: aparece encima de la pantalla y no la desmonta, así el borrador queda intacto. */
function ReauthDialog({ correo, onSubmit, onCancel }: {
  correo: string
  onSubmit: (contrasena: string) => Promise<string | null>
  onCancel: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { closing, requestClose } = useDialogExit(dialog, onCancel)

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
    if (busy) return
    setBusy(true)
    const problem = await onSubmit(contrasena)
    setBusy(false)
    if (problem) setError(problem)
  }

  return (
    <dialog ref={dialog} className="reauth-dialog" aria-labelledby="reauth-titulo" data-closing={closing || undefined}
      onCancel={(event) => { event.preventDefault(); requestClose() }}>
      <form method="dialog" onSubmit={(event) => void submit(event)} className="grid gap-4">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><KeyRound aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h2 id="reauth-titulo" className="surface-heading m-0">Tu sesión venció</h2>
        </div>
        <p className="m-0 text-sm text-slate-700">Volvé a ingresar para seguir. Lo que cargaste queda como está y la acción se reintenta sola.</p>
        <p className="m-0 text-sm text-slate-700">Cuenta: <strong>{correo}</strong></p>
        <label className="grid gap-1 text-sm font-semibold text-slate-800" htmlFor="reauth-contrasena">
          Contraseña
          <input id="reauth-contrasena" type="password" autoComplete="current-password" required value={contrasena}
            aria-invalid={Boolean(error)} aria-describedby={error ? 'reauth-error' : undefined}
            onChange={(event) => { setContrasena(event.target.value); setError('') }}
            className="wizard-control min-h-11 rounded-md border px-3 py-2 text-base font-normal text-slate-950" />
        </label>
        {error && <p id="reauth-error" role="alert" className="callout-banner is-danger m-0">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="inicio-secundario" onClick={requestClose}>Cancelar</button>
          <button type="submit" className="inicio-primario" aria-disabled={busy}>{busy ? 'Ingresando…' : 'Volver a ingresar'}</button>
        </div>
      </form>
    </dialog>
  )
}

/**
 * Sesión, estudio y caso abierto (DESIGN.md §3.4 y §3.7). El repositorio se carga recién al montar. La plataforma
 * exige cuenta: sin sesión, `RequireSession` lleva al acceso.
 */
export function SessionProvider({ children, repositorio }: { children: ReactNode; repositorio?: Repositorio }) {
  const [repo, setRepo] = useState<Repositorio | null>(repositorio ?? null)
  const [estado, setEstado] = useState<SessionValue['estado']>('cargando')
  const [sesion, setSesion] = useState<Sesion | null>(null)
  const [casoAbierto, setCasoAbierto] = useState<CasoAbierto | null>(null)
  const [privado, setPrivado] = useState(false)
  const [salio, setSalio] = useState(false)
  const [pendiente, setPendiente] = useState<Pendiente | null>(null)
  const repoPromise = useRef<Promise<Repositorio> | null>(null)

  const obtenerRepo = useCallback(() => {
    if (repo) return Promise.resolve(repo)
    repoPromise.current ??= crearRepositorio().then((created) => {
      setRepo(created)
      return created
    })
    return repoPromise.current
  }, [repo])

  /**
   * Sube con cada cambio de sesión hecho acá (ingresar, verificar, aceptar una invitación, salir). La consulta del
   * arranque se descarta si llega después de uno: al abrir `/verificar#token=…` con otra cookie, la verificación
   * puede responder antes que esa consulta, que traería la sesión anterior.
   */
  const generacion = useRef(0)

  useEffect(() => {
    let active = true
    const inicio = generacion.current
    void obtenerRepo().then((created) => created.sesion.actual()).then((actual) => {
      if (!active || generacion.current !== inicio) return
      setSesion(actual)
      setEstado(actual ? 'activa' : 'sin-sesion')
    }).catch(() => {
      if (active && generacion.current === inicio) setEstado('sin-sesion')
    })
    return () => {
      active = false
    }
  }, [obtenerRepo])

  const establecer = useCallback((nueva: Sesion) => {
    generacion.current += 1
    setSesion(nueva)
    setSalio(false)
    setEstado('activa')
  }, [])

  const ingresar = useCallback(async (correo: string, contrasena: string) => {
    const created = await obtenerRepo()
    establecer(await created.sesion.ingresar(correo, contrasena))
  }, [obtenerRepo, establecer])

  const terminar = useCallback(() => {
    generacion.current += 1
    setSesion(null)
    setCasoAbierto(null)
    setSalio(true)
    setEstado('sin-sesion')
  }, [])

  const salir = useCallback(async () => {
    const created = await obtenerRepo()
    await created.sesion.salir()
    terminar()
  }, [obtenerRepo, terminar])

  const refrescar = useCallback(async () => {
    const created = await obtenerRepo()
    const actual = await created.sesion.actual()
    if (actual) establecer(actual)
  }, [obtenerRepo, establecer])

  // Con una sesión en curso, `SIN_SESION` también es reingresar: salir en otra pestaña borra la cookie.
  const tenia = useRef(false)
  useEffect(() => {
    tenia.current = sesion !== null
  }, [sesion])
  const conSesion = useCallback(async <T,>(accion: (repo: Repositorio) => Promise<T>, opciones?: { reingresar?: boolean }): Promise<T> => {
    const created = await obtenerRepo()
    try {
      return await accion(created)
    } catch (error) {
      const reingresar = opciones?.reingresar !== false && error instanceof CasosError
        && (error.codigo === 'SESION_VENCIDA' || (error.codigo === 'SIN_SESION' && tenia.current))
      if (!reingresar) throw error
      await new Promise<void>((resolve, reject) => setPendiente({ resolve, reject }))
      return accion(created)
    }
  }, [obtenerRepo])

  const value = useMemo<SessionValue>(() => ({
    estado, sesion, salio, ingresar, salir, establecer, refrescar, terminar, conSesion, casoAbierto, setCasoAbierto, privado, setPrivado,
    vencer: casosModo === 'mock' || repositorio ? () => repo?.sesion.vencer?.() : undefined,
  }), [estado, sesion, salio, ingresar, salir, establecer, refrescar, terminar, conSesion, casoAbierto, privado, repo, repositorio])

  return (
    <SessionContext value={value}>
      {children}
      {pendiente && sesion && (
        <ReauthDialog
          correo={sesion.usuario.correo}
          onCancel={() => {
            pendiente.reject(new CasosError('SESION_VENCIDA', 'La acción quedó sin hacer: volvé a ingresar para guardarla.'))
            setPendiente(null)
          }}
          onSubmit={async (contrasena) => {
            try {
              await ingresar(sesion.usuario.correo, contrasena)
              pendiente.resolve()
              setPendiente(null)
              return null
            } catch (error) {
              return error instanceof Error ? error.message : 'No pudimos ingresar.'
            }
          }}
        />
      )}
    </SessionContext>
  )
}
