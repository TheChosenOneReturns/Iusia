import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { apiEnv } from '../../api/client'
import { DataTableControls } from '../../components/ui/DataTableControls'
import { usePersistentDensity } from '../../lib/usePersistentDensity'
import { DataTableRegion } from '../../components/ui/DataTableRegion'
import { RowDetailSheet, RowDetailTrigger } from '../../components/ui/RowDetailSheet'
import { SectionAnchorNav } from '../../components/ui/SectionAnchorNav'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay, StepTraceList } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'
import { useChangedCells } from '../../lib/useChangedCells'
import { ExportToolbar } from '../exportacion/ExportToolbar'
import { liquidationReport } from '../exportacion/reportData'
import type { LiquidationResult } from './liquidationDraft'
import { VerdictAmount } from '../../components/ui/VerdictAmount'
import { StateIllustration } from '../../components/ui/StateIllustration'

type LiquidationFilter = 'all' | 'active' | 'topped' | 'prescribed'

type Month = LiquidationResult['meses'][number]

type ColumnKey =
  | 'periodo' | 'haber_cobrado' | 'haber_judicial' | 'piso_legal' | 'haber_reajustado' | 'descuento_suplemento'
  | 'descuento_subsidios' | 'pago_reconocido' | 'diferencia' | 'coeficiente_interes' | 'interes' | 'total' | 'condicion'

type Column = {
  key: ColumnKey
  label: string
  priority: 'p1' | 'p2' | 'p3'
  /** Columna de T-46 (#174): solo aparece si algún mes trae el dato. */
  present?: (month: Month) => boolean
}

/**
 * Prioridad de cada columna: p1 siempre, p2 desde 40rem, p3 desde 62rem (DESIGN.md §8.3). Las del piso legal, la
 * curva de la sentencia y los descuentos solo aparecen si la API las informa en algún mes; impresas, van todas.
 */
const columns: readonly Column[] = [
  { key: 'periodo', label: 'Período', priority: 'p1' },
  { key: 'haber_cobrado', label: 'Percibido', priority: 'p3' },
  { key: 'haber_judicial', label: 'Curva de la sentencia', priority: 'p3', present: (month) => month.haber_judicial !== undefined },
  { key: 'piso_legal', label: 'Piso legal', priority: 'p3', present: (month) => month.piso_legal !== undefined },
  { key: 'haber_reajustado', label: 'Reajustado', priority: 'p2' },
  {
    key: 'descuento_suplemento', label: 'Suplemento descontado', priority: 'p3',
    present: (month) => month.suplemento !== undefined || month.descuento_suplemento !== undefined,
  },
  {
    key: 'descuento_subsidios', label: 'Subsidios descontados', priority: 'p3',
    present: (month) => month.subsidios !== undefined || month.descuento_subsidios !== undefined,
  },
  { key: 'pago_reconocido', label: 'Pago reconocido', priority: 'p2', present: (month) => month.pago_reconocido !== undefined },
  { key: 'diferencia', label: 'Diferencia', priority: 'p1' },
  { key: 'coeficiente_interes', label: 'Coeficiente de interés', priority: 'p3' },
  { key: 'interes', label: 'Intereses', priority: 'p2' },
  { key: 'total', label: 'Total', priority: 'p1' },
  { key: 'condicion', label: 'Condición', priority: 'p2' },
]

const priorityClass = (priority: string) => (priority === 'p1' ? '' : `col-${priority}`)

const comparedFields = [
  'haber_cobrado', 'haber_judicial', 'piso_legal', 'haber_reajustado', 'descuento_suplemento', 'descuento_subsidios',
  'pago_reconocido', 'diferencia', 'coeficiente_interes', 'interes', 'total',
] as const

/**
 * Qué rige en el mes, solo si la API lo deja a la vista: el haber reajustado es idéntico a la curva de la sentencia
 * o al piso legal y los dos difieren. No compara importes: con el tope aplicado no coincide con ninguno y no se dice.
 */
