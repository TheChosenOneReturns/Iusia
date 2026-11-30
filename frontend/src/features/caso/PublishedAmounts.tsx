import { useQuery } from '@tanstack/react-query'
import { ExternalLink, Landmark } from 'lucide-react'
import { apiEnv, getLatestPublishedAmounts } from '../../api/client'
import type { components } from '../../api/schema'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'

type Amounts = components['schemas']['Montos']

const amountRows = [
  ['haber_minimo', 'Haber mínimo'],
  ['haber_maximo', 'Haber máximo'],
  ['pbu', 'Prestación Básica Universal (PBU)'],
  ['puam', 'Pensión Universal para el Adulto Mayor (PUAM)'],
  ['base_imponible_minima', 'Base imponible mínima'],
  ['base_imponible_maxima', 'Base imponible máxima'],
] as const satisfies ReadonlyArray<readonly [keyof Amounts, string]>

export function PublishedAmounts() {
  const { data, error, isFetching, isPending, refetch } = useQuery({
    queryKey: ['montos-publicados', apiEnv.baseUrl],
    queryFn: ({ signal }) => getLatestPublishedAmounts(signal),
  })

  return (
    <section aria-labelledby="published-amounts-heading" className="surface grid min-w-0 gap-4 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span className="surface-icon"><Landmark aria-hidden="true" size={19} strokeWidth={1.65} /></span>
        <h2 id="published-amounts-heading" className="surface-heading m-0">Montos publicados</h2>
      </div>
      {isPending && (
        <progress aria-label="Consultando los montos publicados" className="w-full accent-teal-800" />
      )}
      <div role="status" className={error ? 'text-sm text-rose-900' : 'sr-only'}>
        {error && (
          error instanceof TypeError || error instanceof SyntaxError
            ? 'No pudimos leer la respuesta de la API. Verificá que el servicio esté en ejecución.'
            : error.message
        )}
      </div>
      {error && (
        <button
          type="button"
          className="min-h-9 justify-self-start rounded-lg border border-teal-800 px-3 py-1 text-sm font-medium text-teal-900"
          aria-disabled={isFetching}
          onClick={() => {
            if (!isFetching) void refetch()
          }}
        >
          {isFetching ? 'Consultando…' : 'Reintentar consulta'}
        </button>
      )}
      {data && (
        <>
          <table className="w-full table-fixed border-collapse text-sm">
            <caption className="pb-3 text-start font-medium text-slate-700">
              Período <time dateTime={data.periodo}>{formatPeriodo(data.periodo)}</time>
            </caption>
            <thead className="border-b border-slate-300 text-slate-700">
              <tr>
                <th scope="col" className="pb-2 text-start font-semibold">Concepto</th>
                <th scope="col" className="w-[43%] pb-2 text-end font-semibold">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {amountRows.map(([key, label]) => (
                <tr key={key}>
                  <th scope="row" className="py-2 pe-2 text-start font-medium">{label}</th>
                  <td className="py-2 text-end">
                    <MoneyDisplay amount={data[key]} />
                  </td>
                </tr>
              ))}
              <tr>
                <th scope="row" className="py-2 pe-2 text-start font-medium">Movilidad</th>
                <td className="py-2 text-end tabular-amount">
                  {data.movilidad.replace('.', ',')} %
                </td>
              </tr>
            </tbody>
          </table>
          <div className="grid gap-1.5 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
            <p className="m-0">
              IPC de referencia <time dateTime={data.ipc_referencia}>{formatPeriodo(data.ipc_referencia)}</time>.
            </p>
            <p className="m-0">
              {data.fuente_url?.startsWith('https://') ? (
                <a className="inline-flex items-center gap-1.5 font-semibold text-teal-900 underline" href={data.fuente_url}>
                  {data.norma} <ExternalLink aria-hidden="true" size={13} className="shrink-0" />
                </a>
              ) : data.norma}
              {' · '}{data.fuente}
            </p>
          </div>
        </>
      )}
    </section>
  )
}
