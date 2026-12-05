import { useEffect, useState } from 'react'

export interface SectionAnchorItem {
  id: string
  label: string
  count?: number
}

/**
 * Las secciones del informe como pestañas (DESIGN.md §10.1): una fila pegajosa que marca la sección que se está
 * leyendo. No esconde nada: cada pestaña lleva a su sección, todas siguen en la página y en la impresión.
 */
export function SectionAnchorNav({ items }: { items: readonly SectionAnchorItem[] }) {
  const [active, setActive] = useState(items[0]?.id)
  const ids = items.map(({ id }) => id).join('|')

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const sections = ids.split('|').map((id) => document.getElementById(id)).filter((node): node is HTMLElement => Boolean(node))
    const visible = new Map<string, number>()
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) visible.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0)
      // La sección activa es la primera, en el orden de la página, que se ve en la franja superior.
      const first = sections.find((section) => (visible.get(section.id) ?? 0) > 0)
      if (first) setActive(first.id)
    }, { rootMargin: '-15% 0px -55% 0px', threshold: [0, 0.01, 0.25] })
    sections.forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [ids])

  if (items.length < 2) return null

  return (
    <nav aria-label="Secciones del informe" className="section-anchors no-print">
      {items.map(({ id, label, count }) => (
        <a key={id} href={`#${id}`} className="section-anchor-link" aria-current={active === id ? 'location' : undefined}
          onClick={() => setActive(id)}>
          <span>{label}</span>
          {count !== undefined && <span className="section-anchor-count">{count}</span>}
        </a>
      ))}
    </nav>
  )
}
