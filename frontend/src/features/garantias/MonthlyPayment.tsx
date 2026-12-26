import '../../styles/cobro.css'
import { AlertTriangle, Wallet, X } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import type { components } from '../../api/schema'
import { BarraPartida } from '../../components/ui/Miniaturas'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay, NormBadge } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { accessRoutes, zonasAustrales } from '../caso/caseLabels'
import { hasMonthlyPayment, type MonthlyGuarantees } from './guarantees'

/** El texto de la fórmula viene de la API; solo se evita que el corte de línea separe «$» de la cifra. */
const keepPesosTogether = (formula: string) => formula.replaceAll('$ ', '$ ')

type Concepto = 'suplemento' | 'zona' | 'bono' | 'aporte'

/**
 * Cobro del mes de alta: el haber, el suplemento del art. 125 bis, la bonificación por zona austral y el bono, cada uno con su fórmula y su norma,
 * y el total que informa la API. No suma nada: si la API no manda `total_mensual`, no hay fila de total.
 * `id` arma los ids de la sección; en el expediente conviven el haber, el retiro y la pensión.
 * Al lado de la cuenta se lee lo que queda en la mano o, al elegir un renglón, cómo se calcula. En papel, cada cálculo va en su renglón.
 * Con `neto` (haber inicial, T-82), suma el aporte al INSSJP y el neto estimado que informa la API.
 */
