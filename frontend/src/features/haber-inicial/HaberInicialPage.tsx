import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { apiEnv } from '../../api/client'
import type { components } from '../../api/schema'
import { MoneyDisplay, StepTraceList } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'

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

export function HaberInicialPage({ result }: { result?: HaberInicialResultado }) {
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (result) heading.current?.focus()
  }, [result])

  return (
    <div className="grid min-w-0 gap-6">
      <div className="grid gap-2">
        <h1 id="main-heading" ref={heading} tabIndex={-1}
          className="m-0 scroll-mt-20 text-2xl sm:text-3xl font-bold text-slate-950 heading-balance"
        >
          Resultado y trazabilidad del haber inicial
        </h1>
        <Link to="/caso" className="justify-self-start font-medium text-teal-900 underline">
          Ir a la carga del caso
        </Link>
      </div>

      {result ? (
        <>
          {apiEnv.mode === 'mock' && (
            <p className="m-0 rounded-md bg-amber-50 p-3 text-sm text-amber-950">
              Resultado de demostración. Los importes corresponden al ejemplo fijo del contrato.
            </p>
          )}
          <section aria-labelledby="haber-total-heading"
            className="grid min-w-0 gap-4 rounded-xl border border-teal-900/20 bg-white p-4 shadow-2xs sm:p-6"
          >
            <div className="grid gap-2 border-b border-slate-200 pb-4">
              <h2 id="haber-total-heading" className="m-0 text-base font-semibold text-slate-800">
                Haber inicial bruto informado
              </h2>
              <MoneyDisplay amount={result.haber_inicial} className="text-2xl text-teal-950" />
              <p className="m-0 text-sm text-slate-700">
                Alta en <time dateTime={result.periodo_alta}>{formatPeriodo(result.periodo_alta)}</time> · Datos de{' '}
                <time dateTime={result.version_datos}>{formatPeriodo(result.version_datos)}</time>
              </p>
              <p className="m-0 text-sm font-medium text-slate-800">{topeAplicado[result.tope_aplicado]}</p>
            </div>
            <HaberBreakdown result={result} />
          </section>

          <section aria-labelledby="requisitos-heading"
            className="grid min-w-0 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6"
          >
            <h2 id="requisitos-heading" className="m-0 text-lg font-semibold text-slate-900">Requisitos</h2>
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
            {result.advertencias.length > 0 && (
              <div className="grid gap-2 rounded-md bg-amber-50 p-3 text-sm text-amber-950">
                <h3 className="m-0 font-semibold">Advertencias del cálculo</h3>
                <ul className="m-0 grid gap-1 ps-5">
                  {result.advertencias.map((advertencia, index) => <li key={index}>{advertencia}</li>)}
                </ul>
              </div>
            )}
          </section>

          <section aria-labelledby="trace-heading" className="grid min-w-0 gap-3">
            <h2 id="trace-heading" className="m-0 text-lg font-semibold text-slate-900">
              Trazabilidad del cálculo
            </h2>
            <StepTraceList steps={result.trazabilidad} />
          </section>
        </>
      ) : (
        <p className="m-0 text-slate-700">Completá la carga del caso y calculá el haber para ver el resultado.</p>
      )}
    </div>
  )
}
