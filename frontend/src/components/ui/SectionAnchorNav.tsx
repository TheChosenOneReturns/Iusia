export interface SectionAnchorItem {
  id: string
  label: string
  count?: number
}

export function SectionAnchorNav({ items }: { items: readonly SectionAnchorItem[] }) {
  if (items.length < 2) return null

  return (
    <nav aria-label="Secciones del informe" className="section-anchors no-print">
      {items.map(({ id, label, count }) => (
        <a key={id} href={`#${id}`} className="section-anchor-link">
          <span>{label}</span>
          {count !== undefined && <span className="section-anchor-count">{count}</span>}
        </a>
      ))}
    </nav>
  )
}
