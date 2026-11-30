import { useQuery } from '@tanstack/react-query'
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
    <section className="grid min-w-0 gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-6">
      <h2 className="m-0 text-lg font-semibold text-slate-900">Montos publicados</h2>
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
          <table className="w-full border-collapse text-sm">
            <caption className="pb-3 text-start font-medium text-slate-700">
              Período <time dateTime={data.periodo}>{formatPeriodo(data.periodo)}</time>
            </caption>
            <thead className="border-b border-slate-300 text-slate-700">
              <tr>
                <th scope="col" className="pb-2 text-start">Concepto</th>
                <th scope="col" className="pb-2 text-end">Valor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {amountRows.map(([key, label]) => (
                <tr key={key}>
                  <th scope="row" className="py-2 pe-2 text-start font-medium">{label}</th>
                  <td className="py-2 text-end whitespace-nowrap">
                    <MoneyDisplay amount={data[key]} />
                  </td>
                </tr>
              ))}
              <tr>
                <th scope="row" className="py-2 pe-2 text-start font-medium">Movilidad</th>
                <td className="py-2 text-end tabular-amount whitespace-nowrap">
                  {data.movilidad.replace('.', ',')} %
                </td>
              </tr>
            </tbody>
          </table>
          <p className="m-0 text-sm text-slate-700">
            IPC de referencia <time dateTime={data.ipc_referencia}>{formatPeriodo(data.ipc_referencia)}</time>.
          </p>
          <p className="m-0 text-sm text-slate-700">
            {data.fuente_url?.startsWith('https://') ? (
              <a className="font-medium text-teal-900 underline" href={data.fuente_url}>{data.norma}</a>
            ) : data.norma}
            {' · '}{data.fuente}
          </p>
        </>
      )}
    </section>
  )
}
