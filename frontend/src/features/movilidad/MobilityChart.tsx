import { useMemo, useState } from 'react'
import {
  InteractiveLineChart,
  type ChartMarker,
  type LineSeries,
} from '../../components/ui/charts/InteractiveLineChart'
import { formulaNames } from '../../lib/courtIntervals'
import { formatPesos } from '../../lib/format'
import { nombresDeEscenarios, type MovementResult } from './movementDraft'

export function MobilityChart({ legal, judicial }: { legal: MovementResult; judicial?: MovementResult }) {
  const [showGuaranteed, setShowGuaranteed] = useState(false)
  const names = nombresDeEscenarios(judicial)

  const periods = useMemo(() => [legal.periodo_base, ...legal.meses.map(({ periodo }) => periodo)], [legal])

  const hasGuaranteed = useMemo(
    () =>
      legal.meses.some((m) => m.haber_garantizado !== undefined && m.haber_garantizado !== m.haber)
      || Boolean(judicial?.meses.some((m) => m.haber_garantizado !== undefined && m.haber_garantizado !== m.haber)),
    [legal.meses, judicial],
  )

  const markers: ChartMarker[] = useMemo(() => {
    const out: ChartMarker[] = []
    legal.meses.forEach((month, idx) => {
      if (idx === 0) return
      if (month.formula !== legal.meses[idx - 1].formula) {
        out.push({
          index: idx + 1,
          label: formulaNames[month.formula],
          tone: 'official',
        })
      }
    })
    if (judicial) {
      judicial.meses.forEach((month, idx) => {
        if (idx === 0) return
        if (month.formula !== judicial.meses[idx - 1].formula && month.formula !== legal.meses[idx]?.formula) {
          out.push({
            index: idx + 1,
            label: formulaNames[month.formula],
            tone: 'judicial',
          })
        }
      })
    }
    return out.sort((a, b) => a.index - b.index)
  }, [legal.meses, judicial])

  const series: LineSeries[] = useMemo(() => {
    const legalValues = [
      legal.haber_base,
      ...legal.meses.map((m) => (showGuaranteed && m.haber_garantizado ? m.haber_garantizado : m.haber)),
    ]
    const items: LineSeries[] = [
      {
        id: 'legal',
        label: showGuaranteed ? `${names.legal} (con mínimo garantizado)` : names.legal,
        shortLabel: names.legalCorto,
        tone: 'official',
        pattern: 'solid',
        area: true,
        values: legalValues,
        formatValue: formatPesos,
        highlights: [
          undefined,
          ...legal.meses.map((m) => (m.haber_garantizado && m.haber_garantizado !== m.haber ? 'Mínimo garantizado' : undefined)),
        ],
      },
    ]

    if (judicial) {
      items.push({
        id: 'judicial',
        label: showGuaranteed ? `${names.judicial} (con mínimo garantizado)` : names.judicial,
        shortLabel: names.judicialCorto,
        tone: 'judicial',
        pattern: 'dashed',
        values: [
          judicial.haber_base,
          ...judicial.meses.map((m) => (showGuaranteed && m.haber_garantizado ? m.haber_garantizado : m.haber)),
        ],
        formatValue: formatPesos,
        highlights: [
          undefined,
          ...judicial.meses.map((m) => (m.haber_garantizado && m.haber_garantizado !== m.haber ? 'Mínimo garantizado' : undefined)),
        ],
      })
    }
    return items
  }, [legal, judicial, names, showGuaranteed])

  if (periods.length < 2) return null

  return (
    <figure id="movilidad-grafico" className="surface m-0 grid min-w-0 gap-4 p-4 sm:p-6 scroll-mt-16">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <figcaption className="surface-heading">Evolución mensual del haber</figcaption>
          {hasGuaranteed && (
            <button
              type="button"
              className="indices-chip"
              aria-pressed={showGuaranteed}
              data-active={showGuaranteed || undefined}
              onClick={() => setShowGuaranteed((v) => !v)}
            >
              Con mínimo garantizado
            </button>
          )}
        </div>
        <a href="#movilidad-detalle" className="text-xs font-semibold text-link underline">
          Ver importes y fuentes por mes
        </a>
      </div>

      <InteractiveLineChart
        periods={periods}
        series={series}
        gapBetween={judicial ? ['judicial', 'legal'] : undefined}
        markers={markers}
        ariaLabel="Gráfico de la evolución mensual. Usá las flechas para recorrer los meses."
        chartKey={`mob-${legal.periodo_base}-${legal.periodo_final}-${Boolean(judicial)}-${showGuaranteed}`}
        tooltipExtras={(idx) => {
          if (idx === 0) return [{ label: 'Punto de partida', value: 'Haber base' }]
          const legalMonth = legal.meses[idx - 1]
          const judicialMonth = judicial?.meses[idx - 1]
          const extras: { label: string; value: string }[] = []
          if (legalMonth) {
            extras.push({
              label: `Movilidad ${names.legalCorto.toLowerCase()}`,
              value: `${legalMonth.movilidad.replace('.', ',')} % · ${formulaNames[legalMonth.formula]}`,
            })
          }
          if (judicialMonth) {
            extras.push({
              label: `Movilidad ${names.judicialCorto.toLowerCase()}`,
              value: `${judicialMonth.movilidad.replace('.', ',')} % · ${formulaNames[judicialMonth.formula]}`,
            })
          }
          if (legalMonth?.bono_previsional && /[1-9]/.test(legalMonth.bono_previsional)) {
            extras.push({ label: 'Bono previsional', value: formatPesos(legalMonth.bono_previsional) })
          }
          if (legalMonth?.suplemento_smvm && /[1-9]/.test(legalMonth.suplemento_smvm)) {
            extras.push({ label: 'Suplemento 82 % SMVM', value: formatPesos(legalMonth.suplemento_smvm) })
          }
          if (legalMonth?.bonificacion_zona_austral && /[1-9]/.test(legalMonth.bonificacion_zona_austral)) {
            extras.push({ label: 'Zona austral', value: formatPesos(legalMonth.bonificacion_zona_austral) })
          }
          if (legalMonth?.haber_garantizado && legalMonth.haber_garantizado !== legalMonth.haber) {
            extras.push({ label: 'Mínimo garantizado', value: formatPesos(legalMonth.haber_garantizado) })
          }
          return extras
        }}
      />
    </figure>
  )
}
