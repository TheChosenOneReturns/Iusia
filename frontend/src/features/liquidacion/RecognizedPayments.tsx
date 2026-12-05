import { HandCoins, Plus, X } from 'lucide-react'
import { CaseInput, secondaryButton } from '../caso/CaseFields'
import type { RecognizedPaymentInput, RecognizedPaymentRow } from './liquidationDraft'

/**
 * Pagos que ANSES ya hizo o reconoció a cuenta de la diferencia de un mes (`pagos_reconocidos`, contrato T-46).
 * La API los descuenta de su mes sin pasar de cero y no recalcula los intereses a la fecha del pago.
 */
export function RecognizedPayments({ rows, errors, disabled, onChange }: {
  rows: readonly RecognizedPaymentRow[]
  errors: Record<string, string>
  disabled: boolean
  onChange: (rows: RecognizedPaymentRow[]) => void
}) {
  const errorOf = (index: number, field: keyof RecognizedPaymentInput) => errors[`pagos_reconocidos.${index}.${field}`]
  const edit = (id: number, change: Partial<RecognizedPaymentInput>) =>
    onChange(rows.map((row) => row.id === id ? { ...row, ...change } : row))

  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3 sm:p-4">
      <legend className="px-1 text-sm font-bold text-slate-800">
        <span className="inline-flex items-center gap-2">
          <HandCoins aria-hidden="true" size={17} /> Pagos ya reconocidos
        </span>
      </legend>
      <p className="m-0 text-sm text-slate-700 prose-measure">
        Opcional. Lo que ANSES ya pagó a cuenta de la diferencia de un mes percibido: un reajuste administrativo, un pago parcial o un acuerdo.
        Se descuenta de ese mes, sin pasar de cero, y los intereses no se recalculan. Un aumento general ya está en el haber percibido.
      </p>
      {rows.map((row, index) => (
        <div key={row.id} role="group" aria-label={`Pago reconocido ${index + 1}`}
          className="grid min-w-0 grid-cols-2 items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,11rem)_minmax(0,1fr)_auto]"
        >
          <CaseInput id={`liquidacion-pago-${row.id}-periodo`} label={`Mes del pago ${index + 1}`} type="month" required
            value={row.periodo} error={errorOf(index, 'periodo')} onChange={(periodo) => edit(row.id, { periodo })} />
          <CaseInput id={`liquidacion-pago-${row.id}-monto`} label={`Monto reconocido ${index + 1}`} inputMode="decimal" required
            value={row.monto} error={errorOf(index, 'monto')} onChange={(monto) => edit(row.id, { monto })} />
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <CaseInput id={`liquidacion-pago-${row.id}-concepto`} label={`Concepto del pago ${index + 1}`} required
              value={row.concepto} error={errorOf(index, 'concepto')} onChange={(concepto) => edit(row.id, { concepto })} />
          </div>
          <button type="button" aria-label={`Quitar pago reconocido ${index + 1}`} title="Quitar pago reconocido"
            className="col-span-2 inline-flex min-h-11 items-center gap-2 justify-self-start rounded-md px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 sm:col-span-1 sm:mt-6 sm:size-12 sm:justify-center sm:px-0"
            onClick={() => onChange(rows.filter(({ id }) => id !== row.id))}
          >
            <X aria-hidden="true" size={16} /> <span className="sm:sr-only">Quitar</span>
          </button>
        </div>
      ))}
      <button type="button" className={secondaryButton + ' inline-flex items-center gap-2 justify-self-start'}
        onClick={() => onChange([...rows, { id: Math.max(-1, ...rows.map(({ id }) => id)) + 1, periodo: '', monto: '', concepto: '' }])}
      >
        <Plus aria-hidden="true" size={16} /> Agregar pago reconocido
      </button>
    </fieldset>
  )
}
