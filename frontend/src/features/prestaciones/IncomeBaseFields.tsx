import { useRef } from 'react'
import { ClipboardList } from 'lucide-react'
import { CaseInput, CaseSelect, PlanillaInput, secondaryButton } from '../caso/CaseFields'
import { ayudas } from '../caso/ayudas'
import { HistoryDocumentInput } from '../caso/HistoryDocumentInput'
import { useCaseField } from '../../lib/caso/caseStore'
import { criteria, serviceTypes, type PayInput } from '../caso/caseDraft'
import { importPayRows } from '../caso/historyCsv'
import { MonedaDeLasAnteriores } from '../caso/MonedaDeLasAnteriores'
import { contributorLabels, type IncomeBaseDraft } from './incomeBase'
import { MonthlyLedger } from '../../components/ui/MonthlyLedger'
import { remunerationText } from '../../components/ui/ledgerTexts'

/** La regla general y la de quienes alcanza la Ley 27.675, que vale también para el retiro y la pensión. */
const contributorHint = 'Indicá la condición documentada en el caso. En la Ley 27.675, con 20 años de servicios cuenta como regular; '
  + 'con 10, los meses exigidos bajan a 12 en los últimos 60 (Res. SSS 42/2022 art. 4).'

export function IncomeBaseFields({ value, onChange, onBusy, errors, regularidad }: {
  value: IncomeBaseDraft
  onChange: (patch: Partial<IncomeBaseDraft>) => void
  onBusy: (busy: boolean) => void
  errors: Record<string, string>
  /** La norma del régimen especial que da por regular a quien estaba en funciones. */
  regularidad?: string
}) {
  const lastRow = useRef(Math.max(-1, ...value.remuneraciones.map(({ id }) => id)) + 1)
  // Las remuneraciones de la carga del caso (T-66): con un botón, sin volver a importarlas.
  const [delCaso] = useCaseField<(PayInput & { id: number })[]>('carga.remuneraciones', [])
  const clave = ({ periodo, monto, tipo, moneda }: PayInput) => [periodo, monto, tipo, moneda ?? 'pesos'].join('|')
  const yaEstan = new Set(value.remuneraciones.map(clave))
  const nuevasDelCaso = delCaso.filter((row) => row.periodo && row.monto && !yaEstan.has(clave(row)))

  function add(rows: PayInput[]) {
    onChange({ remuneraciones: [...value.remuneraciones, ...rows.map((row) => ({ ...row, id: lastRow.current++ }))] })
    return rows.length
  }

  function edit(id: number, patch: Partial<PayInput>) {
    onChange({ remuneraciones: value.remuneraciones.map((row) => row.id === id ? { ...row, ...patch } : row) })
  }

  return (
    <fieldset className="grid min-w-0 gap-4">
      <legend className="mb-3 text-sm font-bold text-slate-700">Ingreso base</legend>
      <CaseSelect id="condicion_aportante" label="Condición del aportante" required ayuda={ayudas.condicionAportante}
        options={contributorLabels} emptyLabel="Seleccioná una opción"
        hint={regularidad
          ? `Indicá la condición documentada en el caso. En funciones, este régimen cuenta como regular (${regularidad}): el haber general va con el 70 %.`
          : contributorHint} error={errors.condicion_aportante}
        value={value.condicion_aportante} onChange={(condicion_aportante) => onChange({ condicion_aportante })} />
      <fieldset className="min-w-0">
        <legend className="text-sm font-bold text-slate-700">Origen de los importes</legend>
        {([['mensual', 'Remuneraciones mensuales'], ['simulacion', 'Simular con ingreso base informado']] as const).map(([mode, label]) => (
          <label key={mode} className="flex min-h-11 items-center gap-2 text-sm font-medium">
            <input type="radio" name="income-mode" value={mode} className="size-5 accent-accent"
              checked={value.mode === mode} onChange={() => onChange({ mode })} />
            {label}
          </label>
        ))}
      </fieldset>
      {value.mode === 'simulacion' ? (
        <CaseInput id="ingreso_base" label="Ingreso base informado" inputMode="decimal" required
          hint="Importe ya actualizado, sin separador de miles." error={errors.ingreso_base}
          value={value.ingreso_base} onChange={(ingreso_base) => onChange({ ingreso_base })} />
      ) : (
        <>
          <CaseSelect id="criterio_actualizacion" label="Criterio de actualización" options={criteria}
            value={value.criterio_actualizacion} onChange={(criterio_actualizacion) => onChange({ criterio_actualizacion })} />
          {nuevasDelCaso.length > 0 && (
            <div className="atajo-carga">
              <span className="atajo-carga-icono" aria-hidden="true"><ClipboardList size={18} strokeWidth={1.75} /></span>
              <p className="m-0 min-w-0 text-sm text-slate-700">
                La carga del caso tiene {nuevasDelCaso.length === 1 ? '1 remuneración que no está acá.' : `${nuevasDelCaso.length} remuneraciones que no están acá.`}
                {' '}El cálculo toma las de los 60 meses que terminan en el mes de la invalidez o del fallecimiento.
              </p>
              <button type="button" className={secondaryButton + ' shrink-0'}
                onClick={() => add(nuevasDelCaso.map(({ periodo, monto, tipo, sac, moneda }) => ({ periodo, monto, tipo, ...(sac ? { sac } : {}), ...(moneda === undefined ? {} : { moneda }) })))}>
                Usar las de la carga
              </button>
            </div>
          )}
          <HistoryDocumentInput soloRemuneraciones
            existing={{ services: [], payments: value.remuneraciones }}
            compacto={value.remuneraciones.length > 0 || nuevasDelCaso.length > 0}
            onAdd={(_services, payments) => { if (payments.length > 0) add(payments) }} />
          {errors.remuneraciones && <p className="m-0 text-sm font-medium text-rose-900">{errors.remuneraciones}</p>}
          <MonthlyLedger
            rows={value.remuneraciones}
            errors={errors}
            errorPath="remuneraciones"
            idPrefix="income"
            text={remunerationText}
            hint="Importes sin separador de miles. Antes de 1992, cada fila dice su moneda."
            typeOptions={serviceTypes}
            withCurrency
            onEdit={(id, change) => edit(id, change as Parameters<typeof edit>[1])}
            onRemove={(id) => onChange({ remuneraciones: value.remuneraciones.filter((row) => row.id !== id) })}
            onRemoveAll={() => onChange({ remuneraciones: [] })}
          />
          <MonedaDeLasAnteriores filas={value.remuneraciones} onChange={(remuneraciones) => onChange({ remuneraciones })} />
          <button type="button" className={secondaryButton + ' justify-self-start'}
            onClick={() => add([{ periodo: '', monto: '', tipo: 'dependencia' }])}
          >Agregar remuneración</button>
          <PlanillaInput id="income-csv" label="Elegir un archivo CSV de remuneraciones"
            columns="Columnas: período, monto y, si hace falta, tipo (si falta, dependencia) y moneda (si falta, pesos)."
            example={'10/2026	1.250.000,00'}
            onBusy={onBusy} onImport={(text) => add(importPayRows(text))} />
        </>
      )}
    </fieldset>
  )
}
