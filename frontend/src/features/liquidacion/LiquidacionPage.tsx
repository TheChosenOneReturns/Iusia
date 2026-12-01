import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { apiClient } from '../../api/client'
import type { CourtIntervalRow } from '../../lib/courtIntervals'
import { CaseInput, CsvInput, secondaryButton } from '../caso/CaseFields'
import { CourtIntervals } from '../movilidad/CourtIntervals'
import { LiquidationResults } from './LiquidationResults'
import { usePreviousResult } from '../../lib/useChangedCells'
import { importPayments, liquidationSchema, type LiquidationRequest, type PaymentInput } from './liquidationDraft'
import { CalculatingState } from '../../components/ui/StateIllustration'

type PaymentRow = PaymentInput & { id: number }
type Draft = Omit<LiquidationRequest, 'cobrado' | 'tramos_sentencia'> & {
  cobrado: PaymentRow[]
  tramos_sentencia: CourtIntervalRow[]
}

const initialDraft: Draft = {
  periodo_alta: '', fecha_reclamo: '', fecha_liquidacion: '', haber_inicial_judicial: '',
  cobrado: [], tramos_sentencia: [], incluir_aguinaldo: true, tope_declarado_inconstitucional: false,
}

export function LiquidacionPage() {
  const [draft, setDraft] = useState(initialDraft)
  const [reading, setReading] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const validation = useRef<HTMLParagraphElement>(null)
  const nextId = useRef(0)
  const calculation = useMutation({
    mutationFn: (body: LiquidationRequest) => apiClient.POST('/v1/liquidacion', { body }),
    gcTime: 0,
  })
  const apiError = calculation.data?.error
  const result = calculation.data?.data
  const previousResult = usePreviousResult(result)
  const errorMessage = apiError?.mensaje ?? (calculation.isError || (calculation.isSuccess && !result)
    ? 'No pudimos obtener la liquidación. Verificá la conexión y volvé a intentar.'
    : undefined)

  useEffect(() => {
    if (Object.keys(errors).length > 0) validation.current?.focus()
  }, [errors])

  function edit(change: Partial<Draft>) {
    setDraft((previous) => ({ ...previous, ...change }))
    setErrors({})
    calculation.reset()
  }

  function addPayments(payments: PaymentInput[]) {
    const rows = payments.map((payment) => ({ ...payment, id: nextId.current++ }))
    edit({ cobrado: [...draft.cobrado, ...rows] })
    return rows.length
  }

  function editPayment(id: number, change: Partial<PaymentInput>) {
    edit({ cobrado: draft.cobrado.map((row) => row.id === id ? { ...row, ...change } : row) })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (reading || calculation.isPending) return
    const parsed = liquidationSchema.safeParse(draft)
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map(({ path, message }) => [path.join('.'), message])))
      return
    }
    const { tramos_sentencia, ...body } = parsed.data
    calculation.mutate(tramos_sentencia.length ? { ...body, tramos_sentencia } : body)
  }

  return (
    <div className="report-print report-wide grid min-w-0 gap-6">
      <div className="grid gap-2">
        <h1 id="main-heading" tabIndex={-1} className="display-heading">Liquidación de sentencias de reajuste</h1>
        <p className="no-print m-0 text-slate-700 prose-measure">
          Cargá los datos del fallo y los haberes percibidos para obtener las diferencias e intereses por mes.
        </p>
      </div>

      <form method="post" onSubmit={submit} noValidate aria-labelledby="liquidacion-parametros"
        className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6"
      >
        <h2 id="liquidacion-parametros" className="surface-heading m-0">Datos de la sentencia</h2>
        {Object.keys(errors).length > 0 && (
          <p ref={validation} tabIndex={-1} className="callout-banner is-danger m-0 font-semibold">
            {errors.cobrado ?? 'Revisá los campos marcados antes de liquidar.'}
          </p>
        )}
        <fieldset disabled={calculation.isPending} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <CaseInput id="liquidacion-alta" label="Período de alta" type="month" required value={draft.periodo_alta}
            error={errors.periodo_alta} onChange={(periodo_alta) => edit({ periodo_alta })} />
          <CaseInput id="liquidacion-haber" label="Haber inicial judicial" inputMode="decimal" required
            hint="Importe en pesos calculado según el fallo, sin separador de miles." value={draft.haber_inicial_judicial}
            error={errors.haber_inicial_judicial} onChange={(haber_inicial_judicial) => edit({ haber_inicial_judicial })} />
          <CaseInput id="liquidacion-reclamo" label="Fecha del reclamo administrativo" type="date" required
            value={draft.fecha_reclamo} error={errors.fecha_reclamo} onChange={(fecha_reclamo) => edit({ fecha_reclamo })} />
          <CaseInput id="liquidacion-fecha" label="Fecha de liquidación" type="date" required value={draft.fecha_liquidacion}
            hint="Último día hasta el que se calculan los intereses." error={errors.fecha_liquidacion}
            onChange={(fecha_liquidacion) => edit({ fecha_liquidacion })} />
          <label className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={draft.incluir_aguinaldo} className="size-4 accent-teal-900"
              onChange={(event) => edit({ incluir_aguinaldo: event.target.checked })} />
            Incluir aguinaldo
          </label>
          <label className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={draft.tope_declarado_inconstitucional} className="size-4 accent-teal-900"
              onChange={(event) => edit({ tope_declarado_inconstitucional: event.target.checked })} />
            El fallo declaró inconstitucional el tope del haber máximo
          </label>
        </fieldset>

        <fieldset disabled={reading || calculation.isPending}
          className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3 sm:p-4"
        >
          <legend className="px-1 text-sm font-bold text-slate-800">Haberes percibidos</legend>
          <p className="m-0 text-sm text-slate-700">
            Informá un importe por mes, sin bonos. Los meses del período que querés liquidar deben ser consecutivos.
          </p>
          <CsvInput id="liquidacion-csv" label="Importar haberes desde CSV" columns="Columnas periodo y monto."
            onBusy={setReading} onImport={(text) => addPayments(importPayments(text))} />
          {draft.cobrado.map((row, index) => (
            <fieldset key={row.id} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3">
              <legend className="px-1 text-sm font-semibold">Haber percibido {index + 1}</legend>
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <CaseInput id={'liquidacion-periodo-' + row.id} label="Período percibido" type="month" required
                  value={row.periodo} error={errors[`cobrado.${index}.periodo`]}
                  onChange={(periodo) => editPayment(row.id, { periodo })} />
                <CaseInput id={'liquidacion-importe-' + row.id} label="Importe percibido" inputMode="decimal" required
                  value={row.monto} error={errors[`cobrado.${index}.monto`]}
                  onChange={(monto) => editPayment(row.id, { monto })} />
              </div>
              <button type="button" className="inline-flex min-h-9 items-center gap-2 justify-self-start rounded-md px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                onClick={() => edit({ cobrado: draft.cobrado.filter(({ id }) => id !== row.id) })}
              >
                <X aria-hidden="true" size={15} /> Quitar haber percibido {index + 1}
              </button>
            </fieldset>
          ))}
          <button type="button" className={secondaryButton + ' inline-flex items-center gap-2 justify-self-start'}
            onClick={() => addPayments([{ periodo: '', monto: '' }])}
          >
            <Plus aria-hidden="true" size={16} /> Agregar haber percibido
          </button>
        </fieldset>

        <CourtIntervals intervals={draft.tramos_sentencia} errors={errors} disabled={calculation.isPending}
          description="Agregá estos tramos si el fallo indica una fórmula de movilidad distinta para algún período."
          onChange={(tramos_sentencia) => edit({ tramos_sentencia })} />

        <div role="status" className={errorMessage ? 'callout-banner is-danger' : 'sr-only'}>
          {errorMessage && <p className="m-0 font-semibold">{errorMessage}</p>}
          {!!apiError?.detalles?.length && (
            <ul className="m-0 grid gap-1 ps-5">
              {apiError.detalles.map(({ campo, problema }, index) => (
                <li key={index}>{campo} · {problema}</li>
              ))}
            </ul>
          )}
        </div>
        {calculation.isPending && <CalculatingState label="Calculando la liquidación" />}
        <button type="submit" aria-disabled={calculation.isPending || reading}
          className="inline-flex min-h-12 items-center gap-2 justify-self-end rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover aria-disabled:opacity-60"
        >
          {calculation.isPending ? 'Calculando…' : 'Calcular liquidación'} <ArrowRight aria-hidden="true" size={16} />
        </button>
      </form>

      {result && <LiquidationResults result={result} previous={previousResult} />}
    </div>
  )
}
