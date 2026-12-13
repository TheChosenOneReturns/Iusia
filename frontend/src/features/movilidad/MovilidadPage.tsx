import { ChartNoAxesCombined } from 'lucide-react'
import { PageHeader } from '../../components/ui/PageHeader'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useCaseField, useMarkStage } from '../../lib/caso/caseStore'
import { NextStep } from '../../components/ui/NextStep'
import type { MovementResult } from './movementDraft'
import type { components } from '../../api/schema'
import { handOffInterval, type CourtIntervalRow } from '../../lib/courtIntervals'
import { CaseInput, CaseSelect } from '../caso/CaseFields'
import { zonasAustrales, type ZonaAustral } from '../caso/caseLabels'
import { CourtIntervals } from './CourtIntervals'
import { MobilityResults } from './MobilityResults'
import { usePreviousResult } from '../../lib/useChangedCells'
import { compareMovement, movementSchema } from './movementDraft'
import { CalculatingState } from '../../components/ui/StateIllustration'
import { NoDataNotice } from '../../components/ui/NoDataNotice'
import { isNoData } from '../../lib/apiErrors'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { useLocation } from 'react-router'
import { formatPeriodo, formatPesos } from '../../lib/format'

type ContractError = components['schemas']['Error']
type Draft = {
  haber: string
  periodo_base: string
  periodo_hasta: string
  tramos_sentencia: CourtIntervalRow[]
  treinta_anios_efectivos: boolean
  /** Un borrador guardado antes de T-67 no lo tiene. */
  zona_austral?: string
  /** Ni uno guardado antes de T-106. */
  minimo_garantizado?: boolean
}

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
      <CodigoSolicitud error={error} />
    </div>
  )
}

/** El legal puede faltar: antes de abril 1995 no hay movilidad legal cargada y solo calcula la sentencia (T-46). */
type SavedMovement = { legal?: MovementResult; judicial?: MovementResult }
type Handoff = { haber?: string; periodo_base?: string; treinta_anios_efectivos?: boolean; zona_austral?: string; origen?: string; anclar?: string }

