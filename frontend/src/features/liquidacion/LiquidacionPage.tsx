import { NormBadge } from '../../components/ui/TraceabilityPrimitives'

export function LiquidacionPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1
          id="main-heading"
          tabIndex={-1}
          className="display-heading"
        >
          Liquidación de sentencias de reajuste
        </h1>
        <p className="m-0 text-slate-700 prose-measure">
          Presentación mensual de haberes percibidos vs. reajustados, corte de prescripción bienal, intereses a tasa pasiva del BCRA y verificación del tope de confiscatoriedad.
        </p>
      </div>

      <section className="surface grid gap-4 p-4 sm:p-6">
        <h2 className="surface-heading m-0">
          Criterios previstos para la liquidación
        </h2>
        <p className="m-0 text-sm text-slate-700 prose-measure">
          La liquidación está en preparación. El cálculo usará los parámetros del fallo para determinar las diferencias mensuales y sus intereses.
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
