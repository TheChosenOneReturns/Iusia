import { CheckCircle2, Circle, Eye, EyeOff } from 'lucide-react'
import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useSession } from '../../lib/casos/session'
import { navigateWithTransition } from '../../lib/viewTransition'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { Elenco } from '../../components/elenco/ElencoDiferido'

/** Solo rutas internas: `?volver=` nunca lleva a otro sitio. */
function safeReturn(value: string | null) {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/inicio'
}

/** Momento E (DESIGN.md §9.7): la marca se traza una vez al llegar. */
function BrandDraw() {
  return (
    <svg className="acceso-marca" viewBox="0 0 64 64" width="64" height="64" fill="none" stroke="currentColor"
      strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path pathLength={1} d="M32 10v44M20 54h24M14 18h36" />
      <path pathLength={1} d="M14 18 6 36a8 8 0 0 0 16 0Z" />
      <path pathLength={1} d="m50 18-8 18a8 8 0 0 0 16 0Z" />
    </svg>
  )
}

/** Dos mitades en escritorio: tinta con la roseta y el formulario sobre papel (DESIGN.md §11.3). */
function AccessLayout({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  const [hidden, setHidden] = useState(false)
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
    <div className="acceso">
      <aside className="acceso-tinta" data-paused={hidden || undefined} aria-hidden="true">
        <div className="acceso-roseta" />
        <div className="acceso-tinta-contenido">
          <BrandDraw />
          <p className="acceso-lema">Cada monto, con su fórmula, su norma y su fuente.</p>
          <Elenco alto={190} className="acceso-elenco" />
        </div>
      </aside>
      <main className="acceso-papel">
        <div className="acceso-formulario">
          {/* Sin landing todavía: la marca no lleva a ningún lado. */}
          <p className="acceso-nombre m-0">Iusia</p>
          <h1 id="main-heading" tabIndex={-1} className="display-heading m-0">{title}</h1>
          <p className="m-0 text-slate-700">{intro}</p>
          {children}
        </div>
      </main>
    </div>
  )
}

function Field({ id, label, type = 'text', autoComplete, inputMode, value, onChange, error, describedBy, children }: {
  id: string
  label: string
  type?: string
  autoComplete?: string
  inputMode?: 'email' | 'text'
  value: string
  onChange: (value: string) => void
  error?: string
  describedBy?: string
  children?: ReactNode
}) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-sm font-semibold text-slate-800">{label}</label>
      <div className="acceso-campo">
        <input id={id} name={id} type={type} autoComplete={autoComplete} inputMode={inputMode} required value={value}
          aria-invalid={Boolean(error)} aria-describedby={[error && `${id}-error`, describedBy].filter(Boolean).join(' ') || undefined}
          onChange={(event) => onChange(event.target.value)}
          className="wizard-control min-h-11 w-full rounded-md border px-3 py-2 text-base text-slate-950" />
        {children}
      </div>
      {error && <p id={`${id}-error`} className="m-0 text-sm text-red-800">{error}</p>}
    </div>
  )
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const next: Record<string, string> = {}
    if (!/^\S+@\S+\.\S+$/.test(correo.trim())) next.correo = 'Ingresá un correo válido.'
    if (!contrasena) next.contrasena = 'Ingresá tu contraseña.'
    setErrors(next)
    setProblem('')
    if (Object.keys(next).length > 0) return
    setBusy(true)
    setEntrando(true)
    try {
      await session.ingresar(correo, contrasena)
      // El panel de tinta se vuelve el riel y la balanza viaja al logo (DESIGN.md §9.3).
      navigateWithTransition((to) => void navigate(to), '/ingresar', volver, undefined, { tipo: 'acceso' })
    } catch (error) {
      setEntrando(false)
      // Error genérico: nunca se dice si la cuenta existe (DESIGN.md §11.3).
      setProblem(error instanceof Error && error.message ? error.message : 'El correo o la contraseña no coinciden.')
    } finally {
      setBusy(false)
    }
  }

  if (session.estado === 'activa' && session.sesion && !entrando) {
    return (
      <AccessLayout title="Ya ingresaste" intro={<>Estás con la cuenta de {session.sesion.usuario.nombre}.</>}>
        <Link to={volver} className="inicio-primario">Seguir</Link>
      </AccessLayout>
    )
  }

  return (
    <AccessLayout title="Ingresar" intro="Iusia se usa con una cuenta: ingresá para calcular, guardar y entregar los casos de tu estudio.">
      <form method="post" noValidate onSubmit={(event) => void submit(event)} className="grid gap-4" aria-label="Ingresar">
        {Object.keys(errors).length > 0 && <ErrorSummary errors={errors} title="Revisá estos campos" />}
        <Field id="correo" label="Correo" type="email" autoComplete="email" inputMode="email" value={correo}
          onChange={(value) => { setCorreo(value); setErrors({}) }} error={errors.correo} />
        <Field id="contrasena" label="Contraseña" type={visible ? 'text' : 'password'} autoComplete="current-password"
          value={contrasena} onChange={(value) => { setContrasena(value); setErrors({}) }} error={errors.contrasena}>
          <PasswordToggle visible={visible} onToggle={() => setVisible(!visible)} />
        </Field>
        {problem && <p role="alert" className="callout-banner is-danger m-0">{problem}</p>}
        <button type="submit" className="inicio-primario justify-self-stretch justify-center" aria-disabled={busy}>
          {busy ? 'Ingresando…' : 'Ingresar'}
        </button>
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <Link to="/recuperar" className="font-semibold text-teal-900 underline">¿Olvidaste tu contraseña?</Link>
          <Link to="/crear-cuenta" className="font-semibold text-teal-900 underline">Crear una cuenta</Link>
        </div>
      </form>
    </AccessLayout>
  )
}

