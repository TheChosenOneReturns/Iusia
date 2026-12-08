import { ArrowUpRight, ClipboardCheck, ClipboardList, HeartPulse, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { useCaseField } from '../../lib/caso/caseStore'
import { useSession } from '../../lib/casos/session'
import { formatIsoDate, formatPeriodo } from '../../lib/format'
import { aniosCumplidos } from '../haber-inicial/caseSummaryData'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import { benefits, criteria, type CaseDetails, type CaseRequest } from './caseDraft'
import { CaseWizard, type CaseDraftSnapshot } from './CaseWizard'
import { NuevoCaso } from './NuevoCaso'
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
  // Un caso nuevo vuelve a montar la carga: sin el paso, los errores ni el cálculo del anterior.
  const [generacion, setGeneracion] = useState(0)
  // La ficha lee el caso en memoria: quién es en cuanto se importa, y el promedio cuando el haber ya se calculó.
  const [datos] = useCaseField<CaseDetails | undefined>('carga.datos', undefined)
  const [nombre] = useCaseField<string | undefined>('carga.nombre', undefined)
  const [solicitud] = useCaseField<CaseRequest | undefined>('carga.solicitud', undefined)
  const [calculo] = useCaseField<InitialCalculation | undefined>('haber.calculo', undefined)
  const session = useSession()
  const nombreCaso = nombre ?? session.casoAbierto?.nombre
  const nacimiento = datos?.afiliado?.fecha_nacimiento
  const cese = datos?.fecha_cese
  const sexo = datos?.afiliado?.sexo === 'mujer' ? 'Mujer' : datos?.afiliado?.sexo === 'varon' ? 'Varón' : undefined
  const persona = [sexo, nacimiento && cese && nacimiento <= cese ? `${aniosCumplidos(nacimiento, cese)} años al cese` : undefined]
    .filter(Boolean).join(' · ')
  // Solo el promedio del cálculo de esta misma solicitud: si la carga cambió, ya no vale.
  const promedio = calculo?.request && solicitud && JSON.stringify(calculo.request) === JSON.stringify(solicitud)
    ? calculo.result.promedio_actualizado
    : undefined

  return (
    <div className="grid min-w-0 gap-5">
      <PageHeader icon={ClipboardList} title="Carga del caso" vineta="pluma" actions={<NuevoCaso onNuevo={() => setGeneracion((n) => n + 1)} />}>
        Los datos del afiliado, sus servicios y remuneraciones. Se cargan una vez y sirven para cada cálculo del caso.
      </PageHeader>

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
        <CaseWizard key={generacion} onCalculated={onCalculated} onSnapshotChange={setSnapshot} />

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
              {nombreCaso && (
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-600">Caso</dt>
                  <dd className="m-0 min-w-0 font-semibold text-slate-900 text-end [overflow-wrap:anywhere]">{nombreCaso}</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-600">Afiliado</dt>
                <dd className="m-0 font-medium text-slate-800 text-end">{persona || 'Pendiente'}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-600">Cese</dt>
                <dd className="m-0 font-medium tabular-amount text-slate-800">{cese ? formatIsoDate(cese) : 'Pendiente'}</dd>
              </div>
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
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-600">Promedio actualizado</dt>
                <dd className="m-0 text-end">
                  {promedio
                    ? <MoneyDisplay amount={promedio} className="text-slate-900" />
                    : <span className="font-medium text-slate-800">Al calcular el haber</span>}
                </dd>
              </div>
            </dl>
          </section>

          <PublishedAmounts compact />
        </aside>
      </div>
    </div>
  )
}
