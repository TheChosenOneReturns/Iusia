import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { regimeLabels, regimeText, scopeText, type RegimeDetail, type Scope } from './specialRegime'

/**
 * Lo que informa la API del régimen especial en el resultado del haber, del retiro o de la pensión. Cada importe es un
 * campo de la respuesta. El ancla es `${id}-sec`.
 */
export function RegimeSection({ id, as: Heading = 'h2', regimen, pill, titulo, details, nota }: {
  id: string
  /** El retiro y la pensión lo llevan dentro de su resultado, que ya tiene un `h2`. */
  as?: 'h2' | 'h3'
  regimen: keyof typeof regimeLabels
  pill?: string
  titulo?: readonly Scope[]
  details: RegimeDetail[]
  nota?: string
}) {
  return (
    <section id={id + '-sec'} className="surface print-keep grid min-w-0 gap-4 p-4 sm:p-6 scroll-mt-16"
      aria-labelledby={id + '-heading'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading id={id + '-heading'} className="surface-heading m-0">Régimen especial · {regimeLabels[regimen]}</Heading>
        {pill && <StatusPill tone="official">{pill}</StatusPill>}
      </div>
      {titulo && titulo.length > 0 && (
        <p className="callout-banner m-0">
          Título de ejecución: {scopeText(titulo)}. El resto del cálculo sigue la ley.
        </p>
      )}
      <dl className="m-0 grid gap-3.5 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {details.map(([label, value, kind]) => (
          <div key={label} className={kind === 'percent' ? 'verdict-kpi is-official' : 'verdict-kpi'}>
            <dt className="text-sm font-medium text-slate-600">{label}</dt>
            {kind === 'money'
              ? <dd className="m-0 text-base"><MoneyDisplay amount={String(value)} /></dd>
              : <dd className="m-0 text-base font-semibold tabular-amount text-slate-950">{regimeText(value, kind)}</dd>}
          </div>
        ))}
      </dl>
      {nota && <p className="m-0 text-sm text-slate-700">{nota}</p>}
    </section>
  )
}
