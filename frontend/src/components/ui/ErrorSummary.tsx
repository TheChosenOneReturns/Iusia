import { useId, useLayoutEffect, useRef, useState, type MouseEvent, type Ref } from 'react'
import { AlertCircle } from 'lucide-react'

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
 * Resumen de errores de un formulario (DESIGN.md §7.2): nombra cada campo con
 * problema y lleva a él; el mensaje queda junto al campo, sin repetirse. Recibe el foco al validar, como hacía el aviso
 * anterior, así el lector de pantalla lo anuncia.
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
  const own = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const [items, setItems] = useState<Item[]>([])

  useLayoutEffect(() => {
    const form = own.current?.closest('form')
    setItems(form ? collect(form) : [])
  }, [errors])

  const go = (id: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    const field = document.getElementById(id)
    field?.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
    field?.focus({ preventScroll: true })
  }

  return (
    <div
      ref={(node) => {
        own.current = node
        if (typeof ref === 'function') ref(node)
        else if (ref) ref.current = node
      }}
      tabIndex={-1}
      role="group"
      aria-labelledby={titleId}
      className="callout-banner is-danger error-summary m-0 scroll-mt-20"
    >
      <p id={titleId} className="m-0 flex items-center gap-2 font-semibold">
        <AlertCircle aria-hidden="true" size={16} className="shrink-0" />
        {items.length > 1 ? `${title} (${items.length})` : title}
      </p>
      {items.length > 0 && (
        <ul className="m-0 grid gap-1 ps-6">
          {items.map(({ id, label }) => (
            <li key={id}>
              <a href={`#${id}`} onClick={go(id)} className="font-semibold">{label}</a>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
