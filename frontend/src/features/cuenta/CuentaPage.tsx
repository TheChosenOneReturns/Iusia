import { PageHeader } from '../../components/ui/PageHeader'
import { KeyRound, LogOut, MailPlus, ShieldAlert, Trash2, UserRound, Users } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { StatusPill } from '../../components/ui/StatusPill'
import { Mazo } from '../../components/brand/Mazo'
import { useSonido } from '../../lib/sonido'
import { ThemeSwitcher } from '../../components/ui/ThemeSwitcher'
import { useSession } from '../../lib/casos/session'
import { puedeGuardar, type Integrante, type Invitacion } from '../../lib/casos/types'
import { formatIsoDate } from '../../lib/format'
import { showToast } from '../../lib/toast'
import { salirConTransicion } from '../../lib/viewTransition'
import { NewPassword } from '../acceso/AccesoPages'
import { passwordOk } from '../acceso/password'

const suscripcionLabels = { prueba: 'Período de prueba', activa: 'Activa', vencida: 'Vencida', cancelada: 'Cancelada' } as const
const control = 'wizard-control min-h-11 rounded-md border px-3 py-2 text-base font-normal text-slate-950'
const mensaje = (problema: unknown, otro: string) => problema instanceof Error && problema.message ? problema.message : otro

function Seccion({ id, titulo, icono, children }: { id: string; titulo: string; icono?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="surface grid content-start gap-3 p-4 sm:p-6">
      <div className="flex items-center gap-2.5">
        {icono && <span className="surface-icon">{icono}</span>}
        <h2 id={id} className="surface-heading m-0">{titulo}</h2>
      </div>
      {children}
    </section>
  )
}

