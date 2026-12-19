import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { KeyRound } from 'lucide-react'
import { useCaseStore } from '../caso/caseStore'
import { useDialogExit } from '../useDialogExit'
import { BotonGoogle } from '../../components/ui/BotonGoogle'
import { crearRepositorio, casosModo } from '.'
import { RUTA_VENTANA_GOOGLE } from './google'
import { CasosError, type Repositorio, type Sesion } from './types'
import { SessionContext, type CasoAbierto, type SessionValue } from './session'

/** `confirmar`: una cuenta sin contraseña vuelve a ingresar con Google antes de una acción delicada (T-88). */
type Motivo = 'vencida' | 'confirmar'
type Pendiente = { resolve: () => void; reject: (error: unknown) => void; motivo: Motivo }

/**
 * Diálogo de reingreso: aparece encima de la pantalla y no la desmonta, así el borrador queda intacto. Con contraseña,
 * la pide; con Google, lo abre en una ventana aparte, porque ir y volver recargaría la pantalla.
 */
function ReauthDialog({ sesion, motivo, onSubmit, onGoogle, onCancel }: {
  sesion: Sesion
  motivo: Motivo
  onSubmit: (contrasena: string) => Promise<string | null>
  onGoogle: (cancelar: AbortSignal) => Promise<string | null>
  onCancel: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [esperando, setEsperando] = useState(false)
  const espera = useRef<AbortController | null>(null)
  const cancelar = useCallback(() => {
    espera.current?.abort()
    onCancel()
  }, [onCancel])
  const { closing, requestClose } = useDialogExit(dialog, cancelar)
  const metodos = sesion.metodos ?? ['contrasena']
  const conContrasena = motivo === 'vencida' && (metodos.includes('contrasena') || !metodos.includes('google'))
  const conGoogle = metodos.includes('google')

  useEffect(() => () => espera.current?.abort(), [])

  async function google() {
    espera.current?.abort()
    const controlador = new AbortController()
    espera.current = controlador
    setError('')
    setEsperando(true)
    const problem = await onGoogle(controlador.signal)
    if (controlador.signal.aborted) return
    setEsperando(false)
    if (problem) setError(problem)
  }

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
    if (busy || !conContrasena) return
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
          <h2 id="reauth-titulo" className="surface-heading m-0">{motivo === 'vencida' ? 'Tu sesión venció' : 'Confirmá que sos vos'}</h2>
        </div>
        <p className="m-0 text-sm text-slate-700">
          {motivo === 'vencida'
            ? 'Volvé a ingresar para seguir. Lo que cargaste queda como está y la acción se reintenta sola.'
            : 'Tu cuenta no tiene contraseña: para esta acción, volvé a ingresar con Google. La acción se reintenta sola.'}
        </p>
        <p className="m-0 text-sm text-slate-700">Cuenta: <strong>{sesion.usuario.correo}</strong></p>
        {conContrasena && (
          <label className="grid gap-1 text-sm font-semibold text-slate-800" htmlFor="reauth-contrasena">
            Contraseña
            <input id="reauth-contrasena" type="password" autoComplete="current-password" required value={contrasena}
              aria-invalid={Boolean(error)} aria-describedby={error ? 'reauth-error' : undefined}
              onChange={(event) => { setContrasena(event.target.value); setError('') }}
              className="wizard-control min-h-11 rounded-md border px-3 py-2 text-base font-normal text-slate-950" />
          </label>
        )}
        {conGoogle && (
          <div className="grid gap-2">
            {conContrasena && <p className="acceso-separador m-0"><span>o</span></p>}
            <BotonGoogle onClick={() => void google()} ocupado={esperando} />
            {esperando && <p role="status" className="m-0 text-sm text-slate-700">Se abrió una ventana de Google. Elegí tu cuenta ahí; esta pantalla te espera.</p>}
          </div>
        )}
        {error && <p id="reauth-error" role="alert" className="callout-banner is-danger m-0">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="inicio-secundario" onClick={requestClose}>Cancelar</button>
          {conContrasena && <button type="submit" className="inicio-primario" aria-disabled={busy}>{busy ? 'Ingresando…' : 'Volver a ingresar'}</button>}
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
  const store = useCaseStore()
  const [repo, setRepo] = useState<Repositorio | null>(repositorio ?? null)
  const [estado, setEstado] = useState<SessionValue['estado']>('cargando')
  const [sesion, setSesion] = useState<Sesion | null>(null)
  const [casoAbierto, setCasoAbierto] = useState<CasoAbierto | null>(null)
  const [privado, setPrivado] = useState(false)
  const [salio, setSalio] = useState(false)
  const [pendiente, setPendiente] = useState<Pendiente | null>(null)
  const [google, setGoogle] = useState<boolean | undefined>(undefined)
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
      cuenta.current = actual?.usuario.id ?? null
      setSesion(actual)
      setEstado(actual ? 'activa' : 'sin-sesion')
    }).catch(() => {
      if (active && generacion.current === inicio) setEstado('sin-sesion')
    })
    return () => {
      active = false
    }
  }, [obtenerRepo])

  // Si el servidor tiene Google, se sabe antes de llegar al acceso: el botón aparece sin correr nada.
  useEffect(() => {
    let active = true
    void obtenerRepo().then((created) => created.google.disponible()).then(
      (disponible) => { if (active) setGoogle(disponible) },
      () => { if (active) setGoogle(false) },
    )
    return () => {
      active = false
    }
  }, [obtenerRepo])

  /** El caso en memoria es de la cuenta que lo abrió: la siguiente no lo ve ni lo guarda en su estudio (E1-06). */
  const cerrarCaso = useCallback(() => {
    store?.restore({ fields: {}, stages: {} })
    setCasoAbierto(null)
  }, [store])

  const cuenta = useRef<string | null>(null)
  const establecer = useCallback((nueva: Sesion) => {
    generacion.current += 1
    if (cuenta.current && cuenta.current !== nueva.usuario.id) cerrarCaso()
    cuenta.current = nueva.usuario.id
    setSesion(nueva)
    setSalio(false)
    setEstado('activa')
  }, [cerrarCaso])

  const ingresar = useCallback(async (correo: string, contrasena: string) => {
    const created = await obtenerRepo()
    establecer(await created.sesion.ingresar(correo, contrasena))
  }, [obtenerRepo, establecer])

  const ingresarConGoogle = useCallback(async (volver: string) => {
    const created = await obtenerRepo()
    establecer(await created.google.ingresar({ volver }))
  }, [obtenerRepo, establecer])

  const terminar = useCallback(() => {
    generacion.current += 1
    setSesion(null)
    cerrarCaso()
    setSalio(true)
    setEstado('sin-sesion')
  }, [cerrarCaso])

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
      const confirmar = error instanceof CasosError && error.codigo === 'REINGRESO_REQUERIDO'
      const reingresar = opciones?.reingresar !== false && error instanceof CasosError
        && (error.codigo === 'SESION_VENCIDA' || (error.codigo === 'SIN_SESION' && tenia.current) || confirmar)
      if (!reingresar) throw error
      await new Promise<void>((resolve, reject) => setPendiente({ resolve, reject, motivo: confirmar ? 'confirmar' : 'vencida' }))
      return accion(created)
    }
  }, [obtenerRepo])

  const value = useMemo<SessionValue>(() => ({
    estado, sesion, salio, ingresar, ingresarConGoogle, google, salir, establecer, refrescar, terminar, conSesion, casoAbierto, setCasoAbierto, privado, setPrivado,
    vencer: casosModo === 'mock' || repositorio ? () => repo?.sesion.vencer?.() : undefined,
  }), [estado, sesion, salio, ingresar, ingresarConGoogle, google, salir, establecer, refrescar, terminar, conSesion, casoAbierto, privado, repo, repositorio])

  return (
    <SessionContext value={value}>
      {children}
      {pendiente && sesion && (
        <ReauthDialog
          sesion={sesion}
          motivo={pendiente.motivo}
          onGoogle={async (cancelar) => {
            try {
              const created = await obtenerRepo()
              const nueva = await created.google.ingresar({ volver: RUTA_VENTANA_GOOGLE, correo: sesion.usuario.correo, ventana: true, cancelar })
              // Con otra cuenta no se sigue: lo de la pantalla es de la primera y no puede guardarse en otro estudio.
              if (nueva.usuario.id !== sesion.usuario.id) {
                await created.sesion.salir()
                return `Elegiste ${nueva.usuario.correo}, que es otra cuenta. Volvé a intentar con ${sesion.usuario.correo}: lo que cargaste sigue acá.`
              }
              establecer(nueva)
              pendiente.resolve()
              setPendiente(null)
              return null
            } catch (error) {
              if (cancelar.aborted) return null
              return error instanceof Error ? error.message : 'No pudimos ingresar con Google.'
            }
          }}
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
