import { useMutation } from '@tanstack/react-query'
import { ArrowRight, ExternalLink } from 'lucide-react'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { z } from 'zod'
import { apiClient, apiEnv } from '../../api/client'
import type { components } from '../../api/schema'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { NoDataNotice } from '../../components/ui/NoDataNotice'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { isNoData } from '../../lib/apiErrors'
import { useCaseField } from '../../lib/caso/caseStore'
import { contractMonth } from '../../lib/contractFields'
import { formatPeriodo } from '../../lib/format'
import { CaseInput } from '../caso/CaseFields'
import { erroresPorCampo } from '../../lib/erroresPorCampo'

export type Amounts = components['schemas']['Montos']
type ApiError = components['schemas']['Error']
type Norm = components['schemas']['NormaDeMonto']

/** Los montos con su propia norma en `normas` (contrato T-94), en el orden de las resoluciones. */
const periodAmountRows = [
  ['haber_minimo', 'Haber mínimo'],
  ['haber_maximo', 'Haber máximo'],
  ['pbu', 'Prestación Básica Universal (PBU)'],
  ['puam', 'Pensión Universal para el Adulto Mayor (PUAM)'],
  ['base_imponible_minima', 'Base imponible mínima'],
  ['base_imponible_maxima', 'Base imponible máxima'],
] as const satisfies ReadonlyArray<readonly [keyof Amounts['normas'], string]>

const periodSchema = z.object({ periodo: contractMonth })

/** En el modo demostración, Prism devuelve el ejemplo del contrato de los meses que tienen uno. */
const mockExamples: Record<string, string> = { '2020-04': 'abril_2020', '2005-09': 'septiembre_2005' }

const submitButton =
  'inline-flex min-h-12 items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover aria-disabled:opacity-60'

/**
 * «Montos de un período» (DESIGN.md §11.16, contrato T-94): el haber mínimo y el máximo, la PBU, la PUAM y las bases
 * imponibles que rigen en un mes desde abril 1995, cada uno con su norma y desde cuándo rige. La pantalla no calcula:
 * muestra lo que informa `GET /v1/montos/{periodo}`.
 */
export function AmountsByPeriod() {
  const [periodo, setPeriodo] = useCaseField('calculadoras.montos', '')
  const [saved, setSaved] = useCaseField<Amounts | undefined>('calculadoras.montos.resultado', undefined)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const validation = useRef<HTMLDivElement>(null)
  const query = useMutation({
    mutationFn: (value: string) => {
      const example = apiEnv.mode === 'mock' ? mockExamples[value] : undefined
      return apiClient.GET('/v1/montos/{periodo}', {
        params: { path: { periodo: value } },
        ...(example ? { headers: { Prefer: `example=${example}` } } : {}),
      })
    },
    gcTime: 0,
    onSuccess: ({ data }) => { if (data) setSaved(data) },
  })
  const result = query.data?.data ?? (query.isIdle ? saved : undefined)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (query.isPending) return
    const parsed = periodSchema.safeParse({ periodo })
    if (!parsed.success) {
      query.reset()
      setErrors(erroresPorCampo(parsed.error.issues))
      requestAnimationFrame(() => validation.current?.focus())
      return
    }
    setErrors({})
    query.mutate(parsed.data.periodo)
  }

  return (
    <>
      <form className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6" method="get" noValidate onSubmit={submit} aria-labelledby="calc-montos">
        <div className="grid gap-1">
          <h2 id="calc-montos" className="surface-heading m-0">Montos de un período</h2>
          <p className="m-0 text-sm text-slate-700 prose-measure">
            El haber mínimo y el máximo, la PBU, la PUAM y las bases imponibles que regían en un mes, desde abril 1995, cada
            uno con la norma que lo fija y desde cuándo rige.
          </p>
        </div>
        {Object.keys(errors).length > 0 && <ErrorSummary ref={validation} errors={errors} title="Revisá este campo antes de consultar" />}
        <fieldset disabled={query.isPending} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <legend className="sr-only">Período</legend>
          <CaseInput id="calc-montos-periodo" label="Período" type="month" required min="1995-04"
            hint="Desde abril 1995 hasta el último mes publicado." value={periodo} error={errors.periodo}
            onChange={setPeriodo} />
        </fieldset>
        <AmountsMessage error={query.data?.error} failed={query.isError || (query.isSuccess && !result)} />
        <div className="flex justify-end">
          <button type="submit" className={submitButton} aria-disabled={query.isPending}>
            {query.isPending ? 'Consultando…' : 'Consultar montos'} <ArrowRight aria-hidden="true" size={16} />
          </button>
        </div>
      </form>
      {result && <PeriodAmounts amounts={result} />}
    </>
  )
}

function AmountsMessage({ error, failed }: { error?: ApiError; failed: boolean }) {
  const message = error?.mensaje ?? (failed ? 'No pudimos consultar los montos. Verificá la conexión y volvé a intentar.' : undefined)
  return (
    <div role="status" className={!message ? 'sr-only' : isNoData(error) ? 'no-data-region' : 'callout-banner is-danger'}>
      {message && isNoData(error) && (
        <NoDataNotice suggestion="Elegí un mes desde abril 1995 hasta el último mes con resolución de ANSES.">
          <p className="m-0">{message}</p>
        </NoDataNotice>
      )}
      {message && !isNoData(error) && <p className="m-0 font-semibold">{message}</p>}
      <CodigoSolicitud error={error} />
    </div>
  )
}

function NormLink({ norma, url }: { norma: string; url: string }) {
  if (!url.startsWith('https://')) return <>{norma}</>
  return (
    <a className="inline-flex items-baseline gap-1 text-link underline" href={url}>
      <span>{norma}</span>
      <ExternalLink aria-hidden="true" size={11} className="shrink-0 self-center" />
    </a>
  )
}

