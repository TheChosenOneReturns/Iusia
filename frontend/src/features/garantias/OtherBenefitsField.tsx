import { Coins } from 'lucide-react'
import { Agregado } from '../../components/ui/Agregado'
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
  return (
    <Agregado abierta={value.trim() !== '' || Boolean(error)} icono={Coins}
      titulo={consultaPuam ? 'Otras jubilaciones, pensiones o retiros' : 'Cobra otras jubilaciones o pensiones'}
      valor={<>{value.trim() && `$ ${value}. `}{consultaPuam ? 'Puede afectar la evaluación de la PUAM.' : 'Solo cambia el bono previsional.'}</>}>
      <fieldset disabled={disabled} className="min-w-0">
        <legend className="visually-hidden">Concurrencia de haberes</legend>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <CaseInput id="otras_prestaciones" label={label} inputMode="decimal" hint={consultaPuam
              ? 'Informá el total mensual que cobra por otras jubilaciones, pensiones o retiros. Dejarlo vacío o indicar cero no descarta otro derecho. El importe tampoco indica cuántas prestaciones cobra. Revisá también los derechos que todavía no cobra.'
              : hint}
            value={value} error={error} onChange={onChange} />
        </div>
      </fieldset>
    </Agregado>
  )
}
