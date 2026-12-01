import { useRef } from 'react'
import { CaseInput, CaseSelect, CsvInput, secondaryButton } from '../caso/CaseFields'
import { criteria, serviceTypes, type PayInput } from '../caso/caseDraft'
import { importPayRows } from '../caso/historyCsv'
import { contributorLabels, type IncomeBaseDraft } from './incomeBase'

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
          {value.remuneraciones.map((row, index) => {
            const path = 'remuneraciones.' + index + '.'
            return (
              <fieldset key={row.id} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3">
                <legend className="px-1 text-sm font-bold text-slate-700">Remuneración {index + 1}</legend>
                <div className="grid gap-3 sm:grid-cols-3">
                  <CaseInput id={'income-periodo-' + row.id} label="Período devengado" type="month" required
                    value={row.periodo} error={errors[path + 'periodo']} onChange={(periodo) => edit(row.id, { periodo })} />
                  <CaseInput id={'income-monto-' + row.id} label="Importe en pesos" inputMode="decimal" required
                    value={row.monto} error={errors[path + 'monto']} onChange={(monto) => edit(row.id, { monto })} />
                  <CaseSelect id={'income-tipo-' + row.id} label="Tipo de remuneración" options={serviceTypes} required
                    value={row.tipo} onChange={(tipo) => edit(row.id, { tipo })} />
                </div>
                <button type="button" className={secondaryButton + ' justify-self-start'}
                  onClick={() => onChange({ remuneraciones: value.remuneraciones.filter(({ id }) => id !== row.id) })}
                >Quitar remuneración {index + 1}</button>
              </fieldset>
            )
          })}
          <button type="button" className={secondaryButton + ' justify-self-start'}
            onClick={() => add([{ periodo: '', monto: '', tipo: 'dependencia' }])}
          >Agregar remuneración</button>
        </>
      )}
    </fieldset>
  )
}
