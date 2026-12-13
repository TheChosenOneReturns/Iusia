import { Gavel } from 'lucide-react'
import { CaseInput } from '../caso/CaseFields'
import type { AdicionalDraft } from './adicionalTitulo'

/**
 * El adicional que ordena la sentencia sobre la tasa pasiva (contrato T-109, issue #290). Va apagado: no es un criterio
 * de Iusia y la pantalla lo dice antes de pedir los datos. La cuenta la hace la API y la muestra en la trazabilidad.
 * Los errores llegan por ruta (`adicional_titulo.porcentaje`).
 */
export function AdicionalTituloFields({ id, value, errors, disabled, onChange }: {
  id: string
  value: AdicionalDraft
  errors: Record<string, string>
  disabled: boolean
  onChange: (value: AdicionalDraft) => void
}) {
  const edit = (patch: Partial<AdicionalDraft>) => onChange({ ...value, ...patch })
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3 sm:p-4">
      <legend className="px-1 text-sm font-bold text-slate-800">
        <span className="inline-flex items-center gap-2">
          <Gavel aria-hidden="true" size={17} /> Adicional de la sentencia
        </span>
      </legend>
      <label className="flex min-h-11 items-start gap-3 text-sm">
        <input type="checkbox" id={`${id}-activo`} className="mt-0.5 size-5 shrink-0 accent-accent"
          checked={value.activo} onChange={(event) => edit({ activo: event.target.checked })} />
        <span className="grid gap-0.5">
          <span className="font-medium text-slate-900">La sentencia suma un porcentaje mensual a la tasa pasiva</span>
          <span className="text-xs text-slate-600">Por ejemplo, «la tasa pasiva más el 1 % mensual».</span>
        </span>
      </label>
      {value.activo && (
        <>
          <p className="callout-banner is-warning m-0 text-sm prose-measure">
            No tiene fuente legal propia: la Corte fijó la tasa pasiva (Spitale) y la Cámara Federal de Córdoba, Sala B,
            revocó un 1 % mensual por falta de fundamento (Wortley, 2018). Cargalo solo si el título firme lo ordena.
          </p>
          <div className="grid min-w-0 gap-4 sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_minmax(0,11rem)]">
            <CaseInput id={`${id}-porcentaje`} label="Porcentaje mensual" required inputMode="decimal"
              hint="Simple, sin capitalizar." value={value.porcentaje} error={errors['adicional_titulo.porcentaje']}
              onChange={(porcentaje) => edit({ porcentaje })} />
            <CaseInput id={`${id}-sentencia`} label="Sentencia que lo ordena" required
              hint="Tribunal, autos y fecha. Va como norma en la trazabilidad." value={value.sentencia}
              error={errors['adicional_titulo.sentencia']} onChange={(sentencia) => edit({ sentencia })} />
            <CaseInput id={`${id}-desde`} label="Desde" type="date"
              hint="Si la sentencia fija una fecha; si no, corre desde cada importe." value={value.desde}
              error={errors['adicional_titulo.desde']} onChange={(desde) => edit({ desde })} />
          </div>
        </>
      )}
    </fieldset>
  )
}
