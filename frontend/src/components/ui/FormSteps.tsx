import '../../styles/formularios.css'
import { Check } from 'lucide-react'

/**
 * Los pasos de un formulario largo (DESIGN.md §12.2): un paso a la vez, con los hechos tildados. Usa la misma pieza
 * que el wizard de la carga.
 */
export function FormSteps({ labels, current, label }: { labels: readonly string[]; current: number; label: string }) {
  return (
    <div className="wizard-steps-wrap">
      <ol role="list" aria-label={label} className="wizard-steps form-steps">
        {labels.map((text, index) => (
          <li key={text} aria-current={index === current ? 'step' : undefined}
            className={index < current ? 'wizard-step is-complete' : 'wizard-step'}>
            {/* El mismo renglón que en la carga; acá no se toca. */}
            <span className="wizard-step-btn">
              <span className="wizard-step-number" aria-hidden="true" data-pluma={index < current ? 'tilda' : undefined}>
                {index < current ? <Check size={14} strokeWidth={2.5} /> : index + 1}
              </span>
              <span className="wizard-step-label">{text}{index < current && <span className="sr-only">, completo</span>}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
