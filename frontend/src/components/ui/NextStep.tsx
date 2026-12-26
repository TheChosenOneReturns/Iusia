import { ArrowRight } from 'lucide-react'
import { ShellLink } from '../layout/ShellLink'

/**
 * El paso que sigue, al pie de la placa del resultado (DESIGN.md §21.1bt). Lleva valores de la API tal como llegaron, por el
 * `state` de la navegación; el destino avisa qué recibió.
 */
export function NextStep({ to, state, label, hint }: { to: string; state?: unknown; label: string; hint: string }) {
  return (
    <div className="placa-sigue no-print">
      <ShellLink to={to} state={state} className="boton-principal is-on-ink">
        {label} <ArrowRight aria-hidden="true" size={16} />
      </ShellLink>
      <span className="placa-nota">{hint}</span>
    </div>
  )
}
