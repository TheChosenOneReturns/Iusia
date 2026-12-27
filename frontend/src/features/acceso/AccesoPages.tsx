import '../../styles/acceso.css'
import { CheckCircle2, Circle, Eye, EyeOff, Lock, Mail, User, Volume2, VolumeX, type LucideIcon } from 'lucide-react'
import { lazy, Suspense, useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Marcado } from '../../components/ui/Marcado'
import { ThemeSwitcher } from '../../components/ui/ThemeSwitcher'
import { olvidarToken, tokenDelEnlace, type RutaDeEnlace } from '../../lib/casos/enlace'
import { avisarALaPestana, errorDelFragmento, mensajeErrorGoogle, RUTA_VENTANA_GOOGLE } from '../../lib/casos/google'
import { BotonGoogle } from '../../components/ui/BotonGoogle'
import { esDemostracion } from '../../lib/casos'
import { useSession } from '../../lib/casos/session'
import { CasosError, type InvitacionRecibida, type Sesion } from '../../lib/casos/types'
import { formatIsoDate } from '../../lib/format'
import { passwordOk, requirements } from './password'
import { estaSaliendo, navigateWithTransition } from '../../lib/viewTransition'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { ArosDelSello } from '../../components/brand/ArosDelSello'
import { Marca } from '../../components/brand/Marca'
import { NombreIusia } from '../../components/brand/NombreIusia'
import { IMPACTO_MS, movimientoPermitido } from '../../lib/movimiento'
import { usePrimeraVez } from '../../lib/entradas'
import { sonar, useSonido } from '../../lib/sonido'
import { Carteles } from './Carteles'
import { MazoDeFondo, type Resolucion } from './MazoDeFondo'

// El palacio que se construye viaja aparte (90 KB de trazos) y no frena el formulario.
const cargarPalacio = () => import('../../components/brand/palacio/PalacioEnObra')
const PalacioEnObra = lazy(() => cargarPalacio().then((m) => ({ default: m.PalacioEnObra })))

/** Solo rutas internas: `?volver=` nunca lleva a otro sitio. */
function safeReturn(value: string | null) {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/inicio'
}

/** Lo que dice el sello de la tarjeta cuando la sala resuelve: la fórmula de los juzgados. */
const SELLO = { admite: 'Ha lugar', rechaza: 'No ha lugar' } as const

/**
 * La sala (DESIGN.md §11.1): una sola escena de noche. A la izquierda, la marca, los carteles y el palacio que se
 * construye; a la derecha, la tarjeta del formulario y, detrás, el mazo grabado. Al ingresar el mazo golpea y la tarjeta
 * queda sellada; si no se admite, llama al orden.
 */
