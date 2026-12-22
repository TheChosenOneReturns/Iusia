import { AlertCircle, AlertTriangle, Route } from 'lucide-react'
import { apiEnv } from '../../api/client'
import type { components } from '../../api/schema'
import { CriteriosAplicados } from '../../components/ui/CriteriosAplicados'
import { StepTraceList } from '../../components/ui/TraceabilityPrimitives'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { DatosRechazados } from '../../components/ui/DatosRechazados'
import { NoDataNotice } from '../../components/ui/NoDataNotice'
import { isNoData } from '../../lib/apiErrors'
import { mensajeLegible } from '../../lib/erroresDelMotor'

export const submitBenefit =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-on-primary shadow-xs hover:bg-primary-hover cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-colors'

export function BenefitMessages({ error, failed, nombres, puedeCorregir, onCorregir }: {
  error?: components['schemas']['Error']
  failed: boolean
  nombres?: Record<string, string>
  /** Los campos que muestra el formulario (E1-07). */
  puedeCorregir: readonly string[]
  onCorregir: (campo: string, problema: string) => void
}) {
  if (!error && !failed) return null
  if (isNoData(error)) {
    return (
      <div role="alert" className="no-data-region">
        <NoDataNotice suggestion="Revisá la fecha, o informá el ingreso base para calcular en modo simulación.">
          <p className="m-0">{error?.mensaje}</p>
          <CodigoSolicitud error={error} />
        </NoDataNotice>
      </div>
    )
  }
  return (
    <div role="alert" className="callout-banner is-danger">
      <div className="flex items-center gap-2">
        <AlertCircle aria-hidden="true" size={16} className="shrink-0" />
        <p className="m-0 font-semibold">
          {error ? mensajeLegible(error.mensaje) : 'No pudimos obtener el resultado. Lo que cargaste sigue acá: verificá la conexión y volvé a calcular.'}
        </p>
      </div>
      <DatosRechazados error={error} nombres={nombres} puedeCorregir={puedeCorregir} onCorregir={onCorregir} />
      <CodigoSolicitud error={error} />
    </div>
  )
}

export function BenefitEvidence({ result }: {
  result: {
    advertencias: string[]
    trazabilidad: components['schemas']['Paso'][]
    criterios?: components['schemas']['CriteriosAplicados']
  }
}) {
  return (
    <>
      {apiEnv.mode === 'mock' && (
        <div className="callout-banner is-warning m-0">
          <p className="m-0 font-medium">
            Resultado de demostración. Los importes corresponden a un ejemplo fijo del contrato.
          </p>
        </div>
      )}
      {result.advertencias.length > 0 && (
        <section id="benefit-warnings-section" className="callout-banner is-warning scroll-mt-16" aria-labelledby="benefit-warnings">
          <div className="flex items-center gap-2">
            <AlertTriangle aria-hidden="true" size={16} className="shrink-0" />
            <h3 id="benefit-warnings" className="m-0 text-sm font-semibold">Advertencias del cálculo</h3>
          </div>
          <ul className="m-0 grid gap-1 ps-5">
            {result.advertencias.map((warning, index) => <li key={index}>{warning}</li>)}
          </ul>
        </section>
      )}
      <section className="grid min-w-0 gap-3 scroll-mt-16" aria-labelledby="benefit-trace">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><Route aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h3 id="benefit-trace" className="surface-heading m-0 scroll-mt-16">Trazabilidad del cálculo</h3>
        </div>
        <StepTraceList steps={result.trazabilidad} />
        <CriteriosAplicados criterios={result.criterios} />
      </section>
    </>
  )
}