/** Un campo de texto con su botón, para cambiar el nombre de la cuenta o del estudio. */
function Renombrar({ id, label, inicial, onGuardar }: { id: string; label: string; inicial: string; onGuardar: (nombre: string) => Promise<void> }) {
  const [nombre, setNombre] = useState(inicial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (!nombre.trim()) {
      setError('Escribí un nombre.')
      return
    }
    setBusy(true)
    try {
      await onGuardar(nombre.trim())
    } catch (problema) {
      setError(mensaje(problema, 'No pudimos guardar el nombre.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-wrap items-end gap-2">
      <label htmlFor={id} className="grid min-w-0 flex-1 gap-1 text-sm font-semibold text-slate-800">
        {label}
        <input id={id} value={nombre} autoComplete="off" aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => { setNombre(event.target.value); setError('') }} className={control} />
      </label>
      <button type="submit" className="inicio-secundario" aria-disabled={busy || nombre.trim() === inicial}>{busy ? 'Guardando…' : 'Guardar'}</button>
      {error && <p id={`${id}-error`} role="alert" className="m-0 w-full text-sm text-red-800">{error}</p>}
    </form>
  )
}

function CambiarContrasena() {
  const { conSesion } = useSession()
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (!actual) return setError('Ingresá tu contraseña actual.')
    if (!passwordOk(nueva)) return setError('La contraseña nueva no cumple los requisitos.')
    setBusy(true)
    try {
      await conSesion((repo) => repo.cuenta.cambiarContrasena(actual, nueva))
      setActual('')
      setNueva('')
      showToast('Cambiaste la contraseña. Cerramos tus otras sesiones.')
    } catch (problema) {
      setError(mensaje(problema, 'No pudimos cambiar la contraseña.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="grid gap-3" aria-label="Cambiar la contraseña">
      <label htmlFor="contrasena-actual" className="grid gap-1 text-sm font-semibold text-slate-800">
        Contraseña actual
        <input id="contrasena-actual" type="password" autoComplete="current-password" value={actual}
          onChange={(event) => { setActual(event.target.value); setError('') }} className={control} />
      </label>
      <NewPassword id="contrasena-nueva" label="Contraseña nueva" value={nueva} onChange={(value) => { setNueva(value); setError('') }} />
      {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
      <button type="submit" className="inicio-secundario justify-self-start" aria-disabled={busy}>{busy ? 'Cambiando…' : 'Cambiar la contraseña'}</button>
    </form>
  )
}

/** Integrantes e invitaciones. Invitar, cancelar y quitar son solo del titular (el servidor responde 403 si no). */
function Estudio() {
  const { sesion, conSesion, refrescar } = useSession()
  const [integrantes, setIntegrantes] = useState<Integrante[]>()
  const [invitaciones, setInvitaciones] = useState<Invitacion[]>([])
  const [correo, setCorreo] = useState('')
  const [error, setError] = useState('')
  const [quitando, setQuitando] = useState<string | null>(null)
  const titular = sesion?.rol === 'titular'
  const guarda = puedeGuardar(sesion)

  const cargar = useCallback(() => {
    conSesion((repo) => repo.estudio.integrantes()).then(setIntegrantes).catch(() => setIntegrantes([]))
    if (titular) conSesion((repo) => repo.estudio.invitaciones()).then(setInvitaciones).catch(() => setInvitaciones([]))
  }, [conSesion, titular])

  useEffect(() => cargar(), [cargar])

  async function invitar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(correo.trim())) return setError('Ingresá un correo válido.')
    try {
      const invitacion = await conSesion((repo) => repo.estudio.invitar(correo))
      setCorreo('')
      cargar()
      showToast(`Invitación enviada a ${invitacion.correo}`)
    } catch (problema) {
      setError(mensaje(problema, 'No pudimos enviar la invitación.'))
    }
  }

  async function cancelar(invitacion: Invitacion) {
    try {
      await conSesion((repo) => repo.estudio.cancelarInvitacion(invitacion.id))
      cargar()
      showToast(`Cancelaste la invitación a ${invitacion.correo}`, 'info')
    } catch (problema) {
      showToast(mensaje(problema, 'No pudimos cancelar la invitación.'), 'error')
    }
  }

  async function quitar(persona: Integrante) {
    if (quitando !== persona.id) {
      setQuitando(persona.id)
      return
    }
    try {
      await conSesion((repo) => repo.estudio.quitar(persona.id))
      setQuitando(null)
      cargar()
      await refrescar()
      showToast(`Quitaste a ${persona.nombre}. Sus casos quedaron a tu nombre.`, 'info')
    } catch (problema) {
      showToast(mensaje(problema, 'No pudimos quitar a esa persona.'), 'error')
    }
  }

  if (!sesion) return null
  return (
    <Seccion id="cuenta-estudio" titulo="Estudio" icono={<Users aria-hidden="true" size={18} strokeWidth={1.75} />}>
      {titular
        ? <Renombrar id="estudio-nombre" label="Nombre del estudio" inicial={sesion.estudio.nombre}
            onGuardar={async (nombre) => { await conSesion((repo) => repo.estudio.renombrar(nombre)); await refrescar(); showToast('Cambiaste el nombre del estudio.') }} />
        : <p className="m-0 font-semibold text-slate-900">{sesion.estudio.nombre}</p>}
      <ul className="m-0 grid gap-2 p-0" aria-label="Integrantes">
        {(integrantes ?? []).map((persona) => (
          <li key={persona.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span><strong className="text-slate-900">{persona.nombre}</strong> · {persona.correo}</span>
            <span className="flex items-center gap-2">
              <StatusPill tone={persona.rol === 'titular' ? 'official' : 'prescribed'}>{persona.rol === 'titular' ? 'Titular' : 'Integrante'}</StatusPill>
              {titular && persona.rol !== 'titular' && (
                <button type="button" className="casos-accion" onClick={() => void quitar(persona)} aria-label={`Quitar a ${persona.nombre}`}>
                  {quitando === persona.id ? 'Confirmar' : 'Quitar'}
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {quitando && <p role="status" className="m-0 text-xs text-slate-600">Sus casos pasan a tu nombre y se cierra su sesión. Tocá «Confirmar» para seguir.</p>}

      {titular && (
        <div className="grid gap-3 border-t border-slate-200 pt-3">
          <h3 className="m-0 text-sm font-semibold text-slate-900">Invitaciones</h3>
          {invitaciones.length > 0 && (
            <ul className="m-0 grid gap-2 p-0" aria-label="Invitaciones pendientes">
              {invitaciones.map((invitacion) => (
                <li key={invitacion.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>{invitacion.correo} · vence el {formatIsoDate(invitacion.vence.slice(0, 10))}</span>
                  <button type="button" className="casos-accion" onClick={() => void cancelar(invitacion)} aria-label={`Cancelar la invitación a ${invitacion.correo}`}>Cancelar</button>
                </li>
              ))}
            </ul>
          )}
          {guarda ? (
            <form noValidate onSubmit={(event) => void invitar(event)} className="flex flex-wrap items-end gap-2" aria-label="Invitar a una persona">
              <label htmlFor="invitar-correo" className="grid min-w-0 flex-1 gap-1 text-sm font-semibold text-slate-800">
                Correo de la persona
                <input id="invitar-correo" type="email" inputMode="email" autoComplete="off" value={correo} aria-invalid={Boolean(error)}
                  onChange={(event) => { setCorreo(event.target.value); setError('') }} className={control} />
              </label>
              <button type="submit" className="inicio-secundario"><MailPlus aria-hidden="true" size={16} /> Invitar</button>
              {error && <p role="alert" className="m-0 w-full text-sm text-red-800">{error}</p>}
            </form>
          ) : (
            <p className="m-0 text-sm text-slate-700">Con la suscripción vencida no se puede invitar.</p>
          )}
          <p className="m-0 text-xs text-slate-600">La invitación dura 7 días. Quien ya tiene cuenta se suma con ella si no tiene casos ni otros integrantes.</p>
        </div>
      )}
    </Seccion>
  )
}

function DarDeBaja() {
  const { sesion, conSesion, terminar } = useSession()
  const navigate = useNavigate()
  const [abierto, setAbierto] = useState(false)
  const [contrasena, setContrasena] = useState('')
  const [entiendo, setEntiendo] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (!sesion) return null
  const titular = sesion.rol === 'titular'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (!contrasena) return setError('Ingresá tu contraseña.')
    if (!entiendo) return setError('Confirmá que entendés que no se puede deshacer.')
    setBusy(true)
    try {
      await conSesion((repo) => repo.cuenta.darDeBaja(contrasena))
      terminar()
      showToast('Diste de baja tu cuenta.', 'info')
      void navigate('/ingresar', { replace: true })
    } catch (problema) {
      setError(mensaje(problema, 'No pudimos dar de baja la cuenta.'))
      setBusy(false)
    }
  }

  return (
    <Seccion id="cuenta-baja" titulo="Dar de baja la cuenta" icono={<Trash2 aria-hidden="true" size={18} strokeWidth={1.75} />}>
      <p className="m-0 text-sm text-slate-700">
        {titular
          ? 'Se borran tu cuenta, el estudio y todos sus casos, también los archivados. Solo se puede si no hay otros integrantes.'
          : 'Se borra tu cuenta. Tus casos quedan en el estudio, a nombre del titular.'}
        {' '}No se puede deshacer.
      </p>
      {!abierto ? (
        <button type="button" className="inicio-secundario justify-self-start" onClick={() => setAbierto(true)}>Quiero dar de baja la cuenta</button>
      ) : (
        <form noValidate onSubmit={(event) => void submit(event)} className="grid gap-3" aria-label="Dar de baja la cuenta">
          <label htmlFor="baja-contrasena" className="grid gap-1 text-sm font-semibold text-slate-800">
            Contraseña
            <input id="baja-contrasena" type="password" autoComplete="current-password" value={contrasena}
              onChange={(event) => { setContrasena(event.target.value); setError('') }} className={control} />
          </label>
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="checkbox" checked={entiendo} onChange={(event) => { setEntiendo(event.target.checked); setError('') }} className="mt-0.5 size-5 shrink-0 accent-accent" />
            <span>Entiendo que no se puede deshacer.</span>
          </label>
          {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="inicio-secundario" onClick={() => { setAbierto(false); setError('') }}>Cancelar</button>
            <button type="submit" className="inicio-primario is-danger" aria-disabled={busy}>{busy ? 'Dando de baja…' : 'Dar de baja'}</button>
          </div>
        </form>
      )}
    </Seccion>
  )
}

/** Cuenta (DESIGN.md §11.3): perfil, contraseña, estudio, suscripción, preferencias, sesión y baja. Sin precios. */
type Pestana = 'perfil' | 'estudio' | 'preferencias'
/** El golpe del mazo al dar un resultado (DESIGN.md §15.6). «Probar» lo hace sonar acá mismo, con este gesto. */
function PreferenciaSonido() {
  const [activo, setActivo] = useSonido()
  const [golpe, setGolpe] = useState(0)
  return (
    <div className="preferencia-sonido">
      <label className="flex min-h-11 items-start gap-3 text-sm">
        <input type="checkbox" checked={activo} onChange={(event) => setActivo(event.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-accent" aria-describedby="cuenta-sonido-ayuda" />
        <span className="grid gap-0.5">
          <span className="font-semibold text-slate-900">Sonido del mazo</span>
          <span id="cuenta-sonido-ayuda" className="text-xs text-slate-600">Un golpe de madera, breve, cuando llega un resultado o al ingresar. Nunca suena solo.</span>
        </span>
      </label>
      <button type="button" className="inicio-secundario preferencia-sonido-probar" onClick={() => setGolpe((n) => n + 1)} disabled={!activo}>
        <Mazo golpe={golpe} tamano={44} /> Probar
      </button>
    </div>
  )
}

const pestanas: [Pestana, string][] = [['perfil', 'Perfil'], ['estudio', 'Estudio'], ['preferencias', 'Preferencias']]

export function CuentaPage() {
  const session = useSession()
  const navigate = useNavigate()
  const { sesion, conSesion, refrescar } = session

  // Tres pestañas (DESIGN.md §11.12). Un enlace con #estudio o #preferencias abre esa pestaña.
  const [pestana, setPestana] = useState<Pestana>(() => {
    const hash = typeof window === 'undefined' ? '' : window.location.hash.slice(1)
    return pestanas.some(([clave]) => clave === hash) ? hash as Pestana : 'perfil'
  })

  function moverPestana(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    const index = pestanas.findIndex(([clave]) => clave === pestana)
    const next = pestanas[(index + (event.key === 'ArrowRight' ? 1 : pestanas.length - 1)) % pestanas.length][0]
    setPestana(next)
    document.getElementById('pestana-' + next)?.focus()
  }

  // La plataforma exige cuenta: sin sesión, RequireSession ya llevó al acceso.
  if (!sesion) return null
  const vencida = !puedeGuardar(sesion)

  return (
    <div className="grid min-w-0 gap-6">
      <PageHeader icon={UserRound} title="Cuenta">
        {sesion.usuario.nombre} · {sesion.usuario.correo}
      </PageHeader>

      <div role="tablist" aria-label="Secciones de la cuenta" className="cuenta-pestanas" onKeyDown={moverPestana}>
        {pestanas.map(([clave, rotulo]) => (
          <button key={clave} type="button" role="tab" id={'pestana-' + clave} aria-controls={'panel-' + clave}
            aria-selected={pestana === clave} tabIndex={pestana === clave ? 0 : -1} className="cuenta-pestana"
            onClick={() => setPestana(clave)}>
            {rotulo}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="panel-perfil" aria-labelledby="pestana-perfil" hidden={pestana !== 'perfil'} className="cuenta-grid">
        <Seccion id="cuenta-perfil" titulo="Perfil" icono={<UserRound aria-hidden="true" size={18} strokeWidth={1.75} />}>
          <Renombrar id="cuenta-nombre" label="Nombre y apellido" inicial={sesion.usuario.nombre}
            onGuardar={async (nombre) => { await conSesion((repo) => repo.cuenta.modificar(nombre)); await refrescar(); showToast('Cambiaste tu nombre.') }} />
          <p className="m-0 text-xs text-slate-600">El correo ({sesion.usuario.correo}) no se puede cambiar por ahora.</p>
        </Seccion>
        <Seccion id="cuenta-contrasena" titulo="Contraseña" icono={<KeyRound aria-hidden="true" size={18} strokeWidth={1.75} />}>
          <CambiarContrasena />
        </Seccion>
        <section aria-labelledby="cuenta-sesion" className="surface grid content-start gap-3 p-4 sm:p-6">
          <h2 id="cuenta-sesion" className="surface-heading m-0">Sesión</h2>
          <button type="button" className="inicio-secundario justify-self-start"
            onClick={() => salirConTransicion(
              () => session.salir().then(() => { showToast('Saliste de tu cuenta.', 'info') }),
              () => void navigate('/ingresar', { replace: true }),
            )}>
            <LogOut aria-hidden="true" size={16} /> Salir
          </button>
          {session.vencer && (
            <div className="grid gap-1.5 border-t border-slate-200 pt-3">
              <p className="m-0 text-xs text-slate-600">Solo para probar con el servidor de demostración.</p>
              <button type="button" className="inicio-secundario justify-self-start"
                onClick={() => { session.vencer?.(); showToast('La sesión venció: la próxima acción pide reingresar.', 'info') }}>
                <ShieldAlert aria-hidden="true" size={16} /> Vencer la sesión
              </button>
            </div>
          )}
        </section>
        <DarDeBaja />
      </div>

      <div role="tabpanel" id="panel-estudio" aria-labelledby="pestana-estudio" hidden={pestana !== 'estudio'} className="cuenta-grid">
        <Estudio />
        <Seccion id="cuenta-suscripcion" titulo="Suscripción">
          <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-slate-700">
            <StatusPill tone={vencida ? 'warning' : 'official'}>{suscripcionLabels[sesion.suscripcion.estado]}</StatusPill>
            hasta el {formatIsoDate(sesion.suscripcion.vence)}
          </p>
          {vencida && <p className="callout-banner is-warning m-0">Podés ver, archivar y borrar los casos, pero no crear ni guardar cambios.</p>}
        </Seccion>
      </div>

      <div role="tabpanel" id="panel-preferencias" aria-labelledby="pestana-preferencias" hidden={pestana !== 'preferencias'} className="cuenta-grid">
        <section aria-labelledby="cuenta-preferencias" className="surface grid content-start gap-4 p-4 sm:p-6">
          <h2 id="cuenta-preferencias" className="surface-heading m-0">Preferencias</h2>
          <div className="grid gap-1.5">
            <span className="text-sm font-semibold text-slate-800">Tema</span>
            <ThemeSwitcher />
          </div>
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="checkbox" checked={session.privado} onChange={(event) => session.setPrivado(event.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-accent" aria-describedby="cuenta-privado-ayuda" />
            <span className="grid gap-0.5">
              <span className="font-semibold text-slate-900">Modo privado</span>
              <span id="cuenta-privado-ayuda" className="text-xs text-slate-600">Desenfoca los nombres de los otros casos para compartir pantalla con un cliente.</span>
            </span>
          </label>
          <PreferenciaSonido />
        </section>
      </div>
    </div>
  )
}
