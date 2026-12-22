import { LockKeyhole } from 'lucide-react'
import { createElement } from 'react'
import { Navigate } from 'react-router'
import { useSession } from '../../lib/casos/session'

export const stateLabels = { borrador: 'Borrador', calculado: 'Calculado', desactualizado: 'Desactualizado' } as const
export const stateTones = { borrador: 'prescribed', calculado: 'official', desactualizado: 'warning' } as const

const absolute = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' })
const relative = new Intl.RelativeTimeFormat('es-AR', { numeric: 'auto' })

export function whenModified(iso: string) {
  const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60000)
  const text = Math.abs(minutes) < 60 ? relative.format(minutes, 'minute')
    : Math.abs(minutes) < 60 * 24 ? relative.format(Math.round(minutes / 60), 'hour')
      : relative.format(Math.round(minutes / 1440), 'day')
  return createElement('time', { dateTime: iso, title: absolute.format(new Date(iso)) }, text)
}

/** El candado de un caso reservado, junto a su nombre: lo dice también al lector de pantalla (E4-02). */
export function marcaReservado({ reservado }: { reservado?: boolean }) {
  return reservado
    ? createElement('span', { className: 'caso-reservado', title: 'Reservado: solo lo ven las personas con acceso' },
      createElement(LockKeyhole, { 'aria-hidden': true, size: 14, strokeWidth: 2 }), createElement('span', { className: 'visually-hidden' }, 'Reservado'))
    : null
}

/** Las pantallas de casos y clientes piden sesión; sin ella, llevan a ingresar y vuelven acá. */
export function useRequireSession(path: string) {
  const session = useSession()
  if (session.estado === 'cargando') return { ready: false, redirect: null }
  if (session.estado === 'sin-sesion') {
    return { ready: false, redirect: createElement(Navigate, { to: `/ingresar?volver=${encodeURIComponent(path)}`, replace: true }) }
  }
  return { ready: true, redirect: null }
}