function AccessLayout({ title, intro, children, resolucion }: { title: string; intro: ReactNode; children: ReactNode; resolucion?: Resolucion }) {
  const [hidden, setHidden] = useState(false)
  // Se construye la primera vez de la carga; al pasar de «Ingresar» a «Crear cuenta» aparece ya construido.
  // Al salir de la cuenta la sala ya está armada: la cámara retrocede por la puerta y la encuentra entera.
  const [vuelta] = useState(estaSaliendo)
  const primeraVez = usePrimeraVez('acceso-palacio') && !vuelta
  // El palacio llega cuando el navegador queda libre: primero el formulario, que es lo que se usa. Sin un motor que
  // dibuje (matchMedia ausente, como en las pruebas), no se monta.
  const [palacio, setPalacio] = useState(vuelta)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    // Su chunk se pide ya, junto con el formulario: cuando el navegador queda libre, el palacio está listo para montarse
    // y no se ve el fondo vacío mientras se descarga.
    void cargarPalacio()
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(() => setPalacio(true), { timeout: 600 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(() => setPalacio(true), 150)
    return () => window.clearTimeout(id)
  }, [])
  // Al pasar de una pantalla de acceso a otra suena la hoja; al llegar, nada.
  useEffect(() => {
    if (!primeraVez) sonar('foja')
  }, [primeraVez])
  useEffect(() => {
    if (!resolucion) return
    if (resolucion.tipo === 'admite') sonar('admision', { demora: movimientoPermitido() ? IMPACTO_MS / 1000 : 0 })
    else sonar('orden', { demora: movimientoPermitido() ? 0.16 : 0 })
  }, [resolucion])
  // Fuera del marco nadie pone el título de la pestaña: lo pone cada pantalla de acceso.
  useEffect(() => {
    document.title = `${title} | Iusia`
  }, [title])
  useEffect(() => {
    const update = () => setHidden(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  return (
    <div className="acceso" data-resuelve={resolucion?.tipo} data-vuelta={vuelta || undefined}>
      <aside className="acceso-tinta" data-paused={hidden || undefined} data-obra={primeraVez || undefined} aria-hidden="true">
        <span className="acceso-aurora" />
        {/* El palacio que se construye (DESIGN.md §11.1), en su propio chunk. */}
        {palacio && (
          <Suspense fallback={null}>
            <PalacioEnObra animar={primeraVez} className="acceso-palacio" />
          </Suspense>
        )}
        <MazoDeFondo resolucion={resolucion} />
        <div className="acceso-identidad">
          {/* Los aros de la roseta rodean la marca y llegan con el palacio, así destellan con su sello. */}
          <span className="acceso-sello">
            {palacio && <ArosDelSello animar={primeraVez} />}
            <Marca tamano={104} animar={!vuelta} className="acceso-marca" />
          </span>
          <p className="acceso-nombre-grande"><NombreIusia /></p>
        </div>
        <Carteles pasan={movimientoPermitido()} />
      </aside>
      <main className="acceso-papel">
        <div className="acceso-papel-tema">
          <BotonSonido />
          <ThemeSwitcher barra />
        </div>
        <div className="acceso-formulario acceso-card">
          <div className="grid gap-2">
            <h1 id="main-heading" tabIndex={-1} className="display-heading m-0"><Marcado clave={title} espera={700}>{title}</Marcado></h1>
            <p className="m-0 text-slate-700">{intro}</p>
          </div>
          {children}
          {resolucion && <span key={resolucion.vez} className="acceso-resuelto" data-tipo={resolucion.tipo} aria-hidden="true">{SELLO[resolucion.tipo]}</span>}
        </div>
      </main>
    </div>
  )
}

/** Los sonidos de la sala se apagan también acá, antes de entrar. Es la misma preferencia de la cuenta. */
function BotonSonido() {
  const [activo, setActivo] = useSonido()
  const Icono = activo ? Volume2 : VolumeX
  return (
    <button type="button" className="acceso-sonido" aria-pressed={activo} aria-label="Sonidos de la sala" title={activo ? 'Apagar los sonidos' : 'Encender los sonidos'}
      onClick={() => {
        setActivo(!activo)
        if (!activo) sonar('aviso')
      }}>
      <Icono aria-hidden="true" size={17} strokeWidth={1.9} />
    </button>
  )
}

/** La resolución de la sala: `admite()` y `rechaza()` hacen actuar al mazo, al sello y al sonido a la vez. */
function useResolucion() {
  const [resolucion, setResolucion] = useState<Resolucion>()
  const resolver = (tipo: Resolucion['tipo']) => setResolucion((antes) => ({ tipo, vez: (antes?.vez ?? 0) + 1 }))
  return {
    resolucion,
    rechazar: () => resolver('rechaza'),
    retomar: () => setResolucion(undefined),
    /** Espera al golpe: es lo último que se ve antes de entrar. */
    admitir: async () => {
      resolver('admite')
      if (movimientoPermitido()) await new Promise((listo) => window.setTimeout(listo, IMPACTO_MS + 520))
    },
  }
}

function Field({ id, label, type = 'text', autoComplete, inputMode, value, onChange, error, describedBy, icon: Icon, children }: {
  id: string
  label: string
  type?: string
  autoComplete?: string
  inputMode?: 'email' | 'text'
  value: string
  onChange: (value: string) => void
  error?: string
  describedBy?: string
  icon?: LucideIcon
  children?: ReactNode
}) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-sm font-semibold text-slate-800">{label}</label>
      <div className="acceso-campo" data-con-icono={Boolean(Icon) || undefined}>
        {Icon && (
          <span className="acceso-campo-icono" aria-hidden="true">
            <Icon size={17} strokeWidth={1.85} />
          </span>
        )}
        <input id={id} name={id} type={type} autoComplete={autoComplete} inputMode={inputMode} required value={value}
          aria-invalid={Boolean(error)} aria-describedby={[error && `${id}-error`, describedBy].filter(Boolean).join(' ') || undefined}
          onChange={(event) => onChange(event.target.value)}
          className="wizard-control w-full" />
        {children}
      </div>
      {error && <p id={`${id}-error`} className="m-0 text-sm text-rose-900">{error}</p>}
    </div>
  )
}

/**
 * «o» y «Continuar con Google» (T-88), debajo del botón principal: la cuenta con correo sigue siendo lo primero. Solo
 * si el servidor lo tiene; mientras se averigua, el lugar queda reservado para no correr nada.
 */
function ConGoogle({ disponible, ocupado, onClick, nota }: { disponible: boolean | undefined; ocupado: boolean; onClick: () => void; nota?: ReactNode }) {
  if (disponible === false) return null
  if (disponible === undefined) return <div className="acceso-google is-placeholder" aria-hidden="true" />
  return (
    <div className="acceso-google">
      <p className="acceso-separador m-0"><span>o</span></p>
      <BotonGoogle onClick={onClick} ocupado={ocupado} />
      {nota && <p className="m-0 text-sm text-slate-600">{nota}</p>}
    </div>
  )
}

/** El error con que el servidor devuelve a `/ingresar#error=…` después de Google: se lee una vez y se saca de la barra. */
function useErrorDeGoogle(volver: string) {
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const [codigo] = useState(() => errorDelFragmento(hash))
  useEffect(() => {
    if (!hash.includes('error=')) return
    void navigate({ pathname, search }, { replace: true })
  }, [hash, pathname, search, navigate])
  // En la ventana aparte del reingreso, la pestaña que espera también tiene que saberlo.
  useEffect(() => {
    if (codigo && volver === RUTA_VENTANA_GOOGLE) avisarALaPestana({ ok: false, codigo })
  }, [codigo, volver])
  return codigo
}

function PasswordToggle({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="acceso-ver" onClick={onToggle} aria-pressed={visible}
      aria-label={visible ? 'Ocultar la contraseña' : 'Mostrar la contraseña'}>
      {visible ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
    </button>
  )
}

export function IngresarPage() {
  const session = useSession()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const volver = safeReturn(params.get('volver'))
  const [correo, setCorreo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [visible, setVisible] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  // Mientras entra, el formulario queda tal cual: la transición captura esta pantalla, no la de «Ya ingresaste».
  const [entrando, setEntrando] = useState(false)
  const { resolucion, admitir, rechazar, retomar } = useResolucion()
  // La cuenta existe pero falta verificar el correo: se ofrece reenviar el enlace.
  const [sinVerificar, setSinVerificar] = useState(false)
  const [reenviado, setReenviado] = useState(false)
  const errorGoogle = useErrorDeGoogle(volver)
  const [conGoogle, setConGoogle] = useState(false)

  async function ingresarConGoogle() {
    if (busy || conGoogle) return
    setProblem('')
    setConGoogle(true)
    setEntrando(true)
    try {
      await session.ingresarConGoogle(volver)
      // Solo el mock llega acá: con el backend, el navegador ya se fue a Google.
      await admitir()
      navigateWithTransition((to) => void navigate(to), '/ingresar', volver, undefined, { tipo: 'acceso' })
    } catch (error) {
      setEntrando(false)
      setConGoogle(false)
      rechazar()
      setProblem(error instanceof Error && error.message ? error.message : 'No pudimos abrir el ingreso con Google.')
    }
  }

  async function reenviar() {
    await session.conSesion((repo) => repo.sesion.reenviarVerificacion(correo)).catch(() => undefined)
    setReenviado(true)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const next: Record<string, string> = {}
    if (!/^\S+@\S+\.\S+$/.test(correo.trim())) next.correo = 'Ingresá un correo válido.'
    if (!contrasena) next.contrasena = 'Ingresá tu contraseña.'
    setErrors(next)
    setProblem('')
    if (Object.keys(next).length > 0) return rechazar()
    retomar()
    setBusy(true)
    setEntrando(true)
    try {
      await session.ingresar(correo, contrasena)
      await admitir()
      // El panel de tinta se vuelve el riel y la columna viaja al logo (DESIGN.md §9.3).
      navigateWithTransition((to) => void navigate(to), '/ingresar', volver, undefined, { tipo: 'acceso' })
    } catch (error) {
      setEntrando(false)
      rechazar()
      setSinVerificar(error instanceof CasosError && error.codigo === 'CUENTA_SIN_VERIFICAR')
      setReenviado(false)
      // Error genérico: nunca se dice si la cuenta existe (DESIGN.md §11.3).
      setProblem(error instanceof Error && error.message ? error.message : 'El correo o la contraseña no coinciden.')
    } finally {
      setBusy(false)
    }
  }

  if (session.estado === 'activa' && session.sesion && !entrando) {
    return (
      <AccessLayout title="Ya ingresaste" intro={<>Estás con la cuenta de {session.sesion.usuario.nombre}.</>}>
        <Link to={volver} className="boton-principal">Seguir</Link>
      </AccessLayout>
    )
  }

  // Una versión para compartir: no pide correo ni contraseña, así nadie escribe los suyos.
  if (esDemostracion()) {
    return (
      <AccessLayout title="Probá Iusia" resolucion={resolucion} intro="Es una demostración: entrás con una cuenta inventada y nada de lo que cargues queda guardado.">
        <p className="callout-banner m-0">Usá datos de ejemplo, no los de un cliente. Los cálculos son de verdad.</p>
        {problem && <p role="alert" className="callout-banner is-danger m-0">{problem}</p>}
        <button type="button" className="boton-principal acceso-enviar" aria-disabled={conGoogle} onClick={() => void ingresarConGoogle()}>
          {conGoogle ? 'Entrando…' : 'Entrar a probar'}
        </button>
      </AccessLayout>
    )
  }

  return (
    <AccessLayout title="Ingresar" resolucion={resolucion} intro="Acceso a los cálculos y expedientes del estudio.">
      <form method="post" noValidate onSubmit={(event) => void submit(event)} className="grid gap-4" aria-label="Ingresar">
        {errorGoogle && <p role="alert" className="callout-banner is-danger m-0">{mensajeErrorGoogle(errorGoogle)}</p>}
        {Object.keys(errors).length > 0 && <ErrorSummary errors={errors} title="Revisá estos campos" sonoro={false} />}
        <Field id="correo" label="Correo" type="email" autoComplete="email" inputMode="email" value={correo} icon={Mail}
          onChange={(value) => { setCorreo(value); setErrors({}); retomar() }} error={errors.correo} />
        <Field id="contrasena" label="Contraseña" type={visible ? 'text' : 'password'} autoComplete="current-password" icon={Lock}
          value={contrasena} onChange={(value) => { setContrasena(value); setErrors({}); retomar() }} error={errors.contrasena}>
          <PasswordToggle visible={visible} onToggle={() => setVisible(!visible)} />
        </Field>
        {problem && <p role="alert" className="callout-banner is-danger m-0">{problem}</p>}
        {sinVerificar && (reenviado
          ? <p role="status" className="callout-banner m-0">Si la cuenta está sin verificar, te enviamos un enlace nuevo a {correo.trim()}.</p>
          : <button type="button" className="boton justify-self-start" onClick={() => void reenviar()}>Reenviar el enlace</button>)}
        <button type="submit" className="boton-principal acceso-enviar" aria-disabled={busy}>
          {resolucion?.tipo === 'admite' ? 'Sesión iniciada' : busy ? 'Verificando…' : 'Ingresar'}
        </button>
        <ConGoogle disponible={session.google} ocupado={conGoogle} onClick={() => void ingresarConGoogle()} />
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <Link to="/recuperar" className="font-semibold text-link underline">¿Olvidaste tu contraseña?</Link>
          <Link to="/crear-cuenta" className="font-semibold text-link underline">Crear una cuenta</Link>
        </div>
      </form>
    </AccessLayout>
  )
}


/** Contraseña nueva con sus requisitos en vivo, que no bloquean mientras se escribe (DESIGN.md §11.3). */
export function NewPassword({ id = 'contrasena', label = 'Contraseña', value, onChange, error }: {
  id?: string
  label?: string
  value: string
  onChange: (value: string) => void
  error?: string
}) {
  const requirementsId = useId()
  const [visible, setVisible] = useState(false)
  return (
    <>
      <Field id={id} label={label} type={visible ? 'text' : 'password'} autoComplete="new-password" icon={Lock}
        value={value} onChange={onChange} error={error} describedBy={requirementsId}>
        <PasswordToggle visible={visible} onToggle={() => setVisible(!visible)} />
      </Field>
      <ul id={requirementsId} className="acceso-requisitos m-0 p-0">
        {requirements.map((requirement) => (
          <li key={requirement.id} data-ok={requirement.test(value) || undefined}>
            {requirement.test(value)
              ? <CheckCircle2 aria-hidden="true" size={14} strokeWidth={2} />
              : <Circle aria-hidden="true" size={14} strokeWidth={2} />}
            {requirement.label}<span className="sr-only">{requirement.test(value) ? ': cumple' : ': falta'}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

export function CrearCuentaPage() {
  const session = useSession()
  const [datos, setDatos] = useState({ nombre: '', correo: '', contrasena: '' })
  const [terminos, setTerminos] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [problem, setProblem] = useState('')
  const [aviso, setAviso] = useState('')
  const [busy, setBusy] = useState(false)
  const [conGoogle, setConGoogle] = useState(false)
  const navigate = useNavigate()
  const edit = (change: Partial<typeof datos>) => { setDatos({ ...datos, ...change }); setErrors({}) }

  async function crearConGoogle() {
    if (busy || conGoogle) return
    setProblem('')
    setConGoogle(true)
    try {
      await session.ingresarConGoogle('/inicio')
      // Solo el mock llega acá: con el backend, el navegador ya se fue a Google.
      navigateWithTransition((to) => void navigate(to), '/crear-cuenta', '/inicio', undefined, { tipo: 'acceso' })
    } catch (error) {
      setConGoogle(false)
      setProblem(error instanceof Error && error.message ? error.message : 'No pudimos abrir el ingreso con Google.')
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const next: Record<string, string> = {}
    if (!datos.nombre.trim()) next.nombre = 'Ingresá tu nombre.'
    if (!/^\S+@\S+\.\S+$/.test(datos.correo.trim())) next.correo = 'Ingresá un correo válido.'
    if (!passwordOk(datos.contrasena)) next.contrasena = 'La contraseña no cumple los requisitos.'
    if (!terminos) next.terminos = 'Aceptá los términos para crear la cuenta.'
    setErrors(next)
    setProblem('')
    if (Object.keys(next).length > 0) return
    setBusy(true)
    try {
      setAviso(await session.conSesion((repo) => repo.sesion.crearCuenta(datos)))
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'No pudimos crear la cuenta.')
    } finally {
      setBusy(false)
    }
  }

  // El mismo aviso exista o no una cuenta con ese correo: nunca se revela (DESIGN.md §11.3).
  if (aviso) {
    return (
      <AccessLayout title="Revisá tu correo" intro={<>{aviso} Lo enviamos a <strong>{datos.correo.trim()}</strong>.</>}>
        <p className="m-0 text-sm text-slate-700">Abrí el enlace para verificar la cuenta. Vence a las 48 horas.</p>
        <Link to="/ingresar" className="boton-principal">Ir a ingresar</Link>
      </AccessLayout>
    )
  }

  return (
    <AccessLayout title="Crear una cuenta" intro="Con tu cuenta usás Iusia y guardás tus casos y los de tu estudio.">
      <form method="post" noValidate onSubmit={(event) => void submit(event)} className="grid gap-4" aria-label="Crear una cuenta">
        {Object.keys(errors).length > 0 && <ErrorSummary errors={errors} title="Revisá estos campos" />}
        <Field id="nombre" label="Nombre y apellido" autoComplete="name" icon={User} value={datos.nombre} onChange={(nombre) => edit({ nombre })} error={errors.nombre} />
        <Field id="correo" label="Correo" type="email" autoComplete="email" inputMode="email" icon={Mail} value={datos.correo}
          onChange={(correo) => edit({ correo })} error={errors.correo} />
        <NewPassword value={datos.contrasena} onChange={(contrasena) => edit({ contrasena })} error={errors.contrasena} />
        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input id="terminos" type="checkbox" checked={terminos} aria-invalid={Boolean(errors.terminos)}
            onChange={(event) => { setTerminos(event.target.checked); setErrors({}) }} className="mt-0.5 size-5 shrink-0 accent-accent" />
          <span>Acepto los términos de uso y la política de privacidad.</span>
        </label>
        {problem && <p role="alert" className="callout-banner is-danger m-0">{problem}</p>}
        <button type="submit" className="boton-principal acceso-enviar" aria-disabled={busy}>
          {busy ? 'Creando la cuenta…' : 'Crear la cuenta'}
        </button>
        <ConGoogle disponible={session.google} ocupado={conGoogle} onClick={() => void crearConGoogle()}
          nota="Con Google no hace falta contraseña ni verificar el correo. Al continuar, aceptás los términos de uso y la política de privacidad." />
        <Link to="/ingresar" className="text-sm font-semibold text-link underline">Ya tengo una cuenta</Link>
      </form>
    </AccessLayout>
  )
}

/** Pide un enlace por correo: recuperar la contraseña o reenviar la verificación. Responde igual exista o no. */
function PedirEnlace({ label, accion }: { label: string; accion: (correo: string) => Promise<void> }) {
  const [correo, setCorreo] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(correo.trim())) {
      setError('Ingresá un correo válido.')
      return
    }
    await accion(correo).catch(() => undefined)
    setSent(true)
  }

  // El mismo mensaje exista o no la cuenta.
  if (sent) return <p role="status" className="callout-banner m-0">Si hay una cuenta con ese correo, te enviamos un enlace. Revisá también la carpeta de correo no deseado.</p>
  return (
    <form method="post" noValidate onSubmit={(event) => void submit(event)} className="grid gap-4" aria-label={label}>
      <Field id="correo" label="Correo" type="email" autoComplete="email" inputMode="email" icon={Mail} value={correo}
        onChange={(value) => { setCorreo(value); setError('') }} error={error} />
      <button type="submit" className="boton-principal justify-self-stretch justify-center">Enviar el enlace</button>
    </form>
  )
}

/** El token del enlace: se lee una vez del fragmento y se saca de la barra (y del historial). */
function useTokenDelEnlace(ruta: RutaDeEnlace) {
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const [token] = useState(() => tokenDelEnlace(ruta, hash))
  useEffect(() => {
    if (hash.includes('token=')) void navigate({ pathname, search }, { replace: true })
  }, [hash, pathname, search, navigate])
  return token
}

/** `/recuperar` pide el enlace; `/recuperar#token=…` (el enlace del correo) elige la contraseña nueva. */
export function RecuperarPage() {
  const session = useSession()
  const token = useTokenDelEnlace('recuperar')
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState('')
  const [problem, setProblem] = useState('')
  const [vencido, setVencido] = useState(false)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !token) return
    if (!passwordOk(contrasena)) {
      setError('La contraseña no cumple los requisitos.')
      return
    }
    setBusy(true)
    setProblem('')
    try {
      await session.conSesion((repo) => repo.sesion.restablecer(token, contrasena))
      olvidarToken('recuperar')
      setDone(true)
    } catch (problema) {
      setVencido(problema instanceof CasosError && problema.codigo === 'ENLACE_VENCIDO')
      setProblem(problema instanceof Error ? problema.message : 'No pudimos cambiar la contraseña.')
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <AccessLayout title="Contraseña nueva lista" intro="Cerramos las sesiones abiertas con la contraseña anterior. Ingresá con la nueva.">
        <Link to="/ingresar" className="boton-principal">Ir a ingresar</Link>
      </AccessLayout>
    )
  }

  if (token && !vencido) {
    return (
      <AccessLayout title="Elegí una contraseña nueva" intro="El enlace dura una hora y sirve una sola vez.">
        <form method="post" noValidate onSubmit={(event) => void submit(event)} className="grid gap-4" aria-label="Elegir una contraseña nueva">
          <NewPassword label="Contraseña nueva" value={contrasena} onChange={(value) => { setContrasena(value); setError('') }} error={error} />
          {problem && <p role="alert" className="callout-banner is-danger m-0">{problem}</p>}
          <button type="submit" className="boton-principal acceso-enviar" aria-disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar la contraseña'}
          </button>
        </form>
      </AccessLayout>
    )
  }

  return (
    <AccessLayout title="Recuperar la contraseña" intro="Te mandamos un enlace para elegir una contraseña nueva.">
      {vencido && <p role="alert" className="callout-banner is-danger m-0">{problem} Pedí uno nuevo acá.</p>}
      <PedirEnlace label="Recuperar la contraseña" accion={(correo) => session.conSesion((repo) => repo.sesion.recuperar(correo))} />
      <Link to="/ingresar" className="text-sm font-semibold text-link underline">Volver a ingresar</Link>
    </AccessLayout>
  )
}

/**
 * Una sola verificación por token: el token sirve una vez, y React puede montar el efecto dos veces (StrictMode,
 * en desarrollo). La segunda vez espera la misma respuesta en lugar de gastar el token de nuevo.
 */
const verificaciones = new Map<string, Promise<Sesion>>()

/** `/verificar#token=…`: el enlace del correo verifica la cuenta y abre la sesión, sin pedir la contraseña. */
export function VerificarPage() {
  const session = useSession()
  const navigate = useNavigate()
  const token = useTokenDelEnlace('verificar')
  const [problem, setProblem] = useState(token ? '' : 'Este enlace no trae el código de verificación.')
  const { conSesion, establecer } = session

  useEffect(() => {
    if (!token) return
    let active = true
    const pedido = verificaciones.get(token) ?? conSesion((repo) => repo.sesion.verificar(token))
    verificaciones.set(token, pedido)
    pedido.then((nueva) => {
      if (!active) return
      olvidarToken('verificar')
      establecer(nueva)
      void navigate('/inicio', { replace: true })
    }).catch((problema: unknown) => {
      if (active) setProblem(problema instanceof Error ? problema.message : 'No pudimos verificar la cuenta.')
    })
    return () => {
      active = false
    }
  }, [token, conSesion, establecer, navigate])

  if (!problem) {
    return (
      <AccessLayout title="Verificando tu correo" intro="Un momento: estamos abriendo tu cuenta.">
        <div className="sesion-espera" aria-busy="true" />
      </AccessLayout>
    )
  }
  return (
    <AccessLayout title="No pudimos verificar la cuenta" intro={problem}>
      <p className="m-0 text-sm text-slate-700">Pedí un enlace nuevo con el correo de la cuenta. Dura 48 horas.</p>
      <PedirEnlace label="Reenviar el enlace de verificación" accion={(correo) => session.conSesion((repo) => repo.sesion.reenviarVerificacion(correo))} />
      <Link to="/ingresar" className="text-sm font-semibold text-link underline">Volver a ingresar</Link>
    </AccessLayout>
  )
}

/**
 * `/invitacion#token=…`: muestra quién invita y a qué estudio. Sin sesión, crea la cuenta con el correo invitado
 * o lleva a ingresar a quien ya tiene una; con sesión, la suma al estudio. El token queda en memoria mientras tanto.
 */
export function InvitacionPage() {
  const session = useSession()
  const navigate = useNavigate()
  const token = useTokenDelEnlace('invitacion')
  const [invitacion, setInvitacion] = useState<InvitacionRecibida>()
  const [problem, setProblem] = useState(token ? '' : 'Este enlace no trae el código de la invitación.')
  const [datos, setDatos] = useState({ nombre: '', contrasena: '' })
  const [terminos, setTerminos] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [accionProblem, setAccionProblem] = useState('')
  const [creada, setCreada] = useState(false)
  const [busy, setBusy] = useState(false)
  const { conSesion, establecer } = session

  useEffect(() => {
    if (!token) return
    let active = true
    conSesion((repo) => repo.sesion.leerInvitacion(token)).then((leida) => {
      if (active) setInvitacion(leida)
    }).catch((problema: unknown) => {
      if (active) setProblem(problema instanceof Error ? problema.message : 'No pudimos abrir la invitación.')
    })
    return () => {
      active = false
    }
  }, [token, conSesion])

  async function crear(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !token || !invitacion) return
    const next: Record<string, string> = {}
    if (!datos.nombre.trim()) next.nombre = 'Ingresá tu nombre.'
    if (!passwordOk(datos.contrasena)) next.contrasena = 'La contraseña no cumple los requisitos.'
    if (!terminos) next.terminos = 'Aceptá los términos para crear la cuenta.'
    setErrors(next)
    setAccionProblem('')
    if (Object.keys(next).length > 0) return
    setBusy(true)
    try {
      await conSesion((repo) => repo.sesion.crearCuenta({ ...datos, correo: invitacion.correo, invitacion: token }))
      olvidarToken('invitacion')
      setCreada(true)
    } catch (problema) {
      setAccionProblem(problema instanceof Error ? problema.message : 'No pudimos crear la cuenta.')
    } finally {
      setBusy(false)
    }
  }

  async function aceptar() {
    if (busy || !token) return
    setBusy(true)
    setAccionProblem('')
    try {
      const nueva = await conSesion((repo) => repo.sesion.aceptarInvitacion(token))
      olvidarToken('invitacion')
      establecer(nueva)
      void navigate('/casos', { replace: true })
    } catch (problema) {
      setAccionProblem(problema instanceof Error ? problema.message : 'No pudimos sumarte al estudio.')
    } finally {
      setBusy(false)
    }
  }

  if (problem) {
    return (
      <AccessLayout title="La invitación no está disponible" intro={problem}>
        <p className="m-0 text-sm text-slate-700">Pedile a quien te invitó que te mande una nueva. Las invitaciones duran 7 días.</p>
        <Link to="/ingresar" className="boton-principal">Ir a ingresar</Link>
      </AccessLayout>
    )
  }
  if (!invitacion) {
    return (
      <AccessLayout title="Abriendo la invitación" intro="Un momento.">
        <div className="sesion-espera" aria-busy="true" />
      </AccessLayout>
    )
  }

  const titulo = `${invitacion.invita} te invitó a ${invitacion.estudio}`
  const vence = `La invitación es para ${invitacion.correo} y vence el ${formatIsoDate(invitacion.vence.slice(0, 10))}.`

  if (creada) {
    return (
      <AccessLayout title="Listo" intro={`Ingresá con ${invitacion.correo} y la contraseña que elegiste: ya sos parte de ${invitacion.estudio}.`}>
        {/* El servidor responde igual si el correo ya tenía cuenta (nunca lo revela): en ese caso avisa por correo. */}
        <p className="m-0 text-sm text-slate-700">Si ese correo ya tenía una cuenta, te enviamos un correo para sumarte con ella.</p>
        <Link to="/ingresar" className="boton-principal">Ir a ingresar</Link>
      </AccessLayout>
    )
  }

  if (session.estado === 'activa' && session.sesion) {
    const propia = session.sesion.usuario.correo === invitacion.correo
    return (
      <AccessLayout title={titulo} intro={vence}>
        {propia ? (
          <>
            <p className="m-0 text-sm text-slate-700">
              Tu cuenta pasa a {invitacion.estudio} como integrante. Solo se puede si tu estudio actual no tiene otros integrantes ni casos.
            </p>
            {accionProblem && <p role="alert" className="callout-banner is-danger m-0">{accionProblem}</p>}
            <button type="button" className="boton-principal justify-self-stretch justify-center" aria-disabled={busy} onClick={() => void aceptar()}>
              {busy ? 'Sumándote…' : `Sumarme a ${invitacion.estudio}`}
            </button>
          </>
        ) : (
          <p role="alert" className="callout-banner is-warning m-0">
            Ingresaste como {session.sesion.usuario.correo}. Para aceptarla, salí e ingresá con {invitacion.correo}.
          </p>
        )}
        <Link to="/inicio" className="text-sm font-semibold text-link underline">Seguir sin aceptar</Link>
      </AccessLayout>
    )
  }

  return (
    <AccessLayout title={titulo} intro={vence}>
      <form method="post" noValidate onSubmit={(event) => void crear(event)} className="grid gap-4" aria-label="Crear la cuenta con la invitación">
        {Object.keys(errors).length > 0 && <ErrorSummary errors={errors} title="Revisá estos campos" />}
        <div className="grid gap-1">
          <span className="text-sm font-semibold text-slate-800">Correo</span>
          <span className="text-base text-slate-950">{invitacion.correo}</span>
        </div>
        <Field id="nombre" label="Nombre y apellido" autoComplete="name" icon={User} value={datos.nombre}
          onChange={(nombre) => { setDatos({ ...datos, nombre }); setErrors({}) }} error={errors.nombre} />
        <NewPassword value={datos.contrasena} onChange={(contrasena) => { setDatos({ ...datos, contrasena }); setErrors({}) }} error={errors.contrasena} />
        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input id="terminos" type="checkbox" checked={terminos} aria-invalid={Boolean(errors.terminos)}
            onChange={(event) => { setTerminos(event.target.checked); setErrors({}) }} className="mt-0.5 size-5 shrink-0 accent-accent" />
          <span>Acepto los términos de uso y la política de privacidad.</span>
        </label>
        {accionProblem && <p role="alert" className="callout-banner is-danger m-0">{accionProblem}</p>}
        <button type="submit" className="boton-principal acceso-enviar" aria-disabled={busy}>
          {busy ? 'Creando la cuenta…' : 'Crear la cuenta y sumarme'}
        </button>
        <p className="m-0 text-sm text-slate-700">
          ¿Ya tenés cuenta con ese correo? <Link to="/ingresar?volver=/invitacion" className="font-semibold text-link underline">Ingresá</Link> y aceptá la invitación.
        </p>
      </form>
    </AccessLayout>
  )
}

/**
 * `/ingreso-google`: adonde vuelve la ventana aparte del reingreso con Google. Avisa a la pestaña que la abrió, que
 * reintenta sola, y se cierra. Si el navegador no la deja cerrarse, lo dice.
 */
export function IngresoGooglePage() {
  useEffect(() => {
    avisarALaPestana({ ok: true })
    window.close()
  }, [])
  return (
    <AccessLayout title="Listo" intro="Ya ingresaste con Google. Volvé a la otra ventana de Iusia: la acción sigue sola.">
      <button type="button" className="boton-principal acceso-enviar" onClick={() => window.close()}>Cerrar esta ventana</button>
      <Link to="/inicio" className="text-sm font-semibold text-link underline">Seguir en esta ventana</Link>
    </AccessLayout>
  )
}
