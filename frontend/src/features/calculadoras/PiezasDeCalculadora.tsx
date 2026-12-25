import { ArrowRight, Plus, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { apiEnv } from '../../api/client'
import type { components } from '../../api/schema'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { CriteriosAplicados } from '../../components/ui/CriteriosAplicados'
import { DatosRechazados } from '../../components/ui/DatosRechazados'
import { NoDataNotice } from '../../components/ui/NoDataNotice'
import { StepTraceList } from '../../components/ui/StepTraceList'
import { Reparto, type Parte } from '../../components/ui/Reparto'
import { VerdictAmount } from '../../components/ui/VerdictAmount'
import { VerFundamento } from '../../components/ui/VerFundamento'
import { isNoData } from '../../lib/apiErrors'
import { mensajeLegible } from '../../lib/erroresDelMotor'
import { formatPeriodo } from '../../lib/format'
import { pasoDelImporte } from '../../lib/fundamento'
import { CaseInput, secondaryButton } from '../caso/CaseFields'
import { MAX_IMPORTES } from './calculatorDrafts'

type ApiError = components['schemas']['Error']

/** El botón que calcula, al pie de cada formulario. */
export function SubmitButton({ busy, pending, children }: { busy: boolean; pending: boolean; children: ReactNode }) {
  return (
    <div className="flex justify-end">
      <button type="submit" aria-disabled={busy}
        className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover aria-disabled:opacity-60">
        {pending ? 'Calculando…' : children} <ArrowRight aria-hidden="true" size={16} />
      </button>
    </div>
  )
}

/** Mensaje de la API, con la nota de datos faltantes cuando corresponde (404 `SIN_DATOS`). */
export function ApiMessage({ error, failed, suggestion, onCorregir }: {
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
export function RowsEditor<Row extends { id: number; monto: string; concepto?: string }>({ kind, rows, errors, disabled, onChange, blank, extra }: {
  kind: 'fecha' | 'periodo'
  rows: Row[]
  errors: Record<string, string>
  disabled: boolean
  onChange: (rows: Row[]) => void
  blank: () => Omit<Row, 'id'>
  /** Un campo más por fila, entre el mes y el importe. Con él, el mes es opcional: la moneda de T-236. */
  extra?: (row: Row, index: number, edit: (change: Partial<Row>) => void) => ReactNode
}) {
  const label = kind === 'fecha' ? 'Fecha' : extra ? 'Mes' : 'Período'
  const edit = (id: number, change: Partial<Row>) => onChange(rows.map((row) => (row.id === id ? { ...row, ...change } : row)))
  const full = rows.length >= MAX_IMPORTES
  return (
    <fieldset disabled={disabled} className="@container grid min-w-0 gap-3">
      <legend className="mb-2 text-sm font-bold text-slate-800">Importes</legend>
      {errors.importes && <p role="alert" className="m-0 text-sm text-danger">{errors.importes}</p>}
      {rows.map((row, index) => (
        <div key={row.id} role="group" aria-label={`Fila ${index + 1}`}
          className={'grid min-w-0 grid-cols-2 items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 ' + (extra
            ? '@4xl:grid-cols-[minmax(0,14rem)_minmax(0,20rem)_minmax(0,9.5rem)_minmax(0,1fr)_auto]'
            : 'sm:grid-cols-[minmax(0,11rem)_minmax(0,11rem)_minmax(0,1fr)_auto]')}>
          <CaseInput id={`calc-${kind}-${row.id}`} label={`${label} ${index + 1}`} type={kind === 'fecha' ? 'date' : 'month'} required={!extra}
            value={(row as unknown as Record<string, string>)[kind] ?? ''} error={errors[`importes.${index}.${kind}`]}
            onChange={(value) => edit(row.id, { [kind]: value } as Partial<Row>)} />
          {extra?.(row, index, (change) => edit(row.id, change))}
          <CaseInput id={`calc-monto-${row.id}`} label={`Importe ${index + 1}`} inputMode="decimal" required
            value={row.monto} error={errors[`importes.${index}.monto`]} onChange={(monto) => edit(row.id, { monto } as Partial<Row>)} />
          <div className={extra ? 'min-w-0' : 'col-span-2 min-w-0 sm:col-span-1'}>
            <CaseInput id={`calc-concepto-${row.id}`} label={`Concepto ${index + 1} (opcional)`}
              value={row.concepto ?? ''} error={errors[`importes.${index}.concepto`]}
              onChange={(concepto) => edit(row.id, { concepto } as Partial<Row>)} />
          </div>
          {/* Con una sola fila no hay nada que quitar: el botón aparece con la segunda (E1-07). */}
          {rows.length > 1 && <button type="button" aria-label={`Quitar importe ${index + 1}`} title="Quitar importe"
            className={'col-span-2 inline-flex min-h-11 items-center gap-2 justify-self-start rounded-md px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 ' + (extra
              ? '@4xl:col-span-1 @4xl:mt-6 @4xl:size-12 @4xl:justify-center @4xl:px-0'
              : 'sm:col-span-1 sm:mt-6 sm:size-12 sm:justify-center sm:px-0')}
            onClick={() => onChange(rows.filter(({ id }) => id !== row.id))}>
            <X aria-hidden="true" size={16} /> <span className={extra ? '@4xl:sr-only' : 'sm:sr-only'}>Quitar</span>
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

/** Veredicto, tabla, advertencias y trazabilidad: la misma estructura en todas las calculadoras. */
export function ResultLayout({ id, title, amount, periodo, versionDatos, source, seal, partes, kpis, report, table, warnings, trace, criterios }: {
  id: string
  title: string
  amount: string
  periodo: string
  versionDatos: string
  source: object
  seal: string
  /** De qué está hecho el total, si se reparte. */
  partes?: Parte[]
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
        <h2 id={id} tabIndex={-1} className="surface-heading m-0 text-xl">Resultado</h2>
        {report}
      </div>
      {apiEnv.mode === 'mock' && (
        <p className="callout-banner is-warning m-0 font-medium">Resultado de demostración: los importes son los de un ejemplo fijo.</p>
      )}
      <div className="surface overflow-hidden">
        <div className="result-primary grid gap-2.5">
          <h3 className="m-0 text-sm font-semibold text-white/90">{title}</h3>
          <VerdictAmount amount={amount} source={source} seal={seal} />
          {partes && <Reparto rotulo="De qué está hecho el total" partes={partes} />}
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

export function Kpi({ label, children, tone }: { label: string; children: ReactNode; tone?: 'official' | 'judicial' }) {
  return (
    <div className={['verdict-kpi', tone && `is-${tone}`].filter(Boolean).join(' ')}>
      <dt className="text-xs font-medium text-slate-600">{label}</dt>
      <dd className="m-0 text-lg">{children}</dd>
    </div>
  )
}