const requirements = [
  { id: 'largo', label: 'Al menos 10 caracteres', test: (value: string) => value.length >= 10 },
  { id: 'letras', label: 'Letras y números', test: (value: string) => /[a-zñ]/i.test(value) && /\d/.test(value) },
]

export function CrearCuentaPage() {
  const session = useSession()
  const requirementsId = useId()
  const [datos, setDatos] = useState({ nombre: '', correo: '', contrasena: '' })
  const [terminos, setTerminos] = useState(false)
  const [visible, setVisible] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [problem, setProblem] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const edit = (change: Partial<typeof datos>) => { setDatos({ ...datos, ...change }); setErrors({}) }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const next: Record<string, string> = {}
    if (!datos.nombre.trim()) next.nombre = 'Ingresá tu nombre.'
    if (!/^\S+@\S+\.\S+$/.test(datos.correo.trim())) next.correo = 'Ingresá un correo válido.'
    if (!requirements.every(({ test }) => test(datos.contrasena))) next.contrasena = 'La contraseña no cumple los requisitos.'
    if (!terminos) next.terminos = 'Aceptá los términos para crear la cuenta.'
    setErrors(next)
    setProblem('')
    if (Object.keys(next).length > 0) return
    setBusy(true)
    try {
      await session.conSesion((repo) => repo.sesion.crearCuenta(datos))
      setDone(true)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'No pudimos crear la cuenta.')
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <AccessLayout title="Revisá tu correo" intro={<>Te enviamos un enlace a <strong>{datos.correo}</strong> para verificar la cuenta.</>}>
        <Link to="/ingresar" className="inicio-primario">Ir a ingresar</Link>
      </AccessLayout>
    )
  }

  return (
    <AccessLayout title="Crear una cuenta" intro="Con tu cuenta usás Iusia y guardás tus casos y los de tu estudio.">
      <form method="post" noValidate onSubmit={(event) => void submit(event)} className="grid gap-4" aria-label="Crear una cuenta">
        {Object.keys(errors).length > 0 && <ErrorSummary errors={errors} title="Revisá estos campos" />}
        <Field id="nombre" label="Nombre y apellido" autoComplete="name" value={datos.nombre} onChange={(nombre) => edit({ nombre })} error={errors.nombre} />
        <Field id="correo" label="Correo" type="email" autoComplete="email" inputMode="email" value={datos.correo}
          onChange={(correo) => edit({ correo })} error={errors.correo} />
        <Field id="contrasena" label="Contraseña" type={visible ? 'text' : 'password'} autoComplete="new-password"
          value={datos.contrasena} onChange={(contrasena) => edit({ contrasena })} error={errors.contrasena} describedBy={requirementsId}>
          <PasswordToggle visible={visible} onToggle={() => setVisible(!visible)} />
        </Field>
        {/* Los requisitos se ven en vivo y no bloquean mientras se escribe (DESIGN.md §11.3). */}
        <ul id={requirementsId} className="acceso-requisitos m-0 p-0">
          {requirements.map(({ id, label, test }) => (
            <li key={id} data-ok={test(datos.contrasena) || undefined}>
              {test(datos.contrasena)
                ? <CheckCircle2 aria-hidden="true" size={14} strokeWidth={2} />
                : <Circle aria-hidden="true" size={14} strokeWidth={2} />}
              {label}<span className="sr-only">{test(datos.contrasena) ? ': cumple' : ': falta'}</span>
            </li>
          ))}
        </ul>
        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input id="terminos" type="checkbox" checked={terminos} aria-invalid={Boolean(errors.terminos)}
            onChange={(event) => { setTerminos(event.target.checked); setErrors({}) }} className="mt-0.5 size-5 shrink-0 accent-teal-900" />
          <span>Acepto los términos de uso y la política de privacidad.</span>
        </label>
        {problem && <p role="alert" className="callout-banner is-danger m-0">{problem}</p>}
        <button type="submit" className="inicio-primario justify-self-stretch justify-center" aria-disabled={busy}>
          {busy ? 'Creando la cuenta…' : 'Crear la cuenta'}
        </button>
        <Link to="/ingresar" className="text-sm font-semibold text-teal-900 underline">Ya tengo una cuenta</Link>
      </form>
    </AccessLayout>
  )
}

export function RecuperarPage() {
  const session = useSession()
  const [correo, setCorreo] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(correo.trim())) {
      setError('Ingresá un correo válido.')
      return
    }
    await session.conSesion((repo) => repo.sesion.recuperar(correo)).catch(() => undefined)
    setSent(true)
  }

  return (
    <AccessLayout title="Recuperar la contraseña" intro="Te mandamos un enlace para elegir una contraseña nueva.">
      {sent ? (
        // El mismo mensaje exista o no la cuenta.
        <p role="status" className="callout-banner m-0">Si hay una cuenta con ese correo, te enviamos un enlace. Revisá también la carpeta de correo no deseado.</p>
      ) : (
        <form method="post" noValidate onSubmit={(event) => void submit(event)} className="grid gap-4" aria-label="Recuperar la contraseña">
          <Field id="correo" label="Correo" type="email" autoComplete="email" inputMode="email" value={correo}
            onChange={(value) => { setCorreo(value); setError('') }} error={error} />
          <button type="submit" className="inicio-primario justify-self-stretch justify-center">Enviar el enlace</button>
        </form>
      )}
      <Link to="/ingresar" className="text-sm font-semibold text-teal-900 underline">Volver a ingresar</Link>
    </AccessLayout>
  )
}
