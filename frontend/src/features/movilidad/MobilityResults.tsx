import { useEffect, useRef } from 'react'
import { apiEnv } from '../../api/client'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'
import { formulaNames } from '../../lib/courtIntervals'
import { ExportToolbar } from '../exportacion/ExportToolbar'
import { movementReport } from '../exportacion/reportData'
import { MobilityChart } from './MobilityChart'
import type { MovementResult } from './movementDraft'

const legalLabel = 'Criterio legal'
const judicialLabel = 'Con tramos de sentencia'

function MovementTotal({ label, data }: { label: string; data: MovementResult }) {
  return (
    <div className="surface grid min-w-0 content-start gap-2 p-5">
      <h3 className="m-0 text-sm font-semibold text-slate-700">{label}</h3>
      <MoneyDisplay amount={data.haber_final} className="break-words text-3xl text-teal-950" />
      <p className="m-0 text-sm text-slate-700">
        Haber al <time dateTime={data.periodo_final}>{formatPeriodo(data.periodo_final)}</time>
        {' · '}Variación acumulada <span className="whitespace-nowrap tabular-amount">{data.variacion_acumulada.replace('.', ',')} %</span>
      </p>
    </div>
  )
}

export function MobilityResults({ legal, judicial, focusResult }: {
  legal: MovementResult
  judicial?: MovementResult
  focusResult: boolean
}) {
  const title = useRef<HTMLHeadingElement>(null)
  const courtMonths = new Map(judicial?.meses.map((month) => [month.periodo, month]))
  const rows = legal.meses.flatMap((legalMonth) => {
    const courtMonth = courtMonths.get(legalMonth.periodo)
    const baseRow = { ...legalMonth, scenario: legalLabel }
    return courtMonth ? [baseRow, { ...courtMonth, scenario: judicialLabel }] : [baseRow]
  })

  useEffect(() => {
    if (focusResult && title.current) {
      title.current.focus({ preventScroll: true })
      title.current.scrollIntoView({ block: 'start' })
    }
  }, [focusResult, legal, judicial])

  return (
    <section aria-labelledby="movilidad-resultados" className="report-print grid min-w-0 gap-5">
      <div className="grid gap-2">
        <h2 ref={title} tabIndex={-1} id="movilidad-resultados" className="surface-heading m-0 scroll-mt-6">
          Resultado de movilidad
        </h2>
        <p className="m-0 text-sm text-slate-700">
          Haber de partida <MoneyDisplay amount={legal.haber_base} /> en{' '}
          <time dateTime={legal.periodo_base}>{formatPeriodo(legal.periodo_base)}</time>
          {' · '}Datos de <time dateTime={legal.version_datos}>{formatPeriodo(legal.version_datos)}</time>
        </p>
      </div>
      <ExportToolbar buildReport={() => movementReport(legal, judicial, apiEnv.mode === 'mock')} />
      {apiEnv.mode === 'mock' && (
        <p className="m-0 rounded-md bg-amber-50 p-3 text-sm text-amber-950">
          Resultado de demostración. Prism devuelve el ejemplo fijo del contrato para cada escenario.
        </p>
      )}
      <div className={judicial ? 'grid min-w-0 gap-4 sm:grid-cols-2' : 'grid min-w-0'}>
        <MovementTotal label={legalLabel} data={legal} />
        {judicial && <MovementTotal label={judicialLabel} data={judicial} />}
      </div>
      {rows.length > 0 ? (
        <>
          <MobilityChart legal={legal} judicial={judicial} />
          <section className="report-print surface grid min-w-0 gap-3 p-4 sm:p-6" aria-labelledby="movilidad-detalle">
            <h3 id="movilidad-detalle" tabIndex={-1} className="surface-heading m-0 scroll-mt-6">
              Detalle mensual de movilidad
            </h3>
            <div role="region" aria-label="Tabla mensual desplazable" tabIndex={0} className="print-scroll overflow-x-auto">
              <table className="w-full min-w-[30rem] border-collapse text-sm">
                <caption className="sr-only">Importes y fuentes por mes</caption>
                <thead className="border-b border-slate-300 text-slate-700">
                  <tr>
                    <th scope="col" className="p-2 text-start">Período</th>
                    <th scope="col" className="p-2 text-start">Fórmula, norma y fuente</th>
                    <th scope="col" className="p-2 text-end whitespace-nowrap">Movilidad</th>
                    <th scope="col" className="p-2 text-end">Haber</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {rows.map((row) => (
                    <tr key={row.periodo + row.scenario} className="align-top">
                      <th scope="row" className="p-2 text-start tabular-amount">
                        <time dateTime={row.periodo}>{formatPeriodo(row.periodo)}</time>
                        {judicial && <span className="block text-xs font-medium text-slate-600">{row.scenario}</span>}
                      </th>
                      <td className="p-2">
                        <p className="m-0 font-semibold">{formulaNames[row.formula]}</p>
                        <p className="m-0 text-slate-700">{row.norma}</p>
                        <p className="m-0 text-xs text-slate-600">{row.fuente}</p>
                      </td>
                      <td className="p-2 text-end whitespace-nowrap tabular-amount">{row.movilidad.replace('.', ',')} %</td>
                      <td className="p-2 text-end whitespace-nowrap"><MoneyDisplay amount={row.haber} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <p className="m-0 text-sm text-slate-700">El período base coincide con el período final.</p>
      )}
    </section>
  )
}
