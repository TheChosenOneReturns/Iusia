import type { components } from '../../api/schema'
import { CaseWizard } from './CaseWizard'
import { PublishedAmounts } from './PublishedAmounts'

export function CasoPage({ onCalculated }: {
  onCalculated: (result: components['schemas']['HaberInicialResultado']) => void
}) {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1
          id="main-heading"
          tabIndex={-1}
          className="m-0 text-2xl sm:text-3xl font-bold text-slate-950 heading-balance"
        >
          Carga del caso e historia laboral
        </h1>
        <p className="m-0 text-slate-700 prose-measure">
          Cargá los datos del afiliado y revisá los períodos e importes antes de preparar la solicitud.
        </p>
      </div>

      <CaseWizard onCalculated={onCalculated} />
      <PublishedAmounts />
    </div>
  )
}
