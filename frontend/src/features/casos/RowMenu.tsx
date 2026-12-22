import { MoreHorizontal } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Un menú de fila: las acciones menos frecuentes (archivar) no compiten con el nombre del caso. */
export function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    root.current?.querySelector<HTMLButtonElement>('.fila-menu-opcion')?.focus()
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', close)
    document.addEventListener('pointerdown', close)
    return () => {
      document.removeEventListener('keydown', close)
      document.removeEventListener('pointerdown', close)
    }
  }, [open])
  return (
    <span ref={root} className="fila-menu">
      <button type="button" className="casos-accion is-icono" aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        <MoreHorizontal aria-hidden="true" size={16} />
      </button>
      {open && <span role="group" aria-label={label} className="fila-menu-lista" onClick={() => setOpen(false)}>{children}</span>}
    </span>
  )
}
