import { Plus, Scale, X } from 'lucide-react'
import { useId, useRef } from 'react'
import {
  badaroIndexes, badaroIndexHint, courtFormulaHints, courtFormulas,
  type CourtInterval, type CourtIntervalRow, type TitleAdjustment,
} from '../../lib/courtIntervals'
import { CaseInput, CaseSelect, secondaryButton } from '../caso/CaseFields'
import { TramosTimeline } from './TramosTimelinePanel'
import type { VentanaTemporal } from './tramosTimeline'

const removeButton = 'inline-flex min-h-9 items-center gap-2 justify-self-start rounded-md px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100'

/** Ajustes de la regla del título: un porcentaje por mes del tramo. La API aplica cada uno; acá solo se cargan. */
function TitleAdjustments({ prefix, tramo, adjustments, errors, onChange }: {
  prefix: string
  tramo: number
  adjustments: TitleAdjustment[]
  errors: Record<string, string>
  onChange: (adjustments: TitleAdjustment[]) => void
}) {
  const errorOf = (index: number, field: string) => errors[`tramos_sentencia.${tramo}.ajustes.${index}.${field}`]
  const edit = (index: number, change: Partial<TitleAdjustment>) =>
    onChange(adjustments.map((adjustment, current) => current === index ? { ...adjustment, ...change } : adjustment))

  return (
    <fieldset className="grid min-w-0 gap-2 sm:col-span-full">
      <legend className="mb-1 text-sm font-semibold text-slate-900">Ajustes que fija el título</legend>
      <p className="m-0 text-sm text-slate-600">
        Un porcentaje por mes, sin el signo %. Los meses del tramo sin ajuste quedan igual; si la regla no da ninguno en el tramo, dejalo vacío.
      </p>
      {adjustments.map((adjustment, index) => {
        const key = adjustment.id ?? index
        return (
          <div key={key} role="group" aria-label={`Ajuste ${index + 1}`}
            className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-2 sm:max-w-xl"
          >
            <CaseInput id={`${prefix}-ajuste-${key}-periodo`} label={`Mes del ajuste ${index + 1}`} type="month" required
              value={adjustment.periodo} error={errorOf(index, 'periodo')} onChange={(periodo) => edit(index, { periodo })} />
            <CaseInput id={`${prefix}-ajuste-${key}-porcentaje`} label={`Porcentaje del ajuste ${index + 1}`} inputMode="decimal" required
              value={adjustment.porcentaje} error={errorOf(index, 'porcentaje')} onChange={(porcentaje) => edit(index, { porcentaje })} />
            <button type="button" aria-label={`Quitar ajuste ${index + 1}`} title="Quitar ajuste"
              className="mt-6 grid size-12 place-items-center rounded-md text-slate-700 hover:bg-slate-100"
              onClick={() => onChange(adjustments.filter((_, current) => current !== index))}
            >
              <X aria-hidden="true" size={16} />
            </button>
          </div>
        )
      })}
      <button type="button" className={secondaryButton + ' inline-flex items-center gap-2 justify-self-start'}
        onClick={() => onChange([...adjustments, { id: Math.max(-1, ...adjustments.map(({ id }) => id ?? -1)) + 1, periodo: '', porcentaje: '' }])}
      >
        <Plus aria-hidden="true" size={16} /> Agregar ajuste
      </button>
    </fieldset>
  )
}

/**
 * Tramos de sentencia que comparten Movilidad y Liquidación. Con Badaro se elige el índice de salarios; con la regla
 * del título se cargan la regla, su fuente y los ajustes (contrato T-46). Los demás campos quedan guardados en la
 * fila si se cambia de fórmula, pero solo viajan los de la fórmula elegida.
 */
