import { MonthlyLedger, type LedgerAmountColumn, type LedgerText } from '../../components/ui/MonthlyLedger'
import type { PaymentInput, PaymentRow, SeparateAmount } from './liquidationDraft'
import { huecosDeCobros, textoProcedencia } from './procedenciaCobros'

const paymentText: LedgerText = {
  group: 'Haber percibido',
  period: 'Período percibido',
  amount: 'Importe percibido',
  remove: 'Quitar haber percibido',
  count: (n) => `${n} ${n === 1 ? 'haber' : 'haberes'}`,
  rest: (n) => `Mostrar los ${n} haberes restantes`,
  first: 'Mostrar solo los primeros 12',
  clear: 'Quitar todos',
  confirm: (n) => `¿Quitar los ${n}?`,
}

/** Columnas aparte del haber ordinario (contrato T-46), en el orden del libro. */
const separateColumns: Record<SeparateAmount, LedgerAmountColumn> = {
  suplemento: { key: 'suplemento', head: 'Suplemento', label: 'Suplemento cobrado' },
  subsidios: { key: 'subsidios', head: 'Subsidios y bonos', label: 'Subsidios y bonos cobrados' },
}

/** Haberes percibidos de la liquidación como libro mensual compacto. */
export function PaymentLedger({
  rows,
  errors,
  separate = [],
  onEdit,
  onRemove,
  onRemoveAll,
}: {
  rows: readonly PaymentRow[]
  errors: Record<string, string>
  /** Columnas aparte del haber que se cargan en este caso. */
  separate?: readonly SeparateAmount[]
  onEdit: (id: number, change: Partial<PaymentInput>) => void
  onRemove: (id: number) => void
  onRemoveAll: () => void
}) {
  const huecos = huecosDeCobros(rows)
  return <>
    {huecos.length > 0 && (
      <p role="status" className="callout-banner is-warning m-0 text-sm">
        <strong>Períodos sin cargar entre los cobros</strong>
        {huecos.join(' · ')}
      </p>
    )}
    <MonthlyLedger
      rows={rows}
      rowNote={(index) => textoProcedencia(rows[index].procedencia)}
      errors={errors}
      errorPath="cobrado"
      idPrefix="liquidacion"
      text={paymentText}
      hint={separate.length > 0
        ? 'Importes en pesos, sin separador de miles. Dejá vacío lo que no cobró aparte del haber.'
        : 'Importes en pesos, sin separador de miles.'}
      amountColumns={separate.map((key) => separateColumns[key])}
      onEdit={(id, change) => onEdit(id, change)}
      onRemove={onRemove}
      onRemoveAll={onRemoveAll}
    />
  </>
}
