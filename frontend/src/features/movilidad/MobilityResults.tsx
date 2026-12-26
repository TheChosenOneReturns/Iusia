import { BriefcaseBusiness, Gavel, Landmark, Scale } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { apiEnv } from '../../api/client'
import { SectionAnchorNav } from '../../components/ui/SectionAnchorNav'
import { StatusPill } from '../../components/ui/StatusPill'
import { VerdictAmount } from '../../components/ui/VerdictAmount'
import { VerFundamento } from '../../components/ui/VerFundamento'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { ExportToolbar } from '../exportacion/ExportToolbar'
import { ConstanciaImpresa } from '../exportacion/ConstanciaImpresa'
import { movementReport } from '../exportacion/reportData'
import { crearMesLeido, MesLeidoContext } from '../../lib/mesLeido'
import { PlanillaDeMovilidad, type MobilityRow } from './PlanillaDeMovilidad'
import { MesesDelRegimen } from './MesesDelRegimen'
import { MobilityChart } from './MobilityChart'
import { esDelRegimen, nombresDeEscenarios, type MovementResult } from './movementDraft'
import { CriteriosAplicados } from '../../components/ui/CriteriosAplicados'
import { ResumenExcepciones } from './ResumenExcepciones'
import type { ResumenDeExcepciones } from './excepcionesCalculo'

/**
 * Cada mes del criterio legal seguido del mismo mes con sentencia. Un mes que solo trae la sentencia se muestra
 * igual, en su lugar: antes de abril 1995 no hay movilidad legal cargada y solo calcula la regla del título (T-46),
 * y en la demostración Prism devuelve ejemplos de períodos distintos.
 */
function buildRows(legal: MovementResult | undefined, judicial?: MovementResult): MobilityRow[] {
  const { legalCorto, judicialCorto } = nombresDeEscenarios(judicial)
  const courtMonths = new Map(judicial?.meses.map((month) => [month.periodo, month]))
  const legalPeriods = new Set(legal?.meses.map(({ periodo }) => periodo))
  const rows = (legal?.meses ?? []).flatMap((legalMonth) => {
    const courtMonth = courtMonths.get(legalMonth.periodo)
    const baseRow = { ...legalMonth, scenario: legalCorto, isJudicial: false }
    return courtMonth
      ? [baseRow, { ...courtMonth, scenario: judicialCorto, isJudicial: true }]
      : [baseRow]
  })
  const onlyCourt = (judicial?.meses ?? []).filter(({ periodo }) => !legalPeriods.has(periodo))
  if (onlyCourt.length === 0) return rows
  return [...rows, ...onlyCourt.map((month) => ({ ...month, scenario: judicialCorto, isJudicial: true }))]
    .sort((a, b) => a.periodo.localeCompare(b.periodo))
}

