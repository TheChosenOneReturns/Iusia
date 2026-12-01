import { useEffect, useRef } from 'react'
import { apiEnv } from '../../api/client'
import { MoneyDisplay, StepTraceList } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'
import { ExportToolbar } from '../exportacion/ExportToolbar'
import { liquidationReport } from '../exportacion/reportData'
import type { LiquidationResult } from './liquidationDraft'

const columns = [
  'Período', 'Percibido', 'Reajustado', 'Diferencia', 'Coeficiente de interés', 'Intereses', 'Total', 'Condición',
]

function MonthlyDifferences({ months }: { months: LiquidationResult['meses'] }) {
  return (
    <section aria-labelledby="liquidacion-detalle" className="report-print surface grid min-w-0 gap-3 p-4 sm:p-6">
      <h3 id="liquidacion-detalle" className="surface-heading m-0">Detalle mensual de liquidación</h3>
      <div role="region" aria-label="Tabla mensual desplazable" tabIndex={0} className="print-scroll overflow-x-auto">
        <table className="w-full min-w-[45rem] border-collapse text-sm">
          <caption className="sr-only">Importes de la liquidación por mes</caption>
          <thead className="border-b border-slate-300 text-slate-700">
            <tr>{columns.map((label, index) => (
              <th key={label} scope="col" className={`p-2 ${index === 0 || index === columns.length - 1 ? 'text-start' : 'text-end'}`}>
                {label}
              </th>
            ))}</tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {months.map((month) => (
              <tr key={month.periodo} className="align-top">
                <th scope="row" className="p-2 text-start tabular-amount">
                  <time dateTime={month.periodo}>{formatPeriodo(month.periodo)}</time>
                </th>
                <td className="p-2 text-end whitespace-nowrap"><MoneyDisplay amount={month.haber_cobrado} /></td>
                <td className="p-2 text-end whitespace-nowrap"><MoneyDisplay amount={month.haber_reajustado} /></td>
                <td className="p-2 text-end whitespace-nowrap"><MoneyDisplay amount={month.diferencia} /></td>
                <td className="p-2 text-end whitespace-nowrap tabular-amount">{month.coeficiente_interes.replace('.', ',')}</td>
                <td className="p-2 text-end whitespace-nowrap"><MoneyDisplay amount={month.interes} /></td>
                <td className="p-2 text-end whitespace-nowrap"><MoneyDisplay amount={month.total} /></td>
                <td className="p-2 text-slate-700">
                  {month.prescripto && <span className="block font-medium">Prescripto</span>}
                  {month.tope_aplicado && <span className="block">Tope aplicado</span>}
                  {!month.prescripto && !month.tope_aplicado && 'Vigente'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function LiquidationResults({ result }: { result: LiquidationResult }) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    title.current?.focus({ preventScroll: true })
    title.current?.scrollIntoView({ block: 'start' })
  }, [result])

  return (
    <section aria-labelledby="liquidacion-resultado" className="report-print grid min-w-0 gap-5">
      <h2 id="liquidacion-resultado" ref={title} tabIndex={-1} className="surface-heading m-0 scroll-mt-6">
        Resultado de liquidación
      </h2>
      <ExportToolbar buildReport={() => liquidationReport(result, apiEnv.mode === 'mock')} />
      {apiEnv.mode === 'mock' && (
        <p className="m-0 rounded-md bg-amber-50 p-3 text-sm text-amber-950">
          Resultado de demostración. Prism devuelve un ejemplo con un coeficiente de interés ilustrativo.
        </p>
      )}
      <div className="surface overflow-hidden">
        <div className="result-primary grid gap-2">
          <h3 className="m-0 text-sm font-semibold">Total de liquidación</h3>
          <MoneyDisplay amount={result.totales.total} className="result-total" />
          <p className="m-0 text-sm">
            Datos de <time dateTime={result.version_datos}>{formatPeriodo(result.version_datos)}</time>
          </p>
        </div>
        <dl className="m-0 grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
          <div>
            <dt className="text-sm text-slate-700">Capital</dt>
            <dd className="m-0 text-lg"><MoneyDisplay amount={result.totales.capital} /></dd>
          </div>
          <div>
            <dt className="text-sm text-slate-700">Intereses</dt>
            <dd className="m-0 text-lg"><MoneyDisplay amount={result.totales.intereses} /></dd>
          </div>
        </dl>
      </div>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <section className="surface grid min-w-0 content-start gap-2 p-4 sm:p-5">
          <h3 className="m-0 font-semibold text-slate-900">Corte de prescripción</h3>
          <p className="m-0 text-sm text-slate-700">
            Primer período vigente <time className="font-semibold tabular-amount" dateTime={result.prescripcion.periodo_desde}>
              {formatPeriodo(result.prescripcion.periodo_desde)}
            </time>
          </p>
          <p className="m-0 text-sm text-slate-700">{result.prescripcion.criterio}</p>
        </section>
        <section className="surface grid min-w-0 content-start gap-2 p-4 sm:p-5">
          <h3 className="m-0 font-semibold text-slate-900">Tope del haber máximo</h3>
          <p className="m-0 text-sm text-slate-700">
            {result.tope.aplicado ? 'Aplica el tope' : 'Tope sin aplicar'}
            {' · '}Quita máxima <span className="font-semibold tabular-amount">{result.tope.quita_maxima.replace('.', ',')} %</span>
          </p>
          {result.tope.supera_umbral && <p className="m-0 text-sm font-semibold text-amber-950">La quita alcanza el umbral informado por el motor.</p>}
        </section>
      </div>
      {result.advertencias.length > 0 && (
        <section className="grid gap-2 rounded-lg bg-amber-50 p-4 text-sm text-amber-950">
          <h3 className="m-0 font-semibold">Advertencias de la liquidación</h3>
          <ul className="m-0 grid gap-1 ps-5">
            {result.advertencias.map((warning, index) => <li key={index}>{warning}</li>)}
          </ul>
        </section>
      )}
      <MonthlyDifferences months={result.meses} />
      <section aria-labelledby="liquidacion-trazabilidad" className="grid min-w-0 gap-3">
        <h3 id="liquidacion-trazabilidad" className="surface-heading m-0">Trazabilidad de la liquidación</h3>
        <StepTraceList steps={result.trazabilidad} />
      </section>
    </section>
  )
}
