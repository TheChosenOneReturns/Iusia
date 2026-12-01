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

      <nav aria-label="Otras prestaciones" className="flex flex-wrap gap-x-6 gap-y-2 font-semibold text-teal-900">
        <Link to="/retiro-invalidez" className="underline">Calcular retiro por invalidez</Link>
        <Link to="/pension" className="underline">Calcular pensión por fallecimiento</Link>
      </nav>

      <div className="case-workspace">
        <CaseWizard onCalculated={onCalculated} />
        <PublishedAmounts />
      </div>
    </div>
  )
}