export function MonthlyPayment({ id, periodo, base, guarantees, caption, neto, children }: {
  id: string
  periodo: string
  /** El haber de la prestación, con el nombre que tiene en su pantalla. */
  base: { label: string; amount: string }
  guarantees: MonthlyGuarantees
  caption: string
  neto?: components['schemas']['NetoEstimado']
  children?: ReactNode
}) {
  const lectura = useId()
  const [elegido, setElegido] = useState<Concepto>()
  if (!hasMonthlyPayment(guarantees)) return null
  const {
    suplemento_smvm: supplement, bono_previsional: bonus, bonificacion_zona_austral: zone, total_zona_austral: zoneShares, total_mensual: total,
  } = guarantees

  // Cómo se calcula cada renglón que lo trae.
  const cuentas: Partial<Record<Concepto, { nombre: string; monto: string; detalle: ReactNode; formula: string; norma: ReactNode }>> = {
    ...(supplement && { suplemento: {
      nombre: 'Suplemento del 82 % del SMVM', monto: supplement.monto, formula: supplement.formula,
      norma: <NormBadge norma={supplement.norma} fuenteUrl={supplement.fuente_url} />,
      detalle: (
        <>
          {supplement.via_acceso && <span>Vía de acceso: {accessRoutes[supplement.via_acceso]}</span>}
          {supplement.meses_aportes_efectivos !== undefined && (
            <span className="tabular-amount">{supplement.meses_aportes_efectivos} meses con aportes efectivos, sin moratoria (dato informativo)</span>
          )}
        </>
      ),
    } }),
    ...(zone && { zona: {
      nombre: 'Bonificación por zona austral', monto: zone.monto, formula: zone.formula,
      norma: <NormBadge norma={zone.norma} fuenteUrl={zone.fuente_url} />,
      detalle: <span className="tabular-amount">Coeficiente {zone.coeficiente.replace('.', ',')} sobre el haber{supplement && Number(supplement.monto) > 0 ? ' más el suplemento' : ''}.</span>,
    } }),
    ...(bonus && { bono: {
      nombre: 'Bono previsional', monto: bonus.monto, formula: bonus.formula,
      norma: <NormBadge norma={bonus.norma} fuenteUrl={bonus.fuente_url} />,
      detalle: (
        <>
          {bonus.haber_considerado !== undefined && (
            <span>Haber considerado para el bono: <MoneyDisplay amount={bonus.haber_considerado} weight="normal" className="whitespace-nowrap" /></span>
          )}
          <span>Máximo del decreto: <MoneyDisplay amount={bonus.maximo} weight="normal" className="whitespace-nowrap" />.</span>
        </>
      ),
    } }),
    ...(neto && { aporte: {
      nombre: 'Aporte al INSSJP (PAMI)', monto: neto.aporte_inssjp, formula: neto.formula, detalle: null,
      norma: <NormBadge norma={neto.norma} fuenteUrl={neto.fuente_url} />,
    } }),
  }
  const abierta = elegido && cuentas[elegido]
  const comoSeCalcula = (concepto: Concepto) => {
    const cuenta = cuentas[concepto]!
    return (
      <>
        <button type="button" className="cobro-como no-print" aria-expanded={elegido === concepto} aria-controls={lectura}
          onClick={() => setElegido(elegido === concepto ? undefined : concepto)}>
          Cómo se calcula
        </button>
        <span className="monthly-payment-detail solo-impresion">
          {cuenta.detalle}
          <code className="monthly-payment-formula">{keepPesosTogether(cuenta.formula)}</code>
          {cuenta.norma}
        </span>
      </>
    )
  }
  const cobra = neto?.neto ?? total ?? base.amount

  return (
    <section
      id={id + '-section'}
      aria-labelledby={id + '-heading'}
      className="surface print-keep grid min-w-0 gap-4 p-4 sm:p-6 scroll-mt-16"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><Wallet aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h2 id={id + '-heading'} className="surface-heading m-0">Cobro del mes de alta</h2>
        </div>
        <StatusPill tone="official" className="tabular-amount">{formatPeriodo(periodo)}</StatusPill>
      </div>

      <div className="cobro">
      <div className="data-table-wrap print-scroll">
        <table className="data-table monthly-payment">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <th scope="col" className="text-start">Concepto</th>
              <th scope="col" className="col-total text-end">Importe</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row" className="text-start font-medium text-slate-900">{base.label}</th>
              <td className="col-total text-end whitespace-nowrap"><MoneyDisplay amount={base.amount} weight="medium" /></td>
            </tr>
            {supplement && (
              <tr data-elegido={elegido === 'suplemento' || undefined}>
                <th scope="row" className="text-start font-medium text-slate-900 whitespace-normal">
                  <span className="flex flex-wrap items-center gap-2">
                    Suplemento del 82 % del SMVM
                    <StatusPill tone={supplement.aplica ? 'positive' : 'prescribed'}>
                      {supplement.aplica ? 'Aplica' : 'No aplica'}
                    </StatusPill>
                  </span>
                  {comoSeCalcula('suplemento')}
                </th>
                <td className="col-total text-end whitespace-nowrap align-top"><MoneyDisplay amount={supplement.monto} weight="medium" /></td>
              </tr>
            )}
            {zone && (
              <tr data-elegido={elegido === 'zona' || undefined}>
                <th scope="row" className="text-start font-medium text-slate-900 whitespace-normal">
                  <span className="flex flex-wrap items-center gap-2">
                    Bonificación por zona austral
                    <StatusPill tone={Number(zone.monto) > 0 ? 'positive' : 'prescribed'}>{zonasAustrales[zone.zona]}</StatusPill>
                  </span>
                  <span className="monthly-payment-note">Exige residir en la zona: más de 90 días seguidos fuera del país la hacen perder.</span>
                  {comoSeCalcula('zona')}
                </th>
                <td className="col-total text-end whitespace-nowrap align-top"><MoneyDisplay amount={zone.monto} weight="medium" /></td>
              </tr>
            )}
            {!zone && zoneShares !== undefined && (
              <tr>
                <th scope="row" className="text-start font-medium text-slate-900 whitespace-normal">
                  Bonificación por zona austral
                  <span className="monthly-payment-note">
                    De los beneficiarios que residen en la zona, cada uno sobre su parte. Más de 90 días seguidos fuera del país la hacen perder.
                  </span>
                </th>
                <td className="col-total text-end whitespace-nowrap align-top"><MoneyDisplay amount={zoneShares} weight="medium" /></td>
              </tr>
            )}
            {bonus && (
              <tr data-elegido={elegido === 'bono' || undefined}>
                <th scope="row" className="text-start font-medium text-slate-900 whitespace-normal">
                  Bono previsional
                  <span className="monthly-payment-note">No integra el haber: no entra en la movilidad, el aguinaldo ni la liquidación.</span>
                  {comoSeCalcula('bono')}
                </th>
                <td className="col-total text-end whitespace-nowrap align-top"><MoneyDisplay amount={bonus.monto} weight="medium" /></td>
              </tr>
            )}
          </tbody>
          {total !== undefined && (
            <tfoot>
              <tr>
                <th scope="row" className="text-start">Total del mes</th>
                <td className="col-total text-end whitespace-nowrap"><MoneyDisplay amount={total} /></td>
              </tr>
              {neto && (
                <>
                  <tr className="monthly-payment-deduccion" data-elegido={elegido === 'aporte' || undefined}>
                    <th scope="row" className="text-start font-medium whitespace-normal">
                      Aporte al INSSJP (PAMI)
                      {comoSeCalcula('aporte')}
                    </th>
                    <td className="col-total text-end whitespace-nowrap align-top">
                      <span aria-hidden="true">− </span><span className="sr-only">menos </span>
                      <MoneyDisplay amount={neto.aporte_inssjp} weight="medium" />
                    </td>
                  </tr>
                  <tr className="monthly-payment-neto">
                    <th scope="row" className="text-start">Neto estimado</th>
                    <td className="col-total text-end whitespace-nowrap"><MoneyDisplay amount={neto.neto} /></td>
                  </tr>
                </>
              )}
            </tfoot>
          )}
        </table>
      </div>
      {/* Lo que se cobra o, al elegir un renglón, su cuenta. En papel ya está en la tabla. */}
      <div id={lectura} className="cobro-lectura no-print" aria-live="polite">
        {abierta ? (
          <div key={elegido} className="cobro-cuenta">
            <button type="button" className="boton-chico is-icono" aria-label="Cerrar la cuenta" onClick={() => setElegido(undefined)}><X aria-hidden="true" size={16} /></button>
            <small>{abierta.nombre}</small>
            <b data-texto={formatPesos(abierta.monto)} aria-hidden="true" />
            {abierta.detalle && <span className="cobro-detalle">{abierta.detalle}</span>}
            <p className="cuenta-formula">{keepPesosTogether(abierta.formula)}</p>
            <div>{abierta.norma}</div>
          </div>
        ) : (
          <div key="mano" className="cobro-mano" aria-hidden="true">
            <small>{neto ? 'En la mano' : 'Se cobra'}</small>
            <b data-texto={formatPesos(cobra)} />
            {neto && <BarraPartida partes={[{ valor: neto.neto }, { valor: neto.aporte_inssjp }]} />}
            <span data-texto={neto ? `De ${formatPesos(total ?? base.amount)}, ${formatPesos(neto.aporte_inssjp)} van a PAMI.` : 'En el mes de alta, con todo lo que corresponde.'} />
          </div>
        )}
      </div>
      </div>
      {neto && neto.advertencias.length > 0 && (
        <div className="callout-banner is-warning m-0">
          <div className="flex items-center gap-2">
            <AlertTriangle aria-hidden="true" size={16} className="shrink-0" />
            <p className="m-0 text-sm font-semibold">El neto no descuenta</p>
          </div>
          <ul className="m-0 grid gap-1 ps-5 text-sm">
            {neto.advertencias.map((advertencia) => <li key={advertencia}>{advertencia}</li>)}
          </ul>
        </div>
      )}
      {children}
    </section>
  )
}
