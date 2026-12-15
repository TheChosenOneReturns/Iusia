import { PageHeader } from '../../components/ui/PageHeader'
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Gavel, Landmark, ListChecks, Route, Scale, XCircle, WalletCards } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { apiEnv } from '../../api/client'
import type { components } from '../../api/schema'
import { SectionAnchorNav } from '../../components/ui/SectionAnchorNav'
import { StatusPill } from '../../components/ui/StatusPill'
import { CriteriosAplicados } from '../../components/ui/CriteriosAplicados'
import { MoneyDisplay, StepTraceList } from '../../components/ui/TraceabilityPrimitives'
import { formatIsoDate, formatPeriodo } from '../../lib/format'
import { criteria } from '../caso/caseDraft'
import { appliesGeneralRules, differentialDetails, differentialLabels, type DifferentialDetail } from '../caso/differentialRegime'
import { regimeDetails, regimeLabels, scopeLabels, type RegimeDetail } from '../caso/specialRegime'
import { ExportToolbar } from '../exportacion/ExportToolbar'
import { ConstanciaImpresa } from '../exportacion/ConstanciaImpresa'
import { initialReport } from '../exportacion/reportData'
import { calculateInitial, comparisonAmounts, type InitialCalculation } from './initialCalculation'
import { VerdictAmount } from '../../components/ui/VerdictAmount'
import { StateIllustration } from '../../components/ui/StateIllustration'
import { ShellLink } from '../../components/layout/ShellLink'
import { hasMonthlyPayment } from '../garantias/guarantees'
import { MonthlyPayment } from '../garantias/MonthlyPayment'
import { Personaje } from '../../components/elenco/ElencoDiferido'
import { presented } from '../../lib/presented'
import { ComparisonSteps } from './ComparisonSteps'
import { AccessRoutes, HaberChain, JudicialCriteria } from './HaberAnalysis'
import { useCaseField } from '../../lib/caso/caseStore'
import { useSession } from '../../lib/casos/session'
import type { CaseRequest } from '../caso/caseDraft'
import { CaseSummary } from './CaseSummary'
import { RemuneracionesExport } from './RemuneracionesExport'
import { regimenDelResultado } from '../movilidad/regimenMovil'
import { FechasDeCeseSection } from './FechasDeCeseSection'
import { admiteFechasDeCese } from './fechasDeCese'

/** Cada dato de `regimen_diferencial` con el formato de su tipo: decimales con coma y fechas DD/MM/AAAA. */
function detailText(value: DifferentialDetail[1], kind: DifferentialDetail[2]) {
  if (kind === 'decimal') return String(value).replace('.', ',')
  if (kind === 'date') return formatIsoDate(String(value))
  return String(value)
}

function regimeText(value: RegimeDetail[1], kind: RegimeDetail[2]) {
  return kind === 'percent' ? String(value).replace('.', ',') + ' %' : String(value)
}

/** «Sin la deducción … y sin el haber máximo», para el aviso del título de ejecución. */
function scopeText(scopes: readonly (keyof typeof scopeLabels)[]) {
  const text = scopes.map((scope) => scopeLabels[scope]).join(' y ')
  return text[0].toLowerCase() + text.slice(1)
}

type HaberInicialResultado = components['schemas']['HaberInicialResultado']

/** Las etapas del caso guardado que respaldan este resultado: el haber y, si se comparó, la comparación. */
const ETAPAS_DEL_HABER = ['haber_inicial', 'comparacion'] as const

const topeAplicado = {
  ninguno: 'Sin ajuste por mínimo o máximo',
  minimo: 'Se aplicó el haber mínimo',
  maximo: 'Se aplicó el haber máximo',
}

function HaberBreakdown({ result }: { result: HaberInicialResultado }) {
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
    <div className="data-table-wrap print-scroll">
      <table className="data-table">
        <caption className="px-3 pt-3 pb-2.5 text-start text-sm font-semibold text-slate-900">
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
            <tr key={label} className={kind === 'subtotal' ? 'bg-teal-50/50' : undefined}>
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
  )
}