export function CourtIntervals({ intervals, errors, disabled, description, ventana, onChange }: {
  intervals: CourtIntervalRow[]
  errors: Record<string, string>
  disabled: boolean
  description: string
  ventana?: VentanaTemporal
  onChange: (intervals: CourtIntervalRow[]) => void
}) {
  const prefix = useId()
  // Los tramos pueden llegar del caso o de otra pantalla: los ids nuevos siguen después de los que ya hay.
  const nextId = useRef(Math.max(-1, ...intervals.map(({ id }) => id)) + 1)

  function edit(id: number, change: Partial<CourtInterval>) {
    onChange(intervals.map((interval) => interval.id === id ? { ...interval, ...change } : interval))
  }

  return (
    <fieldset disabled={disabled} className="fieldset-judicial grid min-w-0 gap-3 rounded-lg border border-slate-200 p-4">
      <legend className="px-1 text-sm font-bold text-slate-800">
        <span className="inline-flex items-center gap-2">
          <Scale aria-hidden="true" size={17} /> Tramos de sentencia
        </span>
      </legend>
      <p className="m-0 text-sm text-slate-700">{description}</p>
      {intervals.map((interval, index) => {
        const field = (name: string) => errors[`tramos_sentencia.${index}.${name}`]
        const id = (name: string) => `${prefix}-${name}-${interval.id}`
        return (
          <fieldset key={interval.id} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <legend className="px-1 text-sm font-semibold">Tramo {index + 1}</legend>
            <div className="grid min-w-0 gap-3 sm:grid-cols-3">
              <CaseInput id={id('desde')} label="Desde" type="month" required value={interval.desde}
                error={field('desde')} onChange={(desde) => edit(interval.id, { desde })} />
              <CaseInput id={id('hasta')} label="Hasta" type="month" required value={interval.hasta}
                error={field('hasta')} onChange={(hasta) => edit(interval.id, { hasta })} />
              <CaseSelect id={id('formula')} label="Fórmula indicada" required value={interval.formula}
                options={courtFormulas} emptyLabel="Elegí una fórmula" error={field('formula')}
                hint={courtFormulaHints[interval.formula as keyof typeof courtFormulaHints]}
                onChange={(formula) => edit(interval.id, { formula })} />
              {interval.formula === 'badaro' && (
                <div className="min-w-0 sm:col-span-full sm:max-w-xl">
                  <CaseSelect id={id('indice')} label="Índice de salarios" value={interval.indice_badaro ?? 'pauta_anses'}
                    options={badaroIndexes} hint={badaroIndexHint}
                    onChange={(indice_badaro) => edit(interval.id, { indice_badaro })} />
                </div>
              )}
              {interval.formula === 'titulo' && (
                <>
                  <div className="grid min-w-0 gap-3 sm:col-span-full sm:grid-cols-2">
                    <CaseInput id={id('norma')} label="Regla del título" required value={interval.norma ?? ''}
                      hint="Como la fija la sentencia; se muestra en cada mes del tramo." error={field('norma')}
                      onChange={(norma) => edit(interval.id, { norma })} />
                    <CaseInput id={id('fuente')} label="Fuente de la regla" required value={interval.fuente ?? ''}
                      hint="Sentencia, fecha y considerando." error={field('fuente')}
                      onChange={(fuente) => edit(interval.id, { fuente })} />
                  </div>
                  <TitleAdjustments prefix={id('ajustes')} tramo={index} adjustments={interval.ajustes ?? []} errors={errors}
                    onChange={(ajustes) => edit(interval.id, { ajustes })} />
                </>
              )}
            </div>
            <button type="button" className={removeButton}
              onClick={() => onChange(intervals.filter(({ id }) => id !== interval.id))}
            >
              <X aria-hidden="true" size={15} /> Quitar tramo {index + 1}
            </button>
          </fieldset>
        )
      })}
      <button type="button" className={secondaryButton + ' inline-flex items-center gap-2 justify-self-start'}
        onClick={() => onChange([...intervals, { id: nextId.current++, desde: '', hasta: '', formula: '' }])}
      >
        <Plus aria-hidden="true" size={16} /> Agregar tramo
      </button>
      <TramosTimeline intervals={intervals} ventana={ventana} />
    </fieldset>
  )
}
