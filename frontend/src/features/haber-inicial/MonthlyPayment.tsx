import { Wallet } from 'lucide-react'
import type { components } from '../../api/schema'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay, NormBadge } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'
import { hasMonthlyPayment } from './initialCalculation'

type HaberInicialResultado = components['schemas']['HaberInicialResultado']

/** El texto de la fórmula viene de la API; solo se evita que el corte de línea separe «$» de la cifra. */
const keepPesosTogether = (formula: string) => formula.replaceAll('$ ', '$ ')

/**
 * Cobro del mes de alta: el haber, el suplemento del art. 125 bis y el bono, cada uno con su fórmula y su norma,
 * y el total que informa la API. No suma nada: si la API no manda `total_mensual`, no hay fila de total.
 */
export function MonthlyPayment({ result }: { result: HaberInicialResultado }) {
  if (!hasMonthlyPayment(result)) return null
  const { suplemento_smvm: supplement, bono_previsional: bonus, total_mensual: total } = result

  return (
    <section
      id="cobro-mensual-section"
      aria-labelledby="cobro-mensual-heading"
      className="surface print-keep grid min-w-0 gap-4 p-4 sm:p-6 scroll-mt-16"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><Wallet aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h2 id="cobro-mensual-heading" className="surface-heading m-0">Cobro del mes de alta</h2>
        </div>
        <StatusPill tone="official" className="tabular-amount">{formatPeriodo(result.periodo_alta)}</StatusPill>
      </div>

      <div className="data-table-wrap print-scroll">
        <table className="data-table monthly-payment">
          <caption className="sr-only">Haber, suplemento del 82 % del SMVM y bono previsional del mes de alta</caption>
          <thead>
            <tr>
              <th scope="col" className="text-start">Concepto</th>
              <th scope="col" className="col-total text-end">Importe</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row" className="text-start font-medium text-slate-900">Haber inicial</th>
              <td className="col-total text-end whitespace-nowrap"><MoneyDisplay amount={result.haber_inicial} weight="medium" /></td>
            </tr>
            {supplement && (
              <tr>
                <th scope="row" className="text-start font-medium text-slate-900 whitespace-normal">
                  <span className="flex flex-wrap items-center gap-2">
                    Suplemento del 82 % del SMVM
                    <StatusPill tone={supplement.aplica ? 'positive' : 'prescribed'}>
                      {supplement.aplica ? 'Aplica' : 'No aplica'}
                    </StatusPill>
                  </span>
                  <span className="monthly-payment-detail">
                    <span className="tabular-amount">
                      {supplement.meses_aportes_efectivos} meses con aportes efectivos (se exigen 360)
                    </span>
                    <code className="monthly-payment-formula">{keepPesosTogether(supplement.formula)}</code>
                    <NormBadge norma={supplement.norma} fuenteUrl={supplement.fuente_url} />
                  </span>
                </th>
                <td className="col-total text-end whitespace-nowrap align-top"><MoneyDisplay amount={supplement.monto} weight="medium" /></td>
              </tr>
            )}
            {bonus && (
              <tr>
                <th scope="row" className="text-start font-medium text-slate-900 whitespace-normal">
                  Bono previsional
                  <span className="monthly-payment-detail">
                    <span>
                      Máximo del decreto: <MoneyDisplay amount={bonus.maximo} weight="normal" className="whitespace-nowrap" />. No integra el haber: no entra en la movilidad, el aguinaldo ni la liquidación.
                    </span>
                    <code className="monthly-payment-formula">{keepPesosTogether(bonus.formula)}</code>
                    <NormBadge norma={bonus.norma} fuenteUrl={bonus.fuente_url} />
                  </span>
                </th>
                <td className="col-total text-end whitespace-nowrap align-top"><MoneyDisplay amount={bonus.monto} weight="medium" /></td>
              </tr>
            )}
          </tbody>
          {total && (
            <tfoot>
              <tr>
                <th scope="row" className="text-start">Total del mes</th>
                <td className="col-total text-end whitespace-nowrap"><MoneyDisplay amount={total} /></td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  )
}
