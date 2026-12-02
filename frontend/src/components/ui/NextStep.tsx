import { ArrowRight } from 'lucide-react'
import { ShellLink } from '../layout/ShellLink'

/**
 * Siguiente paso del recorrido sobre papel (DESIGN.md §3.6). Lleva valores de la API tal como llegaron, por el
 * `state` de la navegación; el destino avisa qué recibió. En el veredicto en tinta se usa `.verdict-next`.
 */
export function NextStep({ to, state, label, hint }: { to: string; state?: unknown; label: string; hint: string }) {
  return (
    <div className="next-step no-print">
      <ShellLink to={to} state={state} className="next-step-link">
        {label} <ArrowRight aria-hidden="true" size={15} />
      </ShellLink>
      <span className="text-xs text-slate-600">{hint}</span>
    </div>
  )
}
