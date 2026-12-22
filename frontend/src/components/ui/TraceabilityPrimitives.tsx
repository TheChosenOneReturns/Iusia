import { ExternalLink } from 'lucide-react'
import { formatPesos } from '../../lib/format'

export type MoneyWeight = 'normal' | 'medium' | 'semibold'

interface MoneyDisplayProps {
  amount: string | number
  weight?: MoneyWeight
  className?: string
}

const weightClasses: Record<MoneyWeight, string> = {
  normal: 'font-normal text-slate-700',
  medium: 'font-medium text-slate-900',
  semibold: 'font-semibold text-slate-950',
}

export function MoneyDisplay({ amount, weight = 'semibold', className = '' }: MoneyDisplayProps) {
  return (
    <span className={`tabular-amount ${weightClasses[weight]} ${className}`.trim()}>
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
    <span className="norma-insignia inline-flex flex-wrap items-center gap-1.5 rounded-md border border-accent/25 bg-accent-bg px-2.5 py-1 text-xs font-medium text-accent-text min-h-6">
      <span className="font-semibold">{norma}</span>
      {fuenteUrl?.startsWith('https://') ? (
        <>
          <span aria-hidden="true" className="text-accent/70">·</span>
          <a className="inline-flex items-center gap-1 text-link underline hover:text-link-hover" href={fuenteUrl}>
            {fuente ?? 'Consultar fuente'}
            <ExternalLink aria-hidden="true" size={11} className="shrink-0" />
          </a>
        </>
      ) : fuente && <span className="text-accent-text">· {fuente}</span>}
    </span>
  )
}
