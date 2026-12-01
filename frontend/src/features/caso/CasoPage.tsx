import { Link } from 'react-router'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import { CaseWizard } from './CaseWizard'
import { PublishedAmounts } from './PublishedAmounts'

export function CasoPage({ onCalculated }: {
  onCalculated: (calculation: InitialCalculation) => void
}) {
  return (
    <div className="grid min-w-0 gap-6">
      <section className="case-hero" aria-labelledby="main-heading">
        <div className="case-hero-content">
          <p className="case-hero-label">Haber inicial</p>
          <h1 id="main-heading" tabIndex={-1} className="case-hero-title">
            Carga del caso e historia laboral
          </h1>
          <p className="case-hero-copy">
            Cargá los datos del afiliado, sus servicios y remuneraciones para calcular el haber inicial.
          </p>
        </div>
      </section>

      <Link to="/retiro-invalidez" className="justify-self-start font-semibold text-teal-900 underline">
        Calcular retiro por invalidez
      </Link>

      <div className="case-workspace">
        <CaseWizard onCalculated={onCalculated} />
        <PublishedAmounts />
      </div>
    </div>
  )
}
