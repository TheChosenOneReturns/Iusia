import { Percent } from 'lucide-react'
import type { ReactNode } from 'react'
import { TASAS_INTERES, tasasInteres, type TasaInteres } from './tasasInteres'

/**
 * La tasa de los intereses (`tasa`, contrato T-100), con su norma a la vista. La pantalla no calcula: la tasa de cada
 * período y las resoluciones aplicadas llegan en la trazabilidad de la API.
 */
export function TasaInteresSelector({ name, value, disabled, onChange, children }: {
  name: string
  value: TasaInteres
  disabled: boolean
  onChange: (value: TasaInteres) => void
  children?: ReactNode
}) {
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-2 rounded-lg border border-slate-200 p-3 sm:p-4">
      <legend className="px-1 text-sm font-bold text-slate-800">
        <span className="inline-flex items-center gap-2">
          <Percent aria-hidden="true" size={17} /> Tasa de interés
        </span>
      </legend>
      {children && <p className="m-0 text-sm text-slate-700 prose-measure">{children}</p>}
      {TASAS_INTERES.map((id) => (
        <label key={id} className="flex min-h-11 items-start gap-3 text-sm">
          <input type="radio" name={name} className="mt-0.5 size-5 shrink-0 accent-accent"
            checked={value === id} onChange={() => onChange(id)} />
          <span className="grid gap-0.5">
            <span className="font-medium text-slate-900">{tasasInteres[id].label}</span>
            <span className="text-xs font-medium text-slate-700">{tasasInteres[id].norma}</span>
            <span className="text-xs text-slate-600">{tasasInteres[id].ayuda}</span>
          </span>
        </label>
      ))}
    </fieldset>
  )
}
