import { useEffect, useRef } from 'react'
import type { components } from '../../api/schema'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatIsoDate, formatPeriodo } from '../../lib/format'
import { BenefitEvidence } from './BenefitMessages'
import { beneficiaryLabels, situationLabels } from './pensionDraft'

function percentage(value: string) {
  return value.replace('.', ',') + ' %'
}

export function PensionResult({ result }: { result: components['schemas']['PensionResultado'] }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [result])

  return (
    <section className="grid min-w-0 gap-5" aria-labelledby="pension-result">
      <div className="surface min-w-0 overflow-hidden">
        <div className="result-primary grid gap-2">
          <h2 id="pension-result" ref={heading} tabIndex={-1} className="m-0 scroll-mt-5 text-sm font-semibold text-inherit">
            Total de pensiones
          </h2>
          <MoneyDisplay className="result-total" amount={result.total_pensiones} />
          <p className="m-0 text-sm">
            Causante {situationLabels[result.situacion_causante].toLowerCase()} · Fallecimiento {formatIsoDate(result.fecha_fallecimiento)}
            {' · '}Alta {formatPeriodo(result.periodo_alta)} · Datos {formatPeriodo(result.version_datos)}
          </p>
        </div>
        <dl className="m-0 grid gap-4 p-4 sm:grid-cols-3 sm:p-6">
          <div><dt>Haber base del causante</dt><dd className="m-0"><MoneyDisplay amount={result.haber_base} /></dd></div>
          {result.ingreso_base !== undefined && (
            <div><dt>Ingreso base</dt><dd className="m-0"><MoneyDisplay amount={result.ingreso_base} /></dd></div>
          )}
          {result.meses_computados !== undefined && (
            <div><dt>Meses computados</dt><dd className="m-0 font-semibold">{result.meses_computados}</dd></div>
          )}
          <div><dt>Suma de porcentajes legales</dt><dd className="m-0 font-semibold">{percentage(result.porcentaje_legal_total)}</dd></div>
          <div><dt>Prorrata</dt><dd className="m-0 font-semibold">{result.prorrata_aplicada ? 'Aplicada' : 'Sin prorrata'}</dd></div>
          <div><dt>Haber mínimo de referencia</dt><dd className="m-0"><MoneyDisplay amount={result.haber_minimo} /></dd></div>
          <div><dt>Haber máximo de referencia</dt><dd className="m-0"><MoneyDisplay amount={result.haber_maximo} /></dd></div>
        </dl>
      </div>
      <div className="surface min-w-0 p-4 sm:p-6">
        <div role="region" aria-labelledby="pension-beneficiarios" tabIndex={0} className="print-scroll overflow-auto">
          <table className="w-full min-w-[41rem] border-collapse text-sm">
            <caption id="pension-beneficiarios" className="pb-3 text-start font-semibold text-slate-900">
              Importe y derecho por beneficiario
            </caption>
            <thead className="border-b border-slate-300 text-slate-700">
              <tr>
                <th scope="col" className="p-2 text-start">Beneficiario</th>
                <th scope="col" className="p-2 text-start">Derecho y fundamento</th>
                <th scope="col" className="p-2 text-end">Parte legal</th>
                <th scope="col" className="p-2 text-end">Parte aplicada</th>
                <th scope="col" className="p-2 text-end">Importe</th>
                <th scope="col" className="p-2 text-start">Fórmula</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {result.beneficiarios.map((person) => (
                <tr key={person.indice} className="align-top">
                  <th scope="row" className="p-2 text-start font-semibold break-words">
                    {person.etiqueta || beneficiaryLabels[person.tipo] + ' ' + (person.indice + 1)}
                    {person.etiqueta && <span className="block font-normal text-slate-600">{beneficiaryLabels[person.tipo]}</span>}
                  </th>
                  <td className="p-2">
                    <strong className={person.tiene_derecho ? 'text-teal-900' : 'text-rose-900'}>
                      {person.tiene_derecho ? 'Con derecho' : 'Sin derecho'}
                    </strong>
                    <p className="m-0">{person.detalle}</p>
                  </td>
                  <td className="p-2 text-end whitespace-nowrap tabular-amount">{percentage(person.porcentaje_legal)}</td>
                  <td className="p-2 text-end whitespace-nowrap tabular-amount">{percentage(person.porcentaje_aplicado)}</td>
                  <td className="p-2 text-end whitespace-nowrap"><MoneyDisplay amount={person.haber} /></td>
                  <td className="p-2">{person.formula}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <BenefitEvidence result={result} />
    </section>
  )
}
