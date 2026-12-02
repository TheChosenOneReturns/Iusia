import { useRef } from 'react'
import { CaseInput, CaseSelect, CsvInput, secondaryButton } from '../caso/CaseFields'
import { criteria, serviceTypes, type PayInput } from '../caso/caseDraft'
import { importPayRows } from '../caso/historyCsv'
import { contributorLabels, type IncomeBaseDraft } from './incomeBase'
import { MonthlyLedger } from '../../components/ui/MonthlyLedger'
import { remunerationText } from '../../components/ui/ledgerTexts'

export function IncomeBaseFields({ value, onChange, onBusy, errors }: {
  value: IncomeBaseDraft
  onChange: (patch: Partial<IncomeBaseDraft>) => void
  onBusy: (busy: boolean) => void
  errors: Record<string, string>
}) {
  const lastRow = useRef(0)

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
      <CaseSelect id="condicion_aportante" label="Condición del aportante" required
        options={contributorLabels} emptyLabel="Seleccioná una opción"
        hint="Indicá la condición documentada en el caso." error={errors.condicion_aportante}
        value={value.condicion_aportante} onChange={(condicion_aportante) => onChange({ condicion_aportante })} />
      <fieldset className="min-w-0">
        <legend className="text-sm font-bold text-slate-700">Origen de los importes</legend>
        {([['mensual', 'Remuneraciones mensuales'], ['simulacion', 'Simular con ingreso base informado']] as const).map(([mode, label]) => (
          <label key={mode} className="flex min-h-11 items-center gap-2 text-sm font-medium">
            <input type="radio" name="income-mode" value={mode} className="size-5 accent-teal-900"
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
          <CsvInput id="income-csv" label="Importar remuneraciones desde CSV"
            columns="Columnas periodo y monto. Tipo es opcional. Cargá los importes de la ventana de 60 meses."
            onBusy={onBusy} onImport={(text) => add(importPayRows(text))} />
          {errors.remuneraciones && <p className="m-0 text-sm font-medium text-rose-900">{errors.remuneraciones}</p>}
          <MonthlyLedger
            rows={value.remuneraciones}
            errors={errors}
            errorPath="remuneraciones"
            idPrefix="income"
            text={remunerationText}
            hint="Importes en pesos, sin separador de miles."
            typeOptions={serviceTypes}
            onEdit={(id, change) => edit(id, change as Parameters<typeof edit>[1])}
            onRemove={(id) => onChange({ remuneraciones: value.remuneraciones.filter((row) => row.id !== id) })}
            onRemoveAll={() => onChange({ remuneraciones: [] })}
          />
          <button type="button" className={secondaryButton + ' justify-self-start'}
            onClick={() => add([{ periodo: '', monto: '', tipo: 'dependencia' }])}
          >Agregar remuneración</button>
        </>
      )}
    </fieldset>
  )
}
