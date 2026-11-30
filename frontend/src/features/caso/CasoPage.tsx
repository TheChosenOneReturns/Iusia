import { PublishedAmounts } from './PublishedAmounts'

export function CasoPage() {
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
          Consultá los valores del último período disponible para preparar el caso.
        </p>
      </div>

      <PublishedAmounts />
    </div>
  )
}
