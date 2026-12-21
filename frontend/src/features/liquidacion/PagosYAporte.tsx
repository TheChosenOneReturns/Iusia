import { CalendarClock, Plus, ShieldMinus, X } from 'lucide-react'
import { CaseInput, secondaryButton } from '../caso/CaseFields'
import {
  aportesInssjp, MAX_PAGOS_A_CUENTA,
  type AporteInssjp, type PaymentOnAccountInput, type PaymentOnAccountRow,
} from './liquidationDraft'

/**
 * Pagos que ANSES hizo en una fecha a cuenta de la sentencia (`pagos_a_cuenta`, contrato T-73). La API los imputa
 * primero a los intereses devengados a esa fecha y después al capital vencido; la pantalla no calcula nada.
 */
export function PagosACuenta({ rows, errors, disabled, onChange }: {
  rows: readonly PaymentOnAccountRow[]
  errors: Record<string, string>
  disabled: boolean
  onChange: (rows: PaymentOnAccountRow[]) => void
}) {
  const errorOf = (index: number, field: keyof PaymentOnAccountInput) => errors[`pagos_a_cuenta.${index}.${field}`]
  const edit = (id: number, change: Partial<PaymentOnAccountInput>) =>
    onChange(rows.map((row) => row.id === id ? { ...row, ...change } : row))
  const full = rows.length >= MAX_PAGOS_A_CUENTA

  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3 sm:p-4">
      <legend className="px-1 text-sm font-bold text-slate-800">
        <span className="inline-flex items-center gap-2">
          <CalendarClock aria-hidden="true" size={17} /> Pagos a cuenta de la sentencia
        </span>
      </legend>
      <p className="m-0 text-sm text-slate-700 prose-measure">
        Opcional. Lo que ANSES pagó en una fecha sin imputarlo a un mes: un pago parcial, un acuerdo o la Reparación Histórica.
        Cada pago va primero a los intereses de esa fecha y después al capital, y el resultado muestra cuánto queda por cobrar.
        Informá el importe bruto, antes de la retención del INSSJP.
      </p>
      {errors.pagos_a_cuenta && <p role="alert" className="m-0 text-sm text-danger">{errors.pagos_a_cuenta}</p>}
      {rows.map((row, index) => (
        <div key={row.id} role="group" aria-label={`Pago a cuenta ${index + 1}`}
          className="grid min-w-0 grid-cols-2 items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,11rem)_minmax(0,1fr)_auto]"
        >
          <CaseInput id={`liquidacion-a-cuenta-${row.id}-fecha`} label={`Fecha del pago ${index + 1}`} type="date" required
            value={row.fecha} error={errorOf(index, 'fecha')} onChange={(fecha) => edit(row.id, { fecha })} />
          <CaseInput id={`liquidacion-a-cuenta-${row.id}-monto`} label={`Importe pagado ${index + 1}`} inputMode="decimal" required
            value={row.monto} error={errorOf(index, 'monto')} onChange={(monto) => edit(row.id, { monto })} />
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <CaseInput id={`liquidacion-a-cuenta-${row.id}-concepto`} label={`Concepto ${index + 1} (opcional)`}
              value={row.concepto ?? ''} error={errorOf(index, 'concepto')} onChange={(concepto) => edit(row.id, { concepto })} />
          </div>
          <button type="button" aria-label={`Quitar pago a cuenta ${index + 1}`} title="Quitar pago a cuenta"
            className="col-span-2 inline-flex min-h-11 items-center gap-2 justify-self-start rounded-md px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 sm:col-span-1 sm:mt-6 sm:size-12 sm:justify-center sm:px-0"
            onClick={() => onChange(rows.filter(({ id }) => id !== row.id))}
          >
            <X aria-hidden="true" size={16} /> <span className="sm:sr-only">Quitar</span>
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={secondaryButton + ' inline-flex items-center gap-2'} aria-disabled={full}
          onClick={() => { if (!full) onChange([...rows, { id: Math.max(-1, ...rows.map(({ id }) => id)) + 1, fecha: '', monto: '', concepto: '' }]) }}
        >
          <Plus aria-hidden="true" size={16} /> Agregar pago a cuenta
        </button>
        {full && <span className="text-xs text-slate-600">La API acepta hasta {MAX_PAGOS_A_CUENTA} pagos.</span>}
      </div>
    </fieldset>
  )
}

/** Descuento del aporte al INSSJP (`aporte_inssjp`, contrato T-73). Sin elegir, no se descuenta. */
export function AporteInssjpSelector({ value, disabled, onChange }: {
  value: AporteInssjp | ''
  disabled: boolean
  onChange: (value: AporteInssjp | '') => void
}) {
  const options: [AporteInssjp | '', string, string][] = [
    ['', 'No descontar', 'Las diferencias se muestran brutas.'],
    ['general', aportesInssjp.general, 'Ley 19.032 art. 8 inc. a. La parte de la diferencia que pasa el haber mínimo de cada mes paga el 6 %.'],
    ['ex_autonomo', aportesInssjp.ex_autonomo, 'Ley 19.032 art. 8 inc. b, para quien se jubiló como autónomo.'],
  ]
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-2 rounded-lg border border-slate-200 p-3 sm:p-4">
      <legend className="px-1 text-sm font-bold text-slate-800">
        <span className="inline-flex items-center gap-2">
          <ShieldMinus aria-hidden="true" size={17} /> Aporte al INSSJP (PAMI)
        </span>
      </legend>
      <p className="m-0 text-sm text-slate-700 prose-measure">
        ANSES lo descuenta de los haberes que paga, también del retroactivo. Se aplica a las diferencias de haber y aguinaldo,
        no a los intereses.
      </p>
      {options.map(([id, label, help]) => (
        <label key={id || 'ninguno'} className="flex min-h-11 items-start gap-3 text-sm">
          <input type="radio" name="liquidacion-aporte-inssjp" className="mt-0.5 size-5 shrink-0 accent-accent"
            checked={value === id} onChange={() => onChange(id)} />
          <span className="grid gap-0.5">
            <span className="font-medium text-slate-900">{label}</span>
            <span className="text-xs text-slate-600">{help}</span>
          </span>
        </label>
      ))}
      <p className="m-0 text-xs text-slate-600">
        Otras obras sociales (como cajas provinciales) no se descuentan automáticamente en esta versión; si corresponden, revisalas por separado.
      </p>
    </fieldset>
  )
}
