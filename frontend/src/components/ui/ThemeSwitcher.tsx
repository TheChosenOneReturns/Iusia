import type { CSSProperties, MouseEvent } from 'react'
import { setThemePreference, useThemePreference, type ThemePreference } from '../../lib/theme'
import { centerOf, themeOptions } from '../../lib/themeOptions'

/**
 * Tema de la interfaz: claro, oscuro o como el equipo (DESIGN.md §5.2).
 *
 * - Tres botones con un deslizador que se mueve hasta el elegido; el ícono elegido hace su gesto (el sol gira, la luna
 *   se mece, la pantalla late).
 * - Con `barra` (la topbar), debajo de 40rem queda un solo botón que pasa al tema siguiente.
 */
export function ThemeSwitcher({ barra = false }: { barra?: boolean }) {
  const preference = useThemePreference()
  const index = Math.max(0, themeOptions.findIndex(({ value }) => value === preference))
  const current = themeOptions[index]
  const next = themeOptions[(index + 1) % themeOptions.length]

  const choose = (value: ThemePreference) => (event: MouseEvent<HTMLButtonElement>) => {
    setThemePreference(value, centerOf(event.currentTarget))
  }

  const Current = current.icon
  return (
    <>
      <div role="group" aria-label="Tema de la interfaz" className={barra ? 'theme-switch is-barra' : 'theme-switch'}
        style={{ '--indice': index } as CSSProperties}>
        {themeOptions.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            className="theme-switch-btn"
            data-tema={value}
            aria-pressed={preference === value}
            aria-label={label}
            title={label}
            onClick={choose(value)}
          >
            <Icon aria-hidden="true" size={15} strokeWidth={1.9} />
          </button>
        ))}
      </div>
      {barra && (
        <button type="button" className="theme-ciclo" data-tema={current.value} onClick={choose(next.value)}
          aria-label={`${current.label}. Cambiar a ${next.label.toLowerCase()}`} title={`Cambiar a ${next.label.toLowerCase()}`}>
          <Current key={current.value} aria-hidden="true" size={18} strokeWidth={1.9} />
        </button>
      )}
    </>
  )
}
