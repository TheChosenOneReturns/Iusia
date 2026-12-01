import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export type StatusTone =
  | 'official'
  | 'judicial'
  | 'positive'
  | 'warning'
  | 'danger'
  | 'prescribed'
  | 'ink'

interface StatusPillProps {
  tone: StatusTone
  icon?: LucideIcon
  children: ReactNode
  className?: string
}

export function StatusPill({ tone, icon: Icon, children, className = '' }: StatusPillProps) {
  return (
    <span className={`status-pill tone-${tone} ${className}`.trim()}>
      {Icon && <Icon aria-hidden="true" size={13} strokeWidth={1.9} className="shrink-0" />}
      <span>{children}</span>
    </span>
  )
}
