import { Monitor, Moon, Sun } from 'lucide-react'
import type { ThemePreference } from './theme'

/** Los tres temas, con su nombre para cada lugar donde se eligen (topbar, menú de la cuenta y Cuenta). */
export const themeOptions: { value: ThemePreference; label: string; short: string; description: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Tema claro', short: 'Claro', description: 'Papel lavanda, para el día.', icon: Sun },
  { value: 'dark', label: 'Tema oscuro', short: 'Oscuro', description: 'Noche violeta, para leer sin brillo.', icon: Moon },
  { value: 'system', label: 'Tema del equipo', short: 'Como el equipo', description: 'Sigue al sistema: claro de día y oscuro de noche.', icon: Monitor },
]

/** El centro de un elemento: de ahí crece el círculo del tema nuevo (DESIGN.md §9.4). */
export function centerOf(element: Element) {
  const box = element.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}
