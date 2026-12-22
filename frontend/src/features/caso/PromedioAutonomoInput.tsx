import { ayudas } from './ayudas'
import { CaseInput } from './CaseFields'

/** El segundo promedio de la simulación, con servicios en dependencia y como autónomo (T-218). */
export function PromedioAutonomoInput({ id, value, error, onChange }: {
  id: string
  value: string
  error?: string
  onChange: (value: string) => void
}) {
  return (
    <CaseInput id={id} label="Promedio de autónomo (opcional)" inputMode="decimal" ayuda={ayudas.promedioAutonomo}
      hint="Vacío, el promedio en dependencia vale también para los años como autónomo."
      value={value} error={error} onChange={onChange} />
  )
}
