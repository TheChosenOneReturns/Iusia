import { useMutation } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { components } from '../../api/schema'
import type { CourtIntervalRow } from '../../lib/courtIntervals'
import { CaseInput } from '../caso/CaseFields'
import { CourtIntervals } from './CourtIntervals'
import { MobilityResults } from './MobilityResults'
import { usePreviousResult } from '../../lib/useChangedCells'
import { compareMovement, movementSchema } from './movementDraft'
import { CalculatingState } from '../../components/ui/StateIllustration'
import { NoDataNotice } from '../../components/ui/NoDataNotice'
import { isNoData } from '../../lib/apiErrors'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { useLocation } from 'react-router'
import { formatPeriodo, formatPesos } from '../../lib/format'

type ContractError = components['schemas']['Error']
type Draft = { haber: string; periodo_base: string; periodo_hasta: string; tramos_sentencia: CourtIntervalRow[] }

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
  const { state } = useLocation()
  const handoff = state as { haber?: string; periodo_base?: string } | null
  const [draft, setDraft] = useState<Draft>({
    haber: handoff?.haber ?? '',
    periodo_base: handoff?.periodo_base ?? '',
    periodo_hasta: '',
    tramos_sentencia: [],
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const validation = useRef<HTMLDivElement>(null)
  const calculation = useMutation({ mutationFn: compareMovement, gcTime: 0 })
  const legalError = calculation.data?.legal.error
  const courtError = calculation.data?.judicial?.error
  const legal = calculation.data?.legal.data
  const judicial = calculation.data?.judicial?.data
  const scenarios = useMemo(() => (legal ? { legal, judicial } : undefined), [legal, judicial])
  const previousScenarios = usePreviousResult(scenarios)

  useEffect(() => {
    if (Object.keys(errors).length > 0) validation.current?.focus()
  }, [errors])

  function edit(change: Partial<Draft>) {
    setDraft((previous) => ({ ...previous, ...change }))
    setErrors({})
    calculation.reset()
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
    <div className="report-print grid min-w-0 gap-6">
      <div className="grid gap-2">
        <h1 id="main-heading" tabIndex={-1} className="display-heading">
          Simulador de movilidad previsional
        </h1>
        <p className="no-print m-0 text-slate-700 prose-measure">
          Proyectá un haber mes a mes y compará la movilidad legal con los tramos de una sentencia.
        </p>
      </div>

      <form method="post" onSubmit={calculate} noValidate aria-labelledby="movilidad-parametros"
        className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6"
      >
        <h2 id="movilidad-parametros" className="surface-heading m-0">Haber y período de análisis</h2>
        {handoff?.haber && handoff.periodo_base && (
          <p className="handoff-note m-0">
            Cargamos el haber inicial de <strong className="tabular-amount">{formatPesos(handoff.haber)}</strong> con alta en{' '}
            <strong className="tabular-amount">{formatPeriodo(handoff.periodo_base)}</strong>. Elegí hasta qué período proyectarlo.
          </p>
        )}
        {Object.keys(errors).length > 0 && (
          <ErrorSummary ref={validation} errors={errors} title={'Revisá estos campos antes de calcular'} />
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

        <CourtIntervals intervals={draft.tramos_sentencia} errors={errors} disabled={calculation.isPending}
          description="Si tenés una sentencia, agregá los períodos y fórmulas que indica para compararlos con el criterio legal."
          onChange={(tramos_sentencia) => edit({ tramos_sentencia })} />

        <div role="status" className={!(legalError || courtError) ? 'sr-only' : isNoData(legalError, courtError) ? 'no-data-region' : 'callout-banner is-danger'}>
          {isNoData(legalError, courtError) ? (
            <NoDataNotice suggestion="Revisá el período base y el final, o los tramos y fórmulas de la sentencia.">
              {legalError && <CalculationError label="Criterio legal" error={legalError} />}
              {courtError && <CalculationError label="Con tramos de sentencia" error={courtError} />}
            </NoDataNotice>
          ) : (
            <>
              {legalError && <CalculationError label="Criterio legal" error={legalError} />}
              {courtError && <CalculationError label="Con tramos de sentencia" error={courtError} />}
            </>
          )}
        </div>
        {calculation.isPending && <CalculatingState label="Calculando la movilidad" />}
        <button type="submit" aria-disabled={calculation.isPending}
          className="inline-flex min-h-12 items-center gap-2 justify-self-end rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover aria-disabled:opacity-60"
        >
          {calculation.isPending ? 'Calculando…' : 'Calcular movilidad'} <ArrowRight aria-hidden="true" size={16} />
        </button>
      </form>

      {legal && <MobilityResults legal={legal} judicial={judicial} focusResult={!courtError} previous={previousScenarios} />}
    </div>
  )
}
