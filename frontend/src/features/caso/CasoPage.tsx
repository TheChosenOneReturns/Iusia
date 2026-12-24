import '../../styles/carga.css'
import {
  ArrowRight,
  Briefcase,
  CalendarCheck2,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Coins,
  Scale,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { ShellLink } from '../../components/layout/ShellLink'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { useCaseField } from '../../lib/caso/caseStore'
import { useSession } from '../../lib/casos/session'
import type { ClienteCitado } from '../../lib/casos/types'
import { formatIsoDate, formatPeriodo } from '../../lib/format'
import { aniosCumplidos } from '../haber-inicial/caseSummaryData'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import { benefits, criteria, type CaseDetails, type CaseRequest } from './caseDraft'
import { CaseWizard, type CaseDraftSnapshot, type WizardNavigationRequest } from './CaseWizard'
import { NuevoCaso } from './NuevoCaso'
import { differentialLabels } from './differentialRegime'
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
  const [mobileOpen, setMobileOpen] = useState(false)
  const [navigationRequest, setNavigationRequest] = useState<WizardNavigationRequest>({ step: 0, seq: 0 })

  // La ficha lee el caso en memoria: quién es en cuanto se importa, y el promedio cuando el haber ya se calculó.
  const [datos] = useCaseField<CaseDetails | undefined>('carga.datos', undefined)
  const [nombre] = useCaseField<string | undefined>('carga.nombre', undefined)
  const [solicitud] = useCaseField<CaseRequest | undefined>('carga.solicitud', undefined)
  const [calculo] = useCaseField<InitialCalculation | undefined>('haber.calculo', undefined)
  const session = useSession()
  const [clienteElegido] = useCaseField<ClienteCitado | undefined>('carga.cliente', undefined)
  const nombreCaso = nombre ?? session.casoAbierto?.nombre
  // El del caso guardado o, si todavía no se guardó, el que se eligió en su ficha (T-201).
  const cliente = session.casoAbierto ? session.casoAbierto.cliente : clienteElegido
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

  function goToStepField(step: number, fieldId?: string) {
    setNavigationRequest((current) => ({ step, fieldId, seq: current.seq + 1 }))
  }

  const summaryItems: readonly {
    id: string
    label: string
    value: string
    ready: boolean
    icon: LucideIcon
    step: number
    fieldId?: string
    tabular?: boolean
  }[] = [
    {
      id: 'afiliado',
      label: 'Afiliado',
      value: persona || 'Pendiente',
      ready: Boolean(persona),
      icon: UserRound,
      step: 0,
      fieldId: 'sexo',
    },
    {
      id: 'cese',
      label: 'Cese',
      value: cese ? formatIsoDate(cese) : 'Pendiente',
      ready: Boolean(cese),
      icon: CalendarCheck2,
      step: 0,
      fieldId: 'fecha_cese',
      tabular: true,
    },
    {
      id: 'alta',
      label: 'Período de alta',
      value: snapshot.periodoAlta ? formatPeriodo(snapshot.periodoAlta) : 'Pendiente',
      ready: Boolean(snapshot.periodoAlta),
      icon: CalendarClock,
      step: 0,
      fieldId: 'periodo_alta',
      tabular: true,
    },
    {
      id: 'servicios',
      label: 'Servicios',
      value: snapshot.servicesCount === 0
        ? 'Sin tramos aún'
        : `${snapshot.servicesCount} ${snapshot.servicesCount === 1 ? 'tramo' : 'tramos'}`,
      ready: snapshot.servicesCount > 0,
      icon: Briefcase,
      step: 1,
      tabular: true,
    },
    {
      id: 'remuneraciones',
      label: 'Base remuneratoria',
      value: snapshot.paySummary,
      ready: hasBaseRemuneratoria,
      icon: Coins,
      step: 2,
      tabular: true,
    },
  ]

  return (
    <div className="grid min-w-0 gap-5">
      <PageHeader
        icon={ClipboardList}
        title="Carga del caso"
        vineta="pluma"
        actions={(
          <div className="flex flex-wrap items-center gap-2">
            <ShellLink to="/derecho" className="inicio-secundario">
              <ShieldCheck aria-hidden="true" size={15} /> Evaluar derecho
            </ShellLink>
            {calculo && (
              <ShellLink to="/haber-inicial" className="inicio-secundario">
                Ver resultado <ArrowRight aria-hidden="true" size={15} />
              </ShellLink>
            )}
            <NuevoCaso onNuevo={() => setGeneracion((n) => n + 1)} />
          </div>
        )}
      >
        Los datos se cargan una sola vez y sirven para todos los cálculos del caso.
      </PageHeader>

      <div className="case-workspace">
        <CaseWizard
          key={generacion}
          onCalculated={onCalculated}
          onSnapshotChange={setSnapshot}
          navigationRequest={navigationRequest}
        />

        <aside className="case-sidebar" aria-label="Resumen del expediente">
          <section
            className="surface ficha-carga min-w-0"
            data-criterio={snapshot.criterio}
            data-abierta={mobileOpen || undefined}
            aria-labelledby="draft-summary-heading"
          >
            <header className="ficha-carga-cabecera">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="surface-icon"><ClipboardCheck aria-hidden="true" size={18} strokeWidth={1.75} /></span>
                  <div className="grid min-w-0 gap-0.5">
                    <h2 id="draft-summary-heading" className="surface-heading m-0">Ficha en carga</h2>
                    {nombreCaso && <span className="ficha-identidad-caso">{nombreCaso}</span>}
                    {cliente && cliente.nombre !== nombreCaso && <span className="text-sm text-slate-700">Cliente: {cliente.nombre}</span>}
                  </div>
                </div>
                <StatusPill tone={snapshot.criterio === 'judicial_isbic' ? 'judicial' : 'official'}>
                  {snapshot.criterio === 'judicial_isbic' ? 'Judicial ISBIC' : 'Oficial ANSES'}
                </StatusPill>
              </div>

              <button
                type="button"
                className="ficha-carga-toggle"
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen((open) => !open)}
              >
                <span className="truncate">
                  {benefits[snapshot.prestacion]} · {completados} de 5 listos
                </span>
                <ChevronDown aria-hidden="true" size={16} className="ficha-carga-toggle-chevron" />
              </button>
            </header>

            <div className="ficha-carga-plegable">
              <div className="ficha-carga-plegable-inner">
                <div className="ficha-carga-cuerpo">
                  <div className="ficha-identidad">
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

                  <dl className="ficha-lista">
                    {summaryItems.map(({ id, label, value, ready, icon: Icon, step, fieldId, tabular }) => (
                      <div key={id} className="ficha-item" data-estado={ready ? 'listo' : 'pendiente'}>
                        <button
                          type="button"
                          className="ficha-item-btn"
                          onClick={() => goToStepField(step, fieldId)}
                        >
                          <span className="ficha-item-icono" aria-hidden="true">
                            <Icon size={15} strokeWidth={1.85} />
                            <span className="ficha-item-estado-dot" />
                          </span>
                          <span className="ficha-item-texto">
                            <dt className="ficha-item-titulo">{label}</dt>
                            <dd
                              key={`${id}-${value}`}
                              className={`ficha-item-valor ${tabular ? 'tabular-amount' : ''}`.trim()}
                            >
                              {value}
                            </dd>
                          </span>
                          <ChevronRight aria-hidden="true" size={15} className="ficha-item-ir" />
                        </button>
                      </div>
                    ))}
                  </dl>

                  <dl className="ficha-finanzas" data-calculado={promedio ? 'true' : undefined}>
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
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
