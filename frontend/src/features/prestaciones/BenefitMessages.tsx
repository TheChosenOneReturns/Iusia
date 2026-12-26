import { AlertCircle } from 'lucide-react'
import { apiEnv } from '../../api/client'
import type { components } from '../../api/schema'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { DatosRechazados } from '../../components/ui/DatosRechazados'
import { NoDataNotice } from '../../components/ui/NoDataNotice'
import { isNoData } from '../../lib/apiErrors'
import { mensajeLegible } from '../../lib/erroresDelMotor'

export const submitBenefit =
  'boton-principal'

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

/** Con el servidor de demostración, el importe es el del ejemplo y se dice. */
export function DemostracionDePrestacion() {
  if (apiEnv.mode !== 'mock') return null
  return (
    <div className="callout-banner is-warning m-0">
      <p className="m-0 font-medium">
        Resultado de demostración. Los importes corresponden a un ejemplo fijo del contrato.
      </p>
    </div>
  )
}
