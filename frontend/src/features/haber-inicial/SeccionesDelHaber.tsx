import '../../styles/haber.css'
import { AlertTriangle } from 'lucide-react'
import { Link } from 'react-router'
import type { components } from '../../api/schema'
import { ReglaDeTopes } from '../../components/ui/Miniaturas'
import { RequisitosMedidos } from '../../components/ui/RequisitosMedidos'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatIsoDate } from '../../lib/format'
import { appliesGeneralRules, differentialDetails, differentialTitle, type DifferentialDetail } from '../caso/differentialRegime'
import { DifferentialActivities } from './DifferentialActivities'

type Haber = components['schemas']['HaberInicialResultado']

/** Cada dato de `regimen_diferencial` con el formato de su tipo: decimales con coma y fechas DD/MM/AAAA. */
function detailText(value: DifferentialDetail[1], kind: DifferentialDetail[2]) {
  if (kind === 'decimal') return String(value).replace('.', ',')
  if (kind === 'date') return formatIsoDate(String(value))
  return String(value)
}

/** Las tres partes, lo que suman y dónde cae el haber entre el mínimo y el máximo. */
export function HaberBreakdown({ result }: { result: Haber }) {
  const { componentes, anios_computados } = result
  const rows = [
    { label: 'Prestación Básica Universal (PBU)', years: '—', amount: componentes.pbu, kind: 'component' },
    { label: 'Prestación Compensatoria (PC)', years: anios_computados.pc, amount: componentes.pc, kind: 'component' },
    { label: 'Prestación Adicional por Permanencia (PAP)', years: anios_computados.pap, amount: componentes.pap, kind: 'component' },
    { label: 'Haber sin topes', years: anios_computados.total, amount: result.haber_sin_topes, kind: 'subtotal' },
    { label: 'Haber mínimo', years: '—', amount: result.haber_minimo, kind: 'reference' },
    { label: 'Haber máximo', years: '—', amount: result.haber_maximo, kind: 'reference' },
  ] as const

  return (
    <section className="surface grid min-w-0 gap-5 p-4 sm:p-6" aria-labelledby="componentes-heading">
      <h2 id="componentes-heading" className="surface-heading m-0">Componentes y topes</h2>
      <ReglaDeTopes escrito minimo={result.haber_minimo} valor={result.haber_inicial} maximo={result.haber_maximo} />
      <div className="data-table-wrap print-scroll">
        <table className="data-table">
          <caption className="sr-only">
            Componentes y topes
          </caption>
          <thead>
            <tr>
              <th scope="col" className="text-start">Concepto</th>
              <th scope="col" className="text-end">Años</th>
              <th scope="col" className="col-total text-end">Importe</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, years, amount, kind }) => (
              <tr key={label} className={kind === 'subtotal' ? 'bg-slate-50' : undefined}>
                <th
                  scope="row"
                  className={`text-start ${
                    kind === 'subtotal'
                      ? 'font-semibold text-slate-950'
                      : kind === 'reference'
                        ? 'font-normal text-slate-600'
                        : 'font-medium text-slate-900'
                  }`}
                >
                  {label}
                </th>
                <td className="text-end tabular-amount text-slate-700">{years}</td>
                <td className="col-total text-end whitespace-nowrap">
                  <MoneyDisplay
                    amount={amount}
                    weight={kind === 'subtotal' ? 'semibold' : kind === 'reference' ? 'normal' : 'medium'}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** Lo que falta y su salida: sin los años de aportes, la moratoria. */
export function Requisitos({ result }: { result: Haber }) {
  return (
    <section aria-labelledby={result.requisitos.length > 0 ? 'requisitos-heading' : 'advertencias-haber'} className="surface grid min-w-0 gap-4 p-4 sm:p-6">
      {result.requisitos.length > 0 && (
        <>
          <h2 id="requisitos-heading" className="surface-heading m-0">
            {!result.regimen_diferencial ? 'Requisitos'
              : appliesGeneralRules(result.regimen_diferencial) ? 'Requisitos del régimen general (art. 19)'
                : 'Requisitos del régimen diferencial'}
          </h2>
          <RequisitosMedidos requisitos={result.requisitos} salida={({ requisito }) => requisito === 'Servicios con aportes' && (
            <Link to="/moratoria" className="requisito-salida">Ver qué meses se pueden regularizar con moratoria</Link>
          )} />
        </>
      )}
      {result.advertencias.length > 0 && (
        <div className="callout-banner is-warning">
          <div className="flex items-center gap-2">
            <AlertTriangle aria-hidden="true" size={16} className="shrink-0" />
            {result.requisitos.length > 0
              ? <h3 className="m-0 subtitulo">Advertencias del cálculo</h3>
              : <h2 id="advertencias-haber" className="m-0 subtitulo">Advertencias del cálculo</h2>}
          </div>
          <ul className="m-0 grid gap-1 ps-5">
            {result.advertencias.map((advertencia, index) => <li key={index}>{advertencia}</li>)}
          </ul>
        </div>
      )}
    </section>
  )
}

export function Diferencial({ regimen }: { regimen: NonNullable<Haber['regimen_diferencial']> }) {
  return (
    <section id="haber-differential-sec" className="surface print-keep grid min-w-0 gap-4 p-4 sm:p-6 scroll-mt-16" aria-labelledby="haber-differential-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="haber-differential-heading" className="surface-heading m-0">Régimen diferencial · {differentialTitle(regimen)}</h2>
        <StatusPill tone="official">Cómputo diferencial</StatusPill>
      </div>
      {appliesGeneralRules(regimen) && (
        <p className="callout-banner m-0">
          No se cumplían los requisitos del régimen diferencial. Se evaluaron los del régimen general (Ley 24.241
          art. 19), con los servicios diferenciales como comunes, y los requisitos informados son los del art. 19.
        </p>
      )}
      <dl className="m-0 grid gap-3.5 text-sm sm:grid-cols-2 lg:grid-cols-4">
        {differentialDetails(regimen).map(([label, value, kind]) => (
          <div key={label} className="verdict-kpi is-official">
            <dt className="text-sm font-medium text-slate-600">{label}</dt>
            <dd className={kind === 'text' ? 'm-0 text-sm font-semibold text-slate-950' : 'm-0 text-base font-semibold tabular-amount text-slate-950'}>
              {detailText(value, kind)}
            </dd>
          </div>
        ))}
      </dl>
      {regimen.actividades && <DifferentialActivities activities={regimen.actividades} />}
    </section>
  )
}

