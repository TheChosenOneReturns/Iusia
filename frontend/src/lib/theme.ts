import { useSyncExternalStore } from 'react'
import { modoMovimiento } from './movimiento'

/**
 * Tema de la interfaz (DESIGN.md §5.2).
 *
 * `system` sigue a prefers-color-scheme; `light` y `dark` fijan la elección con
 * data-theme en <html>. index.html aplica la preferencia guardada antes del
 * primer pintado con la misma clave, así que este módulo y ese script tienen
 * que cambiar juntos.
 */
export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

export const themeStorageKey = 'iusia-tema'

const listeners = new Set<() => void>()
const darkQuery = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  ? window.matchMedia('(prefers-color-scheme: dark)')
  : undefined

function isPreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark'
}

function readStored(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(themeStorageKey)
    return isPreference(stored) ? stored : 'system'
  } catch {
    return 'system'
  }
}

let preference: ThemePreference = typeof window === 'undefined' ? 'system' : readStored()

function resolve(value: ThemePreference): ResolvedTheme {
  if (value !== 'system') return value
  return darkQuery?.matches ? 'dark' : 'light'
}

function apply(value: ThemePreference) {
  const root = document.documentElement
  if (value === 'system') {
    delete root.dataset.theme
  } else {
    root.dataset.theme = value
  }
}

function notify() {
  listeners.forEach((listener) => listener())
}

darkQuery?.addEventListener('change', () => {
  if (preference === 'system') notify()
})

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getThemePreference() {
  return preference
}

export function getResolvedTheme() {
  return resolve(preference)
}

function commit(next: ThemePreference) {
  preference = next
  apply(next)
  try {
    if (next === 'system') {
      window.localStorage.removeItem(themeStorageKey)
    } else {
      window.localStorage.setItem(themeStorageKey, next)
    }
  } catch {
    // Sin almacenamiento (ventana privada, sitio bloqueado): el tema vale para esta sesión.
  }
  notify()
}

/** Con movimiento reducido o en modo liviano (DESIGN.md §15.5), el tema cambia con un fundido. */
const prefersReducedMotion = () => modoMovimiento() === 'liviano'
  || (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)

/**
 * Cambia el tema. Si el resultado visible cambia y el navegador soporta View
 * Transitions, el tema nuevo se revela con un círculo que crece desde `origin`
 * (DESIGN.md §9.4). Con movimiento reducido, un fundido breve.
 */
export function setThemePreference(next: ThemePreference, origin?: { x: number; y: number }) {
  if (next === preference) return
  const changesLook = resolve(next) !== resolve(preference)
  const startViewTransition = document.startViewTransition?.bind(document)

  if (!changesLook || !startViewTransition) {
    commit(next)
    return
  }

  const reduced = prefersReducedMotion()
  const root = document.documentElement
  root.dataset.themeTransition = reduced ? 'fade' : 'reveal'
  const transition = startViewTransition(() => commit(next))

  transition.ready
    .then(() => {
      if (reduced || !origin) return
      const radius = Math.hypot(
        Math.max(origin.x, window.innerWidth - origin.x),
        Math.max(origin.y, window.innerHeight - origin.y),
      )
      root.animate(
        {
          clipPath: [
            `circle(0px at ${origin.x}px ${origin.y}px)`,
            `circle(${radius}px at ${origin.x}px ${origin.y}px)`,
          ],
        },
        {
          duration: 400,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      )
    })
    .catch(() => undefined)

  void transition.finished.catch(() => undefined).finally(() => {
    delete root.dataset.themeTransition
  })
}

export function useThemePreference() {
  return useSyncExternalStore(subscribe, getThemePreference, () => 'system' as const)
}

export function useResolvedTheme() {
  return useSyncExternalStore(subscribe, getResolvedTheme, () => 'light' as const)
}
