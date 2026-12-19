import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { CaseInput } from '../caso/CaseFields'

const defaultHint =
  'Suma de los haberes de otras jubilaciones o pensiones que cobra en el mes de alta. Solo cuenta para el bono previsional: no cambia el haber ni el suplemento.'

/**
 * Concurrencia de haberes (`otras_prestaciones`, contrato T-44). Es opcional: vacío no viaja y la API supone que
 * el titular cobra solo la prestación que se calcula. En la v5 se pliega: la mayoría de los casos no la usa, y
 * se abre sola si ya tiene un valor o un error.
 */
export function OtherBenefitsField({ value, onChange, error, disabled, consultaPuam = false, label = 'Otras prestaciones que cobra (opcional)', hint = defaultHint }: {
  value: string
  disabled?: boolean
  consultaPuam?: boolean
  onChange: (value: string) => void
  error?: string
  label?: string
  hint?: string
}) {
  const [open, setOpen] = useState(() => value.trim() !== '')

  return (
    <details
      className="campo-opcional"
      open={open || Boolean(error)}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="campo-opcional-resumen">
        <span className="grid gap-0.5">
          <span className="font-semibold text-slate-900">{consultaPuam ? 'Otras jubilaciones, pensiones o retiros' : 'Cobra otras jubilaciones o pensiones'}</span>
          <span className="text-xs text-slate-600">{
            consultaPuam
              ? 'Puede afectar la evaluación de la PUAM. Revisá también los derechos que todavía no cobra.'
              : 'Opcional. Solo cambia el bono previsional.'
          }</span>
        </span>
        <ChevronDown aria-hidden="true" size={16} className="campo-opcional-chevron" />
      </summary>
      <fieldset disabled={disabled} className="min-w-0 pt-3">
        <legend className="visually-hidden">Concurrencia de haberes</legend>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <CaseInput id="otras_prestaciones" label={label} inputMode="decimal" hint={consultaPuam
              ? 'Informá el total mensual que cobra por otras jubilaciones, pensiones o retiros. Dejarlo vacío o indicar cero no descarta otro derecho. El importe tampoco indica cuántas prestaciones cobra.'
              : hint}
            value={value} error={error} onChange={onChange} />
        </div>
      </fieldset>
    </details>
  )
}
