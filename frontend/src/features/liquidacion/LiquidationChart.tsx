import { useMemo, useState } from 'react'
import { InteractiveBarChart, type BarItem } from '../../components/ui/charts/InteractiveBarChart'
import {
  InteractiveLineChart,
  type ChartMarker,
  type ChartZone,
  type LineSeries,
} from '../../components/ui/charts/InteractiveLineChart'
import { formatPeriodo, formatPesos } from '../../lib/format'
import type { LiquidationResult } from './liquidationDraft'

type ViewMode = 'haberes' | 'retroactivo'

export function LiquidationChart({ result }: { result: LiquidationResult }) {
  const [view, setView] = useState<ViewMode>('haberes')
  const [showSentenceCurve, setShowSentenceCurve] = useState(false)
  const [showFloor, setShowFloor] = useState(false)
  const [showMinimum, setShowMinimum] = useState(false)

  const meses = result.meses
  const hasSentenceCurve = useMemo(() => meses.some((m) => m.haber_judicial !== undefined), [meses])
  const hasFloor = useMemo(() => meses.some((m) => m.piso_legal !== undefined), [meses])
  const hasMinimum = useMemo(() => meses.some((m) => m.haber_minimo !== undefined), [meses])

  const periods = useMemo(() => meses.map((m) => m.periodo), [meses])
  const cutoffIndex = useMemo(() => {
    const idx = meses.findIndex((m) => m.periodo === result.prescripcion.periodo_desde)
    return idx > 0 ? idx : undefined
  }, [meses, result.prescripcion.periodo_desde])

  const zones: ChartZone[] = useMemo(() => {
    const out: ChartZone[] = []
    let start: number | null = null
    meses.forEach((m, idx) => {
      if (m.prescripto && start === null) start = idx
      else if (!m.prescripto && start !== null) {
        out.push({ fromIndex: start, toIndex: idx - 1, label: 'Prescripto', tone: 'muted' })
        start = null
      }
    })
    if (start !== null) {
      out.push({ fromIndex: start, toIndex: meses.length - 1, label: 'Prescripto', tone: 'muted' })
    }
    return out
  }, [meses])

  const markers: ChartMarker[] = useMemo(
    () => (cutoffIndex !== undefined ? [{ index: cutoffIndex, label: 'Vigencia', tone: 'primary' }] : []),
    [cutoffIndex],
  )

  const lineSeries: LineSeries[] = useMemo(() => {
    const base: LineSeries[] = [
      {
        id: 'haber_cobrado',
        label: 'Percibido (ANSES)',
        shortLabel: 'Percibido',
        tone: 'official',
        pattern: 'solid',
        area: true,
        values: meses.map((m) => m.haber_cobrado),
        formatValue: formatPesos,
      },
      {
        id: 'haber_reajustado',
        label: 'Reajustado',
        shortLabel: 'Reajustado',
        tone: 'judicial',
        // En una fotocopia el verde y el azul son el mismo gris: el trazo los separa (E1-08).
        pattern: 'dashed',
        values: meses.map((m) => m.haber_reajustado),
        formatValue: formatPesos,
        highlights: meses.map((m) => (m.tope_aplicado ? 'Tope aplicado' : undefined)),
      },
    ]
    if (showSentenceCurve && hasSentenceCurve) {
      base.push({
        id: 'haber_judicial',
        label: 'Curva de la sentencia',
        shortLabel: 'Sentencia',
        tone: 'primary',
        pattern: 'dashdot',
        values: meses.map((m) => m.haber_judicial),
        formatValue: formatPesos,
      })
    }
    if (showFloor && hasFloor) {
      base.push({
        id: 'piso_legal',
        label: 'Piso legal',
        shortLabel: 'Piso legal',
        tone: 'muted',
        pattern: 'dotted',
        values: meses.map((m) => m.piso_legal),
        formatValue: formatPesos,
      })
    }
    if (showMinimum && hasMinimum) {
      base.push({
        id: 'haber_minimo',
        label: 'Haber mínimo',
        shortLabel: 'Mínimo',
        tone: 'amber',
        pattern: 'dotted',
        values: meses.map((m) => m.haber_minimo),
        formatValue: formatPesos,
      })
    }
    return base
  }, [meses, showSentenceCurve, hasSentenceCurve, showFloor, hasFloor, showMinimum, hasMinimum])

  const barItems: BarItem[] = useMemo(
    () =>
      meses.map((m) => ({
        id: m.periodo,
        label: formatPeriodo(m.periodo),
        shortLabel: formatPeriodo(m.periodo),
        status: m.prescripto ? 'muted' : 'default',
        totalValue: m.total,
        segments: [
          { label: 'Diferencia (capital)', value: m.diferencia, tone: 'official' },
          { label: 'Intereses', value: m.interes, tone: 'judicial' },
        ],
        tooltipRows: [
          { label: 'Percibido', value: formatPesos(m.haber_cobrado) },
          { label: 'Reajustado', value: formatPesos(m.haber_reajustado) },
          { label: 'Condición', value: m.prescripto ? 'Prescripto' : m.tope_aplicado ? 'Tope aplicado' : 'Vigente' },
        ],
      })),
    [meses],
  )

  if (meses.length < 2) return null

  return (
    <figure id="liquidacion-grafico" className="surface m-0 grid min-w-0 gap-4 p-4 sm:p-6 scroll-mt-16">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="grid gap-0.5">
          <figcaption className="surface-heading">Evolución de la liquidación</figcaption>
          <p className="m-0 text-xs text-slate-600">
            Compará lo percibido contra el reajuste, el corte de prescripción y la composición de capital e intereses.
          </p>
        </div>
        <a href="#liquidacion-detalle" className="no-print inline-flex min-h-11 items-center text-xs font-semibold text-link underline">
          Ver tabla mes a mes
        </a>
      </div>

      <div className="indices-grafico-controles">
        <div role="group" aria-label="Vista del gráfico de liquidación" className="segmented-group">
          <button type="button" className="segmented-btn" aria-pressed={view === 'haberes'} onClick={() => setView('haberes')}>
            Haberes mes a mes
          </button>
          <button type="button" className="segmented-btn" aria-pressed={view === 'retroactivo'} onClick={() => setView('retroactivo')}>
            Retroactivo: capital e intereses
          </button>
        </div>

        {view === 'haberes' && (hasSentenceCurve || hasFloor || hasMinimum) && (
          <div role="group" aria-label="Capas del gráfico" className="indices-comparar-chips">
            <span className="text-xs font-semibold text-slate-600">Capas:</span>
            {hasSentenceCurve && (
              <button
                type="button"
                className="indices-chip"
                aria-pressed={showSentenceCurve}
                data-active={showSentenceCurve || undefined}
                onClick={() => setShowSentenceCurve((v) => !v)}
              >
                Curva de la sentencia
              </button>
            )}
            {hasFloor && (
              <button
                type="button"
                className="indices-chip"
                aria-pressed={showFloor}
                data-active={showFloor || undefined}
                onClick={() => setShowFloor((v) => !v)}
              >
                Piso legal
              </button>
            )}
            {hasMinimum && (
              <button
                type="button"
                className="indices-chip"
                aria-pressed={showMinimum}
                data-active={showMinimum || undefined}
                onClick={() => setShowMinimum((v) => !v)}
              >
                Haber mínimo
              </button>
            )}
          </div>
        )}
      </div>

      {view === 'haberes' ? (
        <InteractiveLineChart
          periods={periods}
          series={lineSeries}
          gapBetween={['haber_reajustado', 'haber_cobrado']}
          zones={zones}
          markers={markers}
          ariaLabel="Gráfico comparativo de haberes percibido y reajustado en la liquidación. Usá las flechas para recorrer los meses."
          chartKey={`liq-lines-${periods[0]}-${periods.length}`}
          tooltipExtras={(idx) => {
            const month = meses[idx]
            if (!month) return []
            return [
              { label: 'Diferencia', value: formatPesos(month.diferencia) },
              { label: 'Intereses', value: formatPesos(month.interes) },
              { label: 'Total del mes', value: formatPesos(month.total) },
              {
                label: 'Condición',
                value: month.prescripto ? 'Prescripto' : month.tope_aplicado ? 'Tope aplicado' : 'Vigente',
              },
            ]
          }}
        />
      ) : (
        <InteractiveBarChart
          mode="stacked"
          items={barItems}
          formatValue={formatPesos}
          cutoffIndex={cutoffIndex}
          cutoffLabel="Vigencia"
          legend={[
            { label: 'Diferencia (capital)', tone: 'official' },
            { label: 'Intereses', tone: 'judicial' },
            ...(zones.length > 0 ? [{ label: 'Prescripto', tone: 'muted' as const, muted: true }] : []),
          ]}
          ariaLabel="Gráfico apilado de diferencia de capital e intereses por mes. Usá las flechas para recorrer los períodos."
          chartKey={`liq-bars-${periods[0]}-${periods.length}`}
        />
      )}
    </figure>
  )
}
