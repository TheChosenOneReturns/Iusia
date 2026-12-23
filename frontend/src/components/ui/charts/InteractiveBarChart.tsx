import '../../../styles/graficos.css'
import { useMemo } from 'react'
import {
  dataMinMax,
  parsePlotNumber,
  sampleTickIndices,
  TONE_COLORS,
  useChartInteraction,
  type ChartTone,
} from './chartUtils'

export interface BarSegment {
  label: string
  value: string
  tone: ChartTone
}

export interface BarItem {
  id: string
  label: string
  shortLabel?: string
  value?: string
  segments?: readonly BarSegment[]
  totalValue?: string
  status?: 'default' | 'best' | 'current' | 'muted' | 'warning'
  tooltipRows?: readonly { label: string; value: string }[]
}

export interface InteractiveBarChartProps {
  mode: 'divergent' | 'stacked'
  items: readonly BarItem[]
  formatValue: (raw: string) => string
  cutoffIndex?: number
  cutoffLabel?: string
  legend?: readonly { label: string; tone: ChartTone; muted?: boolean }[]
  ariaLabel: string
  heightClass?: string
  chartKey?: string
}

const PAD = { top: 20, right: 14, bottom: 14, left: 14 }

export function InteractiveBarChart({
  mode,
  items,
  formatValue,
  cutoffIndex,
  cutoffLabel,
  legend = [],
  ariaLabel,
  heightClass = 'h-40 sm:h-48 lg:h-52',
  chartKey,
}: InteractiveBarChartProps) {
  const count = items.length
  const { containerRef, size, viewWidth, viewHeight, hoverIndex, handlers } = useChartInteraction(
    count,
    PAD.left,
    PAD.right,
  )

  const bounds = useMemo(() => {
    if (count === 0) return null
    if (mode === 'divergent') {
      const stats = dataMinMax(items.map((item) => item.value))
      if (!stats) return null
      const minPos = Math.min(0, stats.minPos)
      const maxPos = Math.max(0, stats.maxPos)
      return { minPos, maxPos, minAmount: stats.minAmount, maxAmount: stats.maxAmount }
    }
    const totals = items.map((item) => {
      if (item.totalValue !== undefined) return item.totalValue
      const sum = (item.segments ?? []).reduce((acc, seg) => acc + (parsePlotNumber(seg.value) ?? 0), 0)
      return String(sum)
    })
    const stats = dataMinMax(totals)
    if (!stats) return null
    return {
      minPos: 0,
      maxPos: Math.max(0, stats.maxPos),
      minAmount: '0',
      maxAmount: stats.maxAmount,
    }
  }, [count, items, mode])

  const geometry = useMemo(() => {
    if (!bounds || count === 0) return null
    const plotW = Math.max(1, viewWidth - PAD.left - PAD.right)
    const plotH = Math.max(1, viewHeight - PAD.top - PAD.bottom)
    const span = bounds.maxPos - bounds.minPos || 1
    const yAt = (val: number) => PAD.top + ((bounds.maxPos - val) / span) * plotH
    const zeroY = yAt(0)
    const slotW = plotW / count
    const barW = Math.max(2, Math.min(34, slotW * 0.68))

    const bars = items.map((item, idx) => {
      const cx = PAD.left + slotW * idx + slotW / 2
      const x = cx - barW / 2
      if (mode === 'divergent') {
        const val = parsePlotNumber(item.value) ?? 0
        const yVal = yAt(val)
        const top = Math.min(zeroY, yVal)
        const h = Math.max(val === 0 ? 2 : 3, Math.abs(yVal - zeroY))
        return { item, cx, x, barW, top, h, val, segments: [] as { y: number; h: number; tone: ChartTone }[] }
      }
      let cursorY = zeroY
      const segs = (item.segments ?? []).map((seg) => {
        const v = Math.max(0, parsePlotNumber(seg.value) ?? 0)
        const segH = (v / span) * plotH
        const segY = cursorY - segH
        cursorY = segY
        return { y: segY, h: segH, tone: seg.tone }
      })
      return { item, cx, x, barW, top: cursorY, h: Math.max(0, zeroY - cursorY), val: 0, segments: segs }
    })

    return { plotW, plotH, zeroY, slotW, bars }
  }, [bounds, count, items, mode, viewWidth, viewHeight])

  if (!bounds || !geometry) return null

  const activeIndex = hoverIndex !== undefined && hoverIndex >= 0 && hoverIndex < count ? hoverIndex : undefined
  const activeBar = activeIndex !== undefined ? geometry.bars[activeIndex] : undefined
  const isNarrow = size.width > 0 && size.width < 520
  const xTicks = count <= (isNarrow ? 6 : 12)
    ? Array.from({ length: count }, (_, i) => i)
    : sampleTickIndices(count, isNarrow ? 3 : 5)

  const readout = activeBar
    ? `${activeBar.item.label}: ${
        mode === 'divergent'
          ? activeBar.item.value !== undefined ? formatValue(activeBar.item.value) : '0'
          : activeBar.item.totalValue !== undefined ? formatValue(activeBar.item.totalValue) : ''
      }`
    : ''

  return (
    <div className="iusia-chart-frame grid min-w-0 gap-3">
      <div className="iusia-chart-shell">
        <div aria-hidden="true" className="iusia-chart-yaxis">
          <span className="tabular-amount">{formatValue(bounds.maxAmount)}</span>
          {mode === 'divergent' && (
            <span className="tabular-amount">{bounds.minPos < 0 ? formatValue(bounds.minAmount) : formatValue('0')}</span>
          )}
          {mode === 'stacked' && (
            <span className="tabular-amount">{formatValue('0')}</span>
          )}
        </div>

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
            {/* Grilla horizontal y línea cero */}
            <g className="iusia-chart-grid">
              {[0, 0.5, 1].map((fraction) => {
                const y = Math.round(PAD.top + geometry.plotH * fraction) + 0.5
                return <line key={fraction} x1={PAD.left} y1={y} x2={viewWidth - PAD.right} y2={y} />
              })}
              <line
                x1={PAD.left}
                y1={Math.round(geometry.zeroY) + 0.5}
                x2={viewWidth - PAD.right}
                y2={Math.round(geometry.zeroY) + 0.5}
                className="iusia-chart-zero-line"
              />
            </g>

            {/* Corte de prescripción o hito */}
            {cutoffIndex !== undefined && cutoffIndex >= 0 && cutoffIndex < count && (
              <g className="iusia-chart-marker">
                <line
                  x1={Math.round(geometry.bars[cutoffIndex].x - Math.max(1, (geometry.slotW - geometry.bars[cutoffIndex].barW) / 2)) + 0.5}
                  y1={PAD.top}
                  x2={Math.round(geometry.bars[cutoffIndex].x - Math.max(1, (geometry.slotW - geometry.bars[cutoffIndex].barW) / 2)) + 0.5}
                  y2={PAD.top + geometry.plotH}
                  style={{ stroke: TONE_COLORS.primary }}
                />
                {cutoffLabel && (
                  <text
                    x={geometry.bars[cutoffIndex].x + 4}
                    y={PAD.top - 5}
                    className="iusia-chart-marker-label"
                    style={{ fill: TONE_COLORS.primary }}
                  >
                    {cutoffLabel}
                  </text>
                )}
              </g>
            )}

            {/* Resaltado de columna activa */}
            {activeBar && (
              <rect
                x={activeBar.cx - geometry.slotW / 2}
                y={PAD.top}
                width={geometry.slotW}
                height={geometry.plotH}
                rx={4}
                className="iusia-chart-hover-band"
              />
            )}

            {/* Barras */}
            <g className="iusia-chart-bars-enter">
              {geometry.bars.map((bar, idx) => {
                const isMuted = bar.item.status === 'muted'
                const isBest = bar.item.status === 'best'
                const isCurrent = bar.item.status === 'current'
                const isActive = activeIndex === idx
                if (mode === 'divergent') {
                  const fill = isMuted
                    ? TONE_COLORS.muted
                    : isBest
                      ? TONE_COLORS.primary
                      : isCurrent
                        ? TONE_COLORS.judicial
                        : bar.val >= 0
                          ? TONE_COLORS.official
                          : TONE_COLORS.amber
                  return (
                    <rect
                      key={bar.item.id}
                      x={bar.x}
                      y={bar.top}
                      width={bar.barW}
                      height={bar.h}
                      rx={Math.min(4, bar.barW / 2)}
                      style={{
                        fill,
                        opacity: isMuted ? 0.42 : activeIndex !== undefined && !isActive ? 0.65 : 1,
                      }}
                      className="iusia-chart-bar"
                    />
                  )
                }

                return (
                  <g
                    key={bar.item.id}
                    style={{ opacity: isMuted ? 0.36 : activeIndex !== undefined && !isActive ? 0.65 : 1 }}
                  >
                    {bar.segments.map((seg, sIdx) =>
                      seg.h > 0.4 ? (
                        <rect
                          key={`${bar.item.id}-${sIdx}`}
                          x={bar.x}
                          y={seg.y}
                          width={bar.barW}
                          height={seg.h}
                          rx={sIdx === bar.segments.length - 1 ? Math.min(3, bar.barW / 2) : 0}
                          style={{ fill: TONE_COLORS[seg.tone] }}
                          className="iusia-chart-bar"
                        />
                      ) : null,
                    )}
                  </g>
                )
              })}
            </g>
          </svg>

          {activeBar && (
            <div
              aria-hidden="true"
              className="mobility-tooltip iusia-chart-tooltip"
              data-side={activeBar.cx > viewWidth / 2 ? 'left' : 'right'}
              data-mode={isNarrow ? 'bar' : 'float'}
              style={isNarrow ? undefined : { left: activeBar.cx, top: Math.max(18, activeBar.top) }}
            >
              <span className="font-semibold text-slate-950">{activeBar.item.label}</span>
              {mode === 'divergent' && activeBar.item.value !== undefined && (
                <span className="mobility-tooltip-row">
                  <span
                    className="iusia-chart-swatch"
                    style={{
                      borderColor:
                        activeBar.item.status === 'best'
                          ? TONE_COLORS.primary
                          : activeBar.val >= 0
                            ? TONE_COLORS.official
                            : TONE_COLORS.amber,
                    }}
                  />
                  <span>Valor</span>
                  <span className="font-semibold tabular-amount">{formatValue(activeBar.item.value)}</span>
                </span>
              )}
              {mode === 'stacked' &&
                (activeBar.item.segments ?? []).map((seg) => (
                  <span key={seg.label} className="mobility-tooltip-row">
                    <span className="iusia-chart-swatch" style={{ borderColor: TONE_COLORS[seg.tone] }} />
                    <span>{seg.label}</span>
                    <span className="font-semibold tabular-amount">{formatValue(seg.value)}</span>
                  </span>
                ))}
              {mode === 'stacked' && activeBar.item.totalValue !== undefined && (
                <span className="iusia-chart-tooltip-extra border-t border-slate-200 pt-1">
                  <span className="font-semibold">Total</span>
                  <span className="font-semibold tabular-amount">{formatValue(activeBar.item.totalValue)}</span>
                </span>
              )}
              {(activeBar.item.tooltipRows ?? []).map((row) => (
                <span key={row.label} className="iusia-chart-tooltip-extra">
                  <span>{row.label}</span>
                  <span className="font-medium tabular-amount">{row.value}</span>
                </span>
              ))}
            </div>
          )}

          <p className="visually-hidden" aria-live="polite">{readout}</p>
        </div>

        <div aria-hidden="true" className="iusia-chart-xaxis">
          {xTicks.map((idx) => (
            <span key={items[idx].id} className="tabular-amount">
              {items[idx].shortLabel ?? items[idx].label}
            </span>
          ))}
        </div>
      </div>

      {legend.length > 0 && (
        <ul role="list" className="iusia-chart-legend m-0 flex flex-wrap gap-x-5 gap-y-1.5 p-0 text-sm font-medium text-slate-800">
          {legend.map((entry) => (
            <li key={entry.label} className="iusia-chart-legend-item">
              <span
                aria-hidden="true"
                className="iusia-chart-swatch-box"
                style={{ background: TONE_COLORS[entry.tone], opacity: entry.muted ? 0.4 : 1 }}
              />
              <span>{entry.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
