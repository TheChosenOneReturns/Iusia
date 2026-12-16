import { formatDecimal } from '../../lib/format'
import type { FlightHoursInput } from './caseDraft'
import { CaseInput } from './CaseFields'
import { serviceTitle, type ServiceRow } from './differentialDraft'
import type { ActivityDetail } from './differentialRegime'

/**
 * Las horas de vuelo de cada servicio de un aeronavegante, por función (contrato T-139). Las funciones, con las horas que
 * suman un año y su inciso, vienen del catálogo; la cuenta la hace la API.
 */
export function FlightHoursFields({ rows, functions, errors, onChange }: {
  rows: readonly ServiceRow[]
  functions: NonNullable<ActivityDetail['bonificacion_horas_vuelo']>
  errors: Record<string, string>
  onChange: (index: number, hours: FlightHoursInput) => void
}) {
  return (
    <fieldset className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3 sm:p-4">
      <legend className="px-1 text-sm font-bold text-slate-700">Horas de vuelo</legend>
      <p className="m-0 text-sm text-slate-700">
        Opcional. Cargá las horas que certifica la ANAC, en la función que correspondió. Suman años para cumplir los
        requisitos, no para el haber.
      </p>
      {rows.map((row) => {
        const hours = row.service.horas_vuelo ?? []
        return (
          <fieldset key={row.id} className="min-w-0">
            <legend className="mb-2 text-sm font-medium text-slate-700">{serviceTitle('Horas del servicio', row)}</legend>
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              {functions.map(({ categoria, nombre, horas_por_anio, norma }) => {
                const position = hours.findIndex((entry) => entry.categoria === categoria)
                return (
                  <CaseInput key={categoria} id={`horas-${row.id}-${categoria}`} label={nombre} inputMode="numeric"
                    hint={`Un año cada ${formatDecimal(String(horas_por_anio))} horas · ${norma}`}
                    value={position < 0 ? '' : String(hours[position].horas)}
                    error={position < 0 ? undefined : errors[`servicios.${row.index}.horas_vuelo.${position}.horas`]}
                    onChange={(horas) => onChange(row.index, position < 0
                      ? [...hours, { categoria, horas }]
                      : hours.map((entry, index) => index === position ? { categoria, horas } : entry))} />
                )
              })}
            </div>
          </fieldset>
        )
      })}
    </fieldset>
  )
}
