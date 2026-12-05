import { CaseInput } from '../caso/CaseFields'

const defaultHint =
  'Suma de los haberes de otras jubilaciones o pensiones que cobra en el mes de alta. Solo cuenta para el bono previsional: no cambia el haber ni el suplemento.'

/**
 * Concurrencia de haberes (`otras_prestaciones`, contrato T-44). Es opcional: vacío no viaja y la API supone que
 * el titular cobra solo la prestación que se calcula.
 */
export function OtherBenefitsField({ value, onChange, error, disabled, label = 'Otras prestaciones que cobra (opcional)', hint = defaultHint }: {
  value: string
  disabled?: boolean
  onChange: (value: string) => void
  error?: string
  label?: string
  hint?: string
}) {
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="mb-3 text-sm font-bold text-slate-700">Concurrencia de haberes</legend>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <CaseInput id="otras_prestaciones" label={label} inputMode="decimal" hint={hint}
          value={value} error={error} onChange={onChange} />
      </div>
    </fieldset>
  )
}
