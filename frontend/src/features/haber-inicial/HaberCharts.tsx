import { useMemo } from 'react'
import type { components } from '../../api/schema'
import { InteractiveBarChart, type BarItem } from '../../components/ui/charts/InteractiveBarChart'
import { StackedComparisonChart, type ComparisonBarRow } from '../../components/ui/charts/StackedComparisonChart'
import { formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import type { FechasDeCese } from './fechasDeCese'

type HaberInicialResultado = components['schemas']['HaberInicialResultado']

const hasPositiveComponent = (result: HaberInicialResultado) => {
  const { pbu, pc, pap } = result.componentes
  return Number(pbu) > 0 || Number(pc) > 0 || Number(pap) > 0
}

export function HaberCompositionChart({ result }: { result: HaberInicialResultado }) {
  if (!hasPositiveComponent(result)) return null

  const { pbu, pc, pap } = result.componentes
  const rows: ComparisonBarRow[] = [
    {
      id: 'componentes',
      label: 'Composición sin topes (PBU + PC + PAP)',
      totalValue: result.haber_sin_topes,
      totalFormatted: formatPesos(result.haber_sin_topes),
      sublabel: `Haber inicial informado: ${formatPesos(result.haber_inicial)}`,
      segments: [
        { label: 'PBU', value: pbu, tone: 'official' },
        { label: 'PC', value: pc, tone: 'judicial' },
        { label: 'PAP', value: pap, tone: 'primary' },
      ],
    },
  ]

  return (
    <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:p-4">
      <StackedComparisonChart
        rows={rows}
        formatValue={formatPesos}
        markers={[
          { label: 'Haber mínimo', value: result.haber_minimo, tone: 'muted' },
          { label: 'Haber máximo', value: result.haber_maximo, tone: 'amber' },
        ]}
        ariaLabel="Composición proporcional de PBU, PC y PAP frente al haber mínimo y máximo"
      />
    </div>
  )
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

const esCero = (valor: string) => !/[1-9]/.test(valor)
const conSigno = (monto: string) => (monto.startsWith('-') || esCero(monto) ? formatPesos(monto) : `+${formatPesos(monto)}`)

export function FechasDeCeseChart({ resultado }: { resultado: FechasDeCese }) {
  const comparacion = formatPeriodo(resultado.periodo_comparacion)
  const items: BarItem[] = useMemo(
    () =>
      resultado.fechas.map((fecha) => {
        const estadoLabel = !fecha.cumple_requisitos
          ? 'No cumple requisitos'
          : fecha.mejor
            ? 'La que más paga'
            : fecha.cargada
              ? 'Fecha cargada'
              : 'Disponible'
        const variacionLabel = esCero(fecha.indice.variacion)
          ? 'Sin ajuste en el mes'
          : `+${fecha.indice.variacion.replace('.', ',')} %`

        return {
          id: fecha.fecha_cese,
          label: formatIsoDate(fecha.fecha_cese),
          shortLabel: formatIsoDate(fecha.fecha_cese).slice(0, 5),
          value: fecha.diferencia,
          status: !fecha.cumple_requisitos
            ? 'muted'
            : fecha.mejor
              ? 'best'
              : fecha.cargada
                ? 'current'
                : 'default',
          tooltipRows: [
            { label: `Haber en ${comparacion}`, value: formatPesos(fecha.haber_comparable) },
            { label: `Índice ${formatPeriodo(fecha.indice.periodo)}`, value: variacionLabel },
            { label: 'Estado', value: estadoLabel },
          ],
        }
      }),
    [resultado.fechas, comparacion],
  )

  if (items.length < 2) return null

  const hasBest = resultado.fechas.some((f) => f.mejor)
  const hasMore = resultado.fechas.some((f) => f.cumple_requisitos && !f.mejor && Number(f.diferencia) > 0)
  const hasLess = resultado.fechas.some((f) => f.cumple_requisitos && Number(f.diferencia) < 0)
  const hasUnmet = resultado.fechas.some((f) => !f.cumple_requisitos)

  return (
    <figure className="iusia-fechas-grafico m-0 grid gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <figcaption className="text-sm font-semibold text-slate-900">
          Diferencia mensual contra la fecha cargada (en {comparacion})
        </figcaption>
      </div>
      <InteractiveBarChart
        mode="divergent"
        items={items}
        formatValue={conSigno}
        heightClass="h-36 sm:h-44"
        ariaLabel={`Gráfico comparativo de diferencia mensual para ${items.length} fechas de cese respecto a la cargada. Usá las flechas para recorrer cada fecha.`}
        legend={[
          ...(hasBest ? [{ label: 'La que más paga', tone: 'primary' as const }] : []),
          ...(hasMore ? [{ label: 'Paga más que la cargada', tone: 'official' as const }] : []),
          ...(hasLess ? [{ label: 'Paga menos', tone: 'amber' as const }] : []),
          ...(hasUnmet ? [{ label: 'No cumple requisitos', tone: 'muted' as const, muted: true }] : []),
        ]}
      />
    </figure>
  )
}
