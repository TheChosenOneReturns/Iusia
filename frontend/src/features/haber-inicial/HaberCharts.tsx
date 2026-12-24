import type { components } from '../../api/schema'
import { StackedComparisonChart, type ComparisonBarRow } from '../../components/ui/charts/StackedComparisonChart'
import { formatPesos } from '../../lib/format'

type HaberInicialResultado = components['schemas']['HaberInicialResultado']

const hasPositiveComponent = (result: HaberInicialResultado) => {
  const { pbu, pc, pap } = result.componentes
  return Number(pbu) > 0 || Number(pc) > 0 || Number(pap) > 0
}

export function HaberCriteriaChart({
  primary,
  alternate,
  primaryLabel,
  altLabel,
  primaryIsJudicial,
}: {
  primary: HaberInicialResultado
  alternate: HaberInicialResultado
  primaryLabel: string
  altLabel: string
  primaryIsJudicial: boolean
}) {
  if (!hasPositiveComponent(primary) && !hasPositiveComponent(alternate)) return null

  const makeRow = (res: HaberInicialResultado, label: string, isJudicial: boolean): ComparisonBarRow => ({
    id: label,
    label,
    badge: isJudicial ? 'Judicial' : 'Oficial',
    badgeTone: isJudicial ? 'judicial' : 'official',
    highlight: Number(res.haber_inicial) >= Number((res === primary ? alternate : primary).haber_inicial),
    totalValue: res.haber_inicial,
    totalFormatted: formatPesos(res.haber_inicial),
    sublabel: `Sin topes ${formatPesos(res.haber_sin_topes)}`,
    segments: [
      { label: 'PBU', value: res.componentes.pbu, tone: 'official' },
      { label: 'PC', value: res.componentes.pc, tone: 'judicial' },
      { label: 'PAP', value: res.componentes.pap, tone: 'primary' },
    ],
  })

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:p-4">
      <StackedComparisonChart
        rows={[
          makeRow(primary, primaryLabel, primaryIsJudicial),
          makeRow(alternate, altLabel, !primaryIsJudicial),
        ]}
        formatValue={formatPesos}
        markers={[
          { label: 'Haber mínimo', value: primary.haber_minimo, tone: 'muted' },
          { label: 'Haber máximo', value: primary.haber_maximo, tone: 'amber' },
        ]}
        ariaLabel="Comparación gráfica por componentes entre el criterio oficial y el judicial"
      />
    </div>
  )
}