function Since({ since }: { since?: string }) {
  return since ? <time dateTime={since}>{formatPeriodo(since)}</time> : <span className="text-slate-500">—</span>
}

/** Una fila de la tabla. En el teléfono, la norma y el «Rige desde» van debajo del concepto. */
function Row({ label, detail, amount, norm }: { label: string; detail?: ReactNode; amount: ReactNode; norm?: { norma: string; url: string; since?: string } }) {
  return (
    <tr>
      <th scope="row" className="text-start align-top font-medium text-slate-800 whitespace-normal">
        {label}
        {detail && <span className="block text-xs font-normal text-slate-600">{detail}</span>}
        {norm && (
          <span className="mt-1 grid gap-0.5 text-xs font-normal text-slate-700 sm:hidden">
            <NormLink norma={norm.norma} url={norm.url} />
            {norm.since && <span>Rige desde <Since since={norm.since} /></span>}
          </span>
        )}
      </th>
      <td className="text-end whitespace-nowrap align-top">{amount}</td>
      <td className="hidden text-start whitespace-normal align-top text-sm sm:table-cell">{norm && <NormLink norma={norm.norma} url={norm.url} />}</td>
      <td className="hidden text-end whitespace-nowrap align-top tabular-amount sm:table-cell"><Since since={norm?.since} /></td>
    </tr>
  )
}

const fromNorm = ({ norma, fuente_url, vigente_desde }: Norm) => ({ norma, url: fuente_url, since: vigente_desde })

/** Los montos de un mes tal como los informa la API, con la norma y el primer mes de cada uno. */
export function PeriodAmounts({ amounts }: { amounts: Amounts }) {
  const month = formatPeriodo(amounts.periodo)
  return (
    <section aria-labelledby="calc-resultado-montos" className="grid min-w-0 gap-5">
      <h2 id="calc-resultado-montos" className="surface-heading m-0 text-xl">
        Montos de <time dateTime={amounts.periodo} className="tabular-amount">{month}</time>
      </h2>
      {apiEnv.mode === 'mock' && (
        <p className="callout-banner is-warning m-0 font-medium">Resultado de demostración: los importes son los de un ejemplo fijo.</p>
      )}
      <div className="surface overflow-hidden">
        <dl className="verdict-kpis m-0 border-0 sm:grid-cols-3">
          <div className="verdict-kpi">
            <dt className="text-xs font-medium text-slate-600">Haber mínimo</dt>
            <dd className="m-0 text-lg"><MoneyDisplay amount={amounts.haber_minimo} weight="semibold" /></dd>
          </div>
          <div className="verdict-kpi">
            <dt className="text-xs font-medium text-slate-600">Haber máximo</dt>
            <dd className="m-0 text-lg"><MoneyDisplay amount={amounts.haber_maximo} weight="semibold" /></dd>
          </div>
          <div className="verdict-kpi">
            <dt className="text-xs font-medium text-slate-600">PBU</dt>
            <dd className="m-0 text-lg"><MoneyDisplay amount={amounts.pbu} weight="semibold" /></dd>
          </div>
        </dl>
      </div>
      {!!amounts.notas?.length && (
        <div className="callout-banner m-0 text-sm">
          <ul className="m-0 grid gap-1 ps-5">{amounts.notas.map((nota) => <li key={nota}>{nota}</li>)}</ul>
        </div>
      )}
      <div className="surface table-card min-w-0 p-4 sm:p-6">
        <div className="data-table-wrap">
          <table className="data-table">
            <caption className="px-3 pt-3 pb-2.5 text-start text-sm font-semibold text-slate-900">
              Los montos que rigen en {month}, con su norma
            </caption>
            <thead>
              <tr>
                <th scope="col" className="text-start">Concepto</th>
                <th scope="col" className="text-end">Monto</th>
                <th scope="col" className="hidden text-start sm:table-cell">Norma</th>
                <th scope="col" className="hidden text-end sm:table-cell">Rige desde</th>
              </tr>
            </thead>
            <tbody>
              {periodAmountRows.map(([key, label]) => {
                const amount = amounts[key]
                const norm = amounts.normas[key]
                if (!amount || !norm) return null
                return <Row key={key} label={label} amount={<MoneyDisplay amount={amount} weight="medium" />} norm={fromNorm(norm)} />
              })}
              {amounts.movilidad && (
                <Row label="Movilidad del mes"
                  detail={amounts.ipc_referencia && <>IPC de <time dateTime={amounts.ipc_referencia}>{formatPeriodo(amounts.ipc_referencia)}</time></>}
                  amount={<span className="font-semibold tabular-amount">{amounts.movilidad.replace('.', ',')} %</span>}
                  norm={{ norma: amounts.norma, url: amounts.fuente_url ?? '', since: amounts.periodo }} />
              )}
              {amounts.bono_previsional && (
                <Row label="Bono previsional (máximo del mes)" amount={<MoneyDisplay amount={amounts.bono_previsional.monto} weight="normal" />}
                  norm={{ norma: amounts.bono_previsional.norma, url: amounts.bono_previsional.fuente_url }} />
              )}
              {amounts.smvm && (
                <Row label="Salario mínimo, vital y móvil" amount={<MoneyDisplay amount={amounts.smvm.monto} weight="normal" />}
                  norm={{ norma: amounts.smvm.norma, url: amounts.smvm.fuente_url }} />
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="m-0 text-xs text-slate-700">
        <NormLink norma={amounts.norma} url={amounts.fuente_url ?? ''} />{' · '}{amounts.fuente}
      </p>
    </section>
  )
}
