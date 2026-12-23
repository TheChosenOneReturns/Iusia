import '../../styles/haber.css'
import { PageHeader } from '../../components/ui/PageHeader'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  FileSpreadsheet,
  Gavel,
  GitCompareArrows,
  Building2,
  Landmark,
  ListChecks,
  Route,
  Scale,
  Signpost,
  Wallet,
  WalletCards,
  XCircle,
} from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { apiEnv } from '../../api/client'
import type { components } from '../../api/schema'
import { SectionAnchorNav } from '../../components/ui/SectionAnchorNav'
import { StatusPill } from '../../components/ui/StatusPill'
import { CriteriosAplicados } from '../../components/ui/CriteriosAplicados'
import { StepTraceList } from '../../components/ui/StepTraceList'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { contar, formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { criteria } from '../caso/caseDraft'
import { appliesGeneralRules, differentialDetails, differentialTitle, type DifferentialDetail } from '../caso/differentialRegime'
import { DifferentialActivities } from './DifferentialActivities'
import { regimeDetails, regimeText } from '../caso/specialRegime'
import { RegimeSection } from '../caso/RegimeSection'
import { ExportToolbar } from '../exportacion/ExportToolbar'
import { ConstanciaImpresa } from '../exportacion/ConstanciaImpresa'
import { initialReport } from '../exportacion/reportData'
import { calculateInitial, comparisonAmounts, type InitialCalculation } from './initialCalculation'
import { VerdictAmount } from '../../components/ui/VerdictAmount'
import { VerFundamento } from '../../components/ui/VerFundamento'
import { pasoDelImporte } from '../../lib/fundamento'
import { StateIllustration } from '../../components/ui/StateIllustration'
import { PersonajeGrabado } from '../../components/brand/PersonajeGrabado'
import { ShellLink } from '../../components/layout/ShellLink'
import { hasMonthlyPayment } from '../garantias/guarantees'
import { MonthlyPayment } from '../garantias/MonthlyPayment'
import { ComparisonSteps } from './ComparisonSteps'
import { FechasDeCeseSection } from './FechasDeCeseSection'
import { HaberCompositionChart, HaberCriteriaChart } from './HaberCharts'
import { AccessRoutes, HaberChain } from './HaberAnalysis'
import { viaDelRegimenGeneral } from './haberLabels'
import { ReclamosPosibles } from '../reclamos/ReclamosPosibles'
import { useCaseField } from '../../lib/caso/caseStore'
import { avisoDeMonedaAnterior, llevaMoneda } from '../../lib/monedas'
import { useResultadosDesactualizados } from '../../lib/caso/baseDelCaso'
import { AvisoResultadosDesactualizados } from '../../components/ui/PropuestaDeBase'
import { useSession } from '../../lib/casos/session'
import { NameDialog } from '../casos/SaveCase'
import { useSaveCaseAction } from '../casos/useSaveCaseAction'
import type { CaseRequest } from '../caso/caseDraft'
import { CaseSummary } from './CaseSummary'
import { RemuneracionesExport } from './RemuneracionesExport'
import { regimenDelResultado } from '../movilidad/regimenMovil'
import { admiteFechasDeCese } from './fechasDeCese'
import { HaberModulo } from './HaberModulo'
import { CajasSection } from '../reciprocidad/CajasSection'
import { notaDelImporte, otorgaOtraCaja, resumenDeCajas } from '../reciprocidad/reciprocidad'

/** Cada dato de `regimen_diferencial` con el formato de su tipo: decimales con coma y fechas DD/MM/AAAA. */
function detailText(value: DifferentialDetail[1], kind: DifferentialDetail[2]) {
  if (kind === 'decimal') return String(value).replace('.', ',')
  if (kind === 'date') return formatIsoDate(String(value))
  return String(value)
}

type HaberInicialResultado = components['schemas']['HaberInicialResultado']
type VistaComparacion = 'grafico' | 'importes' | 'pasos' | 'trazabilidad'

/** Las etapas del caso guardado que respaldan este resultado: el haber y, si se comparó, la comparación. */
const ETAPAS_DEL_HABER = ['haber_inicial', 'comparacion'] as const

const topeAplicado = {
  ninguno: 'Sin ajuste por mínimo o máximo',
  minimo: 'Se aplicó el haber mínimo',
  maximo: 'Se aplicó el haber máximo',
}

function GuardarResultadoAction() {
  const { session, store, naming, setNaming, busy, save, create, soloEnCopia, tieneResultadosSinGuardar, esEjemplo, canSave, defaultName } = useSaveCaseAction()
  if (!store || session.estado !== 'activa' || esEjemplo) return null

  const guardadoEnCaso = Boolean(session.casoAbierto && !tieneResultadosSinGuardar)
  return (
    <>
      {guardadoEnCaso ? (
        <span className="status-pill tone-positive" title="El resultado actual ya está guardado dentro de este caso.">
          <CheckCircle2 aria-hidden="true" size={14} strokeWidth={2.1} />
          Guardado en «{session.casoAbierto!.nombre}»
        </span>
      ) : (
        <button
          type="button"
          className="inicio-primario"
          onClick={() => void save()}
          aria-disabled={busy || !canSave}
          title={soloEnCopia ? 'Este caso es de solo lectura: el resultado se guarda en una copia.' : canSave ? 'Guardar este resultado dentro del caso' : 'Con la suscripción vencida no se guardan cambios.'}
        >
          <CloudUpload aria-hidden="true" size={16} strokeWidth={1.9} />
          {busy ? 'Guardando…' : soloEnCopia ? 'Guardar en una copia' : 'Guardar resultado'}
        </button>
      )}
      {naming && <NameDialog inicial={defaultName} copia={soloEnCopia} onSave={create} onClose={() => setNaming(false)} />}
    </>
  )
}

function HaberBreakdown({ result, embedded = false }: { result: HaberInicialResultado; embedded?: boolean }) {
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
    <div className="grid gap-3">
      <HaberCompositionChart result={result} />
      <details open={embedded} className="haber-subdetalle">
        <summary className="haber-subdetalle-resumen">
          <span>Ver desglose numérico de componentes y topes</span>
          <ChevronDown aria-hidden="true" size={15} className="campo-opcional-chevron" />
        </summary>
        <div className="data-table-wrap print-scroll mt-3">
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
      </details>
    </div>
  )
}

