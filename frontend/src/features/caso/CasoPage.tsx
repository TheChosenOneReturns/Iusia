import { ArrowUpRight, ClipboardCheck, ClipboardList, HeartPulse, Users } from 'lucide-react'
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
      <header className="pagina-encabezado">
        <span className="pagina-modulo" aria-hidden="true"><ClipboardList size={22} strokeWidth={1.75} /></span>
        <div className="grid gap-1.5">
          <h1 id="main-heading" tabIndex={-1} className="display-heading">Carga del caso</h1>
          <p className="m-0 text-slate-700 prose-measure">
            Los datos del afiliado, sus servicios y remuneraciones. Se cargan una vez y sirven para cada cálculo del caso.
          </p>
        </div>
      </header>

      <nav aria-label="Otras prestaciones" className="otras-prestaciones">
        <span className="otras-prestaciones-etiqueta">¿Es otra prestación?</span>
        <Link to="/retiro-invalidez" className="otra-prestacion" data-modulo="retiro">
          <HeartPulse aria-hidden="true" size={16} strokeWidth={1.8} />
          <span>Calcular retiro por invalidez</span>
          <ArrowUpRight aria-hidden="true" size={14} />
        </Link>
        <Link to="/pension" className="otra-prestacion" data-modulo="pension">
          <Users aria-hidden="true" size={16} strokeWidth={1.8} />
          <span>Calcular pensión por fallecimiento</span>
          <ArrowUpRight aria-hidden="true" size={14} />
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
                  <dd className="m-0 font-semibold text-slate-900 text-end">{regimeLabels[snapshot.regimen]}</dd>
                </div>
              )}
              {snapshot.differential && (
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-600">Régimen diferencial</dt>
                  <dd className="m-0 font-semibold text-slate-900 text-end">{differentialLabels[snapshot.differential]}</dd>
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

          <PublishedAmounts compact />
        </aside>
      </div>
    </div>
  )
}
