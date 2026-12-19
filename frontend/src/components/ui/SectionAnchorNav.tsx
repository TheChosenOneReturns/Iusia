import { useEffect, useState, type ReactNode } from 'react'

export interface SectionAnchorItem {
  id: string
  label: string
  count?: number
}

function findAnchorElement(id: string) {
  return document.querySelector<HTMLElement>(`[data-anchor="${CSS.escape(id)}"]`) ?? document.getElementById(id)
}

/**
 * Las secciones del informe como pestañas (DESIGN.md §10.1): una fila pegajosa que marca la sección que se está
 * leyendo y, cuando corresponde, despliega el módulo elegido al tocarlo.
 */
export function SectionAnchorNav({
  items,
  onSelect,
  trailing,
}: {
  items: readonly SectionAnchorItem[]
  onSelect?: (id: string) => void
  trailing?: ReactNode
}) {
  const [active, setActive] = useState(items[0]?.id)
  const ids = items.map(({ id }) => id).join('|')

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const entriesMap = items
      .map(({ id }) => ({ id, el: findAnchorElement(id) }))
      .filter((item): item is { id: string; el: HTMLElement } => Boolean(item.el))
    const visible = new Map<HTMLElement, number>()
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) visible.set(entry.target as HTMLElement, entry.isIntersecting ? entry.intersectionRatio : 0)
      const first = entriesMap.find(({ el }) => (visible.get(el) ?? 0) > 0)
      if (first) setActive(first.id)
    }, { rootMargin: '-15% 0px -55% 0px', threshold: [0, 0.01, 0.25] })
    entriesMap.forEach(({ el }) => observer.observe(el))
    return () => observer.disconnect()
  }, [ids, items])

  if (items.length < 2) return null

  return (
    <nav aria-label="Secciones del informe" className="section-anchors no-print">
      <div className="section-anchors-links">
        {items.map(({ id, label, count }) => (
          <a
            key={id}
            href={`#${id}`}
            className="section-anchor-link"
            aria-current={active === id ? 'location' : undefined}
            onClick={(event) => {
              setActive(id)
              if (onSelect) {
                event.preventDefault()
                onSelect(id)
                const target = findAnchorElement(id)
                target?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
              }
            }}
          >
            <span>{label}</span>
            {count !== undefined && <span className="section-anchor-count">{count}</span>}
          </a>
        ))}
      </div>
      {trailing && <div className="section-anchors-trailing">{trailing}</div>}
    </nav>
  )
}