function InitialComparison({
  calculation,
  open,
  onToggle,
  embedded = false,
}: {
  calculation: InitialCalculation
  open: boolean
  onToggle: () => void
  embedded?: boolean
}) {
  const { result, criterion, comparison } = calculation
  const [vista, setVista] = useState<VistaComparacion>('grafico')
  const tabBaseId = useId()

  if (!criterion || !comparison?.result) return null
  const alternate = comparison.result
  const primaryIsJudicial = criterion === 'judicial_isbic'
  const oficial = primaryIsJudicial ? alternate : result
  const judicial = primaryIsJudicial ? result : alternate

  const mismoHaber = result.haber_inicial === alternate.haber_inicial
  const ambosMinimo = result.tope_aplicado === 'minimo' && alternate.tope_aplicado === 'minimo'
  const mismoPromedio = oficial.promedio_actualizado === judicial.promedio_actualizado
  const ganaJudicialHaber = Number(judicial.haber_inicial) > Number(oficial.haber_inicial)
  const ganaOficialHaber = Number(oficial.haber_inicial) > Number(judicial.haber_inicial)
  const ganaJudicialPromedio = Number(judicial.promedio_actualizado) > Number(oficial.promedio_actualizado)
  const ganaOficialPromedio = Number(oficial.promedio_actualizado) > Number(judicial.promedio_actualizado)

  const summaryText = mismoHaber
    ? `Ambos criterios dan ${formatPesos(result.haber_inicial)} (${topeAplicado[result.tope_aplicado].toLowerCase()}) · Promedio ${formatPesos(oficial.promedio_actualizado)} vs ${formatPesos(judicial.promedio_actualizado)}`
    : `Oficial ${formatPesos(oficial.haber_inicial)} · Judicial ISBIC ${formatPesos(judicial.haber_inicial)}`

  const cards = [
    {
      key: 'oficial' as const,
      title: 'Oficial ANSES',
      subtitle: 'Índices RIPTE / Ley 27.609',
      tone: 'official' as const,
      icon: Landmark,
      res: oficial,
      mayorHaber: ganaOficialHaber,
      mayorPromedio: ganaOficialPromedio,
    },
    {
      key: 'judicial' as const,
      title: 'Judicial ISBIC',
      subtitle: 'CSJN Elliff / Blanco hasta 02/2009',
      tone: 'judicial' as const,
      icon: Gavel,
      res: judicial,
      mayorHaber: ganaJudicialHaber,
      mayorPromedio: ganaJudicialPromedio,
    },
  ]

  const vistas: { id: VistaComparacion; label: string }[] = [
    { id: 'grafico', label: 'Gráfico' },
    { id: 'importes', label: 'Importes' },
    { id: 'pasos', label: 'Paso a paso' },
    { id: 'trazabilidad', label: `Trazabilidad ${comparison.criterion === 'judicial_isbic' ? 'ISBIC' : 'Oficial'}` },
  ]

  return (
    <HaberModulo
      id="comparacion-section"
      anchorTarget="comparacion-section"
      title="Comparación de criterios · Oficial ANSES vs Judicial ISBIC"
      summary={summaryText}
      icon={Scale}
      tone="judicial"
      badge={<StatusPill tone="judicial" icon={Gavel}>ISBIC</StatusPill>}
      open={open}
      onToggle={onToggle}
      embedded={embedded}
    >
      <section className="grid min-w-0 gap-4 p-4 sm:p-6" aria-labelledby="comparacion-haber">
        <div className="comparacion-cabecera-interna">
          <div className="grid gap-1">
            <h2 id="comparacion-haber" className="surface-heading m-0">Comparación de criterios</h2>
            <p className="m-0 text-xs text-slate-600">
              Misma historia laboral evaluada con coeficientes oficiales ANSES y con el criterio judicial ISBIC.
            </p>
          </div>
          <div className="comparacion-guia">
            <span><strong>Oficial ANSES:</strong> índices oficiales hasta el cese.</span>
            <span><strong>Judicial ISBIC:</strong> actualiza meses hasta 02/2009 con ISBIC.</span>
          </div>
        </div>

        <div className="comparacion-duelo">
          {cards.map(({ key, title, subtitle, tone, icon, res, mayorHaber, mayorPromedio }) => (
            <article key={key} className={`comparacion-tarjeta is-${key}`} aria-label={title}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="grid gap-0.5">
                  <StatusPill tone={tone} icon={icon}>{title}</StatusPill>
                  <span className="text-xs text-slate-600">{subtitle}</span>
                </div>
                {mayorHaber && <StatusPill tone="positive">Mayor haber inicial</StatusPill>}
              </div>

              <div className="comparacion-cifra-bloque">
                <span className="comparacion-micro">Haber inicial bruto</span>
                <MoneyDisplay amount={res.haber_inicial} className="comparacion-cifra" />
              </div>

              <dl className="comparacion-subdatos">
                <div>
                  <dt>
                    Promedio actualizado
                    {mayorPromedio && <span className="comparacion-tag-superior">Más alto</span>}
                  </dt>
                  <dd><MoneyDisplay amount={res.promedio_actualizado} weight="semibold" /></dd>
                </div>
                <div>
                  <dt>Haber sin topes</dt>
                  <dd><MoneyDisplay amount={res.haber_sin_topes} weight="medium" /></dd>
                </div>
                <div className="col-span-full">
                  <dt>Tope aplicado</dt>
                  <dd className="text-xs font-medium text-slate-700">{topeAplicado[res.tope_aplicado]}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>

        <div className="comparacion-veredicto" role="note">
          {mismoHaber && ambosMinimo ? (
            <p className="m-0 text-sm text-slate-900">
              <strong>Mismo haber inicial por aplicación del haber mínimo ({formatPesos(result.haber_minimo)}):</strong>{' '}
              {!mismoPromedio
                ? `el criterio judicial ISBIC eleva el promedio actualizado de ${formatPesos(oficial.promedio_actualizado)} a ${formatPesos(judicial.promedio_actualizado)}, aunque ninguno de los dos supera el haber mínimo vigente.`
                : 'ninguno de los dos criterios supera el haber mínimo vigente, por eso ambos terminan en el mínimo.'}
            </p>
          ) : mismoHaber ? (
            <p className="m-0 text-sm text-slate-900">
              <strong>Mismo haber inicial ({formatPesos(result.haber_inicial)}):</strong>{' '}
              con esta historia laboral ambos criterios arrojan exactamente el mismo resultado.
            </p>
          ) : (
            <p className="m-0 text-sm text-slate-900">
              <strong>El criterio {ganaJudicialHaber ? 'judicial ISBIC' : 'oficial ANSES'} arroja un haber inicial mayor:</strong>{' '}
              {formatPesos(ganaJudicialHaber ? judicial.haber_inicial : oficial.haber_inicial)} frente a {formatPesos(ganaJudicialHaber ? oficial.haber_inicial : judicial.haber_inicial)}. Explorá los tabs de abajo para ver dónde impacta el cambio.
            </p>
          )}
        </div>

        {!embedded && (
          <div role="tablist" aria-label="Detalle de la comparación" className="comparacion-tabs">
            {vistas.map((item) => (
              <button
                key={item.id}
                id={`${tabBaseId}-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={vista === item.id}
                aria-controls={`${tabBaseId}-panel-${item.id}`}
                className="comparacion-tab"
                onClick={() => setVista(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {(embedded || vista === 'grafico') && (
          <div id={`${tabBaseId}-panel-grafico`} role={embedded ? undefined : 'tabpanel'} aria-labelledby={embedded ? undefined : `${tabBaseId}-tab-grafico`} className="comparacion-panel">
            <HaberCriteriaChart
              primary={result}
              alternate={alternate}
              primaryLabel={criteria[criterion]}
              altLabel={criteria[comparison.criterion]}
              primaryIsJudicial={primaryIsJudicial}
            />
          </div>
        )}

        {(embedded || vista === 'importes') && (
          <div id={`${tabBaseId}-panel-importes`} role={embedded ? undefined : 'tabpanel'} aria-labelledby={embedded ? undefined : `${tabBaseId}-tab-importes`} className="comparacion-panel">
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
                    <th scope="col" className={`text-end ${comparison.criterion === 'judicial_isbic' ? 'text-judicial' : 'text-teal-950'}`}>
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
                            className={isHeadline && comparison.criterion === 'judicial_isbic' ? 'text-judicial' : ''}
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
          </div>
        )}

        {(embedded || vista === 'pasos') && (
          <div id={`${tabBaseId}-panel-pasos`} role={embedded ? undefined : 'tabpanel'} aria-labelledby={embedded ? undefined : `${tabBaseId}-tab-pasos`} className="comparacion-panel">
            <ComparisonSteps primary={result} alternate={alternate} primaryCriterion={criterion} alternateCriterion={comparison.criterion} />
          </div>
        )}

        {(embedded || vista === 'trazabilidad') && (
          <div id={`${tabBaseId}-panel-trazabilidad`} role={embedded ? undefined : 'tabpanel'} aria-labelledby={embedded ? undefined : `${tabBaseId}-tab-trazabilidad`} className="comparacion-panel grid gap-3">
            {alternate.advertencias.length > 0 && (
              <div className="callout-banner is-warning">
                <ul className="m-0 grid gap-1 ps-5">
                  {alternate.advertencias.map((warning, index) => <li key={index}>{warning}</li>)}
                </ul>
              </div>
            )}
            <StepTraceList steps={alternate.trazabilidad} label={`Trazabilidad · ${criteria[comparison.criterion]}`} />
            <CriteriosAplicados criterios={alternate.criterios} />
          </div>
        )}
      </section>
    </HaberModulo>
  )
}

export function HaberInicialPage({ calculation, onCalculated, embedded = false, nombre }: {
  calculation?: InitialCalculation
  /** Para pedir la comparación de criterios desde el resultado (DESIGN.md §3.6). */
  onCalculated?: (calculation: InitialCalculation) => void
  /** Dentro del expediente para imprimir: sin encabezado de pantalla, foco ni siguiente paso. */
  embedded?: boolean
  /** El caso del que es, si no es el que está abierto (E4-03). */
  nombre?: string
}) {
  const result = calculation?.result
  const avisoDeMoneda = result && avisoDeMonedaAnterior(result.advertencias)
  const [, setVistaCalculadoras] = useCaseField('calculadoras.vista', 'intereses')
  const [cargadas] = useCaseField<{ periodo: string }[]>('carga.remuneraciones', [])
  // La primera que puede estar en la moneda de su época. Si el caso no pasó por la carga, no hay fila que corregir.
  const filaSinMoneda = calculation?.request?.remuneraciones?.findIndex((fila) => llevaMoneda(fila) && (fila.moneda ?? 'pesos') === 'pesos') ?? -1
  const criterion = calculation?.criterion
  const comparison = calculation?.comparison
  const heading = useRef<HTMLHeadingElement>(null)
  const [request, setRequest] = useCaseField<CaseRequest | undefined>('carga.solicitud', undefined)
  const [regimenEnCarga, setRegimenEnCarga] = useCaseField<{ regimen?: string } | undefined>('carga.regimen', undefined)
  const [caseName] = useCaseField<string | undefined>('carga.nombre', undefined)
  const session = useSession()
  const [comparing, setComparing] = useState(false)
  const [compareError, setCompareError] = useState('')
  const otherCriterion = criterion === 'oficial' ? 'judicial_isbic' : 'oficial'
  const desactualizados = useResultadosDesactualizados().filter((item) => item.etapa !== 'haber')
  const cumpleRequisitos = Boolean(result?.requisitos.length && result.requisitos.every((r) => r.cumple))

  const [openModules, setOpenModules] = useState<Record<string, boolean>>(() => ({
    'comparacion-section': true,
    'requisitos-section': !cumpleRequisitos,
    'vias-section': Boolean(viaDelRegimenGeneral(result?.alternativas)),
    'cajas-section': true,
  }))
  const [prevResult, setPrevResult] = useState(result)
  if (prevResult !== result) {
    setPrevResult(result)
    setOpenModules((current) => ({
      ...current,
      'comparacion-section': true,
      'requisitos-section': !(result?.requisitos.length && result.requisitos.every((r) => r.cumple)),
      'vias-section': Boolean(viaDelRegimenGeneral(result?.alternativas)),
    }))
  }

  function isModuleOpen(id: string) {
    return openModules[id] ?? false
  }

  function toggleModule(id: string) {
    setOpenModules((current) => ({ ...current, [id]: !current[id] }))
  }

  function openAndScroll(id: string) {
    if (id !== 'haber-veredicto') {
      setOpenModules((current) => ({ ...current, [id]: true }))
    }
    const target = document.querySelector<HTMLElement>(`[data-anchor="${CSS.escape(id)}"]`) ?? document.getElementById(id)
    target?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }
  // La comparación solo cambia algo con remuneraciones en relación de dependencia (ISBIC hasta 02/2009).
  const activeRequest = request ?? calculation?.request
  const canCompare = Boolean(
    onCalculated && criterion && !comparison?.result && apiEnv.mode === 'backend'
    && activeRequest?.criterio_actualizacion === criterion && activeRequest.remuneraciones?.some((pay) => pay.tipo !== 'autonomo'),
  )

  useEffect(() => {
    // Con la guía a la vista, el foco y el lugar de la página los lleva ella.
    if (result && !embedded && !('guia' in document.documentElement.dataset)) heading.current?.focus()
  }, [result, embedded])

  async function compare() {
    if (!activeRequest || comparing) return
    setComparing(true)
    setCompareError('')
    try {
      const response = await calculateInitial(activeRequest, true)
      if ('calculation' in response && response.calculation) {
        onCalculated?.(response.calculation)
        setOpenModules((current) => ({ ...current, 'comparacion-section': true }))
      } else {
        setCompareError(('error' in response && response.error?.mensaje) || 'No se pudo calcular con el otro criterio.')
      }
    } catch {
      setCompareError('No pudimos comunicarnos con el servidor de cálculo.')
    } finally {
      setComparing(false)
    }
  }

  // T-165: sin los requisitos del régimen especial, la jubilación ordinaria del general, si esa sí se cumple.
  const viaGeneral = viaDelRegimenGeneral(result?.alternativas)
  const [cambiando, setCambiando] = useState(false)
  const [errorDelCambio, setErrorDelCambio] = useState('')

  /** Recalcula el mismo caso por el régimen general. La carga queda igual, salvo el régimen elegido. */
  async function usarRegimenGeneral() {
    const solicitud = calculation?.request ?? request
    if (!solicitud || cambiando) return
    const general = { ...solicitud }
    delete general.regimen
    delete general.regimen_especial
    setCambiando(true)
    setErrorDelCambio('')
    try {
      const response = await calculateInitial(general, Boolean(comparison))
      if ('calculation' in response && response.calculation) {
        if (request) setRequest(general as CaseRequest)
        if (regimenEnCarga?.regimen === solicitud.regimen) setRegimenEnCarga({ ...regimenEnCarga, regimen: 'general' })
        onCalculated?.(response.calculation)
      } else {
        setErrorDelCambio(('error' in response && response.error?.mensaje) || 'No se pudo calcular el régimen general.')
      }
    } catch {
      setErrorDelCambio('No pudimos comunicarnos con el servidor de cálculo.')
    } finally {
      setCambiando(false)
    }
  }
  const puedeUsarGeneral = Boolean(viaGeneral && onCalculated && !embedded && (calculation?.request ?? request))

  const anchorItems = useMemo(() => {
    if (!result) return []
    return [
      { id: 'haber-veredicto', label: 'Veredicto y componentes' },
      ...(criterion && comparison?.result ? [{ id: 'comparacion-section', label: 'Comparativa' }] : []),
      ...(result.requisitos.length > 0 || result.advertencias.length > 0
        ? [{ id: 'requisitos-section', label: 'Requisitos y avisos', count: result.requisitos.length || result.advertencias.length }]
        : []),
      ...(result.reciprocidad ? [{ id: 'cajas-section', label: 'Otras cajas', count: result.reciprocidad.cajas.length }] : []),
      ...(hasMonthlyPayment(result) ? [{ id: 'cobro-mensual-section', label: 'Cobro del mes' }] : []),
      ...(result.alternativas?.length ? [{ id: 'vias-section', label: 'Otras vías', count: result.alternativas.length }] : []),
      ...(result.criterios_judiciales?.length
        ? [{ id: 'reclamos-section', label: 'Reclamos', count: result.criterios_judiciales.length }]
        : []),
      ...(!embedded && admiteFechasDeCese(calculation?.request) ? [{ id: 'fechas-cese-section', label: 'Fecha de cese' }] : []),
      ...(result.regimen_especial ? [{ id: 'haber-regime-sec', label: 'Régimen especial' }] : []),
      ...(result.regimen_diferencial ? [{ id: 'haber-differential-sec', label: 'Régimen diferencial' }] : []),
      { id: 'trace-section', label: 'Trazabilidad', count: result.trazabilidad.length },
      ...(result.detalle_promedio || calculation?.request?.remuneraciones?.some((r) => r.tipo === 'dependencia')
        ? [{ id: 'remuneraciones-section', label: 'Remuneraciones', count: result.detalle_promedio?.meses_computados }]
        : []),
    ]
  }, [result, criterion, comparison?.result, embedded, calculation?.request])

  const moduleIds = anchorItems.map(({ id }) => id).filter((id) => id !== 'haber-veredicto')
  const anyClosed = moduleIds.some((id) => !isModuleOpen(id))

  function toggleAllModules() {
    const nextState = anyClosed
    const next: Record<string, boolean> = {}
    for (const id of moduleIds) next[id] = nextState
    setOpenModules(next)
  }

  return (
    <div className="report-print grid min-w-0 gap-5">
      {!embedded && (
        <PageHeader
          icon={WalletCards}
          title="Haber inicial"
          headingRef={heading}
          vineta="balanza"
          describedBy={comparison?.error ? 'comparison-error' : undefined}
          before={<Link to="/caso" className="pagina-volver no-print"><ArrowLeft aria-hidden="true" size={15} /> Ir a la carga del caso</Link>}
          actions={calculation && result ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <GuardarResultadoAction />
              <ExportToolbar buildReport={() => initialReport(calculation, apiEnv.mode === 'mock')} etapas={ETAPAS_DEL_HABER} seccion="haber_inicial" />
            </div>
          ) : undefined}
        />
      )}

      {calculation && result ? (
        <>
          <ConstanciaImpresa etapas={ETAPAS_DEL_HABER} />
          {!embedded && <AvisoResultadosDesactualizados items={desactualizados} rutaActual="/haber-inicial" />}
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

          {avisoDeMoneda && (
            <div id="haber-moneda" className="callout-banner is-warning m-0">
              <p className="m-0 font-medium">
                {avisoDeMoneda}{' '}
                {filaSinMoneda >= 0 && cargadas[filaSinMoneda] ? (
                  <ShellLink to="/caso" className="no-print text-link font-semibold"
                    state={{ corregir: { campo: `remuneraciones.${filaSinMoneda}.moneda`, problema: 'Elegí su moneda: el importe parece estar en la de su época.' } }}>
                    Elegir la moneda en la carga
                  </ShellLink>
                ) : (
                  <ShellLink to="/calculadoras" className="no-print text-link font-semibold" onClick={() => setVistaCalculadoras('monedas')}>
                    Abrir el conversor de monedas
                  </ShellLink>
                )}
              </p>
            </div>
          )}

          {/* Capa 0 · La ficha del caso: quién, con qué promedio, cuántos años y cuándo cesa. */}
          <CaseSummary result={result} request={calculation.request} nombre={caseName ?? nombre ?? session.casoAbierto?.nombre} />

          {/* Capa 1 · Veredicto en 3 segundos + Gráfico de composición */}
          <section
            id="haber-veredicto"
            data-anchor="haber-veredicto"
            aria-labelledby="haber-total-heading"
            className="surface grid min-w-0 overflow-hidden scroll-mt-16"
          >
            <div className="result-primary grid gap-2.5">
              <div className="verdict-hero-row">
                <div className="verdict-hero-main">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 id="haber-total-heading" className="m-0 text-sm font-semibold text-white/90">
                      Haber inicial bruto informado
                    </h2>
                    <div className="flex flex-wrap gap-1.5">
                      {!cumpleRequisitos && result.requisitos.length > 0 && (
                        <a
                          href="#requisitos-section"
                          className="no-underline"
                          onClick={(event) => {
                            event.preventDefault()
                            openAndScroll('requisitos-section')
                          }}
                        >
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
                  {!cumpleRequisitos && (
                    <p className="m-0 text-sm text-white">
                      <strong>Importe de referencia.</strong> {otorgaOtraCaja(result.reciprocidad)
                        ? 'El beneficio lo otorga otra caja, con su propia ley. ANSES solo reconoce sus servicios.'
                        : result.requisitos.length
                        ? 'Faltan requisitos de la prestación solicitada. Este importe no confirma el cobro.'
                        : 'La respuesta no informa requisitos evaluados. Revisá el derecho antes de usar este importe.'}
                    </p>
                  )}
                  {viaGeneral?.haber && (
                    <div className="verdict-via" role="note">
                      <p className="m-0">
                        <CheckCircle2 aria-hidden="true" size={16} className="shrink-0" />
                        <span>Por el régimen general sí cumple lo evaluado: <MoneyDisplay amount={viaGeneral.haber} weight="semibold" /> por mes.</span>
                      </p>
                      {puedeUsarGeneral && (
                        <button type="button" className="verdict-next-link no-print" aria-disabled={cambiando} onClick={() => void usarRegimenGeneral()}>
                          {cambiando ? 'Calculando…' : 'Calcular por el régimen general'} <ArrowRight aria-hidden="true" size={15} />
                        </button>
                      )}
                      {errorDelCambio && <p role="alert" className="m-0 text-sm">{errorDelCambio}</p>}
                    </div>
                  )}
                  <VerdictAmount amount={result.haber_inicial} source={result} seal={`Datos de ${formatPeriodo(result.version_datos)}`} />
                  {notaDelImporte(result.reciprocidad) && <p className="m-0 text-sm font-semibold text-white">{notaDelImporte(result.reciprocidad)}</p>}
                  {!embedded && (
                    <VerFundamento titulo="Haber inicial" importe={result.haber_inicial} paso={pasoDelImporte(result.trazabilidad, result.haber_inicial)}
                      nota={cumpleRequisitos ? undefined : 'Importe de referencia: no confirma el cobro. Faltan requisitos, o la respuesta no los informa.'}
                      periodo={`Alta en ${formatPeriodo(result.periodo_alta)}`} versionDatos={result.version_datos} criterios={result.criterios}
                      pasos={result.trazabilidad.length} onVerPasos={() => openAndScroll('trace-section')} />
                  )}
                  <p className="m-0 text-sm text-white/85">
                    Alta en <time dateTime={result.periodo_alta} className="font-semibold tabular-amount">{formatPeriodo(result.periodo_alta)}</time>
                    {' · '}Datos de <time dateTime={result.version_datos} className="tabular-amount">{formatPeriodo(result.version_datos)}</time>
                    {' · '}Años computados <span className="font-semibold tabular-amount">{result.anios_computados.total}</span>
                  </p>
                </div>
                {!embedded && (
                  <PersonajeGrabado
                    rol="previsionalista"
                    estado={cumpleRequisitos ? 'exito' : 'aviso'}
                    insignia={cumpleRequisitos ? 'tilde' : 'balanza'}
                    size={108}
                    onInk
                    className="verdict-personaje no-print"
                  />
                )}
              </div>
              <HaberChain result={result} onCobroClick={() => openAndScroll('cobro-mensual-section')} />
              {!embedded && <div className="verdict-next no-print">
                <ShellLink to="/movilidad" state={{ versionDatos: result.version_datos, haber: result.haber_inicial, periodo_base: result.periodo_alta, origen: criterion ? `haber inicial (${criteria[criterion]})` : 'haber inicial', treinta_anios_efectivos: result.suplemento_smvm?.aplica ?? false, zona_austral: result.bonificacion_zona_austral?.zona, regimen_especial: regimenDelResultado(result) }} className="verdict-next-link">
                  Proyectar con movilidad <ArrowRight aria-hidden="true" size={15} />
                </ShellLink>
                <span className="text-xs text-white/75">Siguiente paso: actualizar este haber hasta hoy o hasta la fecha de una sentencia.</span>
                <ShellLink to="/comparativo" className="verdict-next-link">
                  <Scale aria-hidden="true" size={15} /> Comparar escenarios
                </ShellLink>
                <ShellLink to="/conciliacion" className="verdict-next-link">
                  <GitCompareArrows aria-hidden="true" size={15} /> Comparar con lo que otorgó ANSES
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
              <HaberBreakdown result={result} embedded={embedded} />
            </div>
          </section>

          {!embedded && (
            <SectionAnchorNav
              items={anchorItems}
              onSelect={openAndScroll}
              trailing={moduleIds.length > 0 && (
                <button type="button" className="section-anchors-toggle" onClick={toggleAllModules}>
                  {anyClosed ? 'Expandir todo' : 'Contraer todo'}
                </button>
              )}
            />
          )}

          {/* Capa 2 · Módulos desplegables progresivos */}
          <div className="haber-modulos">
            <InitialComparison
              calculation={calculation}
              open={isModuleOpen('comparacion-section')}
              onToggle={() => toggleModule('comparacion-section')}
              embedded={embedded}
            />

            {(result.requisitos.length > 0 || result.advertencias.length > 0) && (
              <HaberModulo
                id="requisitos-section"
                anchorTarget="requisitos-section"
                title={result.requisitos.length > 0 ? 'Requisitos y advertencias' : 'Advertencias del cálculo'}
                summary={cumpleRequisitos
                  ? `${contar(result.requisitos.length, 'requisito cumplido', 'requisitos cumplidos')}${result.advertencias.length ? ` · ${contar(result.advertencias.length, 'advertencia', 'advertencias')}` : ''}`
                  : `${result.requisitos.filter((r) => !r.cumple).map((r) => r.requisito).join(', ')} sin cumplir`}
                icon={ListChecks}
                tone={cumpleRequisitos ? 'positive' : 'warning'}
                badge={result.requisitos.length > 0 && (
                  <StatusPill tone={cumpleRequisitos ? 'positive' : 'danger'} icon={cumpleRequisitos ? CheckCircle2 : XCircle}>
                    {cumpleRequisitos ? 'Cumple' : 'No cumple'}
                  </StatusPill>
                )}
                open={isModuleOpen('requisitos-section')}
                onToggle={() => toggleModule('requisitos-section')}
                embedded={embedded}
              >
                <section
                  aria-labelledby={result.requisitos.length > 0 ? 'requisitos-heading' : 'advertencias-haber'}
                  className="grid min-w-0 gap-4 p-4 sm:p-6"
                >
                  {result.requisitos.length > 0 && (
                    <>
                      <h2 id="requisitos-heading" className="surface-heading m-0">
                        {!result.regimen_diferencial ? 'Requisitos'
                          : appliesGeneralRules(result.regimen_diferencial) ? 'Requisitos del régimen general (art. 19)'
                            : 'Requisitos del régimen diferencial'}
                      </h2>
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
              </HaberModulo>
            )}

            {result.reciprocidad && (
              <HaberModulo
                anchorTarget="cajas-section"
                title="Servicios en más de una caja"
                summary={resumenDeCajas(result.reciprocidad)}
                icon={Building2}
                badge={<StatusPill tone={otorgaOtraCaja(result.reciprocidad) || result.reciprocidad.prorrata ? 'warning' : 'official'}>{result.reciprocidad.cajas.length}</StatusPill>}
                open={isModuleOpen('cajas-section')}
                onToggle={() => toggleModule('cajas-section')}
                embedded={embedded}
              >
                <CajasSection reciprocidad={result.reciprocidad} />
              </HaberModulo>
            )}

            {hasMonthlyPayment(result) && (
              <HaberModulo
                anchorTarget="cobro-mensual-section"
                title="Cobro del mes de alta"
                summary={[
                  result.neto_estimado ? `Neto estimado ${formatPesos(result.neto_estimado.neto)}` : undefined,
                  result.bono_previsional ? `Bono ${formatPesos(result.bono_previsional.monto)}` : undefined,
                  result.bonificacion_zona_austral ? `Zona austral ${formatPesos(result.bonificacion_zona_austral.monto)}` : undefined,
                ].filter(Boolean).join(' · ') || `Período ${formatPeriodo(result.periodo_alta)}`}
                icon={Wallet}
                badge={<StatusPill tone="official" className="tabular-amount">{formatPeriodo(result.periodo_alta)}</StatusPill>}
                open={isModuleOpen('cobro-mensual-section')}
                onToggle={() => toggleModule('cobro-mensual-section')}
                embedded={embedded}
              >
                <MonthlyPayment id="cobro-mensual" periodo={result.periodo_alta} guarantees={result} neto={result.neto_estimado}
                  base={{ label: 'Haber inicial', amount: result.haber_inicial }}
                  caption={result.bonificacion_zona_austral
                    ? 'Haber, suplemento del 82 % del SMVM, bonificación por zona austral y bono previsional del mes de alta'
                    : 'Haber, suplemento del 82 % del SMVM y bono previsional del mes de alta'} />
              </HaberModulo>
            )}

            {!!result.alternativas?.length && (
              <HaberModulo
                anchorTarget="vias-section"
                title="Otras vías de acceso"
                summary={`${contar(result.alternativas.filter((a) => a.disponible).length, 'disponible', 'disponibles')} de ${contar(result.alternativas.length, 'alternativa', 'alternativas')} con los mismos datos`}
                icon={Signpost}
                badge={<StatusPill tone="prescribed">{result.alternativas.length}</StatusPill>}
                open={isModuleOpen('vias-section')}
                onToggle={() => toggleModule('vias-section')}
                embedded={embedded}
              >
                <div className="p-4 sm:p-6">
                  <AccessRoutes result={result} usarGeneral={puedeUsarGeneral && (
                    <button type="button" className="inline-flex min-h-11 items-center gap-2 justify-self-start rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover aria-disabled:opacity-60" aria-disabled={cambiando} onClick={() => void usarRegimenGeneral()}>
                      {cambiando ? 'Calculando…' : 'Calcular por el régimen general'}
                    </button>
                  )} />
                </div>
              </HaberModulo>
            )}

            {!!result.criterios_judiciales?.length && (
              <HaberModulo
                anchorTarget="reclamos-section"
                title="Reclamos posibles"
                summary={`${result.criterios_judiciales.length} ${result.criterios_judiciales.length === 1 ? 'planteo evaluado' : 'planteos evaluados'} según precedentes`}
                icon={Gavel}
                tone="judicial"
                badge={<StatusPill tone="judicial">{result.criterios_judiciales.length}</StatusPill>}
                open={isModuleOpen('reclamos-section')}
                onToggle={() => toggleModule('reclamos-section')}
                embedded={embedded}
              >
                <div className="p-4 sm:p-6">
                  <ReclamosPosibles criterios={result.criterios_judiciales} anios={result.anios_computados.total} />
                </div>
              </HaberModulo>
            )}

            {!embedded && admiteFechasDeCese(calculation?.request) && (
              <HaberModulo
                anchorTarget="fechas-cese-section"
                title="¿Conviene cesar otro mes?"
                summary="Simulá el haber cesando el último día de cada uno de los 12 meses previos"
                icon={CalendarClock}
                open={isModuleOpen('fechas-cese-section')}
                onToggle={() => toggleModule('fechas-cese-section')}
                embedded={embedded}
              >
                <FechasDeCeseSection request={calculation.request} />
              </HaberModulo>
            )}

            {result.regimen_especial && (
              <HaberModulo
                anchorTarget="haber-regime-sec"
                title="Régimen especial"
                summary={result.regimen_especial.metodo === 'simultaneidad'
                  ? 'Adicional por simultaneidad'
                  : result.regimen_especial.metodo === 'prorrata_tempore'
                    ? `${regimeText(result.regimen_especial.porcentaje, 'percent')} a prorrata tempore · Suplemento ${formatPesos(result.regimen_especial.suplemento)}`
                    : `${regimeText(result.regimen_especial.porcentaje, 'percent')} móvil · Suplemento ${formatPesos(result.regimen_especial.suplemento)}`}
                icon={Scale}
                open={isModuleOpen('haber-regime-sec')}
                onToggle={() => toggleModule('haber-regime-sec')}
                embedded={embedded}
              >
                <RegimeSection id="haber-regime" regimen={result.regimen_especial.regimen}
                  pill={result.regimen_especial.metodo === 'simultaneidad'
                    ? 'Adicional por simultaneidad'
                    : result.regimen_especial.metodo === 'prorrata_tempore'
                      ? 'Prorrata tempore'
                      : regimeText(result.regimen_especial.porcentaje, 'percent') + ' móvil'}
                  titulo={result.regimen_especial.titulo_ejecucion} details={regimeDetails(result.regimen_especial)}
                  nota={result.regimen_especial.metodo !== 'simultaneidad' && result.regimen_especial.suplemento === '0.00'
                    ? 'El haber general ya alcanza el importe del régimen especial.' : undefined} />
              </HaberModulo>
            )}

            {result.regimen_diferencial && (
              <HaberModulo
                anchorTarget="haber-differential-sec"
                title={`Régimen diferencial · ${differentialTitle(result.regimen_diferencial)}`}
                summary={appliesGeneralRules(result.regimen_diferencial)
                  ? 'Evaluado por régimen general art. 19 con cómputo diferencial'
                  : 'Cómputo diferencial aplicable'}
                icon={ListChecks}
                badge={<StatusPill tone="official">Cómputo diferencial</StatusPill>}
                open={isModuleOpen('haber-differential-sec')}
                onToggle={() => toggleModule('haber-differential-sec')}
                embedded={embedded}
              >
                <section
                  id="haber-differential-sec"
                  className="surface print-keep grid min-w-0 gap-4 p-4 sm:p-6 scroll-mt-16"
                  aria-labelledby="haber-differential-heading"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 id="haber-differential-heading" className="surface-heading m-0">
                      Régimen diferencial · {differentialTitle(result.regimen_diferencial)}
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
                  {result.regimen_diferencial.actividades && <DifferentialActivities activities={result.regimen_diferencial.actividades} />}
                </section>
              </HaberModulo>
            )}

            <HaberModulo
              id="trace-section"
              anchorTarget="trace-section"
              title="Trazabilidad del cálculo"
              summary={`${result.trazabilidad.length} pasos normativos verificables con su fórmula y fuente`}
              icon={Route}
              badge={<StatusPill tone="official">{result.trazabilidad.length} pasos</StatusPill>}
              open={isModuleOpen('trace-section')}
              onToggle={() => toggleModule('trace-section')}
              embedded={embedded}
            >
              <section aria-labelledby="trace-heading" className="grid min-w-0 gap-3 p-4 sm:p-6">
                <h2 id="trace-heading" className="surface-heading m-0">Trazabilidad del cálculo</h2>
                <StepTraceList steps={result.trazabilidad} />
                <CriteriosAplicados escenarios={[
                  [criterion ? criteria[criterion] : 'Principal', result],
                  [comparison ? criteria[comparison.criterion] : 'Alternativa', comparison?.result],
                ]} />
              </section>
            </HaberModulo>

            {(result.detalle_promedio || calculation?.request?.remuneraciones?.some((r) => r.tipo === 'dependencia')) && (
              <HaberModulo
                anchorTarget="remuneraciones-section"
                title="Las 120 remuneraciones del promedio"
                summary={result.detalle_promedio
                  ? `${result.detalle_promedio.meses_computados} de 120 meses (${formatPeriodo(result.detalle_promedio.desde)} a ${formatPeriodo(result.detalle_promedio.hasta)}) · Descargar Excel`
                  : 'Planilla de cálculo mensual en Excel lista para descargar'}
                icon={FileSpreadsheet}
                badge={result.detalle_promedio && (
                  <StatusPill tone="official" className="tabular-amount">{result.detalle_promedio.meses_computados} meses</StatusPill>
                )}
                open={isModuleOpen('remuneraciones-section')}
                onToggle={() => toggleModule('remuneraciones-section')}
                embedded={embedded}
              >
                <RemuneracionesExport result={result} request={calculation.request} nombre={caseName ?? nombre ?? session.casoAbierto?.nombre}
                  criterio={criterion ? criteria[criterion] : undefined} />
              </HaberModulo>
            )}
          </div>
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