function MovementTotal({
  label,
  stamp,
  data,
  variant,
  special,
  siguiente,
}: {
  label: string
  stamp: string
  data: MovementResult
  variant: 'official' | 'judicial'
  /** La comparación es con la movilidad de un régimen especial (T-126), no con una sentencia. */
  special: boolean
  /** El paso que sigue, al pie de la placa. */
  siguiente?: ReactNode
}) {
  const isJudicial = variant === 'judicial'
  const ultimoMes = data.meses.at(-1)
  const icon = special ? (isJudicial ? BriefcaseBusiness : Scale) : isJudicial ? Gavel : Landmark
  return (
    <div className="surface min-w-0 overflow-hidden">
      <div className={`result-primary grid h-full content-start ${isJudicial ? 'is-judicial' : 'is-official'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="placa-rotulo m-0">{label}</h3>
        <StatusPill tone="ink" icon={icon}>{stamp}</StatusPill>
      </div>
      <VerdictAmount amount={data.haber_final} source={data} mazo={false} />
      <VerFundamento titulo={`Haber · ${label}`} importe={data.haber_final}
        paso={ultimoMes && {
          paso: `De ${formatPeriodo(data.periodo_base)} a ${formatPeriodo(data.periodo_final)}, mes a mes`,
          formula: `${formatPesos(data.haber_base)} con la movilidad de cada mes: ${data.variacion_acumulada.replace('.', ',')} % acumulado`,
          norma: ultimoMes.norma,
          fuente: ultimoMes.fuente,
        }}
        nota={data.meses.length > 1 ? `La norma es la de ${formatPeriodo(data.periodo_final)}. La de cada mes está en el detalle mensual.` : undefined}
        periodo={`Haber de ${formatPeriodo(data.periodo_final)}`} versionDatos={data.version_datos} criterios={data.criterios}
        onVerPasos={() => {
          const detalle = document.getElementById('movilidad-detalle')
          detalle?.scrollIntoView?.({ block: 'start' })
          detalle?.focus({ preventScroll: true })
        }} />
      <p className="m-0 text-sm text-white/85">
        Haber al <time dateTime={data.periodo_final}>{formatPeriodo(data.periodo_final)}</time>
        {' · '}Variación acumulada{' '}
        <span className="font-semibold whitespace-nowrap tabular-amount">
          {data.variacion_acumulada.replace('.', ',')} %
        </span>
      </p>
      {data.meses_con_minimo !== undefined && (
        <p className="m-0 text-sm text-white/85">
          {data.meses_con_minimo === 0
            ? 'El haber no quedó debajo del mínimo en ningún mes.'
            : `En ${data.meses_con_minimo} ${data.meses_con_minimo === 1 ? 'mes' : 'meses'} el haber quedó debajo del mínimo y se paga el mínimo.`}
        </p>
      )}
      {siguiente}
      </div>
    </div>
  )
}

export function MobilityResults({
  legal,
  judicial,
  focusResult,
  previous,
  next,
  anchorPeriod,
  excepciones,
}: {
  /** Falta si el criterio legal no tiene datos para el período (antes de abril 1995) y sí los tiene la sentencia. */
  legal?: MovementResult
  judicial?: MovementResult
  focusResult: boolean
  /** Siguiente paso del recorrido, debajo de los totales (DESIGN.md §3.6). */
  next?: ReactNode
  /** Período que llega desde otra etapa: la tabla lo muestra y lo marca 4 s (DESIGN.md §8). */
  anchorPeriod?: string
  /** Escenarios mostrados antes de estos, para marcar lo que cambió. */
  previous?: { legal?: MovementResult; judicial?: MovementResult }
  /** Excepciones activas aplicadas en el cálculo (E3-05). */
  excepciones?: ResumenDeExcepciones
}) {
  // Siempre llega al menos un escenario: el de la sentencia cuando el legal no tiene datos.
  const base = (legal ?? judicial) as MovementResult
  // El gráfico recorre los meses del criterio legal: solo se dibuja si los dos escenarios cubren el mismo período.
  const showChart = Boolean(legal) && (!judicial || (judicial.periodo_base === legal?.periodo_base && judicial.periodo_final === legal?.periodo_final))
  const special = esDelRegimen(judicial)
  const names = nombresDeEscenarios(judicial)
  const title = useRef<HTMLHeadingElement>(null)
  const [enlace] = useState(crearMesLeido)
  const rows = useMemo(() => buildRows(legal, judicial), [legal, judicial])
  const regimeMonths = useMemo(() => (judicial?.meses ?? []).flatMap(({ periodo, haber, haber_garantizado, regimen_especial }) => regimen_especial
    ? [{ periodo, haber, regimen: regimen_especial, ...(haber_garantizado && haber_garantizado !== haber ? { nota: 'Se paga el mínimo' } : {}) }]
    : []), [judicial])
  // Con el suplemento, el bono o la zona en la planilla no hay lugar para el gráfico al lado.
  const conMasColumnas = rows.some((row) => row.haber_garantizado !== undefined || [row.suplemento_smvm, row.bono_previsional, row.bonificacion_zona_austral].some((v) => v && /[1-9]/.test(v)))
  const previousRows = useMemo(() => previous && buildRows(previous.legal, previous.judicial), [previous])

  useEffect(() => {
    if (focusResult && title.current) {
      title.current.focus({ preventScroll: true })
      title.current.scrollIntoView?.({ block: 'start' })
    }
  }, [focusResult, legal, judicial])

  const anchorItems = rows.length > 0
    ? [
        { id: 'movilidad-veredicto', label: legal && judicial ? 'Comparativa' : 'Resultado' },
        ...(showChart ? [{ id: 'movilidad-grafico', label: 'Gráfico' }] : []),
        { id: 'movilidad-detalle', label: 'Detalle mensual', count: rows.length },
        ...(regimeMonths.length > 0 ? [{ id: 'movilidad-regimen', label: 'Régimen', count: regimeMonths.length }] : []),
      ]
    : []

  return (
    <section aria-labelledby="movilidad-resultados" className="report-print grid min-w-0 gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h2 ref={title} tabIndex={-1} id="movilidad-resultados" className="surface-heading m-0 scroll-mt-6 text-xl">
            Resultado de movilidad
          </h2>
          <p className="m-0 text-sm text-slate-700">
            Haber de partida <MoneyDisplay amount={base.haber_base} weight="medium" /> en{' '}
            <time dateTime={base.periodo_base} className="tabular-amount">{formatPeriodo(base.periodo_base)}</time>
            {' · '}Datos de <time dateTime={base.version_datos} className="tabular-amount">{formatPeriodo(base.version_datos)}</time>
          </p>
        </div>
        <ExportToolbar buildReport={() => movementReport(legal, judicial, apiEnv.mode === 'mock')} etapas={['movilidad']} seccion="movilidad" />
      </div>

      <ConstanciaImpresa etapas={['movilidad']} />

      {apiEnv.mode === 'mock' && (
        <div className="callout-banner is-warning m-0">
          <p className="m-0 font-medium">
            Resultado de demostración. Prism devuelve el ejemplo fijo del contrato para cada escenario.
          </p>
        </div>
      )}

      <div id="movilidad-veredicto" className={legal && judicial ? 'grid min-w-0 gap-4 sm:grid-cols-2 scroll-mt-16' : 'grid min-w-0 scroll-mt-16'}>
        {legal && <MovementTotal label={names.legal} stamp={names.legalSello} data={legal} variant="official" special={special} siguiente={judicial ? undefined : next} />}
        {judicial && <MovementTotal label={names.judicial} stamp={names.judicialSello} data={judicial} variant="judicial" special={special} siguiente={next} />}
      </div>


      {rows.length > 0 ? (
        <>
          <SectionAnchorNav items={anchorItems} />
          <MesLeidoContext value={enlace}>
            <div className="pliego" data-a-la-par={(showChart && !judicial && !conMasColumnas) || undefined}>
              {showChart && legal && <MobilityChart legal={legal} judicial={judicial} />}
              <PlanillaDeMovilidad rows={rows} previousRows={previousRows} conSentencia={Boolean(judicial)} anchorPeriod={anchorPeriod} />
            </div>
          </MesLeidoContext>
          <MesesDelRegimen id="movilidad-regimen" meses={regimeMonths} />
        </>
      ) : (
        <p className="m-0 text-sm text-slate-700">El período base coincide con el período final.</p>
      )}
      {[legal, judicial].some(result => result && result.criterios?.length !== 0) && (
        <div className="surface grid min-w-0 gap-3 p-4 sm:p-6">
          <CriteriosAplicados escenarios={[[names.legal, legal], [names.judicial, judicial]]} />
        </div>
      )}
      {excepciones && excepciones.activos.length > 0 && (
        <ResumenExcepciones titulo="Excepciones aplicadas en la movilidad" resumen={excepciones} soloLectura />
      )}
    </section>
  )
}
