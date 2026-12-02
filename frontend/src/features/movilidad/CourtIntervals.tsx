import { Plus, Scale, X } from 'lucide-react'
import { useId, useRef } from 'react'
import { courtFormulaHints, courtFormulas, type CourtInterval, type CourtIntervalRow } from '../../lib/courtIntervals'
import { CaseInput, CaseSelect, secondaryButton } from '../caso/CaseFields'

export function CourtIntervals({ intervals, errors, disabled, description, onChange }: {
  intervals: CourtIntervalRow[]
  errors: Record<string, string>
  disabled: boolean
  description: string
  onChange: (intervals: CourtIntervalRow[]) => void
}) {
  const prefix = useId()
  // Los tramos pueden llegar del caso o de otra pantalla: los ids nuevos siguen después de los que ya hay.
  const nextId = useRef(Math.max(-1, ...intervals.map(({ id }) => id)) + 1)

  function edit(id: number, change: Partial<CourtInterval>) {
    onChange(intervals.map((interval) => interval.id === id ? { ...interval, ...change } : interval))
  }

  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-4">
      <legend className="px-1 text-sm font-bold text-slate-800">
        <span className="inline-flex items-center gap-2">
          <Scale aria-hidden="true" size={17} /> Tramos de sentencia
        </span>
      </legend>
      <p className="m-0 text-sm text-slate-700">{description}</p>
      {intervals.map((interval, index) => (
        <fieldset key={interval.id} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <legend className="px-1 text-sm font-semibold">Tramo {index + 1}</legend>
          <div className="grid min-w-0 gap-3 sm:grid-cols-3">
            <CaseInput id={prefix + '-desde-' + interval.id} label="Desde" type="month" required value={interval.desde}
              error={errors[`tramos_sentencia.${index}.desde`]} onChange={(desde) => edit(interval.id, { desde })} />
            <CaseInput id={prefix + '-hasta-' + interval.id} label="Hasta" type="month" required value={interval.hasta}
              error={errors[`tramos_sentencia.${index}.hasta`]} onChange={(hasta) => edit(interval.id, { hasta })} />
            <CaseSelect id={prefix + '-formula-' + interval.id} label="Fórmula indicada" required value={interval.formula}
              options={courtFormulas} emptyLabel="Elegí una fórmula" error={errors[`tramos_sentencia.${index}.formula`]}
              hint={courtFormulaHints[interval.formula as keyof typeof courtFormulaHints]}
              onChange={(formula) => edit(interval.id, { formula })} />
          </div>
          <button type="button" className="inline-flex min-h-9 items-center gap-2 justify-self-start rounded-md px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            onClick={() => onChange(intervals.filter(({ id }) => id !== interval.id))}
          >
            <X aria-hidden="true" size={15} /> Quitar tramo {index + 1}
          </button>
        </fieldset>
      ))}
      <button type="button" className={secondaryButton + ' inline-flex items-center gap-2 justify-self-start'}
        onClick={() => onChange([...intervals, { id: nextId.current++, desde: '', hasta: '', formula: '' }])}
      >
        <Plus aria-hidden="true" size={16} /> Agregar tramo
      </button>
    </fieldset>
  )
}
