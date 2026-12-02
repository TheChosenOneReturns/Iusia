import { useEffect, useRef, type ReactNode } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { useRestoreFocus } from '../../lib/useRestoreFocus'
import { useDialogExit } from '../../lib/useDialogExit'

export interface RowDetailItem {
  label: string
  value: ReactNode
  /** Valor protagonista de la fila (total, haber). */
  emphasis?: boolean
}

interface RowDetailSheetProps {
  title: ReactNode
  subtitle?: ReactNode
  items: readonly RowDetailItem[]
  footer?: ReactNode
  onClose: () => void
}

/**
 * Detalle completo de una fila en pantallas angostas (DESIGN.md §8.3): hoja
 * inferior en móvil y panel lateral en tablet. Usa <dialog> nativo, así que
 * atrapa el foco y se cierra con Esc; también con un toque fuera de la hoja.
 * Solo muestra valores que vienen de la API.
 */
export function RowDetailSheet({ title, subtitle, items, footer, onClose }: RowDetailSheetProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  useRestoreFocus()
  const { closing, requestClose } = useDialogExit(dialog, onClose)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (typeof element.showModal === 'function') {
      if (!element.open) element.showModal()
    } else {
      element.setAttribute('open', '')
    }
  }, [])

  return (
    <dialog
      ref={dialog}
      className="row-sheet"
      aria-labelledby="row-sheet-title"
      data-closing={closing || undefined}
      onCancel={(event) => {
        event.preventDefault()
        requestClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose()
      }}
    >
      <div className="row-sheet-body">
        <span aria-hidden="true" className="row-sheet-handle" />
        <header className="row-sheet-header">
          <div className="grid gap-0.5">
            <h2 id="row-sheet-title" className="m-0 text-lg font-semibold text-slate-950">{title}</h2>
            {subtitle && <div className="text-sm text-slate-600">{subtitle}</div>}
          </div>
          <button type="button" className="row-sheet-close" onClick={requestClose} aria-label="Cerrar detalle">
            <X aria-hidden="true" size={18} strokeWidth={1.9} />
          </button>
        </header>
        <dl className="row-sheet-list">
          {items.map(({ label, value, emphasis }) => (
            <div key={label} className={emphasis ? 'row-sheet-item is-emphasis' : 'row-sheet-item'}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {footer && <div className="row-sheet-footer">{footer}</div>}
      </div>
    </dialog>
  )
}

/** Celda ancla que abre el detalle de la fila cuando la tabla esconde columnas. */
export function RowDetailTrigger({
  children,
  onOpen,
  label,
}: {
  children: ReactNode
  onOpen: () => void
  label: string
}) {
  return (
    <>
      <span className="row-detail-static">{children}</span>
      <button
        type="button"
        className="row-detail-btn"
        aria-haspopup="dialog"
        aria-label={label}
        onClick={onOpen}
      >
        <span>{children}</span>
        <ChevronRight aria-hidden="true" size={15} strokeWidth={1.9} />
      </button>
    </>
  )
}
