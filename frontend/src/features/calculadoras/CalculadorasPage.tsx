import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Calculator, Plus, X } from 'lucide-react'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { apiClient, apiEnv } from '../../api/client'
import type { components } from '../../api/schema'
import { PageHeader } from '../../components/ui/PageHeader'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { NoDataNotice } from '../../components/ui/NoDataNotice'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { CriteriosAplicados } from '../../components/ui/CriteriosAplicados'
import { StepTraceList } from '../../components/ui/StepTraceList'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { VerdictAmount } from '../../components/ui/VerdictAmount'
import { VerFundamento } from '../../components/ui/VerFundamento'
import { pasoDelImporte } from '../../lib/fundamento'
import { DatosRechazados } from '../../components/ui/DatosRechazados'
import { mensajeLegible } from '../../lib/erroresDelMotor'
import { isNoData } from '../../lib/apiErrors'
import { useCaseField } from '../../lib/caso/caseStore'
import { formatDecimal, formatIsoDate, formatPeriodo } from '../../lib/format'
import { CaseInput, CaseSelect, PlanillaInput, secondaryButton } from '../caso/CaseFields'
import { ExportToolbar } from '../exportacion/ExportToolbar'
import { interestReport, updateReport } from '../exportacion/reportData'
import { AdicionalTituloFields } from '../intereses/AdicionalTituloFields'
import { PASO_ADICIONAL, adicionalVacio, type AdicionalDraft } from '../intereses/adicionalTitulo'
import { TasaInteresSelector } from '../intereses/TasaInteresSelector'
import { TASA_POR_DEFECTO, tasasInteres, type TasaInteres } from '../intereses/tasasInteres'
import {
  MAX_IMPORTES, importInterestRows, importUpdateRows, interestExample, issuesByPath, offeredUpdateSeries, parseInterest, parseUpdate, updateSeries,
  type InterestRequest, type InterestResult, type InterestRow, type UpdateRequest, type UpdateResult, type UpdateRow,
  type UpdateSeries,
} from './calculatorDrafts'
import { AmountsByPeriod } from './MontosDelPeriodo'

type ApiError = components['schemas']['Error']
type Vista = 'intereses' | 'actualizacion' | 'montos'

const submitButton =
  'inline-flex min-h-12 items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover aria-disabled:opacity-60'

/**
 * Calculadoras (DESIGN.md §11.16, contratos T-79, T-94 y T-100): los intereses de una lista de importes con la tasa
 * pasiva del BCRA o una de ARCA, la actualización de importes por IPC, RIPTE o ISBIC, y los montos oficiales de un mes.
 * La pantalla no calcula: muestra lo que informa la API.
 */
export function CalculadorasPage() {
  const [vista, setVista] = useCaseField<Vista>('calculadoras.vista', 'intereses')
  return (
    <div className="report-print grid min-w-0 gap-6">
      <PageHeader icon={Calculator} title="Calculadoras" vineta="abaco">
        Los intereses de una lista de importes con la tasa pasiva del BCRA o las de ARCA, la actualización de importes
        por IPC, RIPTE o ISBIC, y los montos oficiales de un mes desde 1995. Cada número sale con su fuente.
      </PageHeader>
      <div role="group" aria-label="Calculadora" className="segmented-group no-print justify-self-start">
        <button type="button" className="segmented-btn" aria-pressed={vista === 'intereses'} onClick={() => setVista('intereses')}>
          Intereses
        </button>
        <button type="button" className="segmented-btn" aria-pressed={vista === 'actualizacion'} onClick={() => setVista('actualizacion')}>
          Actualizar importes
        </button>
        <button type="button" className="segmented-btn" aria-pressed={vista === 'montos'} onClick={() => setVista('montos')}>
          Montos de un período
        </button>
      </div>
      {vista === 'intereses' && <InterestCalculator />}
      {vista === 'actualizacion' && <UpdateCalculator />}
      {vista === 'montos' && <AmountsByPeriod />}
    </div>
  )
}

