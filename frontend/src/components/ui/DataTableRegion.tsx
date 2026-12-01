import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'

const hintStorageKey = 'iusia-pista-columnas'

function hintAlreadySeen() {
  try {
    return window.localStorage.getItem(hintStorageKey) === 'vista'
  } catch {
    return false
  }
}

function rememberHint() {
  try {
    window.localStorage.setItem(hintStorageKey, 'vista')
  } catch {
    // Sin almacenamiento: la pista vuelve a aparecer la próxima vez, sin otro efecto.
  }
}

interface DataTableRegionProps {
  /** Nombre accesible de la región desplazable. */
  label?: string
  labelledBy?: string
  /** Ancho mínimo de la tabla con todas sus columnas (por ejemplo '48rem'). */
  minWidth?: string
  children: ReactNode
}

/**
 * Contenedor desplazable de una tabla densa (DESIGN.md §8.1 y §8.4): marca los
 * bordes con más columnas, muestra una pista la primera vez en pantallas
 * angostas y conserva la región accesible con foco de teclado.
 */
export function DataTableRegion({ label, labelledBy, minWidth, children }: DataTableRegionProps) {
  const scroller = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: false, end: false })
  const [hintSeen, setHintSeen] = useState(hintAlreadySeen)

  const measure = useCallback(() => {
    const element = scroller.current
    if (!element) return
    const start = element.scrollLeft > 1
    const end = element.scrollLeft + element.clientWidth < element.scrollWidth - 1
    setEdges((current) => (current.start === start && current.end === end ? current : { start, end }))
  }, [])

  useEffect(() => {
    measure()
    const element = scroller.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    if (element.firstElementChild) observer.observe(element.firstElementChild)
    return () => observer.disconnect()
  }, [measure])

  const onScroll = () => {
    measure()
    if (!hintSeen && (scroller.current?.scrollLeft ?? 0) > 8) {
      setHintSeen(true)
      rememberHint()
    }
  }

  return (
    <div
      className="table-region"
      data-overflow-start={edges.start || undefined}
      data-overflow-end={edges.end || undefined}
      data-min={minWidth ? '' : undefined}
      style={minWidth ? ({ '--table-min': minWidth } as CSSProperties) : undefined}
    >
      <div
        ref={scroller}
        role="region"
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy}
        tabIndex={0}
        className="data-table-wrap print-scroll"
        onScroll={onScroll}
      >
        {children}
      </div>
      {edges.end && !edges.start && !hintSeen && (
        <p aria-hidden="true" className="table-scroll-hint no-print">
          Deslizá para ver más columnas
          <ArrowRight size={13} strokeWidth={1.9} />
        </p>
      )}
    </div>
  )
}
