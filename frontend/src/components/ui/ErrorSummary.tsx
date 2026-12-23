import '../../styles/formularios.css'
import { useId, useLayoutEffect, useRef, useState, type MouseEvent, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, ChevronRight, X } from 'lucide-react'

interface Item {
  id: string
  label: string
}

/** Lee del formulario los campos marcados como inválidos, con su etiqueta. El mensaje queda junto a cada campo. */
function collect(form: HTMLElement): Item[] {
  return [...form.querySelectorAll<HTMLElement>('[aria-invalid="true"][id]')].map((field) => {
    const label = (field as HTMLInputElement).labels?.[0]?.textContent ?? field.getAttribute('aria-label') ?? field.id
    return { id: field.id, label: label.replace(/\s*\*\s*$/, '').trim() }
  })
}

/**
 * Resumen flotante de errores de un formulario (DESIGN.md §7.2): aparece abajo a la derecha sin empujar el
 * formulario, nombra cada campo con problema y lleva a él. Recibe el foco al validar para lectores de pantalla.
 */
export function ErrorSummary({
  ref,
  title,
  errors,
}: {
  ref?: Ref<HTMLDivElement>
  title: string
  errors: Record<string, string>
}) {
  const anchorRef = useRef<HTMLSpanElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const [items, setItems] = useState<Item[]>([])
  const [dismissed, setDismissed] = useState(false)
  const [prevErrors, setPrevErrors] = useState(errors)

  if (prevErrors !== errors) {
    setPrevErrors(errors)
    setDismissed(false)
  }

  useLayoutEffect(() => {
    const form = anchorRef.current?.closest('form')
    setItems(form ? collect(form) : [])
  }, [errors])

  const go = (id: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    const field = document.getElementById(id)
    if (!field) return
    field.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
    field.focus({ preventScroll: true })
    field.setAttribute('data-error-pulse', 'true')
    window.setTimeout(() => field.removeAttribute('data-error-pulse'), 750)
  }

  const panel = dismissed ? null : (
    <div
      ref={(node) => {
        panelRef.current = node
        if (typeof ref === 'function') ref(node)
        else if (ref) ref.current = node
      }}
      tabIndex={-1}
      role="group"
      aria-labelledby={titleId}
      className="error-summary error-summary-floating no-print"
    >
      <div className="error-summary-head">
        <p id={titleId} className="m-0 flex min-w-0 items-center gap-2 font-semibold">
          <span className="error-summary-badge" aria-hidden="true">
            <AlertCircle size={15} strokeWidth={2.1} />
          </span>
          <span className="truncate">{items.length > 1 ? `${title} (${items.length})` : title}</span>
        </p>
        <button
          type="button"
          className="error-summary-close"
          onClick={() => setDismissed(true)}
          aria-label="Cerrar aviso de errores"
        >
          <X aria-hidden="true" size={15} strokeWidth={2} />
        </button>
      </div>
      {items.length > 0 && (
        <ul className="error-summary-list m-0 p-0">
          {items.map(({ id, label }) => (
            <li key={id}>
              <a href={`#${id}`} onClick={go(id)} className="error-summary-link">
                <span>{label}</span>
                <ChevronRight aria-hidden="true" size={14} strokeWidth={2} />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )

  return (
    <>
      <span ref={anchorRef} hidden aria-hidden="true" />
      {typeof document !== 'undefined' ? createPortal(panel, document.body) : panel}
    </>
  )
}
