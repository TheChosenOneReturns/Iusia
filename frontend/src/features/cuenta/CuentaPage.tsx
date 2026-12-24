import '../../styles/cuenta.css'
import {
  Building2,
  CircleUserRound,
  Clapperboard,
  Clock3,
  Download,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  MailPlus,
  ShieldAlert,
  SlidersHorizontal,
  SunMoon,
  Trash2,
  type LucideIcon,
  UserRound,
  Users,
  Volume2,
} from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'
import { StatusPill } from '../../components/ui/StatusPill'
import { Avatar } from '../../components/ui/Avatar'
import { Mazo } from '../../components/brand/Mazo'
import { centerOf, themeOptions } from '../../lib/themeOptions'
import { useSonido } from '../../lib/sonido'
import { elegirAnimaciones, movimientoPermitido, useModoMovimiento, usePreferenciaAnimaciones, type PreferenciaAnimaciones } from '../../lib/movimiento'
import { retratoPorDefecto, retratos, setRetrato, useMiRetrato } from '../../lib/retrato'
import { setThemePreference, useThemePreference } from '../../lib/theme'
import { antesDeDejarElCaso } from '../../lib/casos/salida'
import { useSession } from '../../lib/casos/session'
import { puedeGuardar, tieneContrasena, type Confirmacion, type Integrante, type Invitacion, type Sesion } from '../../lib/casos/types'
import { formatIsoDate } from '../../lib/format'
import { showToast } from '../../lib/toast'
import { guardarArchivo } from '../../lib/guardarArchivo'
import { salirConTransicion } from '../../lib/viewTransition'
import { NewPassword } from '../acceso/AccesoPages'
import { passwordOk } from '../acceso/password'

const suscripcionLabels = { prueba: 'Período de prueba', activa: 'Activa', vencida: 'Vencida', cancelada: 'Cancelada' } as const
const control = 'wizard-control min-h-11 rounded-md border px-3 py-2 text-base font-normal text-slate-950'
const mensaje = (problema: unknown, otro: string) => problema instanceof Error && problema.message ? problema.message : otro
const DIA = 86_400_000

/** Una tarjeta de la cuenta: ícono, título, una línea que dice para qué es y el contenido. */
function Seccion({ id, titulo, detalle, icono: Icono, tono, children }: {
  id: string
  titulo: string
  detalle?: ReactNode
  icono: LucideIcon
  tono?: 'riesgo'
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className={tono === 'riesgo' ? 'cuenta-tarjeta is-riesgo' : 'cuenta-tarjeta'}>
      <div className="cuenta-tarjeta-encabezado">
        <span className="cuenta-tarjeta-icono"><Icono aria-hidden="true" size={19} strokeWidth={1.8} /></span>
        <div className="grid min-w-0 gap-0.5">
          <h2 id={id} className="cuenta-tarjeta-titulo">{titulo}</h2>
          {detalle && <p className="cuenta-tarjeta-detalle">{detalle}</p>}
        </div>
      </div>
      <div className="cuenta-tarjeta-cuerpo">{children}</div>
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
      <button type="submit" className="inicio-secundario" aria-disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
      {error && <p id={`${id}-error`} role="alert" className="m-0 w-full text-sm text-red-800">{error}</p>}
    </form>
  )
}

/** Cómo ingresa la persona (T-88): con su correo y contraseña, con Google o con los dos. */
function MetodosDeIngreso() {
  const { sesion, google } = useSession()
  if (!sesion) return null
  const conContrasena = tieneContrasena(sesion)
  const conGoogle = sesion.metodos.includes('google')
  return (
    <ul className="cuenta-personas" aria-label="Cómo ingresás">
      <li className="cuenta-persona cuenta-metodo">
        <span className="cuenta-metodo-icono"><KeyRound aria-hidden="true" size={18} strokeWidth={1.8} /></span>
        <span className="grid min-w-0">
          <strong className="text-slate-900">Correo y contraseña</strong>
          <span className="text-xs text-slate-600">{conContrasena ? sesion.usuario.correo : 'Todavía no creaste una contraseña.'}</span>
        </span>
        <StatusPill tone={conContrasena ? 'official' : 'prescribed'}>{conContrasena ? 'Activo' : 'Sin contraseña'}</StatusPill>
      </li>
      {(conGoogle || google) && (
        <li className="cuenta-persona cuenta-metodo">
          <span className="cuenta-metodo-icono"><LogIn aria-hidden="true" size={18} strokeWidth={1.8} /></span>
          <span className="grid min-w-0">
            <strong className="text-slate-900">Google</strong>
            <span className="text-xs text-slate-600">
              {conGoogle ? 'Ingresás con «Continuar con Google».' : `Para sumarlo, salí e ingresá con «Continuar con Google» con ${sesion.usuario.correo}.`}
            </span>
          </span>
          <StatusPill tone={conGoogle ? 'official' : 'prescribed'}>{conGoogle ? 'Vinculado' : 'Sin vincular'}</StatusPill>
        </li>
      )}
    </ul>
  )
}

