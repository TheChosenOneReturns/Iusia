import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'

export type ChartTone = 'primary' | 'official' | 'judicial' | 'amber' | 'rose' | 'muted'
export type StrokePattern = 'solid' | 'dashed' | 'dotted' | 'dashdot'

/**
 * Tokens visuales del sistema de diseño Iusia para gráficos SVG.
 * Nota de invariante (DESIGN.md §1.5): este módulo NUNCA realiza cálculos previsionales
 * ni inventa importes o porcentajes. `Number()` se usa únicamente para ubicar puntos
 * devueltos por la API en coordenadas de pantalla.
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

export function buildSegmentsPath(coords: readonly (Point2D | null)[]): string {
  let d = ''
  let drawing = false
  for (const pt of coords) {
    if (!pt) {
      drawing = false
      continue
    }
    const x = pt.x.toFixed(1)
    const y = pt.y.toFixed(1)
    d += drawing ? ` L${x},${y}` : ` M${x},${y}`
    drawing = true
  }
  return d.trim()
}

export function buildAreaPath(coords: readonly (Point2D | null)[], baseY: number): string {
  const base = baseY.toFixed(1)
  let d = ''
  let segment: Point2D[] = []

  const flush = () => {
    if (segment.length < 2) {
      segment = []
      return
    }
    const first = segment[0]
    const last = segment[segment.length - 1]
    d += ` M${first.x.toFixed(1)},${base}`
    for (const pt of segment) d += ` L${pt.x.toFixed(1)},${pt.y.toFixed(1)}`
    d += ` L${last.x.toFixed(1)},${base} Z`
    segment = []
  }

  for (const pt of coords) {
    if (pt) segment.push(pt)
    else flush()
  }
  flush()
  return d.trim()
}

export function buildBandPath(upper: readonly (Point2D | null)[], lower: readonly (Point2D | null)[]): string {
  let d = ''
  let runUpper: Point2D[] = []
  let runLower: Point2D[] = []

  const flush = () => {
    if (runUpper.length < 2) {
      runUpper = []
      runLower = []
      return
    }
    d += ` M${runUpper[0].x.toFixed(1)},${runUpper[0].y.toFixed(1)}`
    for (let i = 1; i < runUpper.length; i += 1) {
      d += ` L${runUpper[i].x.toFixed(1)},${runUpper[i].y.toFixed(1)}`
    }
    for (let i = runLower.length - 1; i >= 0; i -= 1) {
      d += ` L${runLower[i].x.toFixed(1)},${runLower[i].y.toFixed(1)}`
    }
    d += ' Z'
    runUpper = []
    runLower = []
  }

  const len = Math.min(upper.length, lower.length)
  for (let i = 0; i < len; i += 1) {
    const u = upper[i]
    const l = lower[i]
    if (u && l) {
      runUpper.push(u)
      runLower.push(l)
    } else {
      flush()
    }
  }
  flush()
  return d.trim()
}

export function sampleTickIndices(count: number, maxTicks: number): number[] {
  if (count <= 0) return []
  if (count <= maxTicks) return Array.from({ length: count }, (_, i) => i)
  const ticks = new Set<number>([0, count - 1])
  const steps = Math.max(2, maxTicks - 1)
  for (let i = 1; i < steps; i += 1) {
    ticks.add(Math.round((i / steps) * (count - 1)))
  }
  return Array.from(ticks).sort((a, b) => a - b)
}

export function useChartInteraction(count: number, paddingLeft: number, paddingRight: number) {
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
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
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
    return Math.max(0, Math.min(count - 1, Math.round((x / plotWidth) * (count - 1))))
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const next = indexFromClientX(event.clientX)
    if (next !== undefined) setHoverIndex(next)
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const next = indexFromClientX(event.clientX)
    if (next !== undefined) setHoverIndex(next)
  }

  const onPointerLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') setHoverIndex(undefined)
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (count <= 0) return
    const moves: Record<string, (index: number) => number> = {
      ArrowRight: (index) => Math.min(count - 1, index + 1),
      ArrowLeft: (index) => Math.max(0, index - 1),
      Home: () => 0,
      End: () => count - 1,
    }
    if (event.key === 'Escape') {
      setHoverIndex(undefined)
      return
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    setHoverIndex((current) => move(current ?? count - 1))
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
      onPointerLeave,
      onKeyDown,
      onBlur,
    },
  }
}
