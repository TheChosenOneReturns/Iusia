import { BriefcaseBusiness, Gavel, Landmark, Scale } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { apiEnv } from '../../api/client'
import { DataTableControls } from '../../components/ui/DataTableControls'
import { usePersistentDensity } from '../../lib/usePersistentDensity'
import { DataTableRegion } from '../../components/ui/DataTableRegion'
import { RowDetailSheet, RowDetailTrigger } from '../../components/ui/RowDetailSheet'
import { SectionAnchorNav } from '../../components/ui/SectionAnchorNav'
import { StatusPill } from '../../components/ui/StatusPill'
import { VerFundamento } from '../../components/ui/VerFundamento'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formulaNames } from '../../lib/courtIntervals'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { useChangedCells } from '../../lib/useChangedCells'
import { valoresEnTexto } from '../../lib/valoresOficiales'
import { ExportToolbar } from '../exportacion/ExportToolbar'
import { ConstanciaImpresa } from '../exportacion/ConstanciaImpresa'
import { movementReport } from '../exportacion/reportData'
import { MesesDelRegimen } from './MesesDelRegimen'
import { MobilityChart } from './MobilityChart'
import { esDelRegimen, nombresDeEscenarios, type MovementResult } from './movementDraft'
import { detalleDelRegimen } from './regimenMovil'
import { StateIllustration } from '../../components/ui/StateIllustration'
import { CriteriosAplicados } from '../../components/ui/CriteriosAplicados'
import { ResumenExcepciones } from './ResumenExcepciones'
import type { ResumenDeExcepciones } from './excepcionesCalculo'

type MobilityFilter = 'all' | 'adjusted'

type MobilityRow = MovementResult['meses'][number] & { scenario: string; isJudicial: boolean }

const comparedFields = ['movilidad', 'haber'] as const
const rowKey = (row: MobilityRow) => row.periodo + row.scenario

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

function isNonZeroAdjustment(value: string) {
  return !/^[+-]?0+(?:\.0+)?$/.test(value.trim())
}

