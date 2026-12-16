import {
  Briefcase,
  CalendarCheck2,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  Coins,
  Scale,
  UserRound,
} from 'lucide-react'
import { useState, type CSSProperties } from 'react'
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
    differential: [],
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
  const hasBaseRemuneratoria = snapshot.paySummary !== 'Sin remuneraciones cargadas'
  const completados = [
    Boolean(persona),
    Boolean(cese),
    Boolean(snapshot.periodoAlta),
    snapshot.servicesCount > 0,
    hasBaseRemuneratoria,
  ].filter(Boolean).length

  return (
    <div className="grid min-w-0 gap-5">
      <PageHeader icon={ClipboardList} title="Carga del caso" vineta="pluma" actions={<NuevoCaso onNuevo={() => setGeneracion((n) => n + 1)} />}>
        Los datos del afiliado, sus servicios y remuneraciones. Se cargan una vez y sirven para cada cálculo del caso.
      </PageHeader>

      <div className="case-workspace">
        <CaseWizard key={generacion} onCalculated={onCalculated} onSnapshotChange={setSnapshot} />

        <aside className="case-sidebar" aria-label="Resumen del expediente y valores oficiales">
          <section
            className="surface ficha-carga min-w-0"
            data-criterio={snapshot.criterio}
            aria-labelledby="draft-summary-heading"
          >
            <header className="ficha-carga-cabecera">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="surface-icon"><ClipboardCheck aria-hidden="true" size={18} strokeWidth={1.75} /></span>
                  <h2 id="draft-summary-heading" className="surface-heading m-0">Ficha en carga</h2>
                </div>
                <StatusPill tone={snapshot.criterio === 'judicial_isbic' ? 'judicial' : 'official'}>
                  {snapshot.criterio === 'judicial_isbic' ? 'Judicial ISBIC' : 'Oficial ANSES'}
                </StatusPill>
              </div>
              <div className="ficha-progreso">
                <div className="ficha-progreso-texto">
                  <span>Avance del expediente</span>
                  <span className="tabular-amount">{completados} de 5 datos clave</span>
                </div>
                <div className="ficha-progreso-pista" aria-hidden="true">
                  <span
                    className="ficha-progreso-barra"
                    style={{ '--ficha-progreso': `${(completados / 5) * 100}%` } as CSSProperties}
                  />
                </div>
              </div>
            </header>

            <div className="ficha-carga-cuerpo">
              <div className="ficha-identidad">
                {nombreCaso && (
                  <div className="ficha-identidad-caso-fila">
                    <span className="ficha-micro-label">Caso</span>
                    <strong className="ficha-identidad-caso">{nombreCaso}</strong>
                  </div>
                )}
                <div className="ficha-identidad-prestacion">
                  <span className="ficha-micro-label">Prestación</span>
                  <span className="ficha-identidad-titulo">{benefits[snapshot.prestacion]}</span>
                  <span className="ficha-identidad-criterio">
                    <Scale aria-hidden="true" size={13} strokeWidth={1.9} />
                    <span>{criteria[snapshot.criterio]}</span>
                  </span>
                </div>
                {(snapshot.regimen !== 'general' || snapshot.differential.length > 0) && (
                  <div className="ficha-etiquetas">
                    {snapshot.regimen !== 'general' && (
                      <span className="ficha-etiqueta">Régimen especial · {regimeLabels[snapshot.regimen]}</span>
                    )}
                    {snapshot.differential.map((regimen) => (
                      <span key={regimen} className="ficha-etiqueta">Diferencial · {differentialLabels[regimen]}</span>
                    ))}
                  </div>
                )}
              </div>

              <dl className="ficha-grid">
                <div className="ficha-celda" data-estado={persona ? 'listo' : 'pendiente'}>
                  <dt className="ficha-celda-titulo">
                    <UserRound aria-hidden="true" size={13} strokeWidth={1.9} />
                    <span>Afiliado</span>
                  </dt>
                  <dd className="ficha-celda-valor">{persona || 'Pendiente'}</dd>
                </div>

                <div className="ficha-celda" data-estado={cese ? 'listo' : 'pendiente'}>
                  <dt className="ficha-celda-titulo">
                    <CalendarCheck2 aria-hidden="true" size={13} strokeWidth={1.9} />
                    <span>Cese</span>
                  </dt>
                  <dd className="ficha-celda-valor tabular-amount">{cese ? formatIsoDate(cese) : 'Pendiente'}</dd>
                </div>

                <div className="ficha-celda" data-estado={snapshot.periodoAlta ? 'listo' : 'pendiente'}>
                  <dt className="ficha-celda-titulo">
                    <CalendarClock aria-hidden="true" size={13} strokeWidth={1.9} />
                    <span>Período de alta</span>
                  </dt>
                  <dd className="ficha-celda-valor tabular-amount">
                    {snapshot.periodoAlta ? formatPeriodo(snapshot.periodoAlta) : 'Pendiente'}
                  </dd>
                </div>

                <div className="ficha-celda" data-estado={snapshot.servicesCount > 0 ? 'listo' : 'pendiente'}>
                  <dt className="ficha-celda-titulo">
                    <Briefcase aria-hidden="true" size={13} strokeWidth={1.9} />
                    <span>Servicios</span>
                  </dt>
                  <dd className="ficha-celda-valor tabular-amount">
                    {snapshot.servicesCount === 0
                      ? 'Sin tramos aún'
                      : `${snapshot.servicesCount} ${snapshot.servicesCount === 1 ? 'tramo' : 'tramos'}`}
                  </dd>
                </div>
              </dl>

              <dl className="ficha-finanzas" data-calculado={promedio ? 'true' : undefined}>
                <div className="ficha-finanzas-fila">
                  <dt className="ficha-finanzas-etiqueta">
                    <Coins aria-hidden="true" size={13} strokeWidth={1.9} />
                    <span>Base remuneratoria</span>
                  </dt>
                  <dd className="ficha-finanzas-base tabular-amount">{snapshot.paySummary}</dd>
                </div>
                <div className="ficha-finanzas-fila is-promedio">
                  <dt className="ficha-finanzas-etiqueta">Promedio actualizado</dt>
                  <dd className="ficha-finanzas-monto">
                    {promedio
                      ? <MoneyDisplay amount={promedio} className="ficha-promedio-valor" />
                      : <span className="ficha-promedio-pendiente">Al calcular el haber</span>}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          <PublishedAmounts compact />
        </aside>
      </div>
    </div>
  )
}
