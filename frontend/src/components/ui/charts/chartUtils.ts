import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { flushSync } from 'react-dom'

export type ChartTone = 'primary' | 'official' | 'judicial' | 'amber' | 'rose' | 'muted'
export type StrokePattern = 'solid' | 'dashed' | 'dotted' | 'dashdot'

/**
 * Tokens visuales del sistema de diseño Iusia para gráficos SVG.
 * Nota de invariante (DESIGN.md §1.5): este módulo NUNCA realiza cálculos previsionales
 * ni inventa importes o porcentajes. `Number()` se usa únicamente para ubicar puntos
 * devueltos por la API en coordenadas de pantalla y las marcas redondas de la escala.
 */
export const TONE_COLORS: Record<ChartTone, string> = {
  primary: 'var(--tone-accent-accent)',
  official: 'var(--chart-legal)',
  judicial: 'var(--chart-judicial)',
  amber: 'var(--tone-warning-accent)',
  rose: 'var(--tone-danger-accent)',
  muted: 'var(--color-slate-400)',
}

export const STROKE_DASH: Record<StrokePattern, string | undefined> = {
  solid: undefined,
  dashed: '7 5',
  dotted: '2.5 4',
  dashdot: '10 4 2 4',
}

export interface Point2D {
  x: number
  y: number
}

export function parsePlotNumber(value: string | undefined): number | null {
  if (value === undefined) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  const num = Number(trimmed)
  return Number.isFinite(num) ? num : null
}

export interface MinMaxSample {
  minAmount: string
  minPos: number
  maxAmount: string
  maxPos: number
}

export function dataMinMax(values: readonly (string | undefined)[]): MinMaxSample | null {
  let result: MinMaxSample | null = null
  for (const raw of values) {
    const pos = parsePlotNumber(raw)
    if (pos === null || raw === undefined) continue
    if (!result) {
      result = { minAmount: raw, minPos: pos, maxAmount: raw, maxPos: pos }
      continue
    }
    if (pos < result.minPos) {
      result.minPos = pos
      result.minAmount = raw
    }
    if (pos > result.maxPos) {
      result.maxPos = pos
      result.maxAmount = raw
    }
  }
  return result
}

export function useChartInteraction(
  count: number,
  paddingLeft: number,
  paddingRight: number,
  /** Qué parte de la serie se ve y si cada mes ocupa una columna (barras) o un punto (líneas). */
  { a = 0, b = count - 1, columnas = false, onElegir }: { a?: number; b?: number; columnas?: boolean; onElegir?: (index: number) => void } = {},
) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [hoverIndex, setHoverIndex] = useState<number | undefined>()

  useEffect(() => {
    const element = containerRef.current
    if (!element || typeof ResizeObserver === 'undefined') return
    let raf = 0
    const observer = new ResizeObserver(([entry]) => {
      const nextW = Math.round(entry.contentRect.width)
      const nextH = Math.round(entry.contentRect.height)
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        setSize((prev) => (prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }))
      })
    })
    observer.observe(element)
    // En papel, el dibujo toma el ancho de la hoja: el de la pantalla puede ser una columna angosta al lado de la planilla.
    const enPapel = () => {
      cancelAnimationFrame(raf)
      flushSync(() => setSize({ width: 700, height: 300 }))
    }
    const enPantalla = () => setSize({ width: Math.round(element.clientWidth), height: Math.round(element.clientHeight) })
    window.addEventListener('beforeprint', enPapel)
    window.addEventListener('afterprint', enPantalla)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      window.removeEventListener('beforeprint', enPapel)
      window.removeEventListener('afterprint', enPantalla)
    }
  }, [])

  const viewWidth = size.width > 40 ? size.width : 720
  const viewHeight = size.height > 40 ? size.height : 200
  const plotWidth = Math.max(1, viewWidth - paddingLeft - paddingRight)

  const indexFromClientX = (clientX: number) => {
    const element = containerRef.current
    if (!element || count <= 0) return undefined
    const box = element.getBoundingClientRect()
    const scale = viewWidth / Math.max(1, box.width)
    const x = (clientX - box.left) * scale - paddingLeft
    if (count === 1) return 0
    const lugar = columnas ? a - 0.5 + (x / plotWidth) * (b - a + 1) : a + (x / plotWidth) * (b - a)
    return Math.max(Math.ceil(a), Math.min(Math.floor(b), Math.round(lugar)))
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const next = indexFromClientX(event.clientX)
    if (next !== undefined) setHoverIndex(next)
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const next = indexFromClientX(event.clientX)
    if (next !== undefined) setHoverIndex(next)
  }

  const onClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const next = hoverIndex ?? indexFromClientX(event.clientX)
    if (next !== undefined) onElegir?.(next)
  }

  const onPointerLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') setHoverIndex(undefined)
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (count <= 0) return
    const moves: Record<string, (index: number) => number> = {
      ArrowRight: (index) => Math.min(Math.floor(b), index + 1),
      ArrowLeft: (index) => Math.max(Math.ceil(a), index - 1),
      Home: () => Math.ceil(a),
      End: () => Math.floor(b),
    }
    if (event.key === 'Escape') {
      setHoverIndex(undefined)
      return
    }
    if (event.key === 'Enter' && onElegir && hoverIndex !== undefined) {
      event.preventDefault()
      onElegir(hoverIndex)
      return
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    setHoverIndex((current) => move(current ?? Math.floor(b)))
  }

  const onBlur = () => setHoverIndex(undefined)

  return {
    containerRef,
    size,
    viewWidth,
    viewHeight,
    hoverIndex,
    setHoverIndex,
    handlers: {
      onPointerMove,
      onPointerDown,
      onClick,
      onPointerLeave,
      onKeyDown,
      onBlur,
    },
  }
}