function governingRule(month: Month) {
  const { haber_judicial: curve, piso_legal: floor, haber_reajustado: paid } = month
  if (curve === undefined || floor === undefined || curve === floor) return undefined
  if (paid === floor) return 'Rige el piso legal'
  if (paid === curve) return 'Rige la sentencia'
  return undefined
}

/** Lo que se descontó de la diferencia del mes y, si es otra cifra, lo cobrado de donde sale. */
function Deduction({ discount, received }: { discount?: string; received?: string }) {
  if (discount === undefined && received === undefined) return <span className="text-slate-500">—</span>
  return (
    <>
      {discount !== undefined
        ? <MoneyDisplay amount={discount} weight="normal" />
        : <span className="text-xs text-slate-600">Sin descuento</span>}
      {received !== undefined && received !== discount && (
        <span className="deduction-received block text-xs text-slate-600">
          de <MoneyDisplay amount={received} weight="normal" /> cobrados
        </span>
      )}
    </>
  )
}

const optionalAmount = (label: string, amount: string | undefined) =>
  amount === undefined ? [] : [{ label, value: <MoneyDisplay amount={amount} weight="normal" /> }]

function MonthConditions({ month }: { month: Month }) {
  return (
    <div className="flex flex-wrap gap-1">
      {month.prescripto && (
        <StatusPill tone="prescribed" icon={Clock}>Prescripto</StatusPill>
      )}
      {month.tope_aplicado && (
        <StatusPill tone="warning" icon={AlertTriangle}>Tope aplicado</StatusPill>
      )}
      {!month.prescripto && !month.tope_aplicado && (
        <StatusPill tone="positive" icon={CheckCircle2}>Vigente</StatusPill>
      )}
    </div>
  )
}

