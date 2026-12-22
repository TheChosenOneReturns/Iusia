import { Navigate, Outlet, useLocation } from 'react-router'
import { useSession } from '../../lib/casos/session'

/**
 * La plataforma exige cuenta (DESIGN.md §3.7). Sin sesión, lleva al acceso y, al ingresar, vuelve a donde se
 * iba. Si la persona salió, el acceso se muestra limpio, sin `?volver=`. Mientras se consulta la sesión no se
 * muestra nada de la plataforma: ni un cuadro de algo que después desaparece.
 */
export function RequireSession() {
  const { estado, salio } = useSession()
  const { pathname, search, hash } = useLocation()

  if (estado === 'cargando') return <div className="sesion-espera" aria-busy="true" />
  if (estado !== 'activa') {
    // Con el fragmento: un enlace a una etapa de lo entregado tiene que abrir ahí después de ingresar (E4-03).
    const destino = pathname + search + hash
    const conVuelta = !salio && destino !== '/' && destino !== '/inicio'
    return <Navigate to={conVuelta ? `/ingresar?volver=${encodeURIComponent(destino)}` : '/ingresar'} replace />
  }
  return <Outlet />
}