/** Con contraseña, cambiarla pide la actual. Una cuenta creada con Google crea la primera sin ella (T-88). */
function CambiarContrasena() {
  const { sesion, conSesion, refrescar } = useSession()
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const crear = !tieneContrasena(sesion)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (!crear && !actual) return setError('Ingresá tu contraseña actual.')
    if (!passwordOk(nueva)) return setError(crear ? 'La contraseña no cumple los requisitos.' : 'La contraseña nueva no cumple los requisitos.')
    setBusy(true)
    try {
      await conSesion((repo) => repo.cuenta.cambiarContrasena(crear ? null : actual, nueva))
      setActual('')
      setNueva('')
      if (crear) {
        await refrescar()
        showToast('Creaste tu contraseña. Ya podés ingresar también con tu correo.')
      } else {
        showToast('Cambiaste la contraseña. Cerramos tus otras sesiones.')
      }
    } catch (problema) {
      setError(mensaje(problema, 'No pudimos cambiar la contraseña.'))
    } finally {
      setBusy(false)
    }
  }

  if (crear) {
    return (
      <form noValidate onSubmit={(event) => void submit(event)} className="grid gap-3" aria-label="Crear una contraseña">
        <NewPassword id="contrasena-nueva" label="Contraseña nueva" value={nueva} onChange={(value) => { setNueva(value); setError('') }} />
        {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
        <button type="submit" className="inicio-secundario justify-self-start" aria-disabled={busy}>{busy ? 'Creando…' : 'Crear la contraseña'}</button>
      </form>
    )
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="cuenta-dos-columnas" aria-label="Cambiar la contraseña">
      <label htmlFor="contrasena-actual" className="grid content-start gap-1 text-sm font-semibold text-slate-800">
        Contraseña actual
        <input id="contrasena-actual" type="password" autoComplete="current-password" value={actual}
          onChange={(event) => { setActual(event.target.value); setError('') }} className={control} />
      </label>
      <NewPassword id="contrasena-nueva" label="Contraseña nueva" value={nueva} onChange={(value) => { setNueva(value); setError('') }} />
      {error && <p role="alert" className="callout-banner is-danger m-0 cuenta-ancho-completo">{error}</p>}
      <button type="submit" className="inicio-secundario justify-self-start cuenta-ancho-completo" aria-disabled={busy}>{busy ? 'Cambiando…' : 'Cambiar la contraseña'}</button>
    </form>
  )
}

