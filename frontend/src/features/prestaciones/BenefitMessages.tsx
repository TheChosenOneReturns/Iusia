import type { components } from '../../api/schema'
import { apiEnv } from '../../api/client'
import { StepTraceList } from '../../components/ui/TraceabilityPrimitives'

export const submitBenefit = 'inline-flex min-h-12 items-center justify-center rounded-lg bg-teal-900 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60'

export function BenefitMessages({ error, failed }: { error?: components['schemas']['Error']; failed: boolean }) {
  if (!error && !failed) return null
  return (
    <div role="alert" className="grid gap-2 rounded-md bg-rose-50 p-3 text-sm text-rose-900">
      <p className="m-0 font-semibold">{error?.mensaje ?? 'No pudimos obtener el resultado. Verificá la conexión al motor y volvé a calcular.'}</p>
      {!!error?.detalles?.length && (
        <ul className="m-0 grid gap-1 ps-5">
          {error.detalles.map(({ campo, problema }, index) => <li key={index}>{campo} · {problema}</li>)}
        </ul>
      )}
    </div>
  )
}

export function BenefitEvidence({ result }: {
  result: { advertencias: string[]; trazabilidad: components['schemas']['Paso'][] }
}) {
  return (
    <>
      {apiEnv.mode === 'mock' && (
        <p className="m-0 rounded-md bg-amber-50 p-3 text-sm text-amber-950">
          Resultado de demostración. Los importes corresponden a un ejemplo fijo del contrato.
        </p>
      )}
      {result.advertencias.length > 0 && (
        <section className="grid gap-2 rounded-md bg-amber-50 p-3 text-sm text-amber-950" aria-labelledby="benefit-warnings">
          <h3 id="benefit-warnings" className="m-0 font-semibold">Advertencias del cálculo</h3>
          <ul className="m-0 grid gap-1 ps-5">
            {result.advertencias.map((warning, index) => <li key={index}>{warning}</li>)}
          </ul>
        </section>
      )}
      <section className="grid min-w-0 gap-3" aria-labelledby="benefit-trace">
        <h3 id="benefit-trace" className="surface-heading m-0">Trazabilidad del cálculo</h3>
        <StepTraceList steps={result.trazabilidad} />
      </section>
    </>
  )
}
