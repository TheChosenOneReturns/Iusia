import { useId, useMemo, useState } from 'react'
import { formatPeriodo } from '../../../lib/format'
import {
  buildAreaPath,
  buildBandPath,
  buildSegmentsPath,
  dataMinMax,
  parsePlotNumber,
  sampleTickIndices,
  STROKE_DASH,
  TONE_COLORS,
  useChartInteraction,
  type ChartTone,
  type Point2D,
  type StrokePattern,
} from './chartUtils'

export interface LineSeries {
  id: string
  label: string
  shortLabel?: string
  tone: ChartTone
  pattern?: StrokePattern
  values: readonly (string | undefined)[]
  formatValue: (raw: string) => string
  area?: boolean
  highlights?: readonly (string | undefined)[]
}

export interface ChartZone {
  fromIndex: number
  toIndex: number
  label: string
  tone?: 'muted' | 'amber'
}

export interface ChartMarker {
  index: number
  label: string
  tone?: ChartTone
}

export interface TooltipExtraRow {
  label: string
  value: string
  tone?: ChartTone
}

export interface InteractiveLineChartProps {
  periods: readonly string[]
  series: readonly LineSeries[]
  dualAxis?: boolean
  zeroBaseline?: boolean
  gapBetween?: readonly [string, string]
  zones?: readonly ChartZone[]
  markers?: readonly ChartMarker[]
  tooltipExtras?: (index: number) => readonly TooltipExtraRow[]
  ariaLabel: string
  heightClass?: string
  legendInteractive?: boolean
  chartKey?: string
}

const PAD = { top: 20, right: 14, bottom: 14, left: 14 }

