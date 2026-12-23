import '../../styles/haber.css'
import { ChevronDown, type LucideIcon } from 'lucide-react'
import { useId, type ReactNode } from 'react'

/**
 * Módulo desplegable de resultados en `/haber-inicial`: resume en una línea qué contiene la sección
 * y permite abrirla o plegarla con transición fluida para evitar saturar la pantalla de una sola vez.
 */
export function HaberModulo({
  id,
  anchorTarget,
  title,
  summary,
  icon: Icon,
  badge,
  tone = 'default',
  open,
  onToggle,
  embedded = false,
  children,
}: {
  id?: string
  anchorTarget: string
  title: string
  summary: ReactNode
  icon: LucideIcon
  badge?: ReactNode
  tone?: 'default' | 'judicial' | 'warning' | 'positive'
  open: boolean
  onToggle: () => void
  embedded?: boolean
  children: ReactNode
}) {
  const bodyId = useId()
  const expanded = embedded || open

  return (
    <div
      id={id}
      data-anchor={anchorTarget}
      data-open={expanded || undefined}
      data-tone={tone}
      className="surface haber-modulo scroll-mt-20"
    >
      {!embedded && (
        <button
          type="button"
          className="haber-modulo-cabeza"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={onToggle}
        >
          <span className="surface-icon" aria-hidden="true">
            <Icon size={18} strokeWidth={1.75} />
          </span>
          <span className="haber-modulo-titulos">
            <span className="haber-modulo-titulo">{title}</span>
            <span className="haber-modulo-resumen">{summary}</span>
          </span>
          {badge && <span className="haber-modulo-badge">{badge}</span>}
          <ChevronDown aria-hidden="true" size={18} className="haber-modulo-chevron" />
        </button>
      )}
      <div id={bodyId} inert={!expanded} className="haber-modulo-cuerpo">
        <div className="haber-modulo-inner">{children}</div>
      </div>
    </div>
  )
}