function MonthlyDifferences({
  months,
  previousMonths,
  cutoffPeriod,
  totals,
}: {
  months: LiquidationResult['meses']
  previousMonths?: LiquidationResult['meses']
  cutoffPeriod: string
  totals: LiquidationResult['totales']
}) {
  const [filter, setFilter] = useState<LiquidationFilter>('all')
  const [periodQuery, setPeriodQuery] = useState('')
  const [density, setDensity] = usePersistentDensity()
  const [showAllColumns, setShowAllColumns] = useState(false)
  const [detail, setDetail] = useState<Month>()
  const changed = useChangedCells(months, previousMonths, (month) => month.periodo, comparedFields)
  const cellChange = (month: Month, field: (typeof comparedFields)[number]) =>
    changed.has(`${month.periodo}|${field}`) ? { className: ' is-changed', key: `${field}-cambio` } : { className: '', key: field }

  const counts = useMemo(() => {
    let active = 0
    let topped = 0
    let prescribed = 0
    for (const month of months) {
      if (month.prescripto) prescribed += 1
      else active += 1
      if (month.tope_aplicado) topped += 1
    }
    return { active, topped, prescribed }
  }, [months])

  const filterOptions = useMemo(() => {
    const base = [{ id: 'all', label: 'Todos', count: months.length }]
    if (counts.prescribed > 0) base.push({ id: 'active', label: 'Vigentes', count: counts.active })
    if (counts.topped > 0) base.push({ id: 'topped', label: 'Con tope', count: counts.topped })
    if (counts.prescribed > 0) base.push({ id: 'prescribed', label: 'Prescriptos', count: counts.prescribed })
    return base
  }, [months.length, counts])

  const visibleMonths = useMemo(() => {
    const cleanQuery = periodQuery.trim().toLowerCase()
    return months.filter((month) => {
      if (filter === 'active' && month.prescripto) return false
      if (filter === 'topped' && !month.tope_aplicado) return false
      if (filter === 'prescribed' && !month.prescripto) return false
      if (!cleanQuery) return true
      return (
        month.periodo.toLowerCase().includes(cleanQuery) ||
        formatPeriodo(month.periodo).toLowerCase().includes(cleanQuery)
      )
    })
  }, [months, filter, periodQuery])

  const visiblePeriods = new Set(visibleMonths.map(({ periodo }) => periodo))
  const showFooterTotals = filter === 'all' && periodQuery.trim() === ''
  const hasPrescribedBeforeCutoff = counts.prescribed > 0
  const shownColumns = useMemo(() => columns.filter(({ present }) => !present || months.some(present)), [months])
  const optionalColumns = shownColumns.filter(({ present }) => present).length

  function amountCell(month: Month, field: (typeof comparedFields)[number], className: string, weight: 'normal' | 'medium' | 'semibold') {
    const change = cellChange(month, field)
    const amount = month[field]
    return (
      <td key={change.key} className={`${className} text-end whitespace-nowrap${change.className}`.trim()}>
        {amount === undefined ? <span className="text-slate-500">—</span> : <MoneyDisplay amount={amount} weight={weight} />}
      </td>
    )
  }

  function bodyCell(key: Exclude<ColumnKey, 'periodo'>, month: Month) {
    switch (key) {
      case 'haber_cobrado': return amountCell(month, key, 'col-p3', 'normal')
      case 'haber_judicial': return amountCell(month, key, 'col-p3', 'normal')
      case 'piso_legal': return amountCell(month, key, 'col-p3', 'normal')
      case 'haber_reajustado': {
        const change = cellChange(month, key)
        const rule = governingRule(month)
        return (
          <td key={change.key} className={`col-p2 text-end whitespace-nowrap${change.className}`}>
            <MoneyDisplay amount={month.haber_reajustado} weight="normal" />
            {rule && <span className="block text-[0.6875rem] font-semibold text-slate-600">{rule}</span>}
          </td>
        )
      }
      case 'descuento_suplemento':
      case 'descuento_subsidios': {
        const change = cellChange(month, key)
        const received = key === 'descuento_suplemento' ? month.suplemento : month.subsidios
        return (
          <td key={change.key} className={`col-p3 text-end whitespace-nowrap${change.className}`}>
            <Deduction discount={month[key]} received={received} />
          </td>
        )
      }
      case 'pago_reconocido': return amountCell(month, key, 'col-p2', 'normal')
      case 'diferencia': return amountCell(month, key, '', 'medium')
      case 'coeficiente_interes': {
        const change = cellChange(month, key)
        return (
          <td key={change.key} className={`col-p3 text-end whitespace-nowrap font-mono text-xs tabular-amount text-slate-700${change.className}`}>
            {month.coeficiente_interes.replace('.', ',')}
          </td>
        )
      }
      case 'interes': return amountCell(month, key, 'col-p2', 'medium')
      case 'total': return amountCell(month, key, 'col-total', 'semibold')
      case 'condicion': return (
        <td key="condicion" className="col-p2 text-start">
          <MonthConditions month={month} />
        </td>
      )
    }
  }

  function footerCell({ key, priority }: Column) {
    const amount = key === 'diferencia' ? totals.capital : key === 'interes' ? totals.intereses : key === 'total' ? totals.total : undefined
    if (key === 'condicion') return <td key={key} className="col-p2" />
    if (amount === undefined) return <td key={key} className={`${priorityClass(priority)} text-end text-xs text-slate-500`.trim()}>—</td>
    return (
      <td key={key} className={`${key === 'total' ? 'col-total' : priorityClass(priority)} text-end whitespace-nowrap`.trim()}>
        <MoneyDisplay amount={amount} weight="semibold" />
      </td>
    )
  }

  return (
    <section
      aria-labelledby="liquidacion-detalle"
      className="report-print surface table-card grid min-w-0 gap-3.5 p-4 sm:p-6"
      data-all-columns={showAllColumns || undefined}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="liquidacion-detalle" className="surface-heading m-0 scroll-mt-16">
          Detalle mensual de liquidación
        </h3>
        <p role="status" className={changed.size > 0 ? 'm-0 text-xs font-medium text-teal-800' : 'sr-only'}>
          {changed.size > 0
            ? `${changed.size} ${changed.size === 1 ? 'valor cambió' : 'valores cambiaron'} respecto del cálculo anterior`
            : ''}
        </p>
      </div>

      <DataTableControls
        summary={
          visibleMonths.length === months.length
            ? `${months.length} ${months.length === 1 ? 'período' : 'períodos'}`
            : `${visibleMonths.length} de ${months.length} períodos`
        }
        filters={filterOptions}
        activeFilter={filter}
        onFilterChange={(id) => setFilter(id as LiquidationFilter)}
        periodQuery={periodQuery}
        onPeriodQueryChange={setPeriodQuery}
        showPeriodSearch={months.length > 6}
        density={density}
        onDensityChange={setDensity}
        columns={{ level: 'p3', showAll: showAllColumns, onChange: setShowAllColumns }}
      />

      <DataTableRegion label="Tabla mensual desplazable" minWidth={`${48 + optionalColumns * 7}rem`}>
        <table className={density === 'compact' ? 'data-table is-compact' : 'data-table'} data-wide={optionalColumns > 0 || undefined}>
          <caption className="sr-only">Importes de la liquidación por mes</caption>
          <thead>
            <tr>
              {shownColumns.map(({ label, priority }, index) => (
                <th
                  key={label}
                  scope="col"
                  className={`${
                    index === 0 || index === shownColumns.length - 1
                      ? 'text-start'
                      : label === 'Total'
                        ? 'col-total text-end'
                        : 'text-end'
                  } ${priorityClass(priority)}`.trim()}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.map((month) => {
              const isCutoffStart =
                hasPrescribedBeforeCutoff &&
                !month.prescripto &&
                month.periodo === cutoffPeriod
              const rowChanged = comparedFields.some((field) => changed.has(`${month.periodo}|${field}`))
              const rowClasses = [
                'align-middle',
                rowChanged ? 'has-changes' : '',
                month.prescripto ? 'is-prescribed' : '',
                month.tope_aplicado ? 'is-topped' : '',
                isCutoffStart ? 'is-cutoff-start' : '',
                visiblePeriods.has(month.periodo) ? '' : 'screen-filtered',
              ]
                .filter(Boolean)
                .join(' ')

              return (
                <tr key={month.periodo} className={rowClasses}>
                  <th
                    scope="row"
                    key={rowChanged ? 'periodo-cambio' : 'periodo'}
                    className="text-start font-medium tabular-amount text-slate-900 whitespace-nowrap"
                  >
                    <RowDetailTrigger
                      label={`Ver detalle de ${formatPeriodo(month.periodo)}`}
                      onOpen={() => setDetail(month)}
                    >
                      <time dateTime={month.periodo}>{formatPeriodo(month.periodo)}</time>
                    </RowDetailTrigger>
                    {isCutoffStart && (
                      <span className="block text-[0.6875rem] font-semibold text-teal-800">
                        Inicio vigente
                      </span>
                    )}
                  </th>
                  {shownColumns.map(({ key }) => key === 'periodo' ? null : bodyCell(key, month))}
                </tr>
              )
            })}
            {visibleMonths.length === 0 && (
              <tr className={months.length > 0 ? 'no-print' : undefined}>
                <td colSpan={shownColumns.length} className="table-empty">
                  <StateIllustration name="sin-coincidencias" size={88} />
                  <span>Ningún período coincide con el filtro seleccionado.</span>
                </td>
              </tr>
            )}
          </tbody>
          {months.length > 0 && (
            <tfoot className={showFooterTotals ? undefined : 'screen-filtered'}>
              <tr>
                <th scope="row" className="text-start text-xs font-semibold text-slate-800">
                  Totales informados
                </th>
                {shownColumns.slice(1).map(footerCell)}
              </tr>
            </tfoot>
          )}
        </table>
      </DataTableRegion>

      {detail && (
        <RowDetailSheet
          title={<time dateTime={detail.periodo}>{formatPeriodo(detail.periodo)}</time>}
          subtitle={<MonthConditions month={detail} />}
          onClose={() => setDetail(undefined)}
          items={[
            { label: 'Percibido', value: <MoneyDisplay amount={detail.haber_cobrado} weight="normal" /> },
            ...optionalAmount('Curva de la sentencia', detail.haber_judicial),
            ...optionalAmount('Piso legal', detail.piso_legal),
            {
              label: 'Reajustado',
              value: (
                <>
                  <MoneyDisplay amount={detail.haber_reajustado} weight="normal" />
                  {governingRule(detail) && <span className="block text-xs text-slate-600">{governingRule(detail)}</span>}
                </>
              ),
            },
            ...optionalAmount('Suplemento cobrado', detail.suplemento),
            ...optionalAmount('Suplemento descontado', detail.descuento_suplemento),
            ...optionalAmount('Subsidios y bonos cobrados', detail.subsidios),
            ...optionalAmount('Subsidios descontados', detail.descuento_subsidios),
            ...optionalAmount('Pago reconocido descontado', detail.pago_reconocido),
            { label: 'Diferencia', value: <MoneyDisplay amount={detail.diferencia} weight="medium" /> },
            {
              label: 'Coeficiente de interés',
              value: <span className="font-mono text-sm tabular-amount">{detail.coeficiente_interes.replace('.', ',')}</span>,
            },
            { label: 'Intereses', value: <MoneyDisplay amount={detail.interes} weight="medium" /> },
            { label: 'Total', value: <MoneyDisplay amount={detail.total} weight="semibold" />, emphasis: true },
          ]}
        />
      )}
    </section>
  )
}

export function LiquidationResults({
  result,
  previous,
  focusResult = true,
}: {
  result: LiquidationResult
  /** Resultado mostrado antes de este, para marcar lo que cambió. */
  previous?: LiquidationResult
  /** Falso al volver a la pantalla con un resultado guardado: no se mueve el foco. */
  focusResult?: boolean
}) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!focusResult) return
    title.current?.focus({ preventScroll: true })
    title.current?.scrollIntoView?.({ block: 'start' })
  }, [result, focusResult])

  const anchorItems = [
    { id: 'liquidacion-veredicto', label: 'Veredicto' },
    ...(result.advertencias.length > 0
      ? [{ id: 'liquidacion-advertencias', label: 'Advertencias', count: result.advertencias.length }]
      : []),
    { id: 'liquidacion-detalle', label: 'Detalle mensual', count: result.meses.length },
    { id: 'liquidacion-trazabilidad', label: 'Trazabilidad', count: result.trazabilidad.length },
  ]

  return (
    <section aria-labelledby="liquidacion-resultado" className="report-print grid min-w-0 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="liquidacion-resultado" ref={title} tabIndex={-1} className="surface-heading m-0 scroll-mt-6 text-xl">
          Resultado de liquidación
        </h2>
        <ExportToolbar buildReport={() => liquidationReport(result, apiEnv.mode === 'mock')} />
      </div>

      {apiEnv.mode === 'mock' && (
        <div className="callout-banner is-warning m-0">
          <p className="m-0 font-medium">
            Resultado de demostración. Prism devuelve un ejemplo con un coeficiente de interés ilustrativo.
          </p>
        </div>
      )}

      {/* Capa 1 · Veredicto en 3 segundos */}
      <div id="liquidacion-veredicto" className="surface overflow-hidden scroll-mt-16">
        <div className="result-primary grid gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="m-0 text-sm font-semibold text-white/90">Total de liquidación</h3>
            <div className="flex flex-wrap gap-1.5">
              <StatusPill tone="ink">
                Datos {formatPeriodo(result.version_datos)}
              </StatusPill>
              <StatusPill tone="ink">
                {result.tope.aplicado ? 'Tope máximo aplicado' : 'Sin quita por tope'}
              </StatusPill>
            </div>
          </div>
          <VerdictAmount amount={result.totales.total} source={result} />
          <p className="m-0 text-sm text-white/85">
            Liquidación sobre {result.meses.length} {result.meses.length === 1 ? 'período mensual' : 'períodos mensuales'} · Vigente desde{' '}
            <time dateTime={result.prescripcion.periodo_desde} className="font-semibold tabular-amount">
              {formatPeriodo(result.prescripcion.periodo_desde)}
            </time>
          </p>
        </div>

        <dl className="verdict-kpis m-0 sm:grid-cols-2 lg:grid-cols-4">
          <div className="verdict-kpi is-official">
            <dt className="text-xs font-medium text-slate-600">Capital retroactivo</dt>
            <dd className="m-0 text-lg"><MoneyDisplay amount={result.totales.capital} /></dd>
          </div>
          <div className="verdict-kpi is-judicial">
            <dt className="text-xs font-medium text-slate-600">Intereses acumulados</dt>
            <dd className="m-0 text-lg"><MoneyDisplay amount={result.totales.intereses} /></dd>
          </div>
          <div className="verdict-kpi">
            <dt className="text-xs font-medium text-slate-600">Corte de prescripción</dt>
            <dd className="m-0 text-sm font-semibold text-slate-900">
              Primer período vigente{' '}
              <time className="tabular-amount" dateTime={result.prescripcion.periodo_desde}>
                {formatPeriodo(result.prescripcion.periodo_desde)}
              </time>
            </dd>
            <dd className="m-0 text-xs text-slate-600">{result.prescripcion.criterio}</dd>
          </div>
          <div className="verdict-kpi">
            <dt className="text-xs font-medium text-slate-600">Tope del haber máximo</dt>
            <dd className="m-0 text-sm font-semibold text-slate-900">
              {result.tope.aplicado ? 'Aplica el tope' : 'Tope sin aplicar'} · Quita máxima{' '}
              <span className="tabular-amount whitespace-nowrap">{result.tope.quita_maxima.replace('.', ',')} %</span>
            </dd>
            {result.tope.supera_umbral && (
              <dd className="m-0 mt-0.5 text-xs font-semibold text-warning">
                La quita alcanza el umbral informado por el motor.
              </dd>
            )}
          </div>
        </dl>
      </div>

      <SectionAnchorNav items={anchorItems} />

      {result.advertencias.length > 0 && (
        <section id="liquidacion-advertencias" className="callout-banner is-warning scroll-mt-16">
          <div className="flex items-center gap-2">
            <AlertTriangle aria-hidden="true" size={16} className="shrink-0" />
            <h3 className="m-0 text-sm font-semibold">Advertencias de la liquidación</h3>
          </div>
          <ul className="m-0 grid gap-1 ps-5">
            {result.advertencias.map((warning, index) => <li key={index}>{warning}</li>)}
          </ul>
        </section>
      )}

      {/* Capa 2 · Tabla mensual inteligente */}
      <MonthlyDifferences
        months={result.meses}
        previousMonths={previous?.meses}
        cutoffPeriod={result.prescripcion.periodo_desde}
        totals={result.totales}
      />

      {/* Capa 3 · Trazabilidad progresiva */}
      <section aria-labelledby="liquidacion-trazabilidad" className="grid min-w-0 gap-3">
        <h3 id="liquidacion-trazabilidad" className="surface-heading m-0 scroll-mt-16">
          Trazabilidad de la liquidación
        </h3>
        <StepTraceList steps={result.trazabilidad} />
      </section>
    </section>
  )
}