function InitialComparison({ calculation }: { calculation: InitialCalculation }) {
  const { result, criterion, comparison } = calculation
  if (!criterion || !comparison?.result) return null
  const alternate = comparison.result
  const primaryIsJudicial = criterion === 'judicial_isbic'
  const altIsJudicial = comparison.criterion === 'judicial_isbic'

  return (
    <section id="comparacion-section" className="surface grid min-w-0 gap-4 p-4 sm:p-6 scroll-mt-16" aria-labelledby="comparacion-haber">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><Scale aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h2 id="comparacion-haber" className="surface-heading m-0">Comparación de criterios</h2>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <StatusPill tone="official" icon={Landmark}>Oficial ANSES</StatusPill>
          <StatusPill tone="judicial" icon={Gavel}>Judicial ISBIC</StatusPill>
        </div>
      </div>

      <div
        role="region"
        aria-labelledby="comparacion-haber-tabla"
        tabIndex={0}
        className="data-table-wrap print-scroll"
      >
        <table className="data-table min-w-[24rem]">
          <caption id="comparacion-haber-tabla" className="px-3 pt-2.5 pb-2 text-start text-xs text-slate-600">
            Importes para la misma historia laboral
          </caption>
          <thead>
            <tr>
              <th scope="col" className="text-start">Concepto</th>
              <th scope="col" className={`text-end ${primaryIsJudicial ? 'text-judicial' : 'text-teal-950'}`}>
                {criteria[criterion]}
              </th>
              <th scope="col" className={`text-end ${altIsJudicial ? 'text-judicial' : 'text-teal-950'}`}>
                {criteria[comparison.criterion]}
              </th>
            </tr>
          </thead>
          <tbody>
            {comparisonAmounts(result, alternate).map(([label, primary, alternative]) => {
              const isHeadline = label === 'Haber inicial bruto'
              return (
                <tr key={label}>
                  <th scope="row" className={`text-start ${isHeadline ? 'font-semibold text-slate-950' : 'font-medium text-slate-800'}`}>
                    {label}
                  </th>
                  <td className={`text-end whitespace-nowrap ${isHeadline ? 'col-total' : ''}`}>
                    <MoneyDisplay amount={primary} weight={isHeadline ? 'semibold' : 'normal'} />
                  </td>
                  <td className={`text-end whitespace-nowrap ${isHeadline ? 'bg-judicial-bg/60' : ''}`}>
                    <MoneyDisplay
                      amount={alternative}
                      weight={isHeadline ? 'semibold' : 'normal'}
                      className={isHeadline && altIsJudicial ? 'text-judicial' : ''}
                    />
                  </td>
                </tr>
              )
            })}
            <tr>
              <th scope="row" className="text-start font-medium text-slate-800">Tope aplicado</th>
              <td className="text-end text-xs font-medium text-slate-700">{topeAplicado[result.tope_aplicado]}</td>
              <td className="text-end text-xs font-medium text-slate-700">{topeAplicado[alternate.tope_aplicado]}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <ComparisonSteps primary={result} alternate={alternate} primaryCriterion={criterion} alternateCriterion={comparison.criterion} />
    </section>
  )
}