/** La suscripción, con los días que quedan en una barra. Sin precios (DESIGN.md §11.3). */
function Suscripcion() {
  const { sesion } = useSession()
  const [hoy] = useState(() => Date.now())
  if (!sesion) return null
  const vencida = !puedeGuardar(sesion)
  const vence = new Date(`${sesion.suscripcion.vence}T23:59:59`).getTime()
  const dias = Math.max(0, Math.ceil((vence - hoy) / DIA))
  const prueba = sesion.suscripcion.estado === 'prueba'
  return (
    <Seccion id="cuenta-suscripcion" titulo="Suscripción" icono={Clock3}
      detalle={vencida ? 'Podés ver, archivar y borrar los casos, pero no crear ni guardar cambios.' : 'Lo que podés hacer con el estudio y hasta cuándo.'}>
      <div className="cuenta-suscripcion">
        <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-slate-700">
          <StatusPill tone={vencida ? 'warning' : 'official'}>{suscripcionLabels[sesion.suscripcion.estado]}</StatusPill>
          hasta el {formatIsoDate(sesion.suscripcion.vence)}
        </p>
        {!vencida && (
          <div className="cuenta-dias">
            <p className="cuenta-dias-numero tabular-amount"><strong>{dias}</strong> {dias === 1 ? 'día' : 'días'}</p>
            {prueba && (
              <span className="cuenta-dias-barra" role="img" aria-label={`Quedan ${dias} de 30 días de prueba`}>
                <span style={{ inlineSize: `${Math.min(100, (dias / 30) * 100)}%` }} />
              </span>
            )}
          </div>
        )}
      </div>
    </Seccion>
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
  const miRetrato = useMiRetrato(sesion?.usuario.id ?? '')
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
    <>
      <Seccion id="cuenta-estudio" titulo="Estudio" icono={Building2}
        detalle={titular ? 'El nombre que ven todos y quiénes trabajan con vos.' : 'El estudio en el que trabajás.'}>
        {titular
          ? <Renombrar id="estudio-nombre" label="Nombre del estudio" inicial={sesion.estudio.nombre}
              onGuardar={async (nombre) => { await conSesion((repo) => repo.estudio.renombrar(nombre)); await refrescar(); showToast('Cambiaste el nombre del estudio.') }} />
          : <p className="m-0 font-semibold text-slate-900">{sesion.estudio.nombre}</p>}
        <ul className="cuenta-personas" aria-label="Integrantes">
          {(integrantes ?? []).map((persona) => (
            <li key={persona.id} className="cuenta-persona">
              <Avatar nombre={persona.nombre} retrato={persona.id === sesion?.usuario.id ? miRetrato : retratoPorDefecto(persona.id)} />
              <span className="grid min-w-0">
                <strong className="truncate text-slate-900">{persona.nombre}</strong>
                <span className="truncate text-xs text-slate-600">{persona.correo}</span>
              </span>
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
        {quitando && <p role="status" className="m-0 text-xs text-slate-600">Sus casos pasan a tu nombre, sus tareas pendientes quedan sin responsable y se cierra su sesión. Tocá «Confirmar» para seguir.</p>}
      </Seccion>

      {titular && (
        <Seccion id="cuenta-invitaciones" titulo="Invitaciones" icono={Users} detalle="La invitación dura 7 días. Quien ya tiene cuenta se suma con ella si no tiene casos ni otros integrantes.">
          {invitaciones.length > 0 && (
            <ul className="cuenta-personas" aria-label="Invitaciones pendientes">
              {invitaciones.map((invitacion) => (
                <li key={invitacion.id} className="cuenta-persona">
                  <Avatar nombre={invitacion.correo} />
                  <span className="grid min-w-0">
                    <strong className="truncate text-slate-900">{invitacion.correo}</strong>
                    <span className="text-xs text-slate-600">vence el {formatIsoDate(invitacion.vence.slice(0, 10))}</span>
                  </span>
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
        </Seccion>
      )}
    </>
  )
}

/**
 * Lo que pide el servidor para saber que es la persona de la cuenta, y no alguien con su sesión abierta: la contraseña
 * o, si entra solo con Google, su correo (T-88). Aparece al tocar un botón que se va: toma el foco.
 */
function CampoDeIdentidad({ id, valor, onValor }: { id: string; valor: string; onValor: (valor: string) => void }) {
  const { sesion } = useSession()
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => campo.current?.focus(), [])
  if (!sesion) return null
  if (tieneContrasena(sesion)) {
    return (
      <label htmlFor={`${id}-contrasena`} className="grid gap-1 text-sm font-semibold text-slate-800">
        Contraseña
        <input ref={campo} id={`${id}-contrasena`} type="password" autoComplete="current-password" value={valor}
          onChange={(event) => onValor(event.target.value)} className={control} />
      </label>
    )
  }
  return (
    <div className="grid gap-1">
      <label htmlFor={`${id}-correo`} className="grid gap-1 text-sm font-semibold text-slate-800">
        Escribí tu correo para confirmar
        <input ref={campo} id={`${id}-correo`} type="email" inputMode="email" autoComplete="off" value={valor} aria-describedby={`${id}-correo-ayuda`}
          onChange={(event) => onValor(event.target.value)} className={control} />
      </label>
      <p id={`${id}-correo-ayuda`} className="m-0 text-xs text-slate-600">Tu cuenta no tiene contraseña: escribí {sesion.usuario.correo}. Puede que te pidamos volver a ingresar con Google.</p>
    </div>
  )
}

/** Lo escrito en `CampoDeIdentidad` como lo pide la API, o qué falta. */
const confirmacionCon = (sesion: Sesion, valor: string): Confirmacion | string => {
  if (tieneContrasena(sesion)) return valor ? { contrasena: valor } : 'Ingresá tu contraseña.'
  return valor.trim() ? { correo: valor } : 'Escribí el correo de tu cuenta.'
}

/** Devuelve el foco al botón que abrió el formulario cuando se cierra. */
function useBotonQueAbre(abierto: boolean) {
  const boton = useRef<HTMLButtonElement>(null)
  const estuvo = useRef(false)
  useEffect(() => {
    if (estuvo.current && !abierto) boton.current?.focus()
    estuvo.current = abierto
  }, [abierto])
  return boton
}

/** Todo lo que guardó el estudio, en un archivo (T-233). Solo para el titular: trae también los casos reservados. */
function DescargarTodo() {
  const { sesion, conSesion } = useSession()
  const [exportable, setExportable] = useState(true)
  const [abierto, setAbierto] = useState(false)
  const [identidad, setIdentidad] = useState('')
  const [error, setError] = useState('')
  const [estado, setEstado] = useState<'preparando' | 'lista'>()
  const boton = useBotonQueAbre(abierto)

  useEffect(() => {
    let activo = true
    conSesion((repo) => Promise.resolve(repo.estudio.exportable)).then((puede) => { if (activo) setExportable(puede) }).catch(() => {})
    return () => { activo = false }
  }, [conSesion])

  if (!sesion) return null
  const preparando = estado === 'preparando'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (preparando || !sesion) return
    const confirmacion = confirmacionCon(sesion, identidad)
    if (typeof confirmacion === 'string') return setError(confirmacion)
    setError('')
    setEstado('preparando')
    try {
      const { archivo, nombre } = await conSesion((repo) => repo.estudio.exportar(confirmacion))
      guardarArchivo(archivo, nombre)
      setAbierto(false)
      setIdentidad('')
      setEstado('lista')
    } catch (problema) {
      setError(mensaje(problema, 'No pudimos armar la copia.'))
      setEstado(undefined)
    }
  }

  return (
    <Seccion id="cuenta-copia" titulo="Descargar todo lo del estudio" icono={Download}
      detalle="Los clientes y todos los casos, también los reservados y los de la papelera, con sus resultados, constancias, tareas y entregas.">
      {!exportable ? (
        <p className="m-0 text-sm text-slate-700">En la demostración no hay nada para descargar: tus casos no se guardan en un servidor.</p>
      ) : !abierto ? (
        <button ref={boton} type="button" id="cuenta-copia-abrir" className="inicio-secundario justify-self-start"
          onClick={() => { setAbierto(true); setEstado(undefined) }}>
          Descargar una copia
        </button>
      ) : (
        <form noValidate onSubmit={(event) => void submit(event)} className="grid gap-3" aria-label="Descargar todo lo del estudio">
          <CampoDeIdentidad id="copia" valor={identidad} onValor={(valor) => { setIdentidad(valor); setError('') }} />
          <p className="m-0 text-xs text-slate-600">
            Es un ZIP con una planilla que lista los casos y los clientes, y un archivo por caso. No trae los PDF ni las fotos que leíste: Iusia no los guarda.
          </p>
          {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="inicio-secundario" disabled={preparando} onClick={() => { setAbierto(false); setIdentidad(''); setError('') }}>Cancelar</button>
            <button type="submit" className="inicio-primario" aria-disabled={preparando}>{preparando ? 'Preparando la copia…' : 'Descargar'}</button>
          </div>
        </form>
      )}
      {/* Siempre montado: así el lector de pantalla anuncia el cambio. */}
      <p role="status" className={estado ? 'm-0 text-sm text-slate-700' : 'visually-hidden'}>
        {preparando && 'Con muchos casos puede tardar unos minutos. No cierres esta pestaña.'}
        {estado === 'lista' && 'Descargaste la copia. Tiene datos personales de tus clientes: guardala en un lugar seguro.'}
      </p>
    </Seccion>
  )
}

function DarDeBaja({ onDescargar }: { onDescargar: () => void }) {
  const { sesion, conSesion, terminar } = useSession()
  const navigate = useNavigate()
  const [abierto, setAbierto] = useState(false)
  const [identidad, setIdentidad] = useState('')
  const [entiendo, setEntiendo] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const boton = useBotonQueAbre(abierto)
  if (!sesion) return null
  const titular = sesion.rol === 'titular'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !sesion) return
    const confirmacion = confirmacionCon(sesion, identidad)
    if (typeof confirmacion === 'string') return setError(confirmacion)
    if (!entiendo) return setError('Confirmá que entendés que no se puede deshacer.')
    setBusy(true)
    try {
      await conSesion((repo) => repo.cuenta.darDeBaja(confirmacion))
      terminar()
      showToast('Diste de baja tu cuenta.', 'info')
      void navigate('/ingresar', { replace: true })
    } catch (problema) {
      setError(mensaje(problema, 'No pudimos dar de baja la cuenta.'))
      setBusy(false)
    }
  }

  return (
    <Seccion id="cuenta-baja" titulo="Dar de baja la cuenta" icono={Trash2} tono="riesgo"
      detalle={<>{titular
        ? 'Se borran tu cuenta, el estudio y todos sus casos, también los archivados. Solo se puede si no hay otros integrantes.'
        : 'Se borra tu cuenta. Tus casos quedan en el estudio, a nombre del titular.'}{' '}No se puede deshacer.</>}>
      {titular && (
        <p className="m-0 text-sm text-slate-700">
          Antes de irte, <button type="button" className="font-semibold text-link underline underline-offset-4" onClick={onDescargar}>descargá una copia de todo</button>.
        </p>
      )}
      {!abierto ? (
        <button ref={boton} type="button" className="inicio-secundario justify-self-start" onClick={() => setAbierto(true)}>Quiero dar de baja la cuenta</button>
      ) : (
        <form noValidate onSubmit={(event) => void submit(event)} className="grid gap-3" aria-label="Dar de baja la cuenta">
          <CampoDeIdentidad id="baja" valor={identidad} onValor={(valor) => { setIdentidad(valor); setError('') }} />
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

/** El tema, con una muestra de cómo se ve cada uno (DESIGN.md §5.2). */
function ElegirTema() {
  const preference = useThemePreference()
  const nombre = useId()
  return (
    <fieldset className="cuenta-temas">
      <legend className="visually-hidden">Tema</legend>
      {themeOptions.map(({ value, short, description }) => (
        <label key={value} className="cuenta-tema" data-tema={value}>
          <input type="radio" name={nombre} value={value} checked={preference === value} className="cuenta-tema-radio"
            onChange={(event) => setThemePreference(value, centerOf(event.currentTarget.parentElement ?? event.currentTarget))} />
          <span aria-hidden="true" className="cuenta-tema-muestra">
            <span className="cuenta-tema-riel" />
            <span className="cuenta-tema-hoja"><span /><span /><span /></span>
          </span>
          <span className="cuenta-tema-texto">
            <span className="font-semibold text-slate-900">{short}</span>
            <span className="text-xs text-slate-600">{description}</span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}

const animaciones: ReadonlyArray<{ valor: PreferenciaAnimaciones; rotulo: string; detalle: string }> = [
  { valor: 'automaticas', rotulo: 'Automáticas', detalle: 'Completas, salvo que esta computadora vaya lenta.' },
  { valor: 'completas', rotulo: 'Completas', detalle: 'Siempre con los dibujos y las transiciones.' },
  { valor: 'livianas', rotulo: 'Livianas', detalle: 'Sin adornos animados, para un equipo viejo o si te distraen.' },
]

/** Las animaciones (DESIGN.md §15.5): automáticas, completas o livianas en este equipo. En automático dice cómo están. */
function ElegirAnimaciones() {
  const elegida = usePreferenciaAnimaciones()
  const modo = useModoMovimiento()
  const nombre = useId()
  return (
    <div className="grid gap-3">
      <fieldset className="cuenta-temas cuenta-animaciones">
        <legend className="visually-hidden">Animaciones</legend>
        {animaciones.map(({ valor, rotulo, detalle }) => (
          <label key={valor} className="cuenta-tema">
            <input type="radio" name={nombre} value={valor} checked={elegida === valor} className="cuenta-tema-radio"
              onChange={() => elegirAnimaciones(valor)} />
            <span className="cuenta-tema-texto">
              <span className="font-semibold text-slate-900">{rotulo}</span>
              <span className="text-xs text-slate-600">{detalle}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {!movimientoPermitido() ? (
        <p role="status" className="m-0 text-xs text-slate-600">Tu sistema pide reducir el movimiento: las animaciones quedan quietas igual.</p>
      ) : elegida === 'automaticas' && (
        <p role="status" className="m-0 text-xs text-slate-600">
          {modo === 'liviano'
            ? 'Ahora están livianas: esta computadora va lenta con los dibujos. Elegí «Completas» si los querés igual.'
            : 'Ahora están completas.'}
        </p>
      )}
    </div>
  )
}

/** El retrato de la persona (DESIGN.md §3.3.3): seis bustos grabados o las iniciales, con la vista de cada uno. */
function ElegirRetrato({ id, nombre, actual }: { id: string; nombre: string; actual: ReturnType<typeof useMiRetrato> }) {
  const grupo = useId()
  return (
    <fieldset className="cuenta-retratos">
      <legend className="visually-hidden">Retrato</legend>
      {retratos.map(({ valor, etiqueta }) => (
        <label key={valor} className="cuenta-retrato">
          <input type="radio" name={grupo} value={String(valor)} checked={actual === valor} className="cuenta-retrato-radio"
            onChange={() => { setRetrato(id, valor); showToast(valor === 'iniciales' ? 'Ahora se ven tus iniciales.' : 'Cambiaste tu retrato.') }} />
          <Avatar nombre={nombre} tamano="medio" retrato={valor} />
          <span className="cuenta-retrato-texto">{etiqueta}</span>
        </label>
      ))}
    </fieldset>
  )
}

/** El golpe del mazo al dar un resultado (DESIGN.md §15.6). «Probar» lo hace sonar acá mismo, con este gesto. */
function PreferenciaSonido() {
  const [activo, setActivo] = useSonido()
  const [golpe, setGolpe] = useState(0)
  return (
    <div className="preferencia-sonido">
      <label className="cuenta-interruptor">
        <span className="grid gap-0.5">
          <span className="font-semibold text-slate-900">Sonido del mazo</span>
          <span id="cuenta-sonido-ayuda" className="text-xs text-slate-600">Un golpe de madera, breve, cuando llega un resultado o al ingresar. Nunca suena solo.</span>
        </span>
        <input type="checkbox" role="switch" className="interruptor" checked={activo} onChange={(event) => setActivo(event.target.checked)}
          aria-describedby="cuenta-sonido-ayuda" />
      </label>
      <button type="button" className="inicio-secundario preferencia-sonido-probar" onClick={() => setGolpe((n) => n + 1)} disabled={!activo}>
        <Mazo golpe={golpe} tamano={52} /> Probar
      </button>
    </div>
  )
}

/** Cuenta (DESIGN.md §11.3): la portada de la persona y tres secciones. Sin precios. */
type Pestana = 'perfil' | 'estudio' | 'preferencias'
const pestanas: { clave: Pestana; rotulo: string; detalle: string; icono: LucideIcon }[] = [
  { clave: 'perfil', rotulo: 'Perfil', detalle: 'Nombre, contraseña y sesión', icono: UserRound },
  { clave: 'estudio', rotulo: 'Estudio', detalle: 'Integrantes y suscripción', icono: Building2 },
  { clave: 'preferencias', rotulo: 'Preferencias', detalle: 'Tema, animaciones y sonido', icono: SlidersHorizontal },
]
const esPestana = (valor: string): valor is Pestana => pestanas.some(({ clave }) => clave === valor)

/** «el domingo a las 02:58»: el día y la hora en que vence la sesión, en 24 horas. */
const horaDeVencimiento = (iso: string) => {
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return undefined
  const dia = new Intl.DateTimeFormat('es-AR', { weekday: 'long' }).format(fecha)
  const hora = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(fecha)
  return `el ${dia} a las ${hora}`
}

export function CuentaPage() {
  const session = useSession()
  const navigate = useNavigate()
  const { hash } = useLocation()
  const { sesion, conSesion, refrescar } = session
  const retrato = useMiRetrato(sesion?.usuario.id ?? '')

  // Tres secciones (DESIGN.md §11.12). Un enlace con #estudio o #preferencias abre esa sección, también desde el menú
  // de la cuenta con la pantalla ya abierta.
  const [pestana, setPestana] = useState<Pestana>(() => {
    const pedida = hash.slice(1)
    return esPestana(pedida) ? pedida : 'perfil'
  })
  const [hashVisto, setHashVisto] = useState(hash)
  if (hash !== hashVisto) {
    setHashVisto(hash)
    const pedida = hash.slice(1)
    if (esPestana(pedida)) setPestana(pedida)
  }

  function moverPestana(event: KeyboardEvent<HTMLDivElement>) {
    const atras = event.key === 'ArrowUp' || event.key === 'ArrowLeft'
    const adelante = event.key === 'ArrowDown' || event.key === 'ArrowRight'
    if (!atras && !adelante) return
    event.preventDefault()
    const index = pestanas.findIndex(({ clave }) => clave === pestana)
    const next = pestanas[(index + (adelante ? 1 : pestanas.length - 1)) % pestanas.length].clave
    setPestana(next)
    document.getElementById('pestana-' + next)?.focus()
  }

  // La plataforma exige cuenta: sin sesión, RequireSession ya llevó al acceso.
  if (!sesion) return null
  const rol = sesion.rol === 'titular' ? 'Titular' : 'Integrante'
  const vencida = !puedeGuardar(sesion)
  const venceSesion = horaDeVencimiento(sesion.vence)

  /** De la baja a la descarga, que está en la otra sección: la abre y deja el foco ahí. */
  const irADescargar = () => {
    flushSync(() => setPestana('estudio'))
    const boton = document.getElementById('cuenta-copia-abrir') ?? document.getElementById('copia-contrasena') ?? document.getElementById('copia-correo')
    boton?.focus()
    boton?.scrollIntoView?.({ block: 'center' })
  }

  const salir = async () => {
    if (!(await antesDeDejarElCaso())) return
    salirConTransicion(
      () => session.salir().then(() => { showToast('Saliste de tu cuenta.', 'info') }),
      () => void navigate('/ingresar', { replace: true }),
    )
  }

  return (
    <div className="cuenta">
      <header className="cuenta-portada">
        <span aria-hidden="true" className="cuenta-portada-grabado" />
        {/* La clave hace girar el medallón como una moneda cuando cambia el retrato. */}
        <Avatar key={retrato} nombre={sesion.usuario.nombre} tamano="grande" retrato={retrato} className="cuenta-portada-avatar" />
        <div className="cuenta-portada-texto">
          <h1 id="main-heading" tabIndex={-1} className="cuenta-portada-nombre">{sesion.usuario.nombre}</h1>
          <p className="cuenta-portada-correo">{sesion.usuario.correo}</p>
          <ul role="list" className="cuenta-portada-datos">
            <li><Building2 aria-hidden="true" size={15} strokeWidth={1.9} /> {sesion.estudio.nombre} · {rol}</li>
            <li data-tono={vencida ? 'aviso' : undefined}>
              <Clock3 aria-hidden="true" size={15} strokeWidth={1.9} /> {suscripcionLabels[sesion.suscripcion.estado]} hasta el {formatIsoDate(sesion.suscripcion.vence)}
            </li>
          </ul>
        </div>
        <button type="button" className="cuenta-portada-salir" onClick={() => void salir()}>
          <LogOut aria-hidden="true" size={16} strokeWidth={1.9} /> Salir
        </button>
      </header>

      <div className="cuenta-cuerpo">
        <div role="tablist" aria-label="Secciones de la cuenta" aria-orientation="vertical" className="cuenta-secciones" onKeyDown={moverPestana}>
          {pestanas.map(({ clave, rotulo, detalle, icono: Icono }) => (
            <button key={clave} type="button" role="tab" id={'pestana-' + clave} aria-controls={'panel-' + clave}
              aria-labelledby={'pestana-' + clave + '-rotulo'} aria-describedby={'pestana-' + clave + '-detalle'}
              aria-selected={pestana === clave} tabIndex={pestana === clave ? 0 : -1} className="cuenta-seccion"
              onClick={() => setPestana(clave)}>
              <span className="cuenta-seccion-icono"><Icono aria-hidden="true" size={18} strokeWidth={1.85} /></span>
              <span className="grid min-w-0 text-start">
                <span id={'pestana-' + clave + '-rotulo'} className="cuenta-seccion-rotulo">{rotulo}</span>
                <span id={'pestana-' + clave + '-detalle'} className="cuenta-seccion-detalle">{detalle}</span>
              </span>
            </button>
          ))}
        </div>

        <div role="tabpanel" id="panel-perfil" aria-labelledby="pestana-perfil" hidden={pestana !== 'perfil'} className="cuenta-panel">
          <Seccion id="cuenta-perfil" titulo="Perfil" icono={UserRound} detalle="Cómo te ven en el estudio y en los casos que guardás.">
            <Renombrar id="cuenta-nombre" label="Nombre y apellido" inicial={sesion.usuario.nombre}
              onGuardar={async (nombre) => { await conSesion((repo) => repo.cuenta.modificar(nombre)); await refrescar(); showToast('Cambiaste tu nombre.') }} />
            <p className="m-0 text-xs text-slate-600">El correo ({sesion.usuario.correo}) no se puede cambiar por ahora.</p>
          </Seccion>
          <Seccion id="cuenta-retrato" titulo="Retrato" icono={CircleUserRound}
            detalle="Tu foto en Iusia: un retrato grabado, como los de los billetes, o tus iniciales. Se recuerda en este equipo.">
            <ElegirRetrato id={sesion.usuario.id} nombre={sesion.usuario.nombre} actual={retrato} />
          </Seccion>
          <Seccion id="cuenta-ingreso" titulo="Cómo ingresás" icono={LogIn} detalle="Las formas de entrar a esta cuenta.">
            <MetodosDeIngreso />
          </Seccion>
          <Seccion id="cuenta-contrasena" titulo="Contraseña" icono={KeyRound}
            detalle={tieneContrasena(sesion)
              ? 'Al cambiarla se cierran tus otras sesiones.'
              : 'Ingresás con Google. Con una contraseña, también podés ingresar con tu correo.'}>
            <CambiarContrasena />
          </Seccion>
          <Seccion id="cuenta-sesion" titulo="Sesión" icono={Clock3}
            detalle={venceSesion ? `Esta sesión vence ${venceSesion}. Después, Iusia te pide ingresar de nuevo.` : 'Cada sesión dura 12 horas.'}>
            {session.vencer ? (
              <div className="grid gap-1.5">
                <p className="m-0 text-xs text-slate-600">Solo para probar con el servidor de demostración.</p>
                <button type="button" className="inicio-secundario justify-self-start"
                  onClick={() => { session.vencer?.(); showToast('La sesión venció: la próxima acción pide reingresar.', 'info') }}>
                  <ShieldAlert aria-hidden="true" size={16} /> Vencer la sesión
                </button>
              </div>
            ) : (
              <p className="m-0 text-sm text-slate-700">Para salir en este equipo, usá «Salir» arriba.</p>
            )}
          </Seccion>
          <DarDeBaja onDescargar={irADescargar} />
        </div>

        <div role="tabpanel" id="panel-estudio" aria-labelledby="pestana-estudio" hidden={pestana !== 'estudio'} className="cuenta-panel">
          <Suscripcion />
          <Estudio />
          {sesion.rol === 'titular' && <DescargarTodo />}
        </div>

        <div role="tabpanel" id="panel-preferencias" aria-labelledby="pestana-preferencias" hidden={pestana !== 'preferencias'} className="cuenta-panel">
          <Seccion id="cuenta-tema" titulo="Tema" icono={SunMoon} detalle="Cómo se ve Iusia en este equipo. También está junto a tu nombre, arriba.">
            <ElegirTema />
          </Seccion>
          <Seccion id="cuenta-animaciones" titulo="Animaciones" icono={Clapperboard} detalle="Los dibujos que se trazan y los cambios de pantalla, en este equipo.">
            <ElegirAnimaciones />
          </Seccion>
          <Seccion id="cuenta-sonido" titulo="Sonido" icono={Volume2} detalle="El mazo golpea cuando llega un resultado.">
            <PreferenciaSonido />
          </Seccion>
          <Seccion id="cuenta-privado" titulo="Privacidad" icono={EyeOff} detalle="Para compartir pantalla con un cliente.">
            <label className="cuenta-interruptor">
              <span className="grid gap-0.5">
                <span className="font-semibold text-slate-900">Modo privado</span>
                <span id="cuenta-privado-ayuda" className="text-xs text-slate-600">Desenfoca los nombres de los otros casos.</span>
              </span>
              <input type="checkbox" role="switch" className="interruptor" checked={session.privado}
                onChange={(event) => session.setPrivado(event.target.checked)} aria-describedby="cuenta-privado-ayuda" />
            </label>
          </Seccion>
        </div>
      </div>
    </div>
  )
}