/** Mensaje de la API, con la nota de datos faltantes cuando corresponde (404 `SIN_DATOS`). */
function ApiMessage({ error, failed, suggestion, onCorregir }: {
  error?: ApiError
  failed: boolean
  suggestion: string
  onCorregir: (campo: string, problema: string) => void
}) {
  const message = error
    ? mensajeLegible(error.mensaje)
    : failed ? 'No pudimos calcular. Lo que cargaste sigue acá: verificá la conexión y volvé a intentar.' : undefined
  return (
    <div role="status" className={!message ? 'sr-only' : isNoData(error) ? 'no-data-region' : 'callout-banner is-danger'}>
      {message && isNoData(error) && <NoDataNotice suggestion={suggestion}><p className="m-0">{message}</p></NoDataNotice>}
      {message && !isNoData(error) && <p className="m-0 font-semibold">{message}</p>}
      <DatosRechazados error={error} puedeCorregir={['fecha_liquidacion', 'importes', 'serie', 'periodo_destino', 'adicional']} onCorregir={onCorregir} />
      <CodigoSolicitud error={error} />
    </div>
  )
}

/** Las filas de importes: una fecha (intereses) o un mes (actualización), el importe y un concepto opcional. */
function RowsEditor<Row extends { id: number; monto: string; concepto?: string }>({ kind, rows, errors, disabled, onChange, blank }: {
  kind: 'fecha' | 'periodo'
  rows: Row[]
  errors: Record<string, string>
  disabled: boolean
  onChange: (rows: Row[]) => void
  blank: () => Omit<Row, 'id'>
}) {
  const label = kind === 'fecha' ? 'Fecha' : 'Período'
  const edit = (id: number, change: Partial<Row>) => onChange(rows.map((row) => (row.id === id ? { ...row, ...change } : row)))
  const full = rows.length >= MAX_IMPORTES
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-3">
      <legend className="mb-2 text-sm font-bold text-slate-800">Importes</legend>
      {errors.importes && <p role="alert" className="m-0 text-sm text-danger">{errors.importes}</p>}
      {rows.map((row, index) => (
        <div key={row.id} role="group" aria-label={`Fila ${index + 1}`}
          className="grid min-w-0 grid-cols-2 items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,11rem)_minmax(0,1fr)_auto]">
          <CaseInput id={`calc-${kind}-${row.id}`} label={`${label} ${index + 1}`} type={kind === 'fecha' ? 'date' : 'month'} required
            value={(row as unknown as Record<string, string>)[kind] ?? ''} error={errors[`importes.${index}.${kind}`]}
            onChange={(value) => edit(row.id, { [kind]: value } as Partial<Row>)} />
          <CaseInput id={`calc-monto-${row.id}`} label={`Importe ${index + 1}`} inputMode="decimal" required
            value={row.monto} error={errors[`importes.${index}.monto`]} onChange={(monto) => edit(row.id, { monto } as Partial<Row>)} />
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <CaseInput id={`calc-concepto-${row.id}`} label={`Concepto ${index + 1} (opcional)`}
              value={row.concepto ?? ''} error={errors[`importes.${index}.concepto`]}
              onChange={(concepto) => edit(row.id, { concepto } as Partial<Row>)} />
          </div>
          {/* Con una sola fila no hay nada que quitar: el botón aparece con la segunda (E1-07). */}
          {rows.length > 1 && <button type="button" aria-label={`Quitar importe ${index + 1}`} title="Quitar importe"
            className="col-span-2 inline-flex min-h-11 items-center gap-2 justify-self-start rounded-md px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 sm:col-span-1 sm:mt-6 sm:size-12 sm:justify-center sm:px-0"
            onClick={() => onChange(rows.filter(({ id }) => id !== row.id))}>
            <X aria-hidden="true" size={16} /> <span className="sm:sr-only">Quitar</span>
          </button>}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={secondaryButton + ' inline-flex items-center gap-2'} aria-disabled={full}
          onClick={() => { if (!full) onChange([...rows, { ...blank(), id: Math.max(-1, ...rows.map(({ id }) => id)) + 1 } as Row]) }}>
          <Plus aria-hidden="true" size={16} /> Agregar importe
        </button>
        {full && <span className="text-xs text-slate-600">La API acepta hasta {MAX_IMPORTES} importes.</span>}
      </div>
    </fieldset>
  )
}

/** Agrega las filas leídas de la planilla; si la primera fila está vacía, la reemplaza. */
function appendRows<Row extends { id: number; monto: string }>(rows: Row[], added: Omit<Row, 'id'>[]) {
  const kept = rows.length === 1 && !rows[0].monto ? [] : rows
  let next = Math.max(-1, ...kept.map(({ id }) => id)) + 1
  return [...kept, ...added.map((row) => ({ ...row, id: next++ }) as Row)].slice(0, MAX_IMPORTES)
}

function InterestCalculator() {
  const [draft, setDraft] = useCaseField('calculadoras.intereses', {
    fecha_liquidacion: '', tasa: TASA_POR_DEFECTO as TasaInteres, importes: [{ id: 0, fecha: '', monto: '', concepto: '' }] as InterestRow[],
    adicional: adicionalVacio as AdicionalDraft | undefined,
  })
  const tasa = draft.tasa ?? TASA_POR_DEFECTO
  const adicional = draft.adicional ?? adicionalVacio
  const [saved, setSaved] = useCaseField<InterestResult | undefined>('calculadoras.intereses.resultado', undefined)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [reading, setReading] = useState(false)
  const validation = useRef<HTMLDivElement>(null)
  const calculation = useMutation({
    mutationFn: (body: InterestRequest) => {
      const example = apiEnv.mode === 'mock' ? interestExample(body) : undefined
      return apiClient.POST('/v1/intereses', { body, ...(example ? { headers: { Prefer: 'example=' + example } } : {}) })
    },
    gcTime: 0,
    onSuccess: ({ data }) => { if (data) setSaved(data) },
  })
  const result = calculation.data?.data ?? (calculation.isIdle ? saved : undefined)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (calculation.isPending || reading) return
    const parsed = parseInterest(draft)
    if (!parsed.success) {
      calculation.reset()
      setErrors(issuesByPath(parsed.error.issues))
      requestAnimationFrame(() => validation.current?.focus())
      return
    }
    setErrors({})
    calculation.mutate(parsed.data)
  }

  return (
    <>
      <form className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6" method="post" noValidate onSubmit={submit} aria-labelledby="calc-intereses">
        <div className="grid gap-1">
          <h2 id="calc-intereses" className="surface-heading m-0">Calculadora de intereses</h2>
          <p className="m-0 text-sm text-slate-700 prose-measure">
            Cada importe gana intereses desde su fecha hasta la de liquidación, con la tasa que elijas. Para una sentencia,
            con prescripción, aguinaldo y pagos a cuenta, usá la liquidación.
          </p>
        </div>
        {Object.keys(errors).length > 0 && <ErrorSummary ref={validation} errors={errors} title="Revisá estos campos antes de calcular" />}
        <fieldset disabled={calculation.isPending} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <legend className="sr-only">Fecha de liquidación</legend>
          <CaseInput id="calc-fecha-liquidacion" label="Fecha de liquidación" type="date" required
            hint="Hasta cuándo corren los intereses." value={draft.fecha_liquidacion} error={errors.fecha_liquidacion}
            onChange={(fecha_liquidacion) => setDraft((current) => ({ ...current, fecha_liquidacion }))} />
        </fieldset>
        <TasaInteresSelector name="calc-tasa" value={tasa} disabled={calculation.isPending}
          onChange={(nueva) => setDraft((current) => ({ ...current, tasa: nueva }))} />
        {tasa === TASA_POR_DEFECTO && (
          <AdicionalTituloFields id="calc-adicional" value={adicional} errors={errors} disabled={calculation.isPending}
            onChange={(nuevo) => setDraft((current) => ({ ...current, adicional: nuevo }))} />
        )}
        <RowsEditor kind="fecha" rows={draft.importes} errors={errors} disabled={calculation.isPending}
          blank={() => ({ fecha: '', monto: '', concepto: '' })}
          onChange={(importes) => setDraft((current) => ({ ...current, importes }))} />
        <PlanillaInput id="calc-planilla-intereses" label="Elegir una planilla de importes" columns="fecha, monto y concepto (opcional)"
          example="31/03/2024	100000,00	Diferencia de marzo" onBusy={setReading}
          onImport={(text) => {
            const added = importInterestRows(text)
            setDraft((current) => ({ ...current, importes: appendRows(current.importes, added) }))
            return added.length
          }} />
        <ApiMessage onCorregir={(campo, problema) => setErrors({ [campo]: problema })}
          error={calculation.data?.error} failed={calculation.isError || (calculation.isSuccess && !result)}
          suggestion={tasa === TASA_POR_DEFECTO
            ? 'La tasa pasiva está cargada desde el 01/04/1991 hasta la última publicación del BCRA.'
            : 'Las tasas de ARCA están cargadas desde el 02/04/1991.'} />
        <div className="flex justify-end">
          <button type="submit" className={submitButton} aria-disabled={calculation.isPending || reading}>
            {calculation.isPending ? 'Calculando…' : 'Calcular intereses'} <ArrowRight aria-hidden="true" size={16} />
          </button>
        </div>
      </form>
      {result && <InterestResults result={result} />}
    </>
  )
}

function UpdateCalculator() {
  const [draft, setDraft] = useCaseField('calculadoras.actualizacion', {
    serie: 'ipc' as UpdateSeries | '', periodo_destino: '', importes: [{ id: 0, periodo: '', monto: '', concepto: '' }] as UpdateRow[],
  })
  const [saved, setSaved] = useCaseField<UpdateResult | undefined>('calculadoras.actualizacion.resultado', undefined)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [reading, setReading] = useState(false)
  const validation = useRef<HTMLDivElement>(null)
  const calculation = useMutation({
    mutationFn: (body: UpdateRequest) => apiClient.POST('/v1/actualizacion', { body }),
    gcTime: 0,
    onSuccess: ({ data }) => { if (data) setSaved(data) },
  })
  const result = calculation.data?.data ?? (calculation.isIdle ? saved : undefined)
  const seriesOptions = Object.fromEntries(offeredUpdateSeries.map((key) => [key, updateSeries[key].label])) as Partial<Record<UpdateSeries, string>>

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (calculation.isPending || reading) return
    const parsed = parseUpdate(draft)
    if (!parsed.success) {
      calculation.reset()
      setErrors(issuesByPath(parsed.error.issues))
      requestAnimationFrame(() => validation.current?.focus())
      return
    }
    setErrors({})
    calculation.mutate(parsed.data)
  }

  return (
    <>
      <form className="surface no-print grid min-w-0 gap-5 p-4 sm:p-6" method="post" noValidate onSubmit={submit} aria-labelledby="calc-actualizacion">
        <div className="grid gap-1">
          <h2 id="calc-actualizacion" className="surface-heading m-0">Actualizar importes</h2>
          <p className="m-0 text-sm text-slate-700 prose-measure">
            Lleva cada importe de su mes al de destino con la serie elegida. Es una cuenta sobre el índice: no es la movilidad
            legal ni un criterio judicial.
          </p>
        </div>
        {Object.keys(errors).length > 0 && <ErrorSummary ref={validation} errors={errors} title="Revisá estos campos antes de calcular" />}
        <fieldset disabled={calculation.isPending} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <legend className="sr-only">Serie y destino</legend>
          <CaseSelect<UpdateSeries | ''> id="calc-serie" label="Serie" required options={seriesOptions}
            hint={draft.serie ? updateSeries[draft.serie].help : undefined} value={draft.serie} error={errors.serie}
            onChange={(serie) => setDraft((current) => ({ ...current, serie }))} />
          <CaseInput id="calc-periodo-destino" label="Período de destino" type="month" required
            hint="El mes al que se llevan los importes." value={draft.periodo_destino} error={errors.periodo_destino}
            onChange={(periodo_destino) => setDraft((current) => ({ ...current, periodo_destino }))} />
        </fieldset>
        <RowsEditor kind="periodo" rows={draft.importes} errors={errors} disabled={calculation.isPending}
          blank={() => ({ periodo: '', monto: '', concepto: '' })}
          onChange={(importes) => setDraft((current) => ({ ...current, importes }))} />
        <PlanillaInput id="calc-planilla-actualizacion" label="Elegir una planilla de importes" columns="período, monto y concepto (opcional)"
          example="01/2020	10000,00	Cuota de enero" onBusy={setReading}
          onImport={(text) => {
            const added = importUpdateRows(text)
            setDraft((current) => ({ ...current, importes: appendRows(current.importes, added) }))
            return added.length
          }} />
        <ApiMessage onCorregir={(campo, problema) => setErrors({ [campo]: problema })}
          error={calculation.data?.error} failed={calculation.isError || (calculation.isSuccess && !result)}
          suggestion="Revisá que los meses estén en la serie: en Índices oficiales está la cobertura de cada una." />
        <div className="flex justify-end">
          <button type="submit" className={submitButton} aria-disabled={calculation.isPending || reading}>
            {calculation.isPending ? 'Calculando…' : 'Actualizar importes'} <ArrowRight aria-hidden="true" size={16} />
          </button>
        </div>
      </form>
      {result && <UpdateResults result={result} />}
    </>
  )
}

