import type { MouseEvent } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { setThemePreference, useThemePreference, type ThemePreference } from '../../lib/theme'

const options: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'system', label: 'Tema del sistema', icon: Monitor },
  { value: 'light', label: 'Tema claro', icon: Sun },
  { value: 'dark', label: 'Tema oscuro', icon: Moon },
]

export function ThemeSwitcher() {
  const preference = useThemePreference()

  const choose = (value: ThemePreference) => (event: MouseEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    setThemePreference(value, { x: box.left + box.width / 2, y: box.top + box.height / 2 })
  }

  return (
    <div role="group" aria-label="Tema de la interfaz" className="theme-switch">
      {options.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          className="theme-switch-btn"
          aria-pressed={preference === value}
          aria-label={label}
          title={label}
          onClick={choose(value)}
        >
          <Icon aria-hidden="true" size={15} strokeWidth={1.9} />
        </button>
      ))}
    </div>
  )
}
