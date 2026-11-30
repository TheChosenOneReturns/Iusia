import { NormBadge } from '../../components/ui/TraceabilityPrimitives'

export function LiquidacionPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="m-0 text-xs font-semibold uppercase tracking-wider text-teal-800">
          Módulo F5 · POST /v1/liquidacion
        </p>
        <h1
          id="main-heading"
          tabIndex={-1}
          className="m-0 text-2xl sm:text-3xl font-bold text-slate-950 heading-balance"
        >
          Liquidación de sentencias de reajuste
        </h1>
        <p className="m-0 text-slate-700 prose-measure">
          Presentación mensual de haberes percibidos vs. reajustados, corte de prescripción bienal, intereses a tasa pasiva del BCRA y verificación del tope de confiscatoriedad.
        </p>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs grid gap-4">
        <h2 className="m-0 text-lg font-semibold text-slate-900">
          Parámetros jurisdiccionales soportados por contrato
        </h2>
        <p className="m-0 text-sm text-slate-700 prose-measure">
          La interfaz enviará los parámetros del fallo al endpoint <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">POST /v1/liquidacion</code> y renderizará las diferencias mensuales, intereses devengados y totales calculados íntegramente por el backend.
        </p>
        <div className="flex flex-wrap gap-2">
          <NormBadge norma="Ley 23.982 / Ley 18.037 art. 82 (prescripción bienal)" />
          <NormBadge norma="CSJN Spitale (Tasa Pasiva BCRA)" />
          <NormBadge norma="CSJN Actis Caporale (umbral 15 %)" />
        </div>
      </section>
    </div>
  )
}
