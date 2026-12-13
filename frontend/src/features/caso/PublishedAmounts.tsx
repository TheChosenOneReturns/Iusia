import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ExternalLink, Landmark, RefreshCw } from 'lucide-react'
import { apiEnv, getLatestPublishedAmounts } from '../../api/client'
import type { components } from '../../api/schema'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'
import { CalculatingState, StateIllustration } from '../../components/ui/StateIllustration'

type Amounts = components['schemas']['Montos']

const amountRows = [
  ['haber_minimo', 'Haber mínimo', 'semibold'],
  ['haber_maximo', 'Haber máximo', 'medium'],
  ['pbu', 'Prestación Básica Universal (PBU)', 'medium'],
  ['puam', 'Pensión Universal para el Adulto Mayor (PUAM)', 'normal'],
  ['base_imponible_minima', 'Base imponible mínima', 'normal'],
  ['base_imponible_maxima', 'Base imponible máxima', 'normal'],
] as const satisfies ReadonlyArray<readonly [keyof Amounts, string, 'normal' | 'medium' | 'semibold']>

/** Montos que llegan con su propia norma: no integran el haber y se muestran aparte. */
const normedRows = [
  ['bono_previsional', 'Bono previsional (máximo del mes)'],
  ['smvm', 'Salario mínimo, vital y móvil'],
] as const satisfies ReadonlyArray<readonly [keyof Amounts, string]>

/**
 * Los montos del último mes publicado. `compact` (Inicio y la carga): tres cifras a la vista y la tabla
 * completa, con sus normas, a un clic. La v5 baja la densidad sin esconder la fuente (DESIGN.md §6).
 */
export function PublishedAmounts({ compact = false }: { compact?: boolean }) {
  const { data, error, isFetching, isPending, refetch } = useQuery({
    queryKey: ['montos-publicados', apiEnv.baseUrl],
    queryFn: ({ signal }) => getLatestPublishedAmounts(signal),
  })

  return (
    <section aria-labelledby="published-amounts-heading" className="surface grid min-w-0 gap-3.5 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><Landmark aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h2 id="published-amounts-heading" className="surface-heading m-0">Montos publicados</h2>
        </div>
        {data && (
          <StatusPill tone="official" className="tabular-amount">
            {formatPeriodo(data.periodo)}
          </StatusPill>
        )}
      </div>

      {isPending && (
        <CalculatingState label="Consultando los montos publicados" />
      )}

      {error && <StateIllustration name="sin-conexion" size={96} className="justify-self-center" />}
      <div role="status" className={error ? 'callout-banner is-danger text-xs' : 'sr-only'}>
        {error && (
          error instanceof TypeError || error instanceof SyntaxError
            ? 'No pudimos leer la respuesta de la API. Verificá que el servicio esté en ejecución.'
            : error.message
        )}
      </div>

      {error && (
        <button
          type="button"
          className="inline-flex min-h-9 items-center gap-1.5 justify-self-start rounded-lg border border-accent bg-paper px-3 py-1.5 text-xs font-semibold text-link hover:bg-teal-50 cursor-pointer"
          aria-disabled={isFetching}
          onClick={() => {
            if (!isFetching) void refetch()
          }}
        >
          <RefreshCw aria-hidden="true" size={13} />
          {isFetching ? 'Consultando…' : 'Reintentar consulta'}
        </button>
      )}

      {data && compact && (
        <dl className="montos-clave">
          <div>
            <dt>Haber mínimo</dt>
            <dd><MoneyDisplay amount={data.haber_minimo} weight="semibold" /></dd>
          </div>
          <div>
            <dt>Haber máximo</dt>
            <dd><MoneyDisplay amount={data.haber_maximo} weight="semibold" /></dd>
          </div>
          {data.movilidad && (
            <div>
              <dt>Movilidad del mes</dt>
              <dd className="tabular-amount">{data.movilidad.replace('.', ',')} %</dd>
            </div>
          )}
        </dl>
      )}

      {data && (() => {
        const body = (
          <div className="grid gap-3.5">
          <div className="data-table-wrap">
            <table className="data-table is-compact table-fixed">
              <caption className="sr-only">
                Período <time dateTime={data.periodo}>{formatPeriodo(data.periodo)}</time>
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="text-start">Concepto</th>
                  <th scope="col" className="w-[44%] text-end">Valor</th>
                </tr>
              </thead>
              <tbody>
                {amountRows.map(([key, label, weight]) => {
                  // La PUAM falta antes de 2016-07 (contrato T-94); el último mes publicado siempre la trae.
                  const amount = data[key]
                  if (!amount) return null
                  return (
                    <tr key={key}>
                      <th scope="row" className="text-start font-medium text-slate-800 whitespace-normal">
                        {label}
                      </th>
                      <td className="text-end whitespace-nowrap">
                        <MoneyDisplay amount={amount} weight={weight} />
                      </td>
                    </tr>
                  )
                })}
                {normedRows.map(([key, label]) => {
                  const item = data[key]
                  if (!item) return null
                  return (
                    <tr key={key}>
                      <th scope="row" className="text-start font-medium text-slate-800 whitespace-normal">
                        {label}
                        <span className="block text-xs font-normal text-slate-600">
                          {item.fuente_url.startsWith('https://') ? (
                            <a className="inline-flex items-center gap-1 underline" href={item.fuente_url}>
                              {item.norma}
                              <ExternalLink aria-hidden="true" size={11} className="shrink-0" />
                            </a>
                          ) : item.norma}
                        </span>
                      </th>
                      <td className="text-end whitespace-nowrap align-top">
                        <MoneyDisplay amount={item.monto} weight="normal" />
                      </td>
                    </tr>
                  )
                })}
                {data.movilidad && (
                  <tr>
                    <th scope="row" className="text-start font-medium text-slate-800">Movilidad</th>
                    <td className="text-end font-semibold tabular-amount text-teal-900 whitespace-nowrap">
                      {data.movilidad.replace('.', ',')} %
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="surface-recessed grid gap-1 p-3 text-xs text-slate-700">
            {data.ipc_referencia && (
              <p className="m-0">
                IPC de referencia <time dateTime={data.ipc_referencia} className="font-semibold tabular-amount">{formatPeriodo(data.ipc_referencia)}</time>.
              </p>
            )}
            <p className="m-0">
              {data.fuente_url?.startsWith('https://') ? (
                <a className="inline-flex items-center gap-1 font-semibold text-link underline" href={data.fuente_url}>
                  {data.norma}
                  <ExternalLink aria-hidden="true" size={12} className="shrink-0" />
                </a>
              ) : data.norma}
              {' · '}{data.fuente}
            </p>
          </div>
          </div>
        )
        return compact ? (
          <details className="montos-detalle">
            <summary className="montos-detalle-resumen">
              Todos los montos, con su norma
              <ChevronDown aria-hidden="true" size={15} className="montos-detalle-chevron" />
            </summary>
            {body}
          </details>
        ) : body
      })()}
    </section>
  )
}
