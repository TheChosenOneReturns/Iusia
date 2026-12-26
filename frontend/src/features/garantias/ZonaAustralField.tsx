import { MountainSnow } from 'lucide-react'
import { zonasAustrales, type ZonaAustral } from '../caso/caseLabels'
import { CaseSelect, FoldedField } from '../caso/CaseFields'
import { zonaResumen } from './zonaAustral'

/**
 * Zona de residencia (`zona_austral`, contratos T-67 y T-76), plegada como en la carga del caso: la mayoría de los
 * casos no la usa, y se abre sola si ya tiene un valor o un error. Vacío no viaja.
 */
export function ZonaAustralField({ id, value, onChange, error, disabled, hint, title = 'Zona austral' }: {
  id: string
  value: string
  onChange: (value: ZonaAustral | '') => void
  error?: string
  disabled?: boolean
  hint: string
  title?: string
}) {
  return (
    <FoldedField title={title} icono={MountainSnow} value={zonaResumen(value)} open={Boolean(value) || Boolean(error)}>
      <fieldset disabled={disabled} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <legend className="visually-hidden">{title}</legend>
        <CaseSelect<ZonaAustral | ''> id={id} label="Zona de residencia" options={zonasAustrales}
          emptyLabel="No reside en la zona austral" error={error} hint={hint}
          value={(value as ZonaAustral) || ''} onChange={onChange} />
      </fieldset>
    </FoldedField>
  )
}
