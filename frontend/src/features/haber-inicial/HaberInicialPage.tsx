import { ArrowLeft, ListChecks, Route } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { apiEnv } from '../../api/client'
import type { components } from '../../api/schema'
import { MoneyDisplay, StepTraceList } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'
import { criteria } from '../caso/caseDraft'
import { differentialDetails, differentialLabels } from '../caso/differentialRegime'
import { regimeAmounts, regimeLabels } from '../caso/specialRegime'
import { ExportToolbar } from '../exportacion/ExportToolbar'
import { initialReport } from '../exportacion/reportData'
import { comparisonAmounts, type InitialCalculation } from './initialCalculation'

type HaberInicialResultado = components['schemas']['HaberInicialResultado']

const topeAplicado = {
  ninguno: 'Sin ajuste por mínimo o máximo',
  minimo: 'Se aplicó el haber mínimo',
  maximo: 'Se aplicó el haber máximo',
}

function HaberBreakdown({ result }: { result: HaberInicialResultado }) {
  const { componentes, anios_computados } = result
  const rows = [
    ['Prestación Básica Universal (PBU)', '—', componentes.pbu],
    ['Prestación Compensatoria (PC)', anios_computados.pc, componentes.pc],
    ['Prestación Adicional por Permanencia (PAP)', anios_computados.pap, componentes.pap],
    ['Haber sin topes', anios_computados.total, result.haber_sin_topes],
    ['Haber mínimo', '—', result.haber_minimo],
    ['Haber máximo', '—', result.haber_maximo],
  ] as const

  return (
    <table className="w-full border-collapse text-sm">
      <caption className="pb-3 text-start font-semibold text-slate-900">
        Componentes y topes
      </caption>
      <thead className="border-b border-slate-300 text-slate-700">
        <tr>
          <th scope="col" className="pb-2 pe-2 text-start">Concepto</th>
          <th scope="col" className="pb-2 pe-2 text-end">Años</th>
          <th scope="col" className="pb-2 text-end">Importe</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {rows.map(([label, years, amount]) => (
          <tr key={label}>
            <th scope="row" className="py-2 pe-2 text-start font-medium">{label}</th>
            <td className="py-2 pe-2 text-end tabular-amount">{years}</td>
            <td className="py-2 text-end"><MoneyDisplay amount={amount} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function InitialComparison({ calculation }: { calculation: InitialCalculation }) {
  const { result, criterion, comparison } = calculation
  if (!criterion || !comparison?.result) return null
  const alternate = comparison.result

  return (
    <section className="surface grid min-w-0 gap-4 p-4 sm:p-6" aria-labelledby="comparacion-haber">
      <h2 id="comparacion-haber" className="surface-heading m-0">Comparación de criterios</h2>
      <div role="region" aria-labelledby="comparacion-haber-tabla" tabIndex={0}
        className="print-scroll min-w-0 overflow-auto"
      >
        <table className="w-full min-w-[20rem] border-collapse text-sm">
          <caption id="comparacion-haber-tabla" className="pb-3 text-start text-slate-700">
            Importes para la misma historia laboral
          </caption>
          <thead className="border-b border-slate-300 text-slate-700">
            <tr>
              <th scope="col" className="p-2 text-start">Concepto</th>
              <th scope="col" className="p-2 text-end">{criteria[criterion]}</th>
              <th scope="col" className="p-2 text-end">{criteria[comparison.criterion]}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {comparisonAmounts(result, alternate).map(([label, primary, alternative]) => (
              <tr key={label} className={label === 'Haber inicial bruto' ? 'bg-teal-50 font-semibold' : undefined}>
                <th scope="row" className="p-2 text-start">{label}</th>
                <td className="p-2 text-end whitespace-nowrap"><MoneyDisplay amount={primary} /></td>
                <td className="p-2 text-end whitespace-nowrap"><MoneyDisplay amount={alternative} /></td>
              </tr>
            ))}
            <tr>
              <th scope="row" className="p-2 text-start">Tope aplicado</th>
              <td className="p-2 text-end">{topeAplicado[result.tope_aplicado]}</td>
              <td className="p-2 text-end">{topeAplicado[alternate.tope_aplicado]}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function HaberInicialPage({ calculation }: { calculation?: InitialCalculation }) {
  const result = calculation?.result
  const criterion = calculation?.criterion
  const comparison = calculation?.comparison
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (result) heading.current?.focus()
  }, [result])

  return (
    <div className="report-print grid min-w-0 gap-6">
      <div className="grid gap-2">
        <h1 id="main-heading" ref={heading} tabIndex={-1}
          aria-describedby={comparison?.error ? 'comparison-error' : undefined}
          className="display-heading scroll-mt-5"
        >
          Resultado y trazabilidad del haber inicial
        </h1>
        <Link to="/caso" className="no-print inline-flex items-center gap-2 justify-self-start py-1 text-sm font-semibold text-teal-900 underline">
          <ArrowLeft aria-hidden="true" size={16} /> Ir a la carga del caso
        </Link>
      </div>

      {calculation && result ? (
        <>
          <ExportToolbar buildReport={() => initialReport(calculation, apiEnv.mode === 'mock')} />
          {apiEnv.mode === 'mock' && (
            <p className="m-0 rounded-md bg-amber-50 p-3 text-sm text-amber-950">
              Resultado de demostración. Los importes corresponden al ejemplo fijo del contrato.
            </p>
          )}
          {comparison?.error && (
            <p id="comparison-error" className="m-0 rounded-md bg-amber-50 p-3 text-sm text-amber-950">
              Comparación incompleta · {criteria[comparison.criterion]}. {comparison.error}
            </p>
          )}
          <section aria-labelledby="haber-total-heading"
            className="surface grid min-w-0 overflow-hidden"
          >
            <div className="result-primary grid gap-2">
              <h2 id="haber-total-heading" className="m-0 text-sm font-semibold text-inherit">
                Haber inicial bruto informado
              </h2>
              <MoneyDisplay amount={result.haber_inicial} className="result-total" />
              <p className="m-0 text-sm">
                Alta en <time dateTime={result.periodo_alta}>{formatPeriodo(result.periodo_alta)}</time> · Datos de{' '}
                <time dateTime={result.version_datos}>{formatPeriodo(result.version_datos)}</time>
                {criterion && apiEnv.mode === 'backend' && ' · ' + criteria[criterion]}
              </p>
              <p className="m-0 justify-self-start rounded-md border border-white/35 px-2 py-1 text-xs font-semibold">
                {topeAplicado[result.tope_aplicado]}
              </p>
            </div>
            <div className="p-4 sm:p-6">
              <HaberBreakdown result={result} />
            </div>
          </section>

          {result.regimen_especial && (
            <section className="surface print-keep grid min-w-0 gap-4 p-4 sm:p-6" aria-labelledby="haber-regime-heading">
              <h2 id="haber-regime-heading" className="surface-heading m-0">
                Régimen especial · {regimeLabels[result.regimen_especial.regimen]}
              </h2>
              <dl className="m-0 grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-slate-700">Porcentaje del régimen</dt>
                  <dd className="m-0 font-semibold tabular-amount">{result.regimen_especial.porcentaje.replace('.', ',')} %</dd>
                </div>
                {regimeAmounts(result.regimen_especial).map(([label, amount]) => (
                  <div key={label}>
                    <dt className="text-slate-700">{label}</dt>
                    <dd className="m-0"><MoneyDisplay amount={amount} /></dd>
                  </div>
                ))}
              </dl>
              {result.regimen_especial.suplemento === '0.00' && (
                <p className="m-0 text-sm text-slate-700">El haber general ya alcanza el importe del régimen especial.</p>
              )}
            </section>
          )}

          {result.regimen_diferencial && (
            <section className="surface print-keep grid min-w-0 gap-4 p-4 sm:p-6" aria-labelledby="haber-differential-heading">
              <h2 id="haber-differential-heading" className="surface-heading m-0">
                Régimen diferencial · {differentialLabels[result.regimen_diferencial.regimen]}
              </h2>
              <dl className="m-0 grid gap-4 text-sm sm:grid-cols-2">
                {differentialDetails(result.regimen_diferencial).map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-slate-700">{label}</dt>
                    <dd className="m-0 font-semibold tabular-amount">{String(value).replace('.', ',')}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <InitialComparison calculation={calculation} />

          <section aria-labelledby={result.requisitos.length > 0 ? 'requisitos-heading' : 'advertencias-haber'}
            className="surface grid min-w-0 gap-4 p-4 sm:p-6"
          >
            {result.requisitos.length > 0 && (
              <>
                <div className="flex items-center gap-3">
                  <span className="surface-icon"><ListChecks aria-hidden="true" size={19} strokeWidth={1.7} /></span>
                  <h2 id="requisitos-heading" className="surface-heading m-0">Requisitos</h2>
                </div>
                <ul className="m-0 grid gap-3 ps-5 text-sm">
                  {result.requisitos.map(({ requisito, cumple, detalle }, index) => (
                    <li key={index} className="text-slate-700">
                      <span className="font-semibold text-slate-900">{requisito} · </span>
                      <span className={cumple ? 'font-medium text-teal-900' : 'font-medium text-rose-900'}>
                        {cumple ? 'Cumple' : 'No cumple'}
                      </span>
                      <p className="m-0">{detalle}</p>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {result.advertencias.length > 0 && (
              <div className="grid gap-2 rounded-md bg-amber-50 p-3 text-sm text-amber-950">
                {result.requisitos.length > 0
                  ? <h3 className="m-0 font-semibold">Advertencias del cálculo</h3>
                  : <h2 id="advertencias-haber" className="m-0 font-semibold">Advertencias del cálculo</h2>}
                <ul className="m-0 grid gap-1 ps-5">
                  {result.advertencias.map((advertencia, index) => <li key={index}>{advertencia}</li>)}
                </ul>
              </div>
            )}
          </section>

          <section aria-labelledby="trace-heading" className="grid min-w-0 gap-3">
            <div className="flex items-center gap-3">
              <span className="surface-icon"><Route aria-hidden="true" size={19} strokeWidth={1.7} /></span>
              <h2 id="trace-heading" className="surface-heading m-0">Trazabilidad del cálculo</h2>
            </div>
            <StepTraceList steps={result.trazabilidad} />
          </section>
          {comparison?.result && (
            <section aria-labelledby="comparison-trace-heading" className="grid min-w-0 gap-3">
              <h2 id="comparison-trace-heading" className="surface-heading m-0">
                Trazabilidad · {criteria[comparison.criterion]}
              </h2>
              {comparison.result.advertencias.length > 0 && (
                <ul className="m-0 grid gap-1 rounded-md bg-amber-50 p-3 ps-8 text-sm text-amber-950">
                  {comparison.result.advertencias.map((warning, index) => <li key={index}>{warning}</li>)}
                </ul>
              )}
              <StepTraceList steps={comparison.result.trazabilidad} />
            </section>
          )}
        </>
      ) : (
        <p className="surface m-0 p-5 text-slate-700">Completá la carga del caso y calculá el haber para ver el resultado.</p>
      )}
    </div>
  )
}
