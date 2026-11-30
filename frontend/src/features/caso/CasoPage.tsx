import type { components } from '../../api/schema'
import { CaseWizard } from './CaseWizard'
import { PublishedAmounts } from './PublishedAmounts'

export function CasoPage({ onCalculated }: {
  onCalculated: (result: components['schemas']['HaberInicialResultado']) => void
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

      <div className="case-workspace">
        <CaseWizard onCalculated={onCalculated} />
        <PublishedAmounts />
      </div>
    </div>
  )
}
