import { useState } from 'react'
import { ChevronDown, Trash2, X } from 'lucide-react'
import { formatPeriodo } from '../../lib/format'
import type { PaymentInput } from './liquidationDraft'

type PaymentRow = PaymentInput & { id: number }

const visibleByDefault = 12
const ledgerControl = 'wizard-control min-h-11 w-full min-w-0 rounded-md border px-2.5 py-1.5 text-sm text-slate-950 tabular-amount'

/**
 * Haberes percibidos como libro compacto (DESIGN.md §8.6, importación): una
 * fila por mes con período, importe y quitar. Con muchos meses muestra los
 * primeros y el resto a pedido; si hay errores, todo queda a la vista.
 * Solo cuenta filas y ordena textos de período: no suma importes.
 */
export function PaymentLedger({
  rows,
  errors,
  onEdit,
  onRemove,
  onRemoveAll,
}: {
  rows: readonly PaymentRow[]
  errors: Record<string, string>
  onEdit: (id: number, change: Partial<PaymentInput>) => void
  onRemove: (id: number) => void
  onRemoveAll: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)

  if (rows.length === 0) return null

  const hasErrors = rows.some((_, index) => errors[`cobrado.${index}.periodo`] || errors[`cobrado.${index}.monto`])
  const collapsed = !expanded && !hasErrors && rows.length > visibleByDefault
  const shown = collapsed ? rows.slice(0, visibleByDefault) : rows
  const periods = rows.map(({ periodo }) => periodo).filter(Boolean).sort()

  return (
    <div className="payment-ledger">
      <div className="payment-ledger-summary">
        <p className="m-0 text-sm text-slate-700" aria-live="polite">
          <strong className="font-semibold text-slate-900 tabular-amount">
            {rows.length} {rows.length === 1 ? 'haber' : 'haberes'}
          </strong>
          {periods.length > 1 && (
            <> · de <span className="tabular-amount">{formatPeriodo(periods[0])}</span> a <span className="tabular-amount">{formatPeriodo(periods[periods.length - 1])}</span></>
          )}
        </p>
        {confirmClear ? (
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-700">¿Quitar los {rows.length}?</span>
            <button type="button" className="payment-ledger-danger" onClick={() => { onRemoveAll(); setConfirmClear(false) }}>
              Quitar todos
            </button>
            <button type="button" className="payment-ledger-ghost" onClick={() => setConfirmClear(false)}>Cancelar</button>
          </span>
        ) : (
          rows.length > 1 && (
            <button type="button" className="payment-ledger-ghost" onClick={() => setConfirmClear(true)}>
              <Trash2 aria-hidden="true" size={14} /> Quitar todos
            </button>
          )
        )}
      </div>

      <div className="payment-ledger-head" aria-hidden="true">
        <span>#</span>
        <span>Período</span>
        <span>Importe</span>
        <span />
      </div>

      <ol className="payment-ledger-rows">
        {shown.map((row, index) => {
          const n = index + 1
          const periodError = errors[`cobrado.${index}.periodo`]
          const amountError = errors[`cobrado.${index}.monto`]
          const errorId = `liquidacion-haber-${row.id}-error`
          return (
            <li key={row.id}>
              <div role="group" aria-label={`Haber percibido ${n}`} className="payment-ledger-row" data-invalid={periodError || amountError ? '' : undefined}>
                <span className="payment-ledger-index tabular-amount" aria-hidden="true">{n}</span>
                <input
                  id={'liquidacion-periodo-' + row.id}
                  type="month"
                  required
                  aria-label={`Período percibido ${n}`}
                  aria-invalid={Boolean(periodError)}
                  aria-describedby={periodError ? errorId : undefined}
                  value={row.periodo}
                  onChange={(event) => onEdit(row.id, { periodo: event.target.value })}
                  className={ledgerControl}
                />
                <input
                  id={'liquidacion-importe-' + row.id}
                  inputMode="decimal"
                  required
                  autoComplete="off"
                  aria-label={`Importe percibido ${n}`}
                  aria-invalid={Boolean(amountError)}
                  aria-describedby={amountError ? errorId : undefined}
                  value={row.monto}
                  onChange={(event) => onEdit(row.id, { monto: event.target.value })}
                  className={`${ledgerControl} text-end`}
                />
                <button type="button" className="payment-ledger-remove" aria-label={`Quitar haber percibido ${n}`} title="Quitar" onClick={() => onRemove(row.id)}>
                  <X aria-hidden="true" size={16} />
                </button>
                {(periodError || amountError) && (
                  <p id={errorId} className="payment-ledger-error">
                    {[periodError, amountError].filter(Boolean).join(' ')}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>

      {rows.length > visibleByDefault && !hasErrors && (
        <button type="button" className="payment-ledger-toggle" aria-expanded={!collapsed} onClick={() => setExpanded(!expanded)}>
          <ChevronDown aria-hidden="true" size={15} className={collapsed ? '' : 'rotate-180'} />
          {collapsed ? `Mostrar los ${rows.length - visibleByDefault} haberes restantes` : 'Mostrar solo los primeros 12'}
        </button>
      )}
    </div>
  )
}
