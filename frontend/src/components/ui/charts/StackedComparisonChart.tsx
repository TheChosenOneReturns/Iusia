import '../../../styles/graficos.css'
import { StatusPill } from '../StatusPill'
import { parsePlotNumber, TONE_COLORS, type ChartTone } from './chartUtils'

export interface ComparisonSegment {
  label: string
  value: string
  tone: ChartTone
}

export interface ComparisonMarker {
  value: string
  label: string
  tone?: ChartTone
}

export interface ComparisonBarRow {
  id: string
  label: string
  sublabel?: string
  badge?: string
  badgeTone?: 'positive' | 'official' | 'judicial' | 'ink'
  highlight?: boolean
  totalValue: string
  totalFormatted: string
  segments: readonly ComparisonSegment[]
}

export interface StackedComparisonChartProps {
  rows: readonly ComparisonBarRow[]
  formatValue: (raw: string) => string
  referenceLine?: { value: string; label: string; formatted: string }
  markers?: readonly ComparisonMarker[]
  legend?: readonly { label: string; tone: ChartTone }[]
  ariaLabel: string
}

export function StackedComparisonChart({
  rows,
  formatValue,
  referenceLine,
  markers = [],
  legend = [],
  ariaLabel,
}: StackedComparisonChartProps) {
  if (rows.length === 0) return null

  const candidatePositions = [
    ...rows.map((row) => parsePlotNumber(row.totalValue) ?? 0),
    ...rows.flatMap((row) => row.segments.map((seg) => parsePlotNumber(seg.value) ?? 0)),
    ...(referenceLine ? [parsePlotNumber(referenceLine.value) ?? 0] : []),
    ...markers.map((marker) => parsePlotNumber(marker.value) ?? 0),
  ]
  const maxPos = Math.max(0, ...candidatePositions)
  const pct = (raw: string) => {
    const val = parsePlotNumber(raw) ?? 0
    if (!(maxPos > 0) || !(val > 0)) return 0
    return Math.min(100, (val / maxPos) * 100)
  }

  return (
    <div className="iusia-stack-chart grid min-w-0 gap-3" role="group" aria-label={ariaLabel}>
      {referenceLine && maxPos > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="iusia-stack-ref-chip" />
            <span>{referenceLine.label}: <strong className="tabular-amount text-slate-900">{referenceLine.formatted}</strong></span>
          </span>
        </div>
      )}

      <ul role="list" className="m-0 grid list-none gap-2.5 p-0">
        {rows.map((row) => {
          const refLeft = referenceLine ? pct(referenceLine.value) : null
          return (
            <li key={row.id} className="iusia-stack-row" data-highlight={row.highlight || undefined}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="text-sm font-semibold text-slate-900">{row.label}</span>
                  {row.badge && <StatusPill tone={row.badgeTone ?? 'ink'}>{row.badge}</StatusPill>}
                </div>
                <span className="text-sm font-semibold tabular-amount text-slate-950">{row.totalFormatted}</span>
              </div>

              <div className="iusia-stack-track" aria-hidden="true">
                {row.segments.map((seg) => {
                  const width = pct(seg.value)
                  if (width <= 0) return null
                  return (
                    <span
                      key={seg.label}
                      className="iusia-stack-segment"
                      data-tono={seg.tone}
                      style={{
                        inlineSize: `${Math.max(1.5, width).toFixed(2)}%`,
                        backgroundColor: TONE_COLORS[seg.tone],
                      }}
                      title={`${seg.label}: ${formatValue(seg.value)}`}
                    />
                  )
                })}
                {refLeft !== null && refLeft > 0 && refLeft <= 100 && (
                  <span className="iusia-stack-ref-line" style={{ insetInlineStart: `${refLeft.toFixed(2)}%` }} />
                )}
                {markers.map((marker) => {
                  const left = pct(marker.value)
                  if (left <= 0 || left > 100) return null
                  return (
                    <span
                      key={marker.label}
                      className="iusia-stack-marker-line"
                      style={{
                        insetInlineStart: `${left.toFixed(2)}%`,
                        background: TONE_COLORS[marker.tone ?? 'muted'],
                      }}
                    />
                  )
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-slate-600">
                <span className="flex flex-wrap gap-x-3 gap-y-0.5">
                  {row.segments.map((seg) => (
                    <span key={seg.label} className="inline-flex items-center gap-1.5">
                      <span aria-hidden="true" className="iusia-chart-dot-chip" data-tono={seg.tone} style={{ backgroundColor: TONE_COLORS[seg.tone] }} />
                      <span>{seg.label}: <strong className="font-medium tabular-amount text-slate-800">{formatValue(seg.value)}</strong></span>
                    </span>
                  ))}
                </span>
                {row.sublabel && <span className="tabular-amount">{row.sublabel}</span>}
              </div>
            </li>
          )
        })}
      </ul>

      {(legend.length > 0 || markers.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs text-slate-600">
          {legend.length > 0 && (
            <ul role="list" className="m-0 flex flex-wrap gap-x-4 gap-y-1 p-0">
              {legend.map((entry) => (
                <li key={entry.label} className="iusia-chart-legend-item">
                  <span aria-hidden="true" className="iusia-chart-swatch-box" data-tono={entry.tone} style={{ backgroundColor: TONE_COLORS[entry.tone] }} />
                  <span>{entry.label}</span>
                </li>
              ))}
            </ul>
          )}
          {markers.length > 0 && (
            <span className="flex flex-wrap gap-x-3 gap-y-1">
              {markers.map((marker) => (
                <span key={marker.label} className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="iusia-stack-marker-chip" style={{ background: TONE_COLORS[marker.tone ?? 'muted'] }} />
                  <span>{marker.label}: <strong className="tabular-amount text-slate-800">{formatValue(marker.value)}</strong></span>
                </span>
              ))}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