/** Veredicto, tabla, advertencias y trazabilidad: la misma estructura en las dos calculadoras. */
function ResultLayout({ id, title, amount, periodo, versionDatos, source, seal, kpis, report, table, warnings, trace, criterios }: {
  id: string
  title: string
  amount: string
  periodo: string
  versionDatos: string
  source: object
  seal: string
  kpis: ReactNode
  report: ReactNode
  table: ReactNode
  warnings: string[]
  trace: components['schemas']['Paso'][]
  criterios?: components['schemas']['CriteriosAplicados']
}) {
  return (
    <section aria-labelledby={id} className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={id} className="surface-heading m-0 text-xl">Resultado</h2>
        {report}
      </div>
      {apiEnv.mode === 'mock' && (
        <p className="callout-banner is-warning m-0 font-medium">Resultado de demostración: Prism devuelve el ejemplo del contrato.</p>
      )}
      <div className="surface overflow-hidden">
        <div className="result-primary grid gap-2.5">
          <h3 className="m-0 text-sm font-semibold text-white/90">{title}</h3>
          <VerdictAmount amount={amount} source={source} seal={seal} />
          <p className="m-0 text-sm text-white/85">{periodo} · datos oficiales de {formatPeriodo(versionDatos)}</p>
          <VerFundamento titulo={title} importe={amount} paso={pasoDelImporte(trace, amount)} periodo={periodo} versionDatos={versionDatos}
            criterios={criterios} pasos={trace.length} onVerPasos={() => document.getElementById(`${id}-traza`)?.scrollIntoView?.({ block: 'start' })} />
        </div>
        <dl className="verdict-kpis m-0 sm:grid-cols-3">{kpis}</dl>
      </div>
      {warnings.length > 0 && (
        <div className="callout-banner is-warning m-0">
          <ul className="m-0 grid gap-1 ps-5">{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
        </div>
      )}
      <div className="surface table-card min-w-0 p-4 sm:p-6">{table}</div>
      <section aria-labelledby={`${id}-traza`} className="grid min-w-0 gap-3">
        <h3 id={`${id}-traza`} className="surface-heading m-0">Trazabilidad</h3>
        <StepTraceList steps={trace} />
        <CriteriosAplicados criterios={criterios} />
      </section>
    </section>
  )
}

function Kpi({ label, children, tone }: { label: string; children: ReactNode; tone?: 'official' | 'judicial' }) {
  return (
    <div className={['verdict-kpi', tone && `is-${tone}`].filter(Boolean).join(' ')}>
      <dt className="text-xs font-medium text-slate-600">{label}</dt>
      <dd className="m-0 text-lg">{children}</dd>
    </div>
  )
}

/** El sello nombra la tasa; con el adicional de la sentencia, el porcentaje que informa su paso (T-110). */
function selloDeLaTasa(result: InterestResult) {
  const adicional = result.trazabilidad.find(({ paso }) => paso === PASO_ADICIONAL)
  const sello = tasasInteres[result.tasa].sello
  return adicional ? `${sello} + ${formatDecimal(adicional.valor)} %` : sello
}

export function InterestResults({ result }: { result: InterestResult }) {
  return (
    <ResultLayout id="calc-resultado-intereses" title="Total con intereses" amount={result.totales.total} source={result}
      periodo={`Al ${formatIsoDate(result.fecha_liquidacion)}`} versionDatos={result.version_datos}
      seal={`${selloDeLaTasa(result)} al ${formatIsoDate(result.fecha_liquidacion)}`}
      report={<ExportToolbar buildReport={() => interestReport(result, apiEnv.mode === 'mock')} />}
      warnings={result.advertencias} trace={result.trazabilidad} criterios={result.criterios}
      kpis={<>
        <Kpi label="Capital" tone="official"><MoneyDisplay amount={result.totales.capital} /></Kpi>
        <Kpi label="Intereses" tone="judicial"><MoneyDisplay amount={result.totales.intereses} /></Kpi>
        <Kpi label="Fecha de liquidación"><time dateTime={result.fecha_liquidacion} className="tabular-amount">{formatIsoDate(result.fecha_liquidacion)}</time></Kpi>
      </>}
      table={
        <div className="data-table-wrap">
          <table className="data-table">
            <caption className="px-3 pt-3 pb-2.5 text-start text-sm font-semibold text-slate-900">Intereses de cada importe</caption>
            <thead>
              <tr>
                <th scope="col" className="text-start">Fecha</th>
                <th scope="col" className="text-start">Concepto</th>
                <th scope="col" className="text-end">Importe</th>
                <th scope="col" className="col-p3 text-end">Coeficiente</th>
                <th scope="col" className="text-end">Intereses</th>
                <th scope="col" className="col-total text-end">Total</th>
              </tr>
            </thead>
            <tbody>
              {result.importes.map((importe, index) => (
                <tr key={index}>
                  <th scope="row" className="text-start tabular-amount">{formatIsoDate(importe.fecha)}</th>
                  <td className="text-start">{importe.concepto ?? <span className="text-slate-500">—</span>}</td>
                  <td className="text-end whitespace-nowrap"><MoneyDisplay amount={importe.monto} weight="normal" /></td>
                  <td className="col-p3 text-end font-mono text-xs tabular-amount">{importe.coeficiente.replace('.', ',')}</td>
                  <td className="text-end whitespace-nowrap"><MoneyDisplay amount={importe.interes} weight="medium" /></td>
                  <td className="col-total text-end whitespace-nowrap"><MoneyDisplay amount={importe.total} weight="semibold" /></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={2} className="text-start">Totales</th>
                <td className="text-end whitespace-nowrap"><MoneyDisplay amount={result.totales.capital} weight="semibold" /></td>
                <td className="col-p3" />
                <td className="text-end whitespace-nowrap"><MoneyDisplay amount={result.totales.intereses} weight="semibold" /></td>
                <td className="col-total text-end whitespace-nowrap"><MoneyDisplay amount={result.totales.total} weight="semibold" /></td>
              </tr>
            </tfoot>
          </table>
        </div>
      } />
  )
}

export function UpdateResults({ result }: { result: UpdateResult }) {
  return (
    <ResultLayout id="calc-resultado-actualizacion" title="Total actualizado" amount={result.totales.actualizado} source={result}
      periodo={`A valores de ${formatPeriodo(result.periodo_destino)}`} versionDatos={result.version_datos}
      seal={`${updateSeries[result.serie].label} de ${formatPeriodo(result.periodo_destino)}`}
      report={<ExportToolbar buildReport={() => updateReport(result, apiEnv.mode === 'mock')} />}
      warnings={result.advertencias} trace={result.trazabilidad} criterios={result.criterios}
      kpis={<>
        <Kpi label="Total original" tone="official"><MoneyDisplay amount={result.totales.original} /></Kpi>
        <Kpi label={`${updateSeries[result.serie].label} de ${formatPeriodo(result.periodo_destino)}`}>
          <span className="font-semibold tabular-amount">{formatDecimal(result.valor_destino)}</span>
        </Kpi>
        <Kpi label="Unidad"><span className="text-sm text-slate-700">{result.unidad}</span></Kpi>
      </>}
      table={
        <div className="data-table-wrap">
          <table className="data-table">
            <caption className="px-3 pt-3 pb-2.5 text-start text-sm font-semibold text-slate-900">Cada importe actualizado</caption>
            <thead>
              <tr>
                <th scope="col" className="text-start">Período</th>
                <th scope="col" className="text-start">Concepto</th>
                <th scope="col" className="text-end">Importe</th>
                <th scope="col" className="col-p3 text-end">Valor de la serie</th>
                <th scope="col" className="col-p3 text-end">Coeficiente</th>
                <th scope="col" className="text-end">Variación</th>
                <th scope="col" className="col-total text-end">Actualizado</th>
              </tr>
            </thead>
            <tbody>
              {result.importes.map((importe, index) => (
                <tr key={index}>
                  <th scope="row" className="text-start tabular-amount">{formatPeriodo(importe.periodo)}</th>
                  <td className="text-start">{importe.concepto ?? <span className="text-slate-500">—</span>}</td>
                  <td className="text-end whitespace-nowrap"><MoneyDisplay amount={importe.monto} weight="normal" /></td>
                  <td className="col-p3 text-end tabular-amount">{formatDecimal(importe.valor_origen)}</td>
                  <td className="col-p3 text-end font-mono text-xs tabular-amount">{importe.coeficiente.replace('.', ',')}</td>
                  <td className="text-end whitespace-nowrap tabular-amount">{formatDecimal(importe.variacion)} %</td>
                  <td className="col-total text-end whitespace-nowrap"><MoneyDisplay amount={importe.actualizado} weight="semibold" /></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={2} className="text-start">Totales</th>
                <td className="text-end whitespace-nowrap"><MoneyDisplay amount={result.totales.original} weight="semibold" /></td>
                <td className="col-p3" />
                <td className="col-p3" />
                <td />
                <td className="col-total text-end whitespace-nowrap"><MoneyDisplay amount={result.totales.actualizado} weight="semibold" /></td>
              </tr>
            </tfoot>
          </table>
        </div>
      } />
  )
}
