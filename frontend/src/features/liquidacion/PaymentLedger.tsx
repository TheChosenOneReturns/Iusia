import { MonthlyLedger, type LedgerAmountColumn, type LedgerText } from '../../components/ui/MonthlyLedger'
import { StatusPill } from '../../components/ui/StatusPill'
import type { PaymentInput, PaymentRow, SeparateAmount } from './liquidationDraft'
import { textoProcedencia } from './procedenciaCobros'
import { clasificarSerieCobros } from './serieCobros'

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
  const resumen = clasificarSerieCobros(rows, {
    registrar: {
      suplemento: separate.includes('suplemento'),
      subsidios: separate.includes('subsidios'),
    },
  })
  return <>
    {rows.length > 0 && (
      <div role="region" aria-label="Estado de la serie de cobros" className="flex flex-wrap items-center gap-2 text-sm">
        <StatusPill tone={resumen.tono}>{resumen.etiqueta}</StatusPill>
        {resumen.confirmados > 0 && (
          <StatusPill tone="positive">Confirmados · {resumen.confirmados}</StatusPill>
        )}
        {resumen.informados > 0 && (
          <StatusPill tone="prescribed">Informados · {resumen.informados}</StatusPill>
        )}
        {resumen.estimados > 0 && (
          <StatusPill tone="warning">Estimados · {resumen.estimados}</StatusPill>
        )}
        {resumen.invalidos > 0 && (
          <StatusPill tone="warning">Pendientes · {resumen.invalidos}</StatusPill>
        )}
      </div>
    )}
    {resumen.huecos.length > 0 && (
      <p role="status" className="callout-banner is-warning m-0 grid gap-0.5 text-sm">
        <strong>Períodos sin cargar entre los cobros</strong>
        <span>{resumen.huecos.join(' · ')}</span>
        <span className="text-xs">Un faltante impide presentar la serie como íntegramente documentada. Para liquidar hacen falta todos los meses, seguidos.</span>
      </p>
    )}
    {resumen.duplicados.length > 0 && (
      <p role="status" className="callout-banner is-warning m-0 grid gap-0.5 text-sm">
        <strong>Períodos duplicados en los cobros</strong>
        <span>{resumen.duplicados.join(' · ')}</span>
      </p>
    )}
    {resumen.huecos.length === 0 && (resumen.estado === 'mixta' || resumen.estado === 'estimada') && (
      <p role="status" className="callout-banner is-warning m-0 text-sm">
        <strong>{resumen.etiqueta}.</strong> {resumen.descripcion} Cada mes conservará visible su origen en el resultado.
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
