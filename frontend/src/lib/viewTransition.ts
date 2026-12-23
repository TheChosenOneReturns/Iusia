import { flushSync } from 'react-dom'
import { allNavItems } from '../components/layout/navigation'
import { preloadRoute } from '../routes'
import { medirNavegacion, modoMovimiento } from './movimiento'

/**
 * Con la raíz ya marcada, la barra de desplazamiento queda fija (styles/base.css). Leer el ancho fuerza el layout
 * antes de capturar la pantalla vieja: si la barra apareciera después, Chromium cortaría la transición.
 */
function fijarAncho(root: HTMLElement) {
  void root.clientWidth
}

/**
 * Espera a que la pantalla nueva esté montada. React Router aplica la navegación dentro de una transición de
 * React, y la primera vez que se monta el marco algo suspende: sin esperar, la captura nueva sería la vieja.
 * Mientras tanto la transición muestra congelada la pantalla anterior; a los 2 s sigue igual.
 */
function esperarPantalla(selector: string, limite = 2000) {
  return new Promise<void>((resolve) => {
    const inicio = performance.now()
    // Con temporizadores: mientras corre la actualización de una View Transition el navegador no pinta, y
    // requestAnimationFrame no avanza.
    const mirar = () => {
      if (typeof document === 'undefined' || typeof window === 'undefined') {
        resolve()
        return
      }
      if (document.querySelector(selector) || performance.now() - inicio > limite) resolve()
      else window.setTimeout(mirar, 16)
    }
    mirar()
  })
}

let transicionActiva = 0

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
  { tipo }: { tipo?: 'acceso' } = {},
) {
  const id = ++transicionActiva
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
    // Sin View Transitions, la pantalla nueva entra con la animación propia del marco (AppShell).
    delete root.dataset.navDirection
    delete root.dataset.transicion
    return
  }

  // El chunk de la pantalla se carga antes de la transición: si no, la captura
  // nueva mostraría el estado de carga en vez de la pantalla. En modo liviano, el acceso entra con un fundido.
  if (tipo && modoMovimiento() === 'completo') root.dataset.transicion = tipo
  else delete root.dataset.transicion
  void preloadRoute(to.split(/[?#]/)[0]).then(() => {
    if (id !== transicionActiva) return
    fijarAncho(root)
    // Al entrar se monta el marco entero: se espera a que exista antes de capturar.
    const transition = document.startViewTransition(tipo === 'acceso'
      ? async () => { flushSync(update); await esperarPantalla('.app-content') }
      : () => flushSync(update))
    void transition.ready?.then(medirNavegacion, () => undefined)
    void transition.finished.catch(() => undefined).finally(() => {
      if (id === transicionActiva) {
        delete root.dataset.navDirection
        delete root.dataset.transicion
      }
    })
  })
}

/**
 * Salir (DESIGN.md §9.3): la sesión se cierra dentro de la transición, así la captura nueva ya es el acceso y el
 * riel vuelve a abrirse en el panel de tinta. Sin View Transitions, sale sin animación.
 */
export function salirConTransicion(salir: () => Promise<void>, irAlAcceso: () => void) {
  const id = ++transicionActiva
  const root = document.documentElement
  const update = async () => {
    await salir()
    flushSync(irAlAcceso)
    window.scrollTo({ top: 0, behavior: 'instant' })
    await esperarPantalla('.acceso')
  }
  if (typeof document.startViewTransition !== 'function') {
    void update()
    return
  }
  if (modoMovimiento() === 'completo') root.dataset.transicion = 'acceso'
  root.dataset.navDirection = 'up'
  void preloadRoute('/ingresar').then(() => {
    if (id !== transicionActiva) return
    fijarAncho(root)
    const transition = document.startViewTransition(update)
    void transition.ready?.catch(() => undefined)
    void transition.finished.catch(() => undefined).finally(() => {
      if (id === transicionActiva) {
        delete root.dataset.navDirection
        delete root.dataset.transicion
      }
    })
  })
}