export function MovilidadPage() {
  const { state, key: locationKey } = useLocation()
  const handoff = state as Handoff | null
  // Borrador y resultado viven en el caso: volver a Movilidad los encuentra como quedaron (DESIGN.md §3.2).
  const [draft, setDraft] = useCaseField<Draft>('movilidad.borrador', () => ({
    haber: handoff?.haber ?? '',
    periodo_base: handoff?.periodo_base ?? '',
    periodo_hasta: '',
    tramos_sentencia: [],
    treinta_anios_efectivos: handoff?.treinta_anios_efectivos ?? false,
    zona_austral: handoff?.zona_austral ?? '',
    minimo_garantizado: false,
  }))
  const [saved, setSaved] = useCaseField<SavedMovement | undefined>('movilidad.resultado', undefined)
  // La solicitud va con el resultado: el caso guardado conserva las dos, tal como se enviaron y llegaron.
  const [, setSolicitud] = useCaseField<Parameters<typeof compareMovement>[0] | undefined>('movilidad.solicitud', undefined)
  const markStage = useMarkStage()
  const appliedHandoff = useRef<string | null>(null)

  // Un traspaso nuevo (desde el haber, el retiro o la pensión) reemplaza el haber y el período del borrador.
  useEffect(() => {
    if (!handoff?.haber || appliedHandoff.current === locationKey) return
    appliedHandoff.current = locationKey
    setDraft((current) => (
      current.haber === handoff.haber && current.periodo_base === (handoff.periodo_base ?? current.periodo_base)
        && current.treinta_anios_efectivos === (handoff.treinta_anios_efectivos ?? current.treinta_anios_efectivos)
        && (current.zona_austral ?? '') === (handoff.zona_austral ?? current.zona_austral ?? '')
        ? current
        : {
            ...current,
            haber: handoff.haber ?? current.haber,
            periodo_base: handoff.periodo_base ?? current.periodo_base,
            treinta_anios_efectivos: handoff.treinta_anios_efectivos ?? current.treinta_anios_efectivos,
            zona_austral: handoff.zona_austral ?? current.zona_austral,
          }
    ))
  }, [handoff, locationKey, setDraft])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const validation = useRef<HTMLDivElement>(null)
  const calculation = useMutation({
    mutationFn: compareMovement,
    gcTime: 0,
    onSuccess: ({ legal, judicial }, body) => {
      const shown = legal.data ?? judicial?.data
      if (!shown) return
      setSaved({ legal: legal.data, judicial: judicial?.data })
      setSolicitud(body)
      markStage('movilidad', '/movilidad', shown.version_datos)
    },
  })
  const legalError = calculation.data?.legal.error
  const courtError = calculation.data?.judicial?.error
  const legal = calculation.data?.legal.data ?? (calculation.isIdle ? saved?.legal : undefined)
  const judicial = calculation.data?.judicial?.data ?? (calculation.isIdle ? saved?.judicial : undefined)
  const scenarios = useMemo(() => (legal || judicial ? { legal, judicial } : undefined), [legal, judicial])
  const base = legal ?? judicial
  const previousScenarios = usePreviousResult(scenarios)

  useEffect(() => {
    if (Object.keys(errors).length > 0) validation.current?.focus()
  }, [errors])

  function edit(change: Partial<Draft>) {
    setDraft((previous) => ({ ...previous, ...change }))
    setErrors({})
    calculation.reset()
    setSaved(undefined)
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
      <PageHeader icon={ChartNoAxesCombined} title="Simulador de movilidad previsional" vineta="reloj">
        Proyectá un haber mes a mes y compará la movilidad legal con los tramos de una sentencia.
      </PageHeader>

      <form method="post" onSubmit={calculate} noValidate aria-labelledby="movilidad-parametros"
        className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6"
      >
        <h2 id="movilidad-parametros" className="surface-heading m-0">Haber y período de análisis</h2>
        {handoff?.haber && handoff.periodo_base && (
          <p className="handoff-note m-0">
            Cargamos el {handoff.origen ?? 'haber inicial'} de <strong className="tabular-amount">{formatPesos(handoff.haber)}</strong> con alta en{' '}
            <strong className="tabular-amount">{formatPeriodo(handoff.periodo_base)}</strong>
            {handoff.treinta_anios_efectivos && ', con 30 años de aportes efectivos'}
            {handoff.zona_austral && `, con residencia en ${zonasAustrales[handoff.zona_austral as ZonaAustral]}`}. Elegí hasta qué período proyectarlo.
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

        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input type="checkbox" checked={draft.treinta_anios_efectivos} disabled={calculation.isPending}
            aria-describedby="movilidad-efectivos-ayuda"
            className="mt-0.5 size-5 shrink-0 accent-accent"
            onChange={(event) => edit({ treinta_anios_efectivos: event.target.checked })} />
          <span className="grid gap-0.5">
            <span className="font-medium text-slate-900">Acredita 30 años o más de aportes efectivos</span>
            <span id="movilidad-efectivos-ayuda" className="text-xs text-slate-600">
              Sin servicios por moratoria. Informa cada mes el suplemento hasta el 82 % del SMVM (Ley 24.241 art. 125 bis).
            </span>
          </span>
        </label>

        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input type="checkbox" checked={draft.minimo_garantizado ?? false} disabled={calculation.isPending}
            aria-describedby="movilidad-minimo-ayuda"
            className="mt-0.5 size-5 shrink-0 accent-accent"
            onChange={(event) => edit({ minimo_garantizado: event.target.checked })} />
          <span className="grid gap-0.5">
            <span className="font-medium text-slate-900">Tiene derecho al haber mínimo garantizado</span>
            <span id="movilidad-minimo-ayuda" className="text-xs text-slate-600">
              Cada mes compara el haber con el mínimo del mes y muestra el que se paga (Ley 24.241 art. 125). La movilidad sigue sobre el haber.
            </span>
          </span>
        </label>

        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <CaseSelect<ZonaAustral | ''> id="movilidad-zona-austral" label="Zona austral" options={zonasAustrales}
            emptyLabel="No reside en la zona austral" error={errors.zona_austral}
            hint="Informa cada mes la bonificación de la Ley 19.485, con el coeficiente de ese mes."
            value={draft.zona_austral ?? ''} onChange={(zona_austral) => edit({ zona_austral })} />
        </div>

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

      {base && (
        <MobilityResults legal={legal} judicial={judicial} focusResult={!courtError && !calculation.isIdle} previous={previousScenarios}
          anchorPeriod={handoff?.anclar}
          next={(
            <NextStep to="/liquidacion" label="Liquidar la sentencia"
              state={{
                haber_inicial_judicial: base.haber_base,
                periodo_alta: base.periodo_base,
                tramos_sentencia: draft.tramos_sentencia.map(handOffInterval),
              }}
              hint="Siguiente paso: liquidar las diferencias con este haber y los tramos de la sentencia." />
          )} />
      )}
    </div>
  )
}
