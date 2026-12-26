import '../../styles/haber.css'
import { PageHeader } from '../../components/ui/PageHeader'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CloudUpload,
  GitCompareArrows,
  Scale,
  WalletCards,
  XCircle,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { apiEnv } from '../../api/client'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'
import { criteria } from '../caso/caseDraft'
import { ExportToolbar } from '../exportacion/ExportToolbar'
import { ConstanciaImpresa } from '../exportacion/ConstanciaImpresa'
import { initialReport } from '../exportacion/reportData'
import { calculateInitial, type InitialCalculation } from './initialCalculation'
import { VerdictAmount } from '../../components/ui/VerdictAmount'
import { VerFundamento } from '../../components/ui/VerFundamento'
import { pasoDelImporte } from '../../lib/fundamento'
import { StateIllustration } from '../../components/ui/StateIllustration'
import { ShellLink } from '../../components/layout/ShellLink'
import { partesDelHaber, pieDelHaber } from './partesDelHaber'
import { Reparto } from '../../components/ui/Reparto'
import { HaberChain } from './HaberAnalysis'
import { topeAplicado, viaDelRegimenGeneral } from './haberLabels'
import { modulosDelHaber } from './modulosHaber'
import { Tablero } from '../../components/ui/Tablero'
import { mostrar } from '../../lib/tablero'
import { useCaseField } from '../../lib/caso/caseStore'
import { avisoDeMonedaAnterior, llevaMoneda } from '../../lib/monedas'
import { useResultadosDesactualizados } from '../../lib/caso/baseDelCaso'
import { AvisoResultadosDesactualizados } from '../../components/ui/PropuestaDeBase'
import { useSession } from '../../lib/casos/session'
import { NameDialog } from '../casos/SaveCase'
import { useSaveCaseAction } from '../casos/useSaveCaseAction'
import type { CaseRequest } from '../caso/caseDraft'
import { CaseSummary } from './CaseSummary'
import { regimenDelResultado } from '../movilidad/regimenMovil'
import { notaDelImporte, otorgaOtraCaja } from '../reciprocidad/reciprocidad'


/** Las etapas del caso guardado que respaldan este resultado: el haber y, si se comparó, la comparación. */
const ETAPAS_DEL_HABER = ['haber_inicial', 'comparacion'] as const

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
          className="boton-principal"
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

  /** Lo que hay que mirar antes que el resto se abre solo. */
  const primero = !result || embedded ? undefined
    : result.requisitos.length > 0 && !cumpleRequisitos && !viaDelRegimenGeneral(result.alternativas) ? 'requisitos-section'
      : comparison?.result ? 'comparacion-section'
        : undefined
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="haber-total-heading" className="placa-rotulo m-0">
                  Haber inicial bruto informado
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {!cumpleRequisitos && result.requisitos.length > 0 && (
                    <a
                      href="#requisitos-section"
                      className="no-underline"
                      onClick={(event) => {
                        event.preventDefault()
                        mostrar('requisitos-section')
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
                    <button type="button" className="boton is-on-ink no-print" aria-disabled={cambiando} onClick={() => void usarRegimenGeneral()}>
                      {cambiando ? 'Calculando…' : 'Calcular por el régimen general'} <ArrowRight aria-hidden="true" size={15} />
                    </button>
                  )}
                  {errorDelCambio && <p role="alert" className="m-0 text-sm">{errorDelCambio}</p>}
                </div>
              )}
              <VerdictAmount amount={result.haber_inicial} source={result} seal={`Datos de ${formatPeriodo(result.version_datos)}`} />
              {notaDelImporte(result.reciprocidad) && <p className="m-0 text-sm font-semibold text-white">{notaDelImporte(result.reciprocidad)}</p>}
              <div className="verdict-linea">
                <p className="m-0 text-sm text-white/85">
                  Alta en <time dateTime={result.periodo_alta} className="font-semibold tabular-amount">{formatPeriodo(result.periodo_alta)}</time>
                  {' · '}Datos de <time dateTime={result.version_datos} className="tabular-amount">{formatPeriodo(result.version_datos)}</time>
                  {' · '}Años computados <span className="font-semibold tabular-amount">{result.anios_computados.total}</span>
                </p>
                {!embedded && (
                  <VerFundamento titulo="Haber inicial" importe={result.haber_inicial} paso={pasoDelImporte(result.trazabilidad, result.haber_inicial)}
                    nota={cumpleRequisitos ? undefined : 'Importe de referencia: no confirma el cobro. Faltan requisitos, o la respuesta no los informa.'}
                    periodo={`Alta en ${formatPeriodo(result.periodo_alta)}`} versionDatos={result.version_datos} criterios={result.criterios}
                    pasos={result.trazabilidad.length} onVerPasos={() => mostrar('trace-section')} />
                )}
              </div>
              {[result.componentes.pbu, result.componentes.pc, result.componentes.pap].some((valor) => Number(valor) > 0) && (
                <Reparto rotulo="De qué está hecho el haber" partes={partesDelHaber(result)} pie={pieDelHaber(result)} />
              )}
              <HaberChain result={result} onCobroClick={() => mostrar('cobro-mensual-section')} />
              {!embedded && <div className="placa-sigue no-print">
                <ShellLink to="/movilidad" state={{ versionDatos: result.version_datos, haber: result.haber_inicial, periodo_base: result.periodo_alta, origen: criterion ? `haber inicial (${criteria[criterion]})` : 'haber inicial', treinta_anios_efectivos: result.suplemento_smvm?.aplica ?? false, zona_austral: result.bonificacion_zona_austral?.zona, regimen_especial: regimenDelResultado(result) }} className="boton-principal is-on-ink">
                  Proyectar con movilidad <ArrowRight aria-hidden="true" size={15} />
                </ShellLink>
                <ShellLink to="/comparativo" className="boton-texto is-on-ink">
                  <Scale aria-hidden="true" size={15} /> Comparar escenarios
                </ShellLink>
                <ShellLink to="/conciliacion" className="boton-texto is-on-ink">
                  <GitCompareArrows aria-hidden="true" size={15} /> Comparar con lo que otorgó ANSES
                </ShellLink>
                {canCompare && (
                  <button type="button" className="boton-texto is-on-ink" onClick={() => void compare()} aria-disabled={comparing}>
                    <Scale aria-hidden="true" size={15} /> {comparing ? 'Calculando…' : `Comparar con ${criteria[otherCriterion]}`}
                  </button>
                )}
                {compareError && <p role="alert" className="m-0 text-sm text-white">{compareError}</p>}
              </div>}
            </div>

          </section>

          <Tablero inicial={primero} embedded={embedded} modulos={modulosDelHaber({
            calculation, embedded, nombre: caseName ?? nombre ?? session.casoAbierto?.nombre,
            usarGeneral: puedeUsarGeneral && (
              <button type="button" className="boton-principal justify-self-start" aria-disabled={cambiando} onClick={() => void usarRegimenGeneral()}>
                {cambiando ? 'Calculando…' : 'Calcular por el régimen general'}
              </button>
            ),
          })} />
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
            className="boton-principal"
          >
            Comenzar carga del caso <ArrowRight aria-hidden="true" size={15} />
          </Link>
        </div>
      )}
    </div>
  )
}
