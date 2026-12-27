import { useCallback, useRef } from 'react'
import { useNavigate } from 'react-router'
import { showToast } from '../toast'
import { salirConTransicion } from '../viewTransition'
import { antesDeDejarElCaso } from './salida'
import { useSession } from './session'

/**
 * Salir de la cuenta, igual desde el menú que desde la cuenta. Primero se cuida lo que falte guardar y se cierra la sesión
 * en el servidor; recién entonces empieza la transición: así la pantalla no queda congelada esperando la respuesta.
 */
export function useSalir() {
  const session = useSession()
  const navigate = useNavigate()
  const enCurso = useRef(false)
  return useCallback(async () => {
    if (enCurso.current) return
    enCurso.current = true
    try {
      if (!(await antesDeDejarElCaso())) return
      await session.salir((terminar) => salirConTransicion(
        () => {
          terminar()
          void navigate('/ingresar', { replace: true })
        },
        () => showToast('Saliste de tu cuenta.', 'info'),
      ))
    } catch {
      showToast('No pudimos cerrar la sesión. Probá otra vez.', 'error')
    } finally {
      enCurso.current = false
    }
  }, [session, navigate])
}