export function InteractiveLineChart({
  periods,
  series,
  dualAxis = false,
  zeroBaseline = false,
  gapBetween,
  zones = [],
  markers = [],
  tooltipExtras,
  ariaLabel,
  heightClass = 'h-40 sm:h-48 lg:h-56',
  legendInteractive = true,
  chartKey,
}: InteractiveLineChartProps) {
  const gradPrefix = useId().replace(/:/g, '')
  const [focusedSeries, setFocusedSeries] = useState<string | null>(null)
  const count = periods.length
  const { containerRef, size, viewWidth, viewHeight, hoverIndex, handlers } = useChartInteraction(
    count,
    PAD.left,
    PAD.right,
  )

  const useDual = dualAxis && series.length === 2

  const bounds = useMemo(() => {
    if (useDual) {
      const a = dataMinMax(series[0].values)
      const b = dataMinMax(series[1].values)
      if (!a || !b) return null
      return { mode: 'dual' as const, left: a, right: b }
    }
    const allValues = series.flatMap((s) => s.values)
    const combined = dataMinMax(allValues)
    if (!combined) return null
    const fmt = series[0]?.formatValue ?? ((v: string) => v)
    return { mode: 'single' as const, shared: combined, format: fmt }
  }, [series, useDual])

  const geometry = useMemo(() => {
    if (!bounds || count === 0) return null
    const plotW = Math.max(1, viewWidth - PAD.left - PAD.right)
    const plotH = Math.max(1, viewHeight - PAD.top - PAD.bottom)
    const xAt = (index: number) =>
      PAD.left + (count === 1 ? plotW / 2 : (index / (count - 1)) * plotW)

    const yForRange = (pos: number, minPos: number, maxPos: number) => {
      const span = maxPos - minPos
      if (span === 0) return PAD.top + plotH / 2
      return PAD.top + ((maxPos - pos) / span) * plotH
    }

    const mapped = series.map((item, idx) => {
      const range = bounds.mode === 'dual' ? (idx === 0 ? bounds.left : bounds.right) : bounds.shared
      const coords: (Point2D | null)[] = item.values.map((raw, i) => {
        const num = parsePlotNumber(raw)
        if (num === null) return null
        return { x: xAt(i), y: yForRange(num, range.minPos, range.maxPos) }
      })
      let lastIndex = -1
      for (let i = coords.length - 1; i >= 0; i -= 1) {
        if (coords[i]) {
          lastIndex = i
          break
        }
      }
      return {
        ...item,
        coords,
        lastIndex,
        linePath: buildSegmentsPath(coords),
        areaPath: item.area ? buildAreaPath(coords, PAD.top + plotH) : '',
      }
    })

    let gapPath = ''
    let gapColor = TONE_COLORS.judicial
    if (gapBetween && !useDual) {
      const first = mapped.find((s) => s.id === gapBetween[0])
      const second = mapped.find((s) => s.id === gapBetween[1])
      if (first && second) {
        gapPath = buildBandPath(first.coords, second.coords)
        gapColor = TONE_COLORS[second.tone]
      }
    }

    let zeroY: number | null = null
    if (zeroBaseline && bounds.mode === 'single') {
      const { minPos, maxPos } = bounds.shared
      if (minPos < 0 && maxPos > 0) {
        zeroY = yForRange(0, minPos, maxPos)
      }
    }

    return { plotW, plotH, xAt, mapped, gapPath, gapColor, zeroY }
  }, [bounds, count, series, viewWidth, viewHeight, gapBetween, useDual, zeroBaseline])

  if (!bounds || !geometry) return null

  const activeIndex = hoverIndex !== undefined && hoverIndex >= 0 && hoverIndex < count ? hoverIndex : undefined
  const activeX = activeIndex !== undefined ? geometry.xAt(activeIndex) : undefined
  const primaryAnchorY = activeIndex !== undefined
    ? geometry.mapped.map((s) => s.coords[activeIndex]?.y).find((y) => y !== undefined) ?? PAD.top + geometry.plotH / 2
    : PAD.top + geometry.plotH / 2

  const isNarrow = size.width > 0 && size.width < 520
  const tickCount = isNarrow ? 3 : 5
  const xTicks = sampleTickIndices(count, tickCount)

  const filterVisibleMarkers = () => {
    const minSpacing = Math.max(88, geometry.plotW / 5)
    const shown: (ChartMarker & { x: number; row: number })[] = []
    let lastX = -Infinity
    markers.forEach((marker, idx) => {
      if (marker.index < 0 || marker.index >= count) return
      const x = geometry.xAt(marker.index)
      if (x - lastX < minSpacing) return
      shown.push({ ...marker, x, row: idx % 2 })
      lastX = x
    })
    return shown
  }
  const visibleMarkers = markers.length > 0 ? filterVisibleMarkers() : []

  const readout = activeIndex !== undefined
    ? `${formatPeriodo(periods[activeIndex])}: ${series
        .map((s) => {
          const val = s.values[activeIndex]
          return val !== undefined ? `${s.shortLabel ?? s.label} ${s.formatValue(val)}` : null
        })
        .filter(Boolean)
        .join(', ')}`
    : ''

  const tooltipValues = activeIndex !== undefined
    ? series
        .map((s) => {
          const raw = s.values[activeIndex]
          return raw !== undefined ? { series: s, raw, formatted: s.formatValue(raw) } : null
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    : []
  const extras = activeIndex !== undefined && tooltipExtras ? tooltipExtras(activeIndex) : []

  return (
    <div className="iusia-chart-frame grid min-w-0 gap-3">
      <div className={`iusia-chart-shell ${useDual ? 'has-dual-axis' : ''}`}>
        {bounds.mode === 'single' ? (
          <div aria-hidden="true" className="iusia-chart-yaxis">
            <span className="tabular-amount">{bounds.format(bounds.shared.maxAmount)}</span>
            {bounds.shared.maxAmount !== bounds.shared.minAmount && (
              <span className="tabular-amount">{bounds.format(bounds.shared.minAmount)}</span>
            )}
          </div>
        ) : (
          <div aria-hidden="true" className="iusia-chart-yaxis" style={{ color: TONE_COLORS[series[0].tone] }}>
            <span className="tabular-amount">{series[0].formatValue(bounds.left.maxAmount)}</span>
            {bounds.left.maxAmount !== bounds.left.minAmount && (
              <span className="tabular-amount">{series[0].formatValue(bounds.left.minAmount)}</span>
            )}
          </div>
        )}

        <div
          ref={containerRef}
          className="mobility-chart iusia-chart-canvas"
          role="group"
          tabIndex={0}
          aria-label={ariaLabel}
          {...handlers}
        >
          <svg
            key={chartKey}
            viewBox={`0 0 ${viewWidth} ${viewHeight}`}
            className={`iusia-chart-svg ${heightClass} w-full min-w-0 select-none`}
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              {geometry.mapped.map((s) =>
                s.area ? (
                  <linearGradient key={s.id} id={`${gradPrefix}-${s.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={TONE_COLORS[s.tone]} stopOpacity="0.22" />
                    <stop offset="100%" stopColor={TONE_COLORS[s.tone]} stopOpacity="0.01" />
                  </linearGradient>
                ) : null,
              )}
            </defs>

            {/* Zonas sombreadas (ej. períodos prescriptos) */}
            {zones.map((zone) => {
              const from = Math.max(0, Math.min(count - 1, zone.fromIndex))
              const to = Math.max(from, Math.min(count - 1, zone.toIndex))
              const x1 = geometry.xAt(from)
              const x2 = geometry.xAt(to)
              const width = Math.max(6, x2 - x1)
              return (
                <g key={`${zone.label}-${from}`}>
                  <rect
                    x={x1}
                    y={PAD.top}
                    width={width}
                    height={geometry.plotH}
                    rx={4}
                    className={zone.tone === 'amber' ? 'iusia-chart-zone is-amber' : 'iusia-chart-zone'}
                  />
                  {width >= 68 && (
                    <text x={x1 + 8} y={PAD.top + 13} className="iusia-chart-zone-label">
                      {zone.label}
                    </text>
                  )}
                </g>
              )
            })}

            {/* Grilla horizontal */}
            <g className="iusia-chart-grid">
              {[0, 0.5, 1].map((fraction) => {
                const y = Math.round(PAD.top + geometry.plotH * fraction) + 0.5
                return (
                  <line
                    key={fraction}
                    x1={PAD.left}
                    y1={y}
                    x2={viewWidth - PAD.right}
                    y2={y}
                  />
                )
              })}
              {geometry.zeroY !== null && (
                <line
                  x1={PAD.left}
                  y1={Math.round(geometry.zeroY) + 0.5}
                  x2={viewWidth - PAD.right}
                  y2={Math.round(geometry.zeroY) + 0.5}
                  className="iusia-chart-zero-line"
                />
              )}
            </g>

            {/* Hitos verticales (cambios de fórmula o prescripción) */}
            {visibleMarkers.map((marker) => {
              const color = TONE_COLORS[marker.tone ?? 'primary']
              const anchorRight = marker.x > viewWidth * 0.72
              return (
                <g key={`${marker.index}-${marker.label}`} className="iusia-chart-marker">
                  <line
                    x1={Math.round(marker.x) + 0.5}
                    y1={PAD.top}
                    x2={Math.round(marker.x) + 0.5}
                    y2={PAD.top + geometry.plotH}
                    style={{ stroke: color }}
                  />
                  <text
                    x={anchorRight ? marker.x - 5 : marker.x + 5}
                    y={PAD.top - 5 + marker.row * 13}
                    textAnchor={anchorRight ? 'end' : 'start'}
                    style={{ fill: color }}
                    className="iusia-chart-marker-label"
                  >
                    {marker.label}
                  </text>
                </g>
              )
            })}

            {/* Capa animada de trazos y área */}
            <g className="iusia-chart-draw">
              {geometry.gapPath && (
                <path
                  d={geometry.gapPath}
                  style={{ fill: geometry.gapColor }}
                  fillOpacity={0.11}
                />
              )}

              {geometry.mapped.map((s) =>
                s.areaPath ? (
                  <path
                    key={`area-${s.id}`}
                    d={s.areaPath}
                    fill={`url(#${gradPrefix}-${s.id})`}
                    style={{ opacity: focusedSeries && focusedSeries !== s.id ? 0.25 : 1 }}
                    className="iusia-chart-series-fade"
                  />
                ) : null,
              )}

              {geometry.mapped.map((s) => {
                const dimmed = focusedSeries !== null && focusedSeries !== s.id
                return (
                  <path
                    key={`line-${s.id}`}
                    d={s.linePath}
                    fill="none"
                    style={{
                      stroke: TONE_COLORS[s.tone],
                      opacity: dimmed ? 0.22 : 1,
                    }}
                    strokeWidth={focusedSeries === s.id ? 3 : 2.35}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={STROKE_DASH[s.pattern ?? 'solid']}
                    className="iusia-chart-series-fade"
                  />
                )
              })}

              {/* Puntos destacados (topes o mínimo garantizado) */}
              {geometry.mapped.map((s) => {
                if (!s.highlights) return null
                const dimmed = focusedSeries !== null && focusedSeries !== s.id
                return s.highlights.map((note, idx) => {
                  if (!note) return null
                  const pt = s.coords[idx]
                  if (!pt) return null
                  return (
                    <circle
                      key={`hi-${s.id}-${idx}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={3.2}
                      style={{
                        fill: TONE_COLORS.amber,
                        stroke: 'var(--surface-paper)',
                        opacity: dimmed ? 0.22 : 1,
                      }}
                      strokeWidth={1.5}
                    />
                  )
                })
              })}
            </g>

            {/* Crosshair y puntos activos */}
            {activeX !== undefined && (
              <line
                x1={Math.round(activeX) + 0.5}
                y1={PAD.top - 4}
                x2={Math.round(activeX) + 0.5}
                y2={PAD.top + geometry.plotH}
                className="iusia-chart-crosshair"
              />
            )}

            {geometry.mapped.map((s) => {
              const targetIdx = activeIndex ?? s.lastIndex
              if (targetIdx < 0) return null
              const pt = s.coords[targetIdx]
              if (!pt) return null
              const isHover = activeIndex !== undefined
              const color = TONE_COLORS[s.tone]
              const radius = isHover ? 5.2 : 4.2
              return s.pattern === 'dashed' ? (
                <rect
                  key={`dot-${s.id}`}
                  x={pt.x - radius + 0.5}
                  y={pt.y - radius + 0.5}
                  width={(radius - 0.5) * 2}
                  height={(radius - 0.5) * 2}
                  rx={1.5}
                  style={{ fill: 'var(--surface-paper)', stroke: color }}
                  strokeWidth={2.25}
                />
              ) : (
                <circle
                  key={`dot-${s.id}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={radius}
                  style={{ fill: 'var(--surface-paper)', stroke: color }}
                  strokeWidth={2.25}
                />
              )
            })}
          </svg>

          {activeIndex !== undefined && activeX !== undefined && (
            <div
              aria-hidden="true"
              className="mobility-tooltip iusia-chart-tooltip"
              data-side={activeX > viewWidth / 2 ? 'left' : 'right'}
              data-mode={isNarrow ? 'bar' : 'float'}
              style={isNarrow ? undefined : { left: activeX, top: Math.max(16, primaryAnchorY) }}
            >
              <time dateTime={periods[activeIndex]} className="font-semibold text-slate-950">
                {formatPeriodo(periods[activeIndex])}
              </time>
              {tooltipValues.map(({ series: s, formatted }) => (
                <span key={s.id} className="mobility-tooltip-row">
                  <span
                    className={`iusia-chart-swatch ${s.pattern === 'dashed' ? 'is-dashed' : s.pattern === 'dotted' ? 'is-dotted' : ''}`}
                    style={{ borderColor: TONE_COLORS[s.tone] }}
                  />
                  <span>{s.shortLabel ?? s.label}</span>
                  <span className="font-semibold tabular-amount">{formatted}</span>
                </span>
              ))}
              {extras.map((row) => (
                <span key={row.label} className="iusia-chart-tooltip-extra">
                  <span>{row.label}</span>
                  <span className="font-medium tabular-amount">{row.value}</span>
                </span>
              ))}
            </div>
          )}

          <p className="visually-hidden" aria-live="polite">{readout}</p>
        </div>

        {bounds.mode === 'dual' && (
          <div aria-hidden="true" className="iusia-chart-yaxis is-right" style={{ color: TONE_COLORS[series[1].tone] }}>
            <span className="tabular-amount">{series[1].formatValue(bounds.right.maxAmount)}</span>
            {bounds.right.maxAmount !== bounds.right.minAmount && (
              <span className="tabular-amount">{series[1].formatValue(bounds.right.minAmount)}</span>
            )}
          </div>
        )}

        <div aria-hidden="true" className="iusia-chart-xaxis">
          {xTicks.map((idx) => (
            <time key={`${idx}-${periods[idx]}`} dateTime={periods[idx]} className="tabular-amount">
              {formatPeriodo(periods[idx])}
            </time>
          ))}
        </div>
      </div>

      {/* Leyenda interactiva */}
      {(series.length > 1 || zones.length > 0 || geometry.mapped.some((s) => s.highlights?.some(Boolean))) && (
        <ul role="list" className="iusia-chart-legend m-0 flex flex-wrap gap-x-5 gap-y-1.5 p-0 text-sm font-medium text-slate-800">
          {series.map((s) => {
            const interactive = legendInteractive && series.length > 1
            return (
              <li
                key={s.id}
                className={`iusia-chart-legend-item ${interactive ? 'is-interactive' : ''}`}
                data-dimmed={focusedSeries !== null && focusedSeries !== s.id || undefined}
                onMouseEnter={interactive ? () => setFocusedSeries(s.id) : undefined}
                onMouseLeave={interactive ? () => setFocusedSeries(null) : undefined}
              >
                <span
                  aria-hidden="true"
                  className={`iusia-chart-swatch ${s.pattern === 'dashed' ? 'is-dashed' : s.pattern === 'dotted' ? 'is-dotted' : ''}`}
                  style={{ borderColor: TONE_COLORS[s.tone] }}
                />
                <span>{s.label}</span>
              </li>
            )
          })}
          {zones.map((z) => (
            <li key={`zone-leg-${z.label}`} className="iusia-chart-legend-item text-xs text-slate-600">
              <span aria-hidden="true" className="iusia-chart-zone-chip" />
              <span>{z.label}</span>
            </li>
          ))}
          {geometry.mapped.some((s) => s.highlights?.some(Boolean)) && (
            <li className="iusia-chart-legend-item text-xs text-slate-700">
              <span aria-hidden="true" className="iusia-chart-dot-chip" style={{ background: TONE_COLORS.amber }} />
              <span>Tope o mínimo aplicado</span>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
