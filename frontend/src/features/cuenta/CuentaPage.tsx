import { LogOut, ShieldAlert, UserRound, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { StatusPill } from '../../components/ui/StatusPill'
import { ThemeSwitcher } from '../../components/ui/ThemeSwitcher'
import { useSession } from '../../lib/casos/session'
import type { Rol, Usuario } from '../../lib/casos/types'
import { formatIsoDate } from '../../lib/format'
import { showToast } from '../../lib/toast'

const suscripcionLabels = { prueba: 'Período de prueba', activa: 'Activa', vencida: 'Vencida', cancelada: 'Cancelada' } as const

/** Cuenta (DESIGN.md §11.3): perfil, estudio, suscripción, preferencias y sesión. Sin precios ni planes. */
export function CuentaPage() {
  const session = useSession()
  const [integrantes, setIntegrantes] = useState<(Usuario & { rol: Rol })[]>()
  // Al salir no se redirige a ingresar: se vuelve al inicio.
  const [leaving, setLeaving] = useState(false)
  const { estado, sesion, conSesion } = session

  useEffect(() => {
    if (estado !== 'activa') return
    conSesion((repo) => repo.casos.integrantes()).then(setIntegrantes).catch(() => setIntegrantes([]))
  }, [estado, conSesion])

  if (estado === 'cargando') return null
  if (leaving) return <Navigate to="/inicio" replace />
  if (estado === 'sin-sesion' || !sesion) return <Navigate to="/ingresar?volver=%2Fcuenta" replace />

  return (
    <div className="grid min-w-0 gap-6">
      <header className="grid gap-1.5">
        <h1 id="main-heading" tabIndex={-1} className="display-heading m-0">Cuenta</h1>
        <p className="m-0 text-slate-700">{sesion.usuario.nombre} · {sesion.usuario.correo}</p>
      </header>

      <div className="cuenta-grid">
        <section aria-labelledby="cuenta-estudio" className="surface grid content-start gap-3 p-4 sm:p-6">
          <div className="flex items-center gap-2.5">
            <span className="surface-icon"><Users aria-hidden="true" size={18} strokeWidth={1.75} /></span>
            <h2 id="cuenta-estudio" className="surface-heading m-0">{sesion.estudio.nombre}</h2>
          </div>
          <ul className="m-0 grid gap-2 p-0">
            {(integrantes ?? []).map((persona) => (
              <li key={persona.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span><strong className="text-slate-900">{persona.nombre}</strong> · {persona.correo}</span>
                <StatusPill tone={persona.rol === 'titular' ? 'official' : 'prescribed'}>{persona.rol === 'titular' ? 'Titular' : 'Integrante'}</StatusPill>
              </li>
            ))}
          </ul>
          <p className="m-0 text-xs text-slate-600">Invitar y quitar integrantes llega cuando el servidor tenga los estudios (pedido #129).</p>
        </section>

        <section aria-labelledby="cuenta-suscripcion" className="surface grid content-start gap-3 p-4 sm:p-6">
          <div className="flex items-center gap-2.5">
            <span className="surface-icon"><UserRound aria-hidden="true" size={18} strokeWidth={1.75} /></span>
            <h2 id="cuenta-suscripcion" className="surface-heading m-0">Suscripción</h2>
          </div>
          <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-slate-700">
            <StatusPill tone={sesion.suscripcion.estado === 'vencida' ? 'warning' : 'official'}>{suscripcionLabels[sesion.suscripcion.estado]}</StatusPill>
            hasta el {formatIsoDate(sesion.suscripcion.vence)}
          </p>
        </section>

        <section aria-labelledby="cuenta-preferencias" className="surface grid content-start gap-4 p-4 sm:p-6">
          <h2 id="cuenta-preferencias" className="surface-heading m-0">Preferencias</h2>
          <div className="grid gap-1.5">
            <span className="text-sm font-semibold text-slate-800">Tema</span>
            <ThemeSwitcher />
          </div>
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="checkbox" checked={session.privado} onChange={(event) => session.setPrivado(event.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-teal-900" aria-describedby="cuenta-privado-ayuda" />
            <span className="grid gap-0.5">
              <span className="font-semibold text-slate-900">Modo privado</span>
              <span id="cuenta-privado-ayuda" className="text-xs text-slate-600">Desenfoca los nombres de los otros casos para compartir pantalla con un cliente.</span>
            </span>
          </label>
        </section>

        <section aria-labelledby="cuenta-sesion" className="surface grid content-start gap-3 p-4 sm:p-6">
          <h2 id="cuenta-sesion" className="surface-heading m-0">Sesión</h2>
          <button type="button" className="inicio-secundario justify-self-start"
            onClick={() => { setLeaving(true); void session.salir().then(() => showToast('Saliste de tu cuenta.', 'info')) }}>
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
      </div>
    </div>
  )
}
