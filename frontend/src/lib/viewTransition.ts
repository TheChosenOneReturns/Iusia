import { flushSync } from 'react-dom'
import { allNavItems } from '../components/layout/navigation'
import { preloadRoute } from '../routes'

/**
 * Navegación con View Transition (DESIGN.md §9.3).
 *
 * React Router 7 ignora `viewTransition` en modo declarativo (BrowserRouter),
 * así que la transición se arma acá: se marca la dirección según el orden del
 * menú, se inicia la transición y la navegación se aplica sincrónicamente
 * dentro de ella para que el estado nuevo quede en la captura.
 */
export function navigateWithTransition(
  navigate: (to: string, options?: { state?: unknown }) => void,
  from: string,
  to: string,
  state?: unknown,
) {
  const root = document.documentElement
  const fromIndex = allNavItems.findIndex((item) => item.to === from)
  const toIndex = allNavItems.findIndex((item) => item.to === to)
  root.dataset.navDirection = fromIndex > toIndex && toIndex !== -1 ? 'up' : 'down'

  const update = () => {
    navigate(to, state === undefined ? undefined : { state })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  if (from === to || typeof document.startViewTransition !== 'function') {
    update()
    return
  }

  // El chunk de la pantalla se carga antes de la transición: si no, la captura
  // nueva mostraría el estado de carga en vez de la pantalla.
  void preloadRoute(to).then(() => {
    const transition = document.startViewTransition(() => flushSync(update))
    transition.finished.finally(() => {
      delete root.dataset.navDirection
    })
  })
}
