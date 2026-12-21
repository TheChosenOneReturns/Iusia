import { useMemo, useState } from 'react'
import { StackedComparisonChart, type ComparisonBarRow } from '../../components/ui/charts/StackedComparisonChart'
import { formatPeriodo, formatPesos } from '../../lib/format'
import type { ComparativoResultado } from './comparativoDraft'

type ViewMode = 'retroactivo' | 'haber'

const esCero = (valor: string) => !/[1-9]/.test(valor)
const conSigno = (monto: string) => (monto.startsWith('-') || esCero(monto) ? formatPesos(monto) : `+${formatPesos(monto)}`)
const porcentaje = (valor: string) => `${valor.startsWith('-') || esCero(valor) ? '' : '+'}${valor.replace('.', ',')} %`

export function ComparativoChart({ resultado }: { resultado: ComparativoResultado }) {
  const [view, setView] = useState<ViewMode>('retroactivo')
  const disponibles = useMemo(() => resultado.escenarios.filter((e) => e.disponible), [resultado.escenarios])
  const hasta = formatPeriodo(resultado.periodo_hasta)

  const baseNombre = resultado.cobrado === 'estimado' ? resultado.escenarios[0]?.nombre : undefined

  const retroRows: ComparisonBarRow[] = useMemo(
    () =>
      disponibles.map((esc) => {
        const esMayor = esc.nombre === resultado.mayor_total
        const esBase = Boolean(baseNombre && esc.nombre === baseNombre)
        return {
          id: esc.nombre,
          label: esc.nombre,
          badge: esMayor ? 'Mayor retroactivo' : esBase ? 'Base estimada' : undefined,
          badgeTone: esMayor ? 'positive' : esBase ? (esc.criterio_actualizacion === 'oficial' ? 'official' : 'judicial') : undefined,
          highlight: esMayor,
          totalValue: esc.totales!.total,
          totalFormatted: formatPesos(esc.totales!.total),
          segments: [
            { label: 'Capital', value: esc.totales!.capital, tone: 'official' },
            { label: 'Intereses', value: esc.totales!.intereses, tone: 'judicial' },
          ],
          sublabel: esc.tope?.supera_umbral ? `Quita tope ${esc.tope.quita_maxima.replace('.', ',')} %` : undefined,
        }
      }),
    [disponibles, resultado.mayor_total, baseNombre],
  )

  const haberRows: ComparisonBarRow[] = useMemo(
    () =>
      disponibles.map((esc) => {
        const esMayor = esc.nombre === resultado.mayor_total
        const esBase = Boolean(baseNombre && esc.nombre === baseNombre)
        return {
          id: esc.nombre,
          label: esc.nombre,
          badge: esMayor ? 'Mayor retroactivo' : esBase ? 'Base estimada' : undefined,
          badgeTone: esMayor ? 'positive' : esBase ? (esc.criterio_actualizacion === 'oficial' ? 'official' : 'judicial') : undefined,
          highlight: esMayor,
          totalValue: esc.haber_final!,
          totalFormatted: formatPesos(esc.haber_final!),
          segments: [
            {
              label: `Haber en ${hasta}`,
              value: esc.haber_final!,
              tone: esMayor ? 'primary' : 'judicial',
            },
          ],
          sublabel: esc.diferencia_mensual
            ? `${conSigno(esc.diferencia_mensual)}${esc.diferencia_porcentual ? ` (${porcentaje(esc.diferencia_porcentual)})` : ''} vs ANSES`
            : undefined,
        }
      }),
    [disponibles, resultado.mayor_total, baseNombre, hasta],
  )

  const referenceLabel = baseNombre && baseNombre !== 'Cálculo legal'
    ? `Base estimada («${baseNombre}») en ${hasta}`
    : `Lo que pagó ANSES en ${hasta}`

  if (disponibles.length === 0) return null

  return (
    <div className="iusia-comparativo-grafico grid gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3 sm:p-4">
      <div className="indices-grafico-controles">
        <div role="group" aria-label="Vista comparativa de escenarios" className="segmented-group">
          <button type="button" className="segmented-btn" aria-pressed={view === 'retroactivo'} onClick={() => setView('retroactivo')}>
            Retroactivo (capital + intereses)
          </button>
          <button type="button" className="segmented-btn" aria-pressed={view === 'haber'} onClick={() => setView('haber')}>
            Haber en {hasta} vs ANSES
          </button>
        </div>
      </div>

      {view === 'retroactivo' ? (
        <StackedComparisonChart
          rows={retroRows}
          formatValue={formatPesos}
          legend={[
            { label: 'Capital', tone: 'official' },
            { label: 'Intereses', tone: 'judicial' },
          ]}
          ariaLabel="Comparación gráfica del retroactivo entre capital e intereses por escenario"
        />
      ) : (
        <StackedComparisonChart
          rows={haberRows}
          formatValue={formatPesos}
          referenceLine={{
            value: resultado.cobrado_final,
            label: referenceLabel,
            formatted: formatPesos(resultado.cobrado_final),
          }}
          ariaLabel={`Comparación gráfica del haber en ${hasta} por escenario frente a ANSES`}
        />
      )}
    </div>
  )
}
