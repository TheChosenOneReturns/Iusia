import '../../styles/formularios.css'
import { useId, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react'
import { ChevronDown, Trash2, X } from 'lucide-react'
import { MonthInput } from './MonthInput'
import { TiraDeMeses } from './TiraDeMeses'
import { formatPeriodo } from '../../lib/format'
import { importeDePlanilla } from '../../lib/readCsvRows'
import { conSuMoneda, formatEnMoneda, llevaMoneda, monedasDelMes, nombreDeMoneda, type Currency } from '../../lib/monedas'

export interface LedgerRow {
  id: number
  periodo: string
  monto: string
  tipo?: string
  /** Aguinaldo incluido en `monto`, tal como lo informa el documento importado. */
  sac?: string
  /** Moneda de `monto` y de `sac` en una remuneración anterior a 1992. Sin ella, pesos; `''` falta elegirla. */
  moneda?: Currency | ''
  /** Montos cobrados aparte del haber, cada uno en su columna opcional (liquidación, contrato T-46). */
  suplemento?: string
  subsidios?: string
  /** Lo que el detalle del beneficio trae de cada mes, además de la remuneración (conciliación, contrato T-190). */
  coeficiente?: string
  actualizada?: string
}

/** Columna opcional de importe: `head` encabeza la columna y `label` nombra el campo de cada fila. */
export interface LedgerAmountColumn {
  key: 'suplemento' | 'subsidios' | 'coeficiente' | 'actualizada'
  head: string
  label: string
}

/** Textos de un libro: cada uso nombra sus filas (y su género) a su manera. */
export interface LedgerText {
  group: string
  period: string
  amount: string
  type?: string
  remove: string
  count: (n: number) => string
  rest: (n: number) => string
  first: string
  clear: string
  confirm: (n: number) => string
}

const visibleByDefault = 12

/** Un importe entero o con sus centavos: recién entonces se muestra con los puntos. A medio escribir se ve tal cual. */
const IMPORTE = /^\d+(?:[.,]\d{1,2})?$/

/** La celda de un importe: escrita con sus puntos mientras nadie la toca; al entrar, el número tal como se cargó. */
function Celda({ valor, moneda, children }: { valor: string; moneda?: Currency | ''; children: ReactNode }) {
  const limpio = valor.trim()
  return (
    <span className="ledger-celda">
      {children}
      {IMPORTE.test(limpio) && <span aria-hidden="true" className="ledger-importe">{formatEnMoneda(limpio.replace(',', '.'), moneda)}</span>}
    </span>
  )
}

/** Enter y las flechas van a la misma columna de la fila de al lado, como en una planilla. */
function moverse(evento: KeyboardEvent<HTMLInputElement>) {
  const paso = evento.key === 'ArrowUp' || (evento.key === 'Enter' && evento.shiftKey) ? -1 : evento.key === 'ArrowDown' || evento.key === 'Enter' ? 1 : 0
  if (!paso || evento.altKey || evento.ctrlKey || evento.metaKey) return
  const columna = evento.currentTarget.dataset.columna
  const campos = [...evento.currentTarget.closest('ol')?.querySelectorAll<HTMLInputElement>(`input[data-columna="${columna}"]`) ?? []]
  const otro = campos[campos.indexOf(evento.currentTarget) + paso]
  evento.preventDefault()
  otro?.focus()
  otro?.select()
}
const control = 'wizard-control min-h-11 w-full min-w-0 rounded-md border px-2.5 py-1.5 text-sm text-slate-950'

/**
 * Libro mensual compacto (DESIGN.md §8.6, importación): una fila por mes con
 * período, importe, tipo opcional, importes aparte opcionales y quitar. Con muchos meses muestra los
 * primeros y el resto a pedido; si hay errores, todo queda a la vista. Solo
 * cuenta filas y ordena textos de período: no suma importes.
 */
export function MonthlyLedger({
  rows,
  errors,
  errorPath,
  idPrefix,
  text,
  hint,
  typeOptions,
  amountColumns = [],
  amountOptional = false,
  withCurrency = false,
  rowNote,
  onEdit,
  onRemove,
  onRemoveAll,
}: {
  rows: readonly LedgerRow[]
  errors: Record<string, string>
  /** Prefijo de las claves de error: `${errorPath}.${índice}.periodo`. */
  errorPath: string
  idPrefix: string
  text: LedgerText
  hint?: string
  typeOptions?: Record<string, string>
  /** Importes opcionales de cada mes, aparte de `monto`: vacíos significan que no se cobró nada aparte. */
  amountColumns?: readonly LedgerAmountColumn[]
  /** `monto` puede faltar si el mes trae otro importe. */
  amountOptional?: boolean
  /** Cada fila anterior a 1992 en relación de dependencia dice en qué moneda está (contrato T-237). */
  withCurrency?: boolean
  /** Vacía, la fila no lleva nota. */
  rowNote?: (index: number) => string
  onEdit: (id: number, change: Partial<Omit<LedgerRow, 'id'>>) => void
  onRemove: (id: number) => void
  onRemoveAll: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const hintId = useId()
  const lista = useRef<HTMLOListElement>(null)

  if (rows.length === 0) return null

  const errorOf = (index: number, field: string) => errors[`${errorPath}.${index}.${field}`]
  const fields = ['periodo', 'monto', 'tipo', 'moneda', ...amountColumns.map(({ key }) => key)]
  const hasErrors = rows.some((_, index) => fields.some((field) => errorOf(index, field)))
  const collapsed = !expanded && !hasErrors && rows.length > visibleByDefault
  const shown = collapsed ? rows.slice(0, visibleByDefault) : rows
  const periods = rows.map(({ periodo }) => periodo).filter(Boolean).sort()

  /** «$ 1.234.567,89», como lo copia una planilla, entra limpio. */
  const pegar = (evento: ClipboardEvent<HTMLInputElement>, guardar: (importe: string) => void) => {
    const texto = evento.clipboardData.getData('text')
    const limpio = importeDePlanilla(texto)
    if (limpio === texto || !IMPORTE.test(limpio)) return
    evento.preventDefault()
    guardar(limpio)
  }

  return (
    <div className="payment-ledger" data-with-type={typeOptions ? '' : undefined}
      data-amount-columns={amountColumns.length || undefined}
    >
      <div className="payment-ledger-summary">
        <p className="m-0 text-sm text-slate-700" aria-live="polite">
          <strong className="font-semibold text-slate-900 tabular-amount">{text.count(rows.length)}</strong>
          {periods.length > 1 && (
            <> · de <span className="tabular-amount">{formatPeriodo(periods[0])}</span> a <span className="tabular-amount">{formatPeriodo(periods[periods.length - 1])}</span></>
          )}
        </p>
        {confirmClear ? (
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-700">{text.confirm(rows.length)}</span>
            <button type="button" className="payment-ledger-danger" onClick={() => { onRemoveAll(); setConfirmClear(false) }}>
              {text.clear}
            </button>
            <button type="button" className="payment-ledger-ghost" onClick={() => setConfirmClear(false)}>Cancelar</button>
          </span>
        ) : (
          rows.length > 1 && (
            <button type="button" className="payment-ledger-ghost" onClick={() => setConfirmClear(true)}>
              <Trash2 aria-hidden="true" size={14} /> {text.clear}
            </button>
          )
        )}
      </div>
      <TiraDeMeses filas={rows} lista={lista} onAbrir={() => setExpanded(true)} />
      {hint && <p id={hintId} className="m-0 text-xs text-slate-600">{hint}</p>}

      <div className="payment-ledger-head" aria-hidden="true">
        <span>#</span>
        <span>Período</span>
        <span>{amountOptional ? text.amount : 'Importe'}</span>
        {typeOptions && <span>Tipo</span>}
        {amountColumns.map(({ key, head }) => <span key={key} className="payment-ledger-head-amount">{head}</span>)}
        <span />
      </div>

      <ol ref={lista} className="payment-ledger-rows">
        {shown.map((row, index) => {
          const n = index + 1
          const periodError = errorOf(index, 'periodo')
          const amountError = errorOf(index, 'monto')
          const typeError = errorOf(index, 'tipo')
          const tipoValido = typeOptions && row.tipo && Object.hasOwn(typeOptions, row.tipo)
          const errorId = `${idPrefix}-fila-${row.id}-error`
          const nota = rowNote?.(index)
          const currencyError = errorOf(index, 'moneda')
          const extraErrors = amountColumns.map(({ key }) => errorOf(index, key))
          const message = [periodError, amountError, typeError, currencyError, ...extraErrors].filter(Boolean).join(' ')
          const conMoneda = withCurrency && llevaMoneda(row)
          const edit = (change: Partial<Omit<LedgerRow, 'id'>>) =>
            onEdit(row.id, withCurrency ? conSuMoneda(row, change) : change)
          return (
            <li key={row.id} data-fila={row.id}>
              <div role="group" aria-label={`${text.group} ${n}`} className="payment-ledger-row" data-invalid={message ? '' : undefined}>
                <span className="payment-ledger-index tabular-amount" aria-hidden="true">{n}</span>
                <MonthInput
                  id={`${idPrefix}-periodo-${row.id}`}
                  label={`${text.period} ${n}`}
                  ariaLabel={`${text.period} ${n}`}
                  required
                  ariaInvalid={Boolean(periodError)}
                  ariaDescribedBy={periodError ? errorId : undefined}
                  value={row.periodo}
                  onChange={(periodo) => edit({ periodo })}
                  className={`${control} tabular-amount`}
                />
                <Celda valor={row.monto ?? ''} moneda={row.moneda}><input
                  id={`${idPrefix}-monto-${row.id}`}
                  data-columna="monto"
                  onKeyDown={moverse}
                  onPaste={(evento) => pegar(evento, (monto) => onEdit(row.id, { monto }))}
                  inputMode="decimal"
                  required={!amountOptional}
                  autoComplete="off"
                  aria-label={`${text.amount} ${n}`}
                  aria-invalid={Boolean(amountError)}
                  aria-describedby={[amountError && errorId, hint && hintId].filter(Boolean).join(' ') || undefined}
                  value={row.monto ?? ''}
                  onChange={(event) => onEdit(row.id, { monto: event.target.value })}
                  className={`${control} tabular-amount text-end`}
                /></Celda>
                {typeOptions && (
                  <div className="campo-desplegable payment-ledger-type">
                    <select
                      id={`${idPrefix}-tipo-${row.id}`}
                      required
                      aria-label={`${text.type ?? 'Tipo'} ${n}`}
                      aria-invalid={Boolean(typeError)}
                      aria-describedby={typeError ? errorId : undefined}
                      value={tipoValido ? row.tipo : ''}
                      onChange={(event) => edit({ tipo: event.target.value })}
                      className={control}
                    >
                      {!tipoValido && <option value="">Elegí el tipo</option>}
                      {Object.entries(typeOptions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                    </select>
                    <ChevronDown aria-hidden="true" size={17} className="campo-desplegable-chevron" />
                  </div>
                )}
                {amountColumns.map(({ key, head, label }, column) => (
                  <div key={key} className="payment-ledger-extra" data-column={column}>
                    <span className="payment-ledger-extra-label" aria-hidden="true">{head}</span>
                    <Celda valor={key === 'coeficiente' ? '' : row[key] ?? ''}><input
                      id={`${idPrefix}-${key}-${row.id}`}
                      data-columna={key}
                      onKeyDown={moverse}
                      onPaste={(evento) => pegar(evento, (importe) => onEdit(row.id, { [key]: importe }))}
                      inputMode="decimal"
                      autoComplete="off"
                      aria-label={`${label} ${n}`}
                      aria-invalid={Boolean(extraErrors[column])}
                      aria-describedby={extraErrors[column] ? errorId : undefined}
                      value={row[key] ?? ''}
                      onChange={(event) => onEdit(row.id, { [key]: event.target.value })}
                      className={`${control} tabular-amount text-end`}
                    /></Celda>
                  </div>
                ))}
                <button type="button" className="payment-ledger-remove" aria-label={`${text.remove} ${n}`} title="Quitar" onClick={() => onRemove(row.id)}>
                  <X aria-hidden="true" size={16} />
                </button>
                {conMoneda && (
                  <div className="payment-ledger-currency">
                    <span aria-hidden="true">Moneda</span>
                    <div className="campo-desplegable">
                      <select
                        id={`${idPrefix}-moneda-${row.id}`}
                        aria-label={`Moneda de la ${text.group.toLowerCase()} ${n}`}
                        aria-invalid={Boolean(currencyError)}
                        aria-describedby={currencyError ? errorId : undefined}
                        value={row.moneda ?? 'pesos'}
                        onChange={(event) => onEdit(row.id, { moneda: event.target.value as Currency | '' })}
                        className={control}
                      >
                        {row.moneda === '' && <option value="">Elegí la moneda</option>}
                        {monedasDelMes(row.periodo).map((key) => <option key={key} value={key}>{nombreDeMoneda(key)}</option>)}
                        {row.moneda && row.moneda !== 'pesos' && !monedasDelMes(row.periodo).includes(row.moneda) && (
                          <option value={row.moneda}>{nombreDeMoneda(row.moneda)}</option>
                        )}
                        <option value="pesos">Pesos: ya está convertida</option>
                      </select>
                      <ChevronDown aria-hidden="true" size={17} className="campo-desplegable-chevron" />
                    </div>
                  </div>
                )}
                {row.sac && (
                  <p className="payment-ledger-note">
                    Incluye {formatEnMoneda(row.sac, row.moneda)} de aguinaldo, que no entra en el promedio.{' '}
                    <button type="button" className="payment-ledger-ghost" onClick={() => onEdit(row.id, { sac: undefined })}>
                      No es aguinaldo
                    </button>
                  </p>
                )}
                {nota && <p className="payment-ledger-note" data-repetida={(index > 0 && rowNote?.(index - 1) === nota) || undefined}>{nota}</p>}
                {message && <p id={errorId} className="payment-ledger-error">{message}</p>}
              </div>
            </li>
          )
        })}
      </ol>

      {rows.length > visibleByDefault && !hasErrors && (
        <button type="button" className="payment-ledger-toggle" aria-expanded={!collapsed} onClick={() => setExpanded(!expanded)}>
          <ChevronDown aria-hidden="true" size={15} className={collapsed ? '' : 'rotate-180'} />
          {collapsed ? text.rest(rows.length - visibleByDefault) : text.first}
        </button>
      )}
    </div>
  )
}
