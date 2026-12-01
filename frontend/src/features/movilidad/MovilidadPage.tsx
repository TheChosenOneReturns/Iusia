import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Plus, Scale, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { components } from '../../api/schema'
import { CaseInput, CaseSelect, secondaryButton } from '../caso/CaseFields'
import { MobilityResults } from './MobilityResults'
import { compareMovement, courtFormulas, movementSchema, type CourtInterval } from './movementDraft'

type ContractError = components['schemas']['Error']
type Draft = { haber: string; periodo_base: string; periodo_hasta: string; tramos_sentencia: (CourtInterval & { id: number })[] }

function CalculationError({ label, error }: { label: string; error: ContractError }) {
  return (
    <div>
      <p className="m-0 font-semibold">{label} · {error.mensaje}</p>
      {!!error.detalles?.length && (
        <ul className="m-0 mt-1 ps-5">
          {error.detalles.map(({ campo, problema }, index) => (
            <li key={index}>{campo} · {problema}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function MovilidadPage() {
  const [draft, setDraft] = useState<Draft>({ haber: '', periodo_base: '', periodo_hasta: '', tramos_sentencia: [] })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const validation = useRef<HTMLParagraphElement>(null)
  const nextId = useRef(0)
  const calculation = useMutation({ mutationFn: compareMovement, gcTime: 0 })
  const legalError = calculation.data?.legal.error
  const courtError = calculation.data?.judicial?.error
  const legal = calculation.data?.legal.data
  const judicial = calculation.data?.judicial?.data

  useEffect(() => {
    if (Object.keys(errors).length > 0) validation.current?.focus()
  }, [errors])

  function edit(change: Partial<Draft>) {
    setDraft((previous) => ({ ...previous, ...change }))
    setErrors({})
    calculation.reset()
  }

  function editInterval(id: number, change: Partial<CourtInterval>) {
    edit({
      tramos_sentencia: draft.tramos_sentencia.map((interval) => interval.id === id ? { ...interval, ...change } : interval),
    })
  }

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (calculation.isPending) return
    const parsed = movementSchema.safeParse(draft)
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map(({ path, message }) => [path.join('.'), message])))
      return
    }
    calculation.mutate(parsed.data)
  }

  return (
    <div className="grid min-w-0 gap-6">
      <div className="grid gap-2">
        <h1 id="main-heading" tabIndex={-1} className="display-heading">
          Simulador de movilidad previsional
        </h1>
        <p className="m-0 text-slate-700 prose-measure">
          Proyectá un haber mes a mes y compará la movilidad legal con los tramos de una sentencia.
        </p>
      </div>

      <form method="post" onSubmit={calculate} noValidate aria-labelledby="movilidad-parametros"
        className="surface grid min-w-0 gap-5 p-4 sm:p-6"
      >
        <h2 id="movilidad-parametros" className="surface-heading m-0">Haber y período de análisis</h2>
        {Object.keys(errors).length > 0 && (
          <p ref={validation} tabIndex={-1} className="m-0 rounded-md bg-rose-50 p-3 text-sm font-semibold text-rose-900">
            Revisá los campos marcados antes de calcular.
          </p>
        )}
        <fieldset disabled={calculation.isPending} className="grid min-w-0 gap-4 sm:grid-cols-3">
          <CaseInput id="movilidad-haber" label="Haber de partida" inputMode="decimal" required value={draft.haber}
            hint="Importe en pesos, sin separador de miles." error={errors.haber} onChange={(haber) => edit({ haber })} />
          <CaseInput id="movilidad-base" label="Período base" type="month" required value={draft.periodo_base}
            hint="Mes al que pertenece el haber." error={errors.periodo_base}
            onChange={(periodo_base) => edit({ periodo_base })} />
          <CaseInput id="movilidad-hasta" label="Período final" type="month" required value={draft.periodo_hasta}
            error={errors.periodo_hasta} onChange={(periodo_hasta) => edit({ periodo_hasta })} />
        </fieldset>

        <fieldset disabled={calculation.isPending} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-4">
          <legend className="px-1 text-sm font-bold text-slate-800">
            <span className="inline-flex items-center gap-2">
              <Scale aria-hidden="true" size={17} /> Tramos de sentencia
            </span>
          </legend>
          <p className="m-0 text-sm text-slate-700">
            Si tenés una sentencia, agregá los períodos y fórmulas que indica para compararlos con el criterio legal.
          </p>
          {draft.tramos_sentencia.map((interval, index) => (
            <fieldset key={interval.id} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <legend className="px-1 text-sm font-semibold">Tramo {index + 1}</legend>
              <div className="grid min-w-0 gap-3 sm:grid-cols-3">
                <CaseInput id={'movilidad-desde-' + interval.id} label="Desde" type="month" required value={interval.desde}
                  error={errors[`tramos_sentencia.${index}.desde`]} onChange={(desde) => editInterval(interval.id, { desde })} />
                <CaseInput id={'movilidad-fin-' + interval.id} label="Hasta" type="month" required value={interval.hasta}
                  error={errors[`tramos_sentencia.${index}.hasta`]} onChange={(hasta) => editInterval(interval.id, { hasta })} />
                <CaseSelect id={'movilidad-formula-' + interval.id} label="Fórmula indicada" required value={interval.formula}
                  options={courtFormulas} emptyLabel="Elegí una fórmula" error={errors[`tramos_sentencia.${index}.formula`]}
                  onChange={(formula) => editInterval(interval.id, { formula })} />
              </div>
              <button type="button" className="inline-flex min-h-9 items-center gap-2 justify-self-start rounded-md px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                onClick={() => edit({ tramos_sentencia: draft.tramos_sentencia.filter(({ id }) => id !== interval.id) })}
              >
                <X aria-hidden="true" size={15} /> Quitar tramo {index + 1}
              </button>
            </fieldset>
          ))}
          <button type="button" className={secondaryButton + ' inline-flex items-center gap-2 justify-self-start'}
            onClick={() => edit({ tramos_sentencia: [
              ...draft.tramos_sentencia,
              { id: nextId.current++, desde: '', hasta: '', formula: '' },
            ] })}
          >
            <Plus aria-hidden="true" size={16} /> Agregar tramo
          </button>
        </fieldset>

        <div role="status" className={legalError || courtError ? 'grid gap-2 rounded-md bg-rose-50 p-3 text-sm text-rose-900' : 'sr-only'}>
          {legalError && <CalculationError label="Criterio legal" error={legalError} />}
          {courtError && <CalculationError label="Con tramos de sentencia" error={courtError} />}
        </div>
        {calculation.isPending && <progress className="w-full accent-teal-800" aria-label="Calculando la movilidad" />}
        <button type="submit" aria-disabled={calculation.isPending}
          className="inline-flex min-h-12 items-center gap-2 justify-self-end rounded-lg bg-teal-900 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 aria-disabled:opacity-60"
        >
          {calculation.isPending ? 'Calculando…' : 'Calcular movilidad'} <ArrowRight aria-hidden="true" size={16} />
        </button>
      </form>

      {legal && <MobilityResults legal={legal} judicial={judicial} focusResult={!courtError} />}
    </div>
  )
}
