import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { useResolvedTheme } from '../../lib/theme'
import { nombresDeEscenarios, type MovementResult } from './movementDraft'

const padding = { top: 14, right: 12, bottom: 10, left: 12 }
const drawMs = 900

/** Resuelve un token de color del tema (light-dark) al valor que pinta el canvas. */
function resolveColor(element: HTMLElement, token: string) {
  const previous = element.style.color
  element.style.color = `var(${token})`
  const color = getComputedStyle(element).color
  element.style.color = previous
  return color
}

function withAlpha(rgb: string, alpha: number) {
  const parts = rgb.match(/[\d.]+/g)
  return parts ? `rgb(${parts[0]} ${parts[1]} ${parts[2]} / ${alpha})` : rgb
}

/**
 * Los importes de la API se ubican en coordenadas visuales: Number() solo
 * decide dónde se dibuja cada punto. Las cifras que se leen salen del texto
 * original de la respuesta.
 */
function plotSeries(result: MovementResult) {
  return [result.haber_base, ...result.meses.map(({ haber }) => haber)]
    .map((amount) => ({ amount, position: Number(amount) }))
}

const easeOut = (t: number) => 1 - (1 - t) ** 3

export function MobilityChart({ legal, judicial }: { legal: MovementResult; judicial?: MovementResult }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const theme = useResolvedTheme()
  const names = nombresDeEscenarios(judicial)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [progress, setProgress] = useState(1)
  const [hover, setHover] = useState<number>()

  const periods = useMemo(() => [legal.periodo_base, ...legal.meses.map(({ periodo }) => periodo)], [legal])
  const plot = useMemo(() => {
    const legalPoints = plotSeries(legal)
    const courtPoints = judicial ? plotSeries(judicial) : []
    const points = [...legalPoints, ...courtPoints]
    if (!points.every(({ position }) => Number.isFinite(position))) return
    const min = points.reduce((a, b) => a.position <= b.position ? a : b)
    const max = points.reduce((a, b) => a.position >= b.position ? a : b)
    return { legalPoints, courtPoints, min, max }
  }, [legal, judicial])

  // El canvas toma el tamaño que ocupa en pantalla, por la densidad de píxeles.
  useEffect(() => {
    const element = canvas.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ width: Math.round(width), height: Math.round(height) })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // Dibujo de la línea con cada resultado nuevo (DESIGN.md §9.3).
  useEffect(() => {
    if (!plot) return
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced || typeof requestAnimationFrame !== 'function') {
      setProgress(1)
      return
    }
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / drawMs)
      setProgress(t)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    setProgress(0)
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [plot])

  const geometry = useMemo(() => {
    if (!plot || size.width === 0) return
    const width = size.width - padding.left - padding.right
    const height = size.height - padding.top - padding.bottom
    const range = plot.max.position - plot.min.position
    const toPoints = (points: ReturnType<typeof plotSeries>) => points.map(({ position }, index) => ({
      x: padding.left + (points.length === 1 ? width / 2 : index * width / (points.length - 1)),
      y: padding.top + (range === 0 ? height / 2 : (plot.max.position - position) / range * height),
    }))
    return { width, height, legal: toPoints(plot.legalPoints), court: toPoints(plot.courtPoints) }
  }, [plot, size])

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context || !geometry) return
    const ratio = window.devicePixelRatio || 1
    element.width = size.width * ratio
    element.height = size.height * ratio
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.clearRect(0, 0, size.width, size.height)

    const legalColor = resolveColor(element, '--chart-legal')
    const judicialColor = resolveColor(element, '--chart-judicial')
    const gridColor = resolveColor(element, '--chart-grid')
    const paper = resolveColor(element, '--surface-paper')

    context.strokeStyle = gridColor
    context.lineWidth = 1
    context.beginPath()
    for (const fraction of [0, 0.5, 1]) {
      const y = Math.round(padding.top + geometry.height * fraction) + 0.5
      context.moveTo(padding.left, y)
      context.lineTo(size.width - padding.right, y)
    }
    context.stroke()

    // Hasta dónde se dibujó cada serie (índice fraccional).
    const partial = (points: { x: number; y: number }[], t: number) => {
      if (points.length < 2) return points
      const reach = easeOut(Math.max(0, Math.min(1, t))) * (points.length - 1)
      const whole = Math.floor(reach)
      const shown = points.slice(0, whole + 1)
      const next = points[whole + 1]
      if (next && reach > whole) {
        const last = points[whole]
        const f = reach - whole
        shown.push({ x: last.x + (next.x - last.x) * f, y: last.y + (next.y - last.y) * f })
      }
      return shown
    }

    const legalShown = partial(geometry.legal, progress)
    if (legalShown.length > 1) {
      const gradient = context.createLinearGradient(0, padding.top, 0, padding.top + geometry.height)
      gradient.addColorStop(0, withAlpha(legalColor, 0.18))
      gradient.addColorStop(1, withAlpha(legalColor, 0))
      context.fillStyle = gradient
      context.beginPath()
      context.moveTo(legalShown[0].x, padding.top + geometry.height)
      legalShown.forEach(({ x, y }) => context.lineTo(x, y))
      context.lineTo(legalShown[legalShown.length - 1].x, padding.top + geometry.height)
      context.closePath()
      context.fill()
    }

    const stroke = (points: { x: number; y: number }[], color: string, dashed: boolean) => {
      if (points.length < 2) return
      context.strokeStyle = color
      context.lineWidth = 2.5
      context.lineJoin = 'round'
      context.lineCap = 'round'
      context.setLineDash(dashed ? [7, 5] : [])
      context.beginPath()
      points.forEach(({ x, y }, index) => index ? context.lineTo(x, y) : context.moveTo(x, y))
      context.stroke()
      context.setLineDash([])
    }
    stroke(legalShown, legalColor, false)
    stroke(partial(geometry.court, (progress - 0.12) / 0.88), judicialColor, true)

    const dot = (point: { x: number; y: number } | undefined, color: string, square: boolean, radius = 4.5) => {
      if (!point) return
      context.fillStyle = paper
      context.strokeStyle = color
      context.lineWidth = 2.5
      context.beginPath()
      if (square) context.rect(point.x - radius, point.y - radius, radius * 2, radius * 2)
      else context.arc(point.x, point.y, radius, 0, Math.PI * 2)
      context.fill()
      context.stroke()
    }

    if (hover !== undefined) {
      const x = geometry.legal[hover]?.x
      if (x !== undefined) {
        context.strokeStyle = withAlpha(legalColor, 0.45)
        context.lineWidth = 1
        context.setLineDash([3, 3])
        context.beginPath()
        context.moveTo(Math.round(x) + 0.5, padding.top - 6)
        context.lineTo(Math.round(x) + 0.5, padding.top + geometry.height)
        context.stroke()
        context.setLineDash([])
      }
      dot(geometry.legal[hover], legalColor, false, 5.5)
      dot(geometry.court[hover], judicialColor, true, 5)
    } else if (progress >= 1) {
      dot(geometry.legal[geometry.legal.length - 1], legalColor, false)
      dot(geometry.court[geometry.court.length - 1], judicialColor, true)
    }
  }, [geometry, size, progress, hover, theme])

  if (!plot) return null

  const count = periods.length
  const indexAt = (clientX: number) => {
    const element = canvas.current
    if (!element || !geometry) return undefined
    const box = element.getBoundingClientRect()
    const x = clientX - box.left - padding.left
    return Math.max(0, Math.min(count - 1, Math.round((x / geometry.width) * (count - 1))))
  }

  const onPointer = (event: PointerEvent<HTMLDivElement>) => setHover(indexAt(event.clientX))
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, (index: number) => number> = {
      ArrowRight: (index) => Math.min(count - 1, index + 1),
      ArrowLeft: (index) => Math.max(0, index - 1),
      Home: () => 0,
      End: () => count - 1,
    }
    if (event.key === 'Escape') {
      setHover(undefined)
      return
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    setHover((index) => move(index ?? count - 1))
  }

  const point = hover !== undefined ? geometry?.legal[hover] : undefined
  const legalAmount = hover !== undefined ? plot.legalPoints[hover]?.amount : undefined
  const courtAmount = hover !== undefined ? plot.courtPoints[hover]?.amount : undefined
  const movement = hover !== undefined && hover > 0 ? legal.meses[hover - 1]?.movilidad : undefined
  const readout = hover !== undefined
    ? `${formatPeriodo(periods[hover])}: ${names.legal.toLowerCase()} ${legalAmount ? formatPesos(legalAmount) : ''}${courtAmount ? `, ${names.judicial.toLowerCase()} ${formatPesos(courtAmount)}` : ''}`
    : ''

  return (
    <figure id="movilidad-grafico" className="surface m-0 grid min-w-0 gap-4 p-4 sm:p-6 scroll-mt-16">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <figcaption className="surface-heading">Evolución mensual del haber</figcaption>
        <a href="#movilidad-detalle" className="text-xs font-semibold text-link underline">
          Ver importes y fuentes por mes
        </a>
      </div>

      <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
        <div aria-hidden="true" className="flex h-32 flex-col justify-between self-start py-1 text-xs sm:h-44 sm:text-sm lg:h-52">
          <MoneyDisplay amount={plot.max.amount} weight="medium" />
          {plot.max !== plot.min && <MoneyDisplay amount={plot.min.amount} weight="normal" />}
        </div>
        <div
          className="mobility-chart"
          role="group"
          tabIndex={0}
          aria-label="Gráfico de la evolución mensual. Usá las flechas para recorrer los meses."
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={(event) => { if (event.pointerType === 'mouse') setHover(undefined) }}
          onKeyDown={onKey}
          onBlur={() => setHover(undefined)}
        >
          <canvas ref={canvas} aria-hidden="true" className="h-32 w-full min-w-0 sm:h-44 lg:h-52" />
          {point && hover !== undefined && (
            <div
              aria-hidden="true"
              className="mobility-tooltip"
              data-side={point.x > size.width / 2 ? 'left' : 'right'}
              data-mode={size.width < 520 ? 'bar' : 'float'}
              style={size.width < 520 ? undefined : { left: point.x, top: Math.max(0, point.y) }}
            >
              <time dateTime={periods[hover]} className="font-semibold text-slate-950">{formatPeriodo(periods[hover])}</time>
              <span className="mobility-tooltip-row">
                <span className="mobility-swatch is-legal" /> {names.legalCorto}
                <MoneyDisplay amount={legalAmount ?? ''} weight="semibold" />
              </span>
              {courtAmount && (
                <span className="mobility-tooltip-row">
                  <span className="mobility-swatch is-judicial" /> {names.judicialCorto}
                  <MoneyDisplay amount={courtAmount} weight="semibold" />
                </span>
              )}
              {movement && <span className="text-slate-600">Movilidad del mes {movement.replace('.', ',')} %</span>}
            </div>
          )}
          <p className="visually-hidden" aria-live="polite">{readout}</p>
        </div>
        <div aria-hidden="true" className="col-start-2 flex justify-between px-1 text-xs font-mono tabular-amount text-slate-600">
          <time dateTime={legal.periodo_base}>{formatPeriodo(legal.periodo_base)}</time>
          {legal.periodo_final !== legal.periodo_base && (
            <time dateTime={legal.periodo_final}>{formatPeriodo(legal.periodo_final)}</time>
          )}
        </div>
      </div>

      <ul role="list" className="m-0 flex flex-wrap gap-x-6 gap-y-2 p-0 text-sm font-medium text-slate-800">
        <li className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="w-5 border-t-[3px] border-official-line" />
          <span>{names.legal}</span>
        </li>
        {judicial && (
          <li className="inline-flex items-center gap-2 text-judicial">
            <span aria-hidden="true" className="w-5 border-t-[3px] border-dashed border-judicial-line" />
            <span>{names.judicial}</span>
          </li>
        )}
      </ul>
    </figure>
  )
}