export function HaberInicialPage({ calculation, onCalculated, embedded = false }: {
  calculation?: InitialCalculation
  /** Para pedir la comparación de criterios desde el resultado (DESIGN.md §3.6). */
  onCalculated?: (calculation: InitialCalculation) => void
  /** Dentro del expediente para imprimir: sin encabezado de pantalla, foco ni siguiente paso. */
  embedded?: boolean
}) {
  const result = calculation?.result
  const criterion = calculation?.criterion
  const comparison = calculation?.comparison
  const heading = useRef<HTMLHeadingElement>(null)
  const [request] = useCaseField<CaseRequest | undefined>('carga.solicitud', undefined)
  const [caseName] = useCaseField<string | undefined>('carga.nombre', undefined)
  const session = useSession()
  const [comparing, setComparing] = useState(false)
  // Elsa festeja solo un cálculo nuevo; al volver a la pantalla queda contenta, sin festejo.
  const [fresh] = useState(() => Boolean(result && !presented.has(result)))
  const [compareError, setCompareError] = useState('')
  const otherCriterion = criterion === 'oficial' ? 'judicial_isbic' : 'oficial'
  const cumpleRequisitos = result?.requisitos.every((r) => r.cumple) ?? true
  // La comparación solo cambia algo con remuneraciones en relación de dependencia (ISBIC hasta 02/2009).
  const canCompare = Boolean(
    onCalculated && criterion && !comparison?.result && apiEnv.mode === 'backend'
    && request?.criterio_actualizacion === criterion && request.remuneraciones?.some((pay) => pay.tipo !== 'autonomo'),
  )

  useEffect(() => {
    if (result && !embedded) heading.current?.focus()
  }, [result, embedded])

  async function compare() {
    if (!request || comparing) return
    setComparing(true)
    setCompareError('')
    try {
      const response = await calculateInitial(request, true)
      if ('calculation' in response && response.calculation) onCalculated?.(response.calculation)
      else setCompareError(('error' in response && response.error?.mensaje) || 'El motor no pudo calcular el otro criterio.')
    } catch {
      setCompareError('No pudimos comunicarnos con el servidor de cálculo.')
    } finally {
      setComparing(false)
    }
  }

  const anchorItems = result
    ? [
        { id: 'haber-veredicto', label: 'Veredicto y componentes' },
        ...(result.alternativas?.length ? [{ id: 'vias-section', label: 'Otras vías', count: result.alternativas.length }] : []),
        ...(hasMonthlyPayment(result) ? [{ id: 'cobro-mensual-section', label: 'Cobro del mes' }] : []),
        ...(result.criterios_judiciales?.length
          ? [{ id: 'reclamos-section', label: 'Reclamos', count: result.criterios_judiciales.length }]
          : []),
        ...(!embedded && admiteFechasDeCese(calculation?.request) ? [{ id: 'fechas-cese-section', label: 'Fecha de cese' }] : []),
        ...(result.regimen_especial ? [{ id: 'haber-regime-sec', label: 'Régimen especial' }] : []),
        ...(result.regimen_diferencial ? [{ id: 'haber-differential-sec', label: 'Régimen diferencial' }] : []),
        ...(criterion && comparison?.result ? [{ id: 'comparacion-section', label: 'Comparativa' }] : []),
        ...(result.requisitos.length > 0 || result.advertencias.length > 0
          ? [{ id: 'requisitos-section', label: 'Requisitos y avisos', count: result.requisitos.length || result.advertencias.length }]
          : []),
        { id: 'trace-section', label: 'Trazabilidad', count: result.trazabilidad.length },
        ...(result.detalle_promedio ? [{ id: 'remuneraciones-section', label: 'Remuneraciones', count: result.detalle_promedio.meses_computados }] : []),
      ]
    : []

  return (
    <div className="report-print grid min-w-0 gap-5">
      {!embedded && (
        <PageHeader icon={WalletCards} title="Resultado y trazabilidad del haber inicial" headingRef={heading} vineta="balanza"
          describedBy={comparison?.error ? 'comparison-error' : undefined}
          before={<Link to="/caso" className="pagina-volver no-print"><ArrowLeft aria-hidden="true" size={15} /> Ir a la carga del caso</Link>}
          actions={calculation && result ? <ExportToolbar buildReport={() => initialReport(calculation, apiEnv.mode === 'mock')} etapas={ETAPAS_DEL_HABER} /> : undefined} />
      )}

      {calculation && result ? (
        <>
          <ConstanciaImpresa etapas={ETAPAS_DEL_HABER} />
          {apiEnv.mode === 'mock' && (
            <div className="callout-banner is-warning m-0">
              <p className="m-0 font-medium">
                Resultado de demostración. Los importes corresponden al ejemplo fijo del contrato.
              </p>
            </div>
          )}

          {comparison?.error && (
            <div id="comparison-error" className="callout-banner is-warning m-0">
              <p className="m-0 font-medium">
                Comparación incompleta · {criteria[comparison.criterion]}. {comparison.error}
              </p>
            </div>
          )}

          {/* Capa 0 · La ficha del caso: quién, con qué promedio, cuántos años y cuándo cesa. */}
          <CaseSummary result={result} request={calculation.request} nombre={caseName ?? session.casoAbierto?.nombre} />

          {/* Capa 1 · Veredicto en 3 segundos + Desglose de componentes */}
          <section
            id="haber-veredicto"
            aria-labelledby="haber-total-heading"
            className="surface grid min-w-0 overflow-hidden scroll-mt-16"
          >
            <div className="result-primary grid gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="haber-total-heading" className="m-0 text-sm font-semibold text-white/90">
                  Haber inicial bruto informado
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {!cumpleRequisitos && (
                    <a href="#requisitos-section" className="no-underline">
                      <StatusPill tone="danger" icon={XCircle}>No cumple los requisitos</StatusPill>
                    </a>
                  )}
                  <StatusPill tone="ink">
                    {topeAplicado[result.tope_aplicado]}
                  </StatusPill>
                  {criterion && apiEnv.mode === 'backend' && (
                    <StatusPill tone={criterion === 'judicial_isbic' ? 'judicial' : 'ink'}>
                      {criteria[criterion]}
                    </StatusPill>
                  )}
                </div>
              </div>
              <VerdictAmount amount={result.haber_inicial} source={result} seal={`Datos de ${formatPeriodo(result.version_datos)}`} />
              <p className="m-0 text-sm text-white/85">
                Alta en <time dateTime={result.periodo_alta} className="font-semibold tabular-amount">{formatPeriodo(result.periodo_alta)}</time>
                {' · '}Datos de <time dateTime={result.version_datos} className="tabular-amount">{formatPeriodo(result.version_datos)}</time>
                {' · '}Años computados <span className="font-semibold tabular-amount">{result.anios_computados.total}</span>
              </p>
              <HaberChain result={result} />
              {!embedded && <div className="verdict-next no-print">
                <ShellLink to="/movilidad" state={{ haber: result.haber_inicial, periodo_base: result.periodo_alta, treinta_anios_efectivos: result.suplemento_smvm?.aplica ?? false, zona_austral: result.bonificacion_zona_austral?.zona, regimen_especial: regimenDelResultado(result) }} className="verdict-next-link">
                  Proyectar con movilidad <ArrowRight aria-hidden="true" size={15} />
                </ShellLink>
                <span className="text-xs text-white/75">Siguiente paso: actualizar este haber hasta hoy o hasta la fecha de una sentencia.</span>
                <Personaje quien="elsa" animo={fresh ? 'festejando' : 'feliz'} alto={84} className="verdict-elenco" />
                <ShellLink to="/comparativo" className="verdict-next-link">
                  <Scale aria-hidden="true" size={15} /> Comparar escenarios
                </ShellLink>
                {canCompare && (
                  <button type="button" className="verdict-next-link" onClick={() => void compare()} aria-disabled={comparing}>
                    <Scale aria-hidden="true" size={15} /> {comparing ? 'Calculando…' : `Comparar con ${criteria[otherCriterion]}`}
                  </button>
                )}
                {compareError && <p role="alert" className="m-0 text-xs text-white">{compareError}</p>}
              </div>}
            </div>

            <div className="p-4 sm:p-6">
              <HaberBreakdown result={result} />
            </div>
          </section>

          {!embedded && <SectionAnchorNav items={anchorItems} />}

          <AccessRoutes result={result} />

          <MonthlyPayment id="cobro-mensual" periodo={result.periodo_alta} guarantees={result} neto={result.neto_estimado}
            base={{ label: 'Haber inicial', amount: result.haber_inicial }}
            caption={result.bonificacion_zona_austral
              ? 'Haber, suplemento del 82 % del SMVM, bonificación por zona austral y bono previsional del mes de alta'
              : 'Haber, suplemento del 82 % del SMVM y bono previsional del mes de alta'} />

          <JudicialCriteria result={result} />

          {!embedded && <FechasDeCeseSection request={calculation.request} />}

          {result.regimen_especial && (
            <section
              id="haber-regime-sec"
              className="surface print-keep grid min-w-0 gap-4 p-4 sm:p-6 scroll-mt-16"
              aria-labelledby="haber-regime-heading"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="haber-regime-heading" className="surface-heading m-0">
                  Régimen especial · {regimeLabels[result.regimen_especial.regimen]}
                </h2>
                <StatusPill tone="official">
                  {result.regimen_especial.metodo === 'simultaneidad'
                    ? 'Adicional por simultaneidad'
                    : result.regimen_especial.porcentaje.replace('.', ',') + ' % móvil'}
                </StatusPill>
              </div>
              {result.regimen_especial.titulo_ejecucion && (
                <p className="callout-banner m-0">
                  Título de ejecución: {scopeText(result.regimen_especial.titulo_ejecucion)}. El resto del cálculo sigue la ley.
                </p>
              )}
              <dl className="m-0 grid gap-3.5 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {regimeDetails(result.regimen_especial).map(([label, value, kind]) => (
                  <div key={label} className={kind === 'percent' ? 'verdict-kpi is-official' : 'verdict-kpi'}>
                    <dt className="text-xs font-medium text-slate-600">{label}</dt>
                    {kind === 'money'
                      ? <dd className="m-0 text-base"><MoneyDisplay amount={String(value)} /></dd>
                      : <dd className="m-0 text-base font-semibold tabular-amount text-slate-950">{regimeText(value, kind)}</dd>}
                  </div>
                ))}
              </dl>
              {result.regimen_especial.metodo !== 'simultaneidad' && result.regimen_especial.suplemento === '0.00' && (
                <p className="m-0 text-sm text-slate-700">El haber general ya alcanza el importe del régimen especial.</p>
              )}
            </section>
          )}

          {result.regimen_diferencial && (
            <section
              id="haber-differential-sec"
              className="surface print-keep grid min-w-0 gap-4 p-4 sm:p-6 scroll-mt-16"
              aria-labelledby="haber-differential-heading"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="haber-differential-heading" className="surface-heading m-0">
                  Régimen diferencial · {differentialLabels[result.regimen_diferencial.regimen]}
                </h2>
                <StatusPill tone="official">Cómputo diferencial</StatusPill>
              </div>
              {appliesGeneralRules(result.regimen_diferencial) && (
                <p className="callout-banner m-0">
                  No se cumplían los requisitos del régimen diferencial. Se evaluaron los del régimen general (Ley 24.241
                  art. 19), con los servicios diferenciales como comunes, y los requisitos de abajo son los del art. 19.
                </p>
              )}
              <dl className="m-0 grid gap-3.5 text-sm sm:grid-cols-2 lg:grid-cols-4">
                {differentialDetails(result.regimen_diferencial).map(([label, value, kind]) => (
                  <div key={label} className="verdict-kpi is-official">
                    <dt className="text-xs font-medium text-slate-600">{label}</dt>
                    <dd className={kind === 'text'
                      ? 'm-0 text-sm font-semibold text-slate-950'
                      : 'm-0 text-base font-semibold tabular-amount text-slate-950'}>
                      {detailText(value, kind)}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <InitialComparison calculation={calculation} />

          {(result.requisitos.length > 0 || result.advertencias.length > 0) && (
            <section
              id="requisitos-section"
              aria-labelledby={result.requisitos.length > 0 ? 'requisitos-heading' : 'advertencias-haber'}
              className="surface grid min-w-0 gap-4 p-4 sm:p-6 scroll-mt-16"
            >
              {result.requisitos.length > 0 && (
                <>
                  <div className="flex items-center gap-2.5">
                    <span className="surface-icon"><ListChecks aria-hidden="true" size={18} strokeWidth={1.75} /></span>
                    <h2 id="requisitos-heading" className="surface-heading m-0">
                      {!result.regimen_diferencial ? 'Requisitos'
                        : appliesGeneralRules(result.regimen_diferencial) ? 'Requisitos del régimen general (art. 19)'
                          : 'Requisitos del régimen diferencial'}
                    </h2>
                  </div>
                  {/* Los cumplidos van en una línea; los incumplidos, nunca plegados, con su salida (DESIGN.md §10.2). */}
                  <ul className="requisitos m-0 list-none p-0 text-sm">
                    {result.requisitos.map(({ requisito, cumple, detalle }, index) => (
                      <li key={index} className="requisito" data-cumple={cumple || undefined}>
                        <StatusPill tone={cumple ? 'positive' : 'danger'} icon={cumple ? CheckCircle2 : XCircle}>
                          {cumple ? 'Cumple' : 'No cumple'}
                        </StatusPill>
                        <span className="requisito-nombre">{requisito}</span>
                        <span className="requisito-detalle">{detalle}</span>
                        {!cumple && requisito === 'Servicios con aportes' && (
                          <Link to="/moratoria" className="requisito-salida">
                            Ver qué meses se pueden regularizar con moratoria
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {result.advertencias.length > 0 && (
                <div className="callout-banner is-warning">
                  <div className="flex items-center gap-2">
                    <AlertTriangle aria-hidden="true" size={16} className="shrink-0" />
                    {result.requisitos.length > 0
                      ? <h3 className="m-0 text-sm font-semibold">Advertencias del cálculo</h3>
                      : <h2 id="advertencias-haber" className="m-0 text-sm font-semibold">Advertencias del cálculo</h2>}
                  </div>
                  <ul className="m-0 grid gap-1 ps-5">
                    {result.advertencias.map((advertencia, index) => <li key={index}>{advertencia}</li>)}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* Capa 3 · Trazabilidad progresiva */}
          <section id="trace-section" aria-labelledby="trace-heading" className="grid min-w-0 gap-3 scroll-mt-16">
            <div className="flex items-center gap-2.5">
              <span className="surface-icon"><Route aria-hidden="true" size={18} strokeWidth={1.75} /></span>
              <h2 id="trace-heading" className="surface-heading m-0">Trazabilidad del cálculo</h2>
            </div>
            <StepTraceList steps={result.trazabilidad} />
            <CriteriosAplicados criterios={result.criterios} />
          </section>

          {comparison?.result && (
            <section aria-labelledby="comparison-trace-heading" className="grid min-w-0 gap-3 scroll-mt-16">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 id="comparison-trace-heading" className="surface-heading m-0">
                  Trazabilidad · {criteria[comparison.criterion]}
                </h2>
                <StatusPill tone={comparison.criterion === 'judicial_isbic' ? 'judicial' : 'official'}>
                  Escenario comparado
                </StatusPill>
              </div>
              {comparison.result.advertencias.length > 0 && (
                <div className="callout-banner is-warning">
                  <ul className="m-0 grid gap-1 ps-5">
                    {comparison.result.advertencias.map((warning, index) => <li key={index}>{warning}</li>)}
                  </ul>
                </div>
              )}
              <StepTraceList steps={comparison.result.trazabilidad} />
              <CriteriosAplicados criterios={comparison.result.criterios} />
            </section>
          )}

          {/* Al final: los 120 meses del promedio, para descargar en Excel. */}
          <RemuneracionesExport result={result} request={calculation.request} nombre={caseName ?? session.casoAbierto?.nombre}
            criterio={criterion ? criteria[criterion] : undefined} />
        </>
      ) : (
        <div className="surface state-empty grid justify-items-start gap-3 p-6">
          <StateIllustration name="expediente-vacio" size={112} />
          <div className="grid gap-1">
            <p className="m-0 font-semibold text-slate-900">Aún no hay un haber calculado en esta sesión</p>
            <p className="m-0 text-sm text-slate-700 prose-measure">
              Completá la carga del caso y calculá el haber para ver el resultado, sus componentes y la trazabilidad normativa paso a paso.
            </p>
          </div>
          <Link
            to="/caso"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary no-underline hover:bg-primary-hover"
          >
            Comenzar carga del caso <ArrowRight aria-hidden="true" size={15} />
          </Link>
        </div>
      )}
    </div>
  )
}