function MovementTotal({
  label,
  stamp,
  data,
  variant,
  special,
}: {
  label: string
  stamp: string
  data: MovementResult
  variant: 'official' | 'judicial'
  /** La comparación es con la movilidad de un régimen especial (T-126), no con una sentencia. */
  special: boolean
}) {
  const isJudicial = variant === 'judicial'
  const ultimoMes = data.meses.at(-1)
  const icon = special ? (isJudicial ? BriefcaseBusiness : Scale) : isJudicial ? Gavel : Landmark
  return (
    <div className={`surface scenario-card grid min-w-0 content-start gap-2.5 p-5 ${isJudicial ? 'is-judicial' : 'is-official'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-sm font-semibold text-slate-800">{label}</h3>
        <StatusPill tone={isJudicial ? 'judicial' : 'official'} icon={icon}>{stamp}</StatusPill>
      </div>
      <MoneyDisplay
        amount={data.haber_final}
        className={`scenario-total break-words ${
          isJudicial ? 'text-judicial' : 'text-teal-950'
        }`}
      />
      <VerFundamento tono="papel" titulo={`Haber · ${label}`} importe={data.haber_final}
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
      <p className="m-0 text-sm text-slate-700">
        Haber al <time dateTime={data.periodo_final}>{formatPeriodo(data.periodo_final)}</time>
        {' · '}Variación acumulada{' '}
        <span className="font-semibold whitespace-nowrap tabular-amount">
          {data.variacion_acumulada.replace('.', ',')} %
        </span>
      </p>
      {data.meses_con_minimo !== undefined && (
        <p className="m-0 text-sm text-slate-700">
          {data.meses_con_minimo === 0
            ? 'El haber no quedó debajo del mínimo en ningún mes.'
            : `En ${data.meses_con_minimo} ${data.meses_con_minimo === 1 ? 'mes' : 'meses'} el haber quedó debajo del mínimo y se paga el mínimo.`}
        </p>
      )}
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
  const [filter, setFilter] = useState<MobilityFilter>('all')
  const [periodQuery, setPeriodQuery] = useState('')
  const [density, setDensity] = usePersistentDensity()
  const [showAllColumns, setShowAllColumns] = useState(false)
  const [detail, setDetail] = useState<MobilityRow>()

  const rows = useMemo(() => buildRows(legal, judicial), [legal, judicial])
  const regimeMonths = useMemo(() => (judicial?.meses ?? []).flatMap(({ periodo, haber, haber_garantizado, regimen_especial }) => regimen_especial
    ? [{ periodo, haber, regimen: regimen_especial, ...(haber_garantizado && haber_garantizado !== haber ? { nota: 'Se paga el mínimo' } : {}) }]
    : []), [judicial])
  const hasSupplement = rows.some((row) => row.suplemento_smvm !== undefined)
  const hasBonus = rows.some((row) => row.bono_previsional !== undefined)
  const hasZone = rows.some((row) => row.bonificacion_zona_austral !== undefined)
  const hasMinimum = rows.some((row) => row.haber_garantizado !== undefined)
  const extraColumns = Number(hasSupplement) + Number(hasBonus) + Number(hasZone) + Number(hasMinimum)
  const previousRows = useMemo(() => previous && buildRows(previous.legal, previous.judicial), [previous])
  const [anchored, setAnchored] = useState<string>()

  useEffect(() => {
    if (!anchorPeriod) return
    const row = document.getElementById(`movilidad-mes-${anchorPeriod}`)
    if (!row) return
    row.scrollIntoView?.({ block: 'center' })
    setAnchored(anchorPeriod)
    const timer = window.setTimeout(() => setAnchored(undefined), 4000)
    return () => window.clearTimeout(timer)
  }, [anchorPeriod])

  const adjustedCount = useMemo(
    () => rows.filter((row) => isNonZeroAdjustment(row.movilidad)).length,
    [rows],
  )

  const visibleRows = useMemo(() => {
    const cleanQuery = periodQuery.trim().toLowerCase()
    return rows.filter((row) => {
      if (filter === 'adjusted' && !isNonZeroAdjustment(row.movilidad)) return false
      if (!cleanQuery) return true
      return (
        row.periodo.toLowerCase().includes(cleanQuery) ||
        formatPeriodo(row.periodo).toLowerCase().includes(cleanQuery)
      )
    })
  }, [rows, filter, periodQuery])
  const visibleRowSet = new Set(visibleRows)
  const changed = useChangedCells(rows, previousRows, rowKey, comparedFields)
  const cellChange = (row: MobilityRow, field: (typeof comparedFields)[number]) =>
    changed.has(`${rowKey(row)}|${field}`) ? { className: ' is-changed', key: `${field}-cambio` } : { className: '', key: field }

  useEffect(() => {
    if (focusResult && title.current) {
      title.current.focus({ preventScroll: true })
      title.current.scrollIntoView?.({ block: 'start' })
    }
  }, [focusResult, legal, judicial])

  const filterOptions = useMemo(() => {
    if (adjustedCount === rows.length || adjustedCount === 0) return undefined
    return [
      { id: 'all', label: 'Todos los meses', count: rows.length },
      { id: 'adjusted', label: 'Con ajuste', count: adjustedCount },
    ]
  }, [rows.length, adjustedCount])

  const anchorItems = rows.length > 0
    ? [
        { id: 'movilidad-veredicto', label: legal && judicial ? 'Comparativa' : 'Resultado' },
        ...(showChart ? [{ id: 'movilidad-grafico', label: 'Gráfico' }] : []),
        ...(regimeMonths.length > 0 ? [{ id: 'movilidad-regimen', label: 'Régimen', count: regimeMonths.length }] : []),
        { id: 'movilidad-detalle', label: 'Detalle mensual', count: rows.length },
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
        {legal && <MovementTotal label={names.legal} stamp={names.legalSello} data={legal} variant="official" special={special} />}
        {judicial && <MovementTotal label={names.judicial} stamp={names.judicialSello} data={judicial} variant="judicial" special={special} />}
      </div>

      {next}

      {rows.length > 0 ? (
        <>
          <SectionAnchorNav items={anchorItems} />
          {showChart && legal && <MobilityChart legal={legal} judicial={judicial} />}
          <MesesDelRegimen id="movilidad-regimen" meses={regimeMonths} />

          <section
            className="report-print surface table-card grid min-w-0 gap-3.5 p-4 sm:p-6"
            aria-labelledby="movilidad-detalle"
            data-all-columns={showAllColumns || undefined}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id="movilidad-detalle" tabIndex={-1} className="surface-heading m-0 scroll-mt-16">
                Detalle mensual de movilidad
              </h3>
              <p role="status" className={changed.size > 0 ? 'm-0 text-xs font-medium text-accent-text' : 'sr-only'}>
                {changed.size > 0
                  ? `${changed.size} ${changed.size === 1 ? 'valor cambió' : 'valores cambiaron'} respecto del cálculo anterior`
                  : ''}
              </p>
            </div>

            <DataTableControls
              summary={
                visibleRows.length === rows.length
                  ? `${rows.length} ${rows.length === 1 ? 'registro mensual' : 'registros mensuales'}`
                  : `${visibleRows.length} de ${rows.length} registros`
              }
              filters={filterOptions}
              activeFilter={filter}
              onFilterChange={(id) => setFilter(id as MobilityFilter)}
              periodQuery={periodQuery}
              onPeriodQueryChange={setPeriodQuery}
              showPeriodSearch={rows.length > 6}
              density={density}
              onDensityChange={setDensity}
              columns={{ level: 'p2', showAll: showAllColumns, onChange: setShowAllColumns }}
            />

            <DataTableRegion label="Tabla mensual desplazable" minWidth={extraColumns > 0 ? `${34 + extraColumns * 8}rem` : '34rem'}>
              <table className={density === 'compact' ? 'data-table is-compact' : 'data-table'}>
                <caption className="sr-only">Importes y fuentes por mes</caption>
                <thead>
                  <tr>
                    <th scope="col" className="text-start">Período</th>
                    <th scope="col" className="col-p2 text-start">Fórmula, norma y fuente</th>
                    <th scope="col" className="text-end whitespace-nowrap">Movilidad</th>
                    <th scope="col" className="col-total text-end">Haber</th>
                    {hasMinimum && <th scope="col" className="col-p2 text-end">Haber garantizado</th>}
                    {hasSupplement && <th scope="col" className="col-p2 text-end">Suplemento 82 % SMVM</th>}
                    {hasBonus && <th scope="col" className="col-p2 text-end">Bono previsional</th>}
                    {hasZone && <th scope="col" className="col-p2 text-end">Zona austral</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const hasAdjustment = isNonZeroAdjustment(row.movilidad)
                    const rowChanged = comparedFields.some((field) => changed.has(`${rowKey(row)}|${field}`))
                    const rowClass = [
                      'align-top',
                      judicial ? (row.isJudicial ? 'is-judicial' : 'is-official') : '',
                      rowChanged ? 'has-changes' : '',
                    ].filter(Boolean).join(' ')

                    return (
                      <tr
                        key={rowKey(row)}
                        id={row.isJudicial ? undefined : `movilidad-mes-${row.periodo}`}
                        data-anchored={anchored === row.periodo || undefined}
                        className={visibleRowSet.has(row) ? rowClass : `${rowClass} screen-filtered`}
                      >
                        <th
                          scope="row"
                          key={rowChanged ? 'periodo-cambio' : 'periodo'}
                          className="text-start font-medium tabular-amount whitespace-nowrap"
                        >
                          <RowDetailTrigger
                            label={`Ver detalle de ${formatPeriodo(row.periodo)}${judicial ? ` (${row.scenario})` : ''}`}
                            onOpen={() => setDetail(row)}
                          >
                            <time dateTime={row.periodo}>{formatPeriodo(row.periodo)}</time>
                          </RowDetailTrigger>
                          {judicial && (
                            <div className="mt-1">
                              <StatusPill tone={row.isJudicial ? 'judicial' : 'official'}>
                                {row.scenario}
                              </StatusPill>
                            </div>
                          )}
                        </th>
                        <td className="col-p2">
                          <p className="m-0 font-semibold text-slate-900">{formulaNames[row.formula]}</p>
                          <p className="m-0 text-slate-700">{row.norma}</p>
                          <p className="m-0 text-xs text-slate-600">{row.fuente}</p>
                        </td>
                        <td
                          key={cellChange(row, 'movilidad').key}
                          className={`text-end whitespace-nowrap tabular-amount ${
                            hasAdjustment ? 'font-medium text-slate-900' : 'text-slate-500'
                          }${cellChange(row, 'movilidad').className}`}
                        >
                          {row.movilidad.replace('.', ',')} %
                        </td>
                        <td key={cellChange(row, 'haber').key} className={`col-total text-end whitespace-nowrap${cellChange(row, 'haber').className}`}>
                          <MoneyDisplay amount={row.haber} weight="semibold" />
                        </td>
                        {hasSupplement && (
                          <td className="col-p2 text-end whitespace-nowrap">
                            {row.suplemento_smvm ? <MoneyDisplay amount={row.suplemento_smvm} weight="normal" /> : <span className="text-slate-500">—</span>}
                          </td>
                        )}
                        {hasMinimum && (
                          <td className="col-p2 text-end whitespace-nowrap">
                            {row.haber_garantizado && row.haber_garantizado !== row.haber
                              ? <><MoneyDisplay amount={row.haber_garantizado} weight="normal" /><span className="block text-xs text-slate-600">el mínimo</span></>
                              : <span className="text-slate-500">—</span>}
                          </td>
                        )}
                        {hasBonus && (
                          <td className="col-p2 text-end whitespace-nowrap">
                            {row.bono_previsional ? <MoneyDisplay amount={row.bono_previsional} weight="normal" /> : <span className="text-slate-500">—</span>}
                          </td>
                        )}
                        {hasZone && (
                          <td className="col-p2 text-end whitespace-nowrap">
                            {row.bonificacion_zona_austral ? <MoneyDisplay amount={row.bonificacion_zona_austral} weight="normal" /> : <span className="text-slate-500">—</span>}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                  {visibleRows.length === 0 && (
                    <tr className="no-print">
                      <td colSpan={4 + extraColumns} className="table-empty">
                        <StateIllustration name="sin-coincidencias" size={88} />
                        <span>Ningún período coincide con el filtro seleccionado.</span>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </DataTableRegion>

            {detail && (
              <RowDetailSheet
                title={<time dateTime={detail.periodo}>{formatPeriodo(detail.periodo)}</time>}
                subtitle={judicial && (
                  <StatusPill tone={detail.isJudicial ? 'judicial' : 'official'}>{detail.scenario}</StatusPill>
                )}
                onClose={() => setDetail(undefined)}
                items={[
                  { label: 'Fórmula', value: formulaNames[detail.formula] },
                  { label: 'Norma', value: detail.norma },
                  { label: 'Fuente', value: detail.fuente },
                  { label: 'Movilidad', value: <span className="tabular-amount">{detail.movilidad.replace('.', ',')} %</span> },
                  ...(detail.insumos ?? []).map((insumo) => ({
                    label: insumo.concepto, value: <span className="tabular-amount">{valoresEnTexto(insumo)}</span>,
                  })),
                  ...detalleDelRegimen(detail.regimen_especial)
                    .map(([label, amount]) => ({ label, value: <MoneyDisplay amount={amount} weight="normal" /> })),
                  { label: 'Haber', value: <MoneyDisplay amount={detail.haber} weight="semibold" />, emphasis: true },
                  ...(detail.haber_minimo && detail.haber_garantizado
                    ? [
                        { label: 'Haber mínimo del mes', value: <MoneyDisplay amount={detail.haber_minimo} weight="medium" /> },
                        { label: 'Haber garantizado', value: <MoneyDisplay amount={detail.haber_garantizado} weight="medium" /> },
                      ]
                    : []),
                  ...(detail.suplemento_smvm
                    ? [{ label: 'Suplemento 82 % SMVM', value: <MoneyDisplay amount={detail.suplemento_smvm} weight="medium" /> }]
                    : []),
                  ...(detail.bono_previsional
                    ? [{ label: 'Bono previsional', value: <MoneyDisplay amount={detail.bono_previsional} weight="medium" /> }]
                    : []),
                  ...(detail.bonificacion_zona_austral
                    ? [{ label: 'Bonificación por zona austral', value: <MoneyDisplay amount={detail.bonificacion_zona_austral} weight="medium" /> }]
                    : []),
                ]}
              />
            )}
          </section>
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
