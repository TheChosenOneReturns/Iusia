import { MonthlyLedger, type LedgerText } from '../../components/ui/MonthlyLedger'
import type { PaymentInput } from './liquidationDraft'

type PaymentRow = PaymentInput & { id: number }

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

/** Haberes percibidos de la liquidación como libro mensual compacto. */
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
  return (
    <MonthlyLedger
      rows={rows}
      errors={errors}
      errorPath="cobrado"
      idPrefix="liquidacion"
      text={paymentText}
      hint="Importes en pesos, sin separador de miles."
      onEdit={(id, change) => onEdit(id, change)}
      onRemove={onRemove}
      onRemoveAll={onRemoveAll}
    />
  )
}
