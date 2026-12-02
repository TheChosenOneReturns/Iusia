import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { CornerDownLeft, Monitor, Moon, Printer, Search, Sun, type LucideIcon } from 'lucide-react'
import { setThemePreference } from '../../lib/theme'
import { navigateWithTransition } from '../../lib/viewTransition'
import { allNavItems } from './navigation'
import { useRestoreFocus } from '../../lib/useRestoreFocus'
import { useDialogExit } from '../../lib/useDialogExit'

interface Command {
  id: string
  label: string
  group: string
  icon: LucideIcon
  keywords?: string
  run: () => void
}

const normalize = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * Paleta de comandos (Ctrl+K / ⌘K, DESIGN.md §7.2): salta a pantallas y
 * ejecuta acciones. Combobox con lista, navegable con flechas y Enter.
 */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  useRestoreFocus()
  const { closing, requestClose } = useDialogExit(dialog, onClose)

  const commands = useMemo<Command[]>(() => [
    ...allNavItems.map((item) => ({
      id: item.to,
      label: item.label,
      group: 'Ir a',
      icon: item.icon,
      keywords: `${item.group} ${item.pageTitle}`,
      run: () => navigateWithTransition(navigate, pathname, item.to),
    })),
    { id: 'tema-claro', label: 'Usar tema claro', group: 'Acciones', icon: Sun, keywords: 'apariencia dia', run: () => setThemePreference('light') },
    { id: 'tema-oscuro', label: 'Usar tema oscuro', group: 'Acciones', icon: Moon, keywords: 'apariencia noche', run: () => setThemePreference('dark') },
    { id: 'tema-sistema', label: 'Usar el tema del sistema', group: 'Acciones', icon: Monitor, keywords: 'apariencia automatico', run: () => setThemePreference('system') },
    { id: 'imprimir', label: 'Imprimir o guardar en PDF', group: 'Acciones', icon: Printer, keywords: 'a4 exportar', run: () => window.print() },
  ], [navigate, pathname])

  const results = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean)
    if (words.length === 0) return commands
    return commands.filter((command) => {
      const haystack = normalize(`${command.label} ${command.keywords ?? ''}`)
      return words.every((word) => haystack.includes(word))
    })
  }, [commands, query])

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (typeof element.showModal === 'function') {
      if (!element.open) element.showModal()
    } else {
      element.setAttribute('open', '')
    }
  }, [])

  const run = (command: Command | undefined) => {
    if (!command) return
    onClose()
    // Después de cerrar, para que la acción no compita con el diálogo.
    window.setTimeout(command.run, 0)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => (results.length ? (index + 1) % results.length : 0))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => (results.length ? (index - 1 + results.length) % results.length : 0))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      run(results[activeIndex])
    }
  }

  const activeId = results[activeIndex] ? `comando-${results[activeIndex].id}` : undefined
  let lastGroup = ''

  return (
    <dialog
      ref={dialog}
      className="command-palette"
      aria-label="Buscar pantallas y acciones"
      data-closing={closing || undefined}
      onCancel={(event) => {
        event.preventDefault()
        requestClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose()
      }}
    >
      <div className="command-palette-body">
        <div className="command-palette-search">
          <Search aria-hidden="true" size={18} strokeWidth={1.9} />
          <input
            autoFocus
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="comandos"
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            aria-label="Buscar"
            placeholder="Buscar pantallas y acciones"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={onKeyDown}
          />
          <kbd className="app-search-kbd">Esc</kbd>
        </div>
        <ul id="comandos" role="listbox" aria-label="Resultados" className="command-palette-list">
          {results.length === 0 && (
            <li className="command-palette-empty" role="presentation">Nada coincide con «{query}».</li>
          )}
          {results.map((command, index) => {
            const showGroup = command.group !== lastGroup
            lastGroup = command.group
            const Icon = command.icon
            return (
              <li key={command.id} role="presentation">
                {showGroup && <p className="command-palette-group" aria-hidden="true">{command.group}</p>}
                <div
                  id={`comando-${command.id}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  className="command-palette-option"
                  onPointerMove={() => setActiveIndex(index)}
                  onClick={() => run(command)}
                >
                  <Icon aria-hidden="true" size={17} strokeWidth={1.75} />
                  <span>{command.label}</span>
                  {index === activeIndex && <CornerDownLeft aria-hidden="true" size={14} className="ms-auto" />}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </dialog>
  )
}
