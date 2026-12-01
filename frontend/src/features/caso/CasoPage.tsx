import { ArrowUpRight, ClipboardCheck, HeartPulse, Users, WalletCards } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { StatusPill } from '../../components/ui/StatusPill'
import { formatPeriodo } from '../../lib/format'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import { benefits, criteria } from './caseDraft'
import { CaseWizard, type CaseDraftSnapshot } from './CaseWizard'
import { differentialLabels } from './differentialRegime'
import { PublishedAmounts } from './PublishedAmounts'
import { regimeLabels } from './specialRegime'

export function CasoPage({ onCalculated }: {
  onCalculated: (calculation: InitialCalculation) => void
}) {
  const [snapshot, setSnapshot] = useState<CaseDraftSnapshot>({
    prestacion: 'jubilacion_ordinaria',
    criterio: 'oficial',
    periodoAlta: '',
    regimen: 'general',
    servicesCount: 0,
    paySummary: 'Sin remuneraciones cargadas',
  })

  return (
    <div className="grid min-w-0 gap-5">
      <section className="case-hero" aria-labelledby="main-heading">
        <div className="case-hero-content">
          <p className="case-hero-label">Expediente previsional</p>
          <h1 id="main-heading" tabIndex={-1} className="case-hero-title">
            Carga del caso e historia laboral
          </h1>
          <p className="case-hero-copy">
            Cargá los datos del afiliado, sus servicios y remuneraciones para calcular el haber inicial con trazabilidad normativa completa.
          </p>
        </div>
      </section>

      <nav
        aria-label="Otras prestaciones"
        className="surface grid gap-2.5 p-3 sm:grid-cols-3 sm:p-3.5"
      >
        <div className="flex items-center gap-2.5 rounded-lg border border-teal-800/25 bg-teal-50/80 px-3 py-2.5">
          <span className="surface-icon size-8 rounded-md bg-white">
            <WalletCards aria-hidden="true" size={16} strokeWidth={1.8} />
          </span>
          <div className="min-w-0">
            <span className="block text-xs font-semibold text-teal-950">Formulario activo</span>
            <span className="block truncate text-xs text-slate-700">Jubilación, PUAM y regímenes</span>
          </div>
        </div>

        <Link
          to="/retiro-invalidez"
          className="group flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm font-semibold text-teal-950 no-underline hover:border-teal-800/40 hover:bg-teal-50/50 transition-colors"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <HeartPulse aria-hidden="true" size={16} strokeWidth={1.8} className="shrink-0 text-teal-800" />
            <span>Calcular retiro por invalidez</span>
          </span>
          <ArrowUpRight aria-hidden="true" size={15} className="shrink-0 text-slate-500 group-hover:text-teal-900" />
        </Link>

        <Link
          to="/pension"
          className="group flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm font-semibold text-teal-950 no-underline hover:border-teal-800/40 hover:bg-teal-50/50 transition-colors"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Users aria-hidden="true" size={16} strokeWidth={1.8} className="shrink-0 text-teal-800" />
            <span>Calcular pensión por fallecimiento</span>
          </span>
          <ArrowUpRight aria-hidden="true" size={15} className="shrink-0 text-slate-500 group-hover:text-teal-900" />
        </Link>
      </nav>

      <div className="case-workspace">
        <CaseWizard onCalculated={onCalculated} onSnapshotChange={setSnapshot} />

        <aside className="case-sidebar" aria-label="Resumen del expediente y valores oficiales">
          <section className="surface grid min-w-0 gap-3 p-4 sm:p-5" aria-labelledby="draft-summary-heading">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="surface-icon"><ClipboardCheck aria-hidden="true" size={18} strokeWidth={1.75} /></span>
                <h2 id="draft-summary-heading" className="surface-heading m-0">Ficha en carga</h2>
              </div>
              <StatusPill tone={snapshot.criterio === 'judicial_isbic' ? 'judicial' : 'official'}>
                {snapshot.criterio === 'judicial_isbic' ? 'Judicial ISBIC' : 'Oficial ANSES'}
              </StatusPill>
            </div>

            <dl className="m-0 grid gap-2 text-xs border-t border-slate-200 pt-3">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-600">Prestación</dt>
                <dd className="m-0 font-semibold text-slate-900 text-end">{benefits[snapshot.prestacion]}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-600">Criterio</dt>
                <dd className="m-0 font-medium text-slate-800 text-end">{criteria[snapshot.criterio]}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-600">Período de alta</dt>
                <dd className="m-0 font-semibold tabular-amount text-slate-900">
                  {snapshot.periodoAlta ? formatPeriodo(snapshot.periodoAlta) : 'Pendiente'}
                </dd>
              </div>
              {snapshot.regimen !== 'general' && (
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-600">Régimen especial</dt>
                  <dd className="m-0 font-semibold text-teal-900 text-end">{regimeLabels[snapshot.regimen]}</dd>
                </div>
              )}
              {snapshot.differential && (
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-600">Régimen diferencial</dt>
                  <dd className="m-0 font-semibold text-teal-900 text-end">{differentialLabels[snapshot.differential]}</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-600">Servicios</dt>
                <dd className="m-0 font-medium tabular-amount text-slate-800">
                  {snapshot.servicesCount === 0
                    ? 'Sin tramos aún'
                    : `${snapshot.servicesCount} ${snapshot.servicesCount === 1 ? 'tramo' : 'tramos'}`}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-600">Base remuneratoria</dt>
                <dd className="m-0 font-medium tabular-amount text-slate-800 text-end">{snapshot.paySummary}</dd>
              </div>
            </dl>
          </section>

          <PublishedAmounts />
        </aside>
      </div>
    </div>
  )
}
