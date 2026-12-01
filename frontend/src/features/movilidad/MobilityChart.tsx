import { useEffect, useMemo, useRef } from 'react'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'
import { useResolvedTheme } from '../../lib/theme'
import type { MovementResult } from './movementDraft'

const chartWidth = 960
const chartHeight = 208
const padding = 10

/** Resuelve un token de color del tema (light-dark) al valor que pinta el canvas. */
function resolveColor(element: HTMLElement, token: string) {
  const previous = element.style.color
  element.style.color = `var(${token})`
  const color = getComputedStyle(element).color
  element.style.color = previous
  return color
}

function plotSeries(result: MovementResult) {
  return [result.haber_base, ...result.meses.map(({ haber }) => haber)]
    .map((amount) => ({ amount, position: Number(amount) }))
}

export function MobilityChart({ legal, judicial }: { legal: MovementResult; judicial?: MovementResult }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const theme = useResolvedTheme()
  const plot = useMemo(() => {
    const legalPoints = plotSeries(legal)
    const courtPoints = judicial ? plotSeries(judicial) : []
    const points = [...legalPoints, ...courtPoints]
    if (!points.every(({ position }) => Number.isFinite(position))) return
    const min = points.reduce((a, b) => a.position <= b.position ? a : b)
    const max = points.reduce((a, b) => a.position >= b.position ? a : b)
    return { legalPoints, courtPoints, min, max }
  }, [legal, judicial])

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context || !plot) return
    const legalColor = resolveColor(element, '--chart-legal')
    const judicialColor = resolveColor(element, '--chart-judicial')
    const height = chartHeight - padding * 2
    const width = chartWidth - padding * 2
    const range = plot.max.position - plot.min.position
    context.clearRect(0, 0, chartWidth, chartHeight)
    context.strokeStyle = resolveColor(element, '--chart-grid')
    context.lineWidth = 1
    context.beginPath()
    for (const offset of [0, height / 2, height]) {
      context.moveTo(padding, padding + offset)
      context.lineTo(chartWidth - padding, padding + offset)
    }
    context.stroke()

    const draw = (points: ReturnType<typeof plotSeries>, color: string, dashed: boolean) => {
      if (points.length === 0) return
      const coordinates = points.map(({ position }, index) => ({
        x: padding + (points.length === 1 ? width / 2 : index * width / (points.length - 1)),
        y: padding + (range === 0 ? height / 2 : (plot.max.position - position) / range * height),
      }))
      context.strokeStyle = color
      context.fillStyle = color
      context.lineWidth = 3
      context.lineJoin = 'round'
      context.setLineDash(dashed ? [8, 5] : [])
      context.beginPath()
      coordinates.forEach(({ x, y }, index) => index ? context.lineTo(x, y) : context.moveTo(x, y))
      context.stroke()
      context.setLineDash([])
      const last = coordinates[coordinates.length - 1]
      context.beginPath()
      if (dashed) {
        context.rect(last.x - 4, last.y - 4, 8, 8)
      } else {
        context.arc(last.x, last.y, 4.5, 0, 2 * Math.PI)
      }
      context.fill()
    }

    draw(plot.legalPoints, legalColor, false)
    draw(plot.courtPoints, judicialColor, true)
  }, [plot, theme])

  if (!plot) return null

  return (
    <figure id="movilidad-grafico" className="surface m-0 grid min-w-0 gap-4 p-4 sm:p-6 scroll-mt-16">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <figcaption className="surface-heading">Evolución mensual del haber</figcaption>
        <a href="#movilidad-detalle" className="text-xs font-semibold text-teal-900 underline">
          Ver importes y fuentes por mes
        </a>
      </div>

      <div aria-hidden="true" className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 gap-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
        <div className="flex flex-col justify-between py-1 text-xs sm:text-sm">
          <MoneyDisplay amount={plot.max.amount} weight="medium" />
          {plot.max !== plot.min && <MoneyDisplay amount={plot.min.amount} weight="normal" />}
        </div>
        <canvas
          ref={canvas}
          width={chartWidth}
          height={chartHeight}
          className="h-32 w-full min-w-0 sm:h-44 lg:h-52"
        />
        <div className="col-start-2 flex justify-between px-1 text-xs font-mono tabular-amount text-slate-600">
          <time dateTime={legal.periodo_base}>{formatPeriodo(legal.periodo_base)}</time>
          {legal.periodo_final !== legal.periodo_base && (
            <time dateTime={legal.periodo_final}>{formatPeriodo(legal.periodo_final)}</time>
          )}
        </div>
      </div>

      <ul role="list" className="m-0 flex flex-wrap gap-x-6 gap-y-2 p-0 text-sm font-medium text-slate-800">
        <li className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="w-5 border-t-[3px] border-official-line" />
          <span>Criterio legal</span>
        </li>
        {judicial && (
          <li className="inline-flex items-center gap-2 text-judicial">
            <span aria-hidden="true" className="w-5 border-t-[3px] border-dashed border-judicial-line" />
            <span>Con tramos de sentencia</span>
          </li>
        )}
      </ul>
    </figure>
  )
}
