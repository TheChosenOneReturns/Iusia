import type { components } from '../../api/schema'
import { formatPesos } from '../../lib/format'

interface MoneyDisplayProps {
  amount: string | number
  className?: string
}

export function MoneyDisplay({ amount, className = '' }: MoneyDisplayProps) {
  return (
    <span className={`tabular-amount font-semibold text-slate-900 ${className}`.trim()}>
      {formatPesos(amount)}
    </span>
  )
}

interface NormBadgeProps {
  norma: string
  fuente?: string
  fuenteUrl?: string
}

export function NormBadge({ norma, fuente, fuenteUrl }: NormBadgeProps) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-teal-800/25 bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-950 min-h-6">
      <span>{norma}</span>
      {fuenteUrl?.startsWith('https://') ? (
        <a className="text-teal-900 underline" href={fuenteUrl}>{fuente ?? 'Consultar fuente'}</a>
      ) : fuente && <span className="text-teal-800">· {fuente}</span>}
    </span>
  )
}

interface StepTraceListProps {
  steps: readonly components['schemas']['Paso'][]
}

export function StepTraceList({ steps }: StepTraceListProps) {
  return (
    <ol role="list" className="grid gap-3 list-none p-0 m-0">
      {steps.map((step, index) => (
        <li
          key={`${step.paso}-${index}`}
          className="surface print-keep p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="m-0 font-semibold text-slate-900">
              <span className="me-2 inline-grid size-6 place-items-center rounded-full bg-teal-50 text-xs tabular-amount text-teal-950">{index + 1}</span>
              {step.paso}
            </p>
            {step.unidad === 'pesos' ? (
              <MoneyDisplay amount={step.valor} className="text-base" />
            ) : (
              <span className="tabular-amount font-semibold text-slate-900">
                {step.valor}{step.unidad === 'porcentaje' ? ' %' : step.unidad === 'anios' ? ' años' : ''}
              </span>
            )}
          </div>
          <p className="mt-1.5 mb-2 font-mono text-xs text-slate-700 break-words">
            {step.formula}
          </p>
          <NormBadge norma={step.norma} fuente={step.fuente} fuenteUrl={step.fuente_url} />
        </li>
      ))}
    </ol>
  )
}
