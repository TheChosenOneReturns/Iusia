import { AlertTriangle, BriefcaseBusiness, CalendarDays, CheckCircle2, Clock, ListChecks, Wallet } from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { apiEnv } from '../../api/client'
import { DataTableControls } from '../../components/ui/DataTableControls'
import { usePersistentDensity } from '../../lib/usePersistentDensity'
import { DataTableRegion } from '../../components/ui/DataTableRegion'
import { usePorAnio } from '../../components/ui/planilla/anios'
import { abrirFila, conBarra, partesDelMayor } from '../../components/ui/planilla/barras'
import { FilaDeAnio } from '../../components/ui/planilla/FilaDeAnio'
import { useFilasVivas } from '../../components/ui/planilla/useFilasVivas'
import { RowDetailSheet, RowDetailTrigger } from '../../components/ui/RowDetailSheet'
import { BarraPartida, Cifra, Renglones, Tira } from '../../components/ui/Miniaturas'
import { Tablero } from '../../components/ui/Tablero'
import { mostrar } from '../../lib/tablero'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { contar, formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { crearMesLeido, MesLeidoContext } from '../../lib/mesLeido'
import { useChangedCells } from '../../lib/useChangedCells'
import { ExportToolbar } from '../exportacion/ExportToolbar'
import { ConstanciaImpresa } from '../exportacion/ConstanciaImpresa'
import { liquidationReport } from '../exportacion/reportData'
import { MesesDelRegimen } from '../movilidad/MesesDelRegimen'
import { moduloDeAvisos, moduloDeExcepciones, moduloDeTraza } from '../prestaciones/modulosComunes'
import type { ResumenDeExcepciones } from '../movilidad/excepcionesCalculo'
import { detalleDelRegimen } from '../movilidad/regimenMovil'
import { percentText } from '../haber-inicial/haberLabels'
import { mesesConQuita, sinPerdida, type QuitaDelTope } from '../topes/topeLabels'
import { LiquidationChart } from './LiquidationChart'
import { MAX_PAGOS_A_CUENTA, type LiquidationResult } from './liquidationDraft'
import {
  analizarConceptosLiquidacion,
  condicionCeroMes,
  type OrigenPeriodoCobro,
  type ResumenSerieCobros,
} from './serieCobros'
import { Reparto } from '../../components/ui/Reparto'
import { VerdictAmount } from '../../components/ui/VerdictAmount'
import { VerFundamento } from '../../components/ui/VerFundamento'
import { pasoDelImporte } from '../../lib/fundamento'
import { StateIllustration } from '../../components/ui/StateIllustration'

type LiquidationFilter = 'all' | 'active' | 'topped' | 'prescribed' | 'estimated' | 'zero_diff'

type Month = LiquidationResult['meses'][number]
const periodoDe = ({ periodo }: Month) => periodo

/** El haber de la sentencia pasa el haber máximo, se descuente o no. Un resultado anterior a T-195 solo dice si se aplicó. */
const sobreElMaximo = (month: Month) => month.tope_aplicado || month.quita_tope !== undefined

type ColumnKey =
  | 'periodo' | 'haber_cobrado' | 'origen_cobro' | 'haber_judicial' | 'piso_legal' | 'haber_minimo' | 'haber_reajustado' | 'descuento_suplemento'
  | 'descuento_subsidios' | 'pago_reconocido' | 'diferencia' | 'coeficiente_interes' | 'interes' | 'total' | 'aporte_inssjp'
  | 'bonificacion_zona_austral' | 'condicion'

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
  { key: 'origen_cobro', label: 'Origen del cobro', priority: 'p3' },
  { key: 'haber_judicial', label: 'Curva de la sentencia', priority: 'p3', present: (month) => month.haber_judicial !== undefined },
  { key: 'piso_legal', label: 'Piso legal', priority: 'p3', present: (month) => month.piso_legal !== undefined },
  { key: 'haber_minimo', label: 'Haber mínimo', priority: 'p3', present: (month) => month.haber_minimo !== undefined },
  { key: 'haber_reajustado', label: 'Reajustado', priority: 'p2' },
  {
    key: 'descuento_suplemento', label: 'Suplemento descontado', priority: 'p3',
    present: (month) => month.suplemento !== undefined || month.descuento_suplemento !== undefined,
  },
  {
    key: 'bonificacion_zona_austral', label: 'Zona austral', priority: 'p3',
    present: (month) => month.bonificacion_zona_austral !== undefined,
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
  { key: 'aporte_inssjp', label: 'Aporte INSSJP', priority: 'p3', present: (month) => month.aporte_inssjp !== undefined },
  { key: 'condicion', label: 'Condición', priority: 'p2' },
]

const priorityClass = (priority: string) => (priority === 'p1' ? '' : `col-${priority}`)

const comparedFields = [
  'haber_cobrado', 'haber_judicial', 'piso_legal', 'haber_minimo', 'haber_reajustado', 'descuento_suplemento', 'descuento_subsidios',
  'pago_reconocido', 'diferencia', 'coeficiente_interes', 'interes', 'total', 'aporte_inssjp', 'bonificacion_zona_austral',
] as const

/**
 * Qué rige en el mes, solo si la API lo deja a la vista: el haber reajustado es idéntico a la curva de la sentencia
 * o al piso legal y los dos difieren. No compara importes. Con el tope aplicado lo que rige es el haber máximo, aunque
 * el importe coincida con el piso legal: pasa cuando el haber inicial ya era el máximo (T-197).
 */
function governingRule(month: Month) {
  const { haber_judicial: curve, piso_legal: floor, haber_reajustado: paid, haber_minimo: minimum } = month
  if (month.tope_aplicado) return undefined
  // Mínimo garantizado (T-106): la API lleva el haber de la sentencia al mínimo del mes.
  if (minimum !== undefined && paid === minimum && (curve === undefined || curve !== minimum)) return 'Rige el haber mínimo'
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

function origenTone(origen: OrigenPeriodoCobro): 'positive' | 'prescribed' | 'warning' {
  if (origen.tipo === 'confirmado') return 'positive'
  if (origen.tipo === 'informado') return 'prescribed'
  return 'warning'
}

function MonthConditions({ month }: { month: Month }) {
  const cero = condicionCeroMes(month)
  return (
    <div className="flex flex-wrap gap-1">
      {month.prescripto && (
        <StatusPill tone="prescribed" icon={Clock}>Prescripto</StatusPill>
      )}
      {!month.prescripto && cero === 'cobrado_superior' && (
        <StatusPill tone="warning" icon={AlertTriangle}>Cobrado superior (piso $ 0)</StatusPill>
      )}
      {!month.prescripto && cero === 'absorbido' && (
        <StatusPill tone="prescribed">Absorbida ($ 0)</StatusPill>
      )}
      {!month.prescripto && cero === 'sin_diferencia' && (
        <StatusPill tone="prescribed">Sin diferencia</StatusPill>
      )}
      {month.tope_aplicado && (
        <StatusPill tone="warning" icon={AlertTriangle}>
          Tope aplicado{month.quita_tope?.porcentaje && ` · ${percentText(month.quita_tope.porcentaje)}`}
        </StatusPill>
      )}
      {!month.tope_aplicado && month.quita_tope?.porcentaje && (
        <StatusPill tone="judicial">Tope invalidado · {percentText(month.quita_tope.porcentaje)}</StatusPill>
      )}
      {!month.prescripto && !month.tope_aplicado && !cero && (
        <StatusPill tone="positive" icon={CheckCircle2}>Vigente</StatusPill>
      )}
    </div>
  )
}

function ConceptosYDescuentos({
  result,
  onFilterZeroDiff,
}: {
  result: LiquidationResult
  onFilterZeroDiff: () => void
}) {
  const analisis = useMemo(() => analizarConceptosLiquidacion(result), [result])
  const hayPisoCero = analisis.mesesCobradoSuperior > 0 || analisis.mesesAbsorbidos > 0
  // Lo que no está se dice una vez y junto: cinco recuadros en cero tapaban lo que sí se descontó.
  const ausentes = [
    !analisis.pasoAguinaldo && `aguinaldo (SAC)${analisis.mesesSemestreSac === 0 ? ', porque no entra ningún junio ni diciembre' : ''}`,
    !analisis.pasoSuplemento && !analisis.pasoSubsidios && 'suplemento 125 bis ni subsidios',
    !analisis.pasoPagosReconocidos && !analisis.imputacionPagos && 'pagos reconocidos ni a cuenta',
    !analisis.totalAporteInssjp && 'retenciones y aporte al INSSJP',
    !hayPisoCero && 'meses en cero',
  ].filter((ausente) => ausente !== false)

  return (
    <section
      id="liquidacion-conceptos"
      aria-labelledby="liquidacion-conceptos-titulo"
      className="report-print surface grid min-w-0 gap-3.5 p-4 sm:p-6 scroll-mt-16"
    >
      <div className="grid gap-1">
        <h3 id="liquidacion-conceptos-titulo" className="surface-heading m-0">Control de conceptos y descuentos</h3>
        <p className="m-0 text-sm text-slate-700 prose-measure">
          Lo que se liquidó y lo que se descontó, una sola vez cada concepto.
        </p>
      </div>
      <dl className="conceptos-lista">
        {analisis.pasoAguinaldo && (
          <div>
            <dt>Aguinaldo (SAC)</dt>
            <dd><MoneyDisplay amount={analisis.pasoAguinaldo.valor} weight="semibold" /></dd>
            <dd>{analisis.pasoAguinaldo.formula}</dd>
          </div>
        )}
        {analisis.pasoSuplemento && (
          <div>
            <dt>Suplemento 125 bis</dt>
            <dd><MoneyDisplay amount={analisis.pasoSuplemento.valor} weight="semibold" /></dd>
            <dd>Se descuenta de la diferencia del mes y no reduce el SAC.</dd>
          </div>
        )}
        {analisis.pasoSubsidios && (
          <div>
            <dt>Subsidios y bonos</dt>
            <dd><MoneyDisplay amount={analisis.pasoSubsidios.valor} weight="semibold" /></dd>
            <dd>
              {analisis.mesesConSubsidiosDescontados > 0
                ? `Descontados una sola vez en ${contar(analisis.mesesConSubsidiosDescontados, 'mes', 'meses')}.`
                : analisis.pasoSubsidios.formula}
            </dd>
          </div>
        )}
        {analisis.pasoPagosReconocidos && (
          <div>
            <dt>Pagos reconocidos</dt>
            <dd><MoneyDisplay amount={analisis.pasoPagosReconocidos.valor} weight="semibold" /></dd>
            <dd>En {contar(analisis.mesesConPagoReconocido, 'mes', 'meses')}, descontados una sola vez.</dd>
          </div>
        )}
        {analisis.imputacionPagos && (
          <div>
            <dt>Pagos a cuenta</dt>
            <dd>{analisis.totalPagosACuenta ? <MoneyDisplay amount={analisis.totalPagosACuenta} weight="semibold" /> : '—'}</dd>
            <dd>
              {analisis.imputacionPagos.pagos.length} de {MAX_PAGOS_A_CUENTA}, primero a intereses y después a capital.
              {analisis.imputacionPagos.excedente && (
                <span className="block font-semibold text-warning">
                  Excedente: {formatPesos(analisis.imputacionPagos.excedente)} (los pagos superan la deuda).
                </span>
              )}
            </dd>
          </div>
        )}
        {analisis.totalAporteInssjp && (
          <div>
            <dt>Retenciones y aporte al INSSJP</dt>
            <dd><MoneyDisplay amount={analisis.totalAporteInssjp} weight="semibold" /></dd>
            <dd>Una sola vez, sobre las diferencias de haber y aguinaldo, nunca sobre intereses.</dd>
          </div>
        )}
        {analisis.pasoAdicional && (
          <div>
            <dt>Adicional de la sentencia (tasa pasiva)</dt>
            <dd>{analisis.pasoAdicional.valor}</dd>
            <dd>
              {analisis.pasoAdicional.formula} <span className="font-medium text-slate-700">{analisis.pasoAdicional.norma}</span>{' '}
              No tiene fuente legal propia ni se afirma igualdad de redondeo con otras herramientas.
            </dd>
          </div>
        )}
        {hayPisoCero && (
          <div>
            <dt>Meses sin diferencia (piso $ 0,00)</dt>
            <dd>{contar(analisis.mesesCobradoSuperior + analisis.mesesAbsorbidos, 'mes', 'meses')}</dd>
            <dd>
              {analisis.mesesCobradoSuperior > 0 && `${analisis.mesesCobradoSuperior} con cobrado superior al reajustado`}
              {analisis.mesesCobradoSuperior > 0 && analisis.mesesAbsorbidos > 0 && ' · '}
              {analisis.mesesAbsorbidos > 0 && `${analisis.mesesAbsorbidos} absorbidos por descuentos`}
              . El motor aplica piso $ 0,00 sin generar saldo ni intereses negativos; eventuales variantes quedan sujetas a criterio profesional.{' '}
              <button type="button" onClick={onFilterZeroDiff} className="no-print font-semibold text-link underline">Ver esos meses en la tabla</button>
            </dd>
          </div>
        )}
      </dl>
      <p className="planilla-nota m-0">
        {ausentes.length > 0 && <>No hay en esta liquidación: {ausentes.join(', ')}. </>}
        Otras obras sociales (como cajas provinciales) no se descuentan automáticamente en esta versión.
      </p>
    </section>
  )
}

function MonthlyDifferences({
  months,
  previousMonths,
  cutoffPeriod,
  totals,
  serieCobros,
  filter,
  onFilterChange,
  pedido,
}: {
  months: LiquidationResult['meses']
  previousMonths?: LiquidationResult['meses']
  cutoffPeriod: string
  totals: LiquidationResult['totales']
  serieCobros?: ResumenSerieCobros
  filter: LiquidationFilter
  onFilterChange: (filter: LiquidationFilter) => void
  /** El mes que se pidió abrir desde el tope: un objeto nuevo en cada pedido, así el mismo mes se puede reabrir. */
  pedido?: { periodo: string }
}) {
  const [periodQuery, setPeriodQuery] = useState('')
  const [density, setDensity] = usePersistentDensity()
  const [showAllColumns, setShowAllColumns] = useState(false)
  const [detail, setDetail] = useState<Month>()
  useEffect(() => {
    if (pedido) setDetail(months.find(({ periodo }) => periodo === pedido.periodo))
    // Solo ante un pedido: un resultado nuevo no vuelve a abrir el mes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido])
  const changed = useChangedCells(months, previousMonths, (month) => month.periodo, comparedFields)
  const cellChange = (month: Month, field: (typeof comparedFields)[number]) =>
    changed.has(`${month.periodo}|${field}`) ? { className: ' is-changed', key: `${field}-cambio` } : { className: '', key: field }
  const cuerpo = useFilasVivas()
  const partes = useMemo(() => new Map(partesDelMayor(months.map(({ total }) => total)).map((parte, i) => [months[i]!, parte])), [months])
  const { grupos, alternar, conAnios } = usePorAnio(months, periodoDe, filter !== 'all' || periodQuery.trim() !== '')
  const showOriginColumn = Boolean(serieCobros && Object.keys(serieCobros.porPeriodo).length > 0)

  const counts = useMemo(() => {
    let active = 0
    let topped = 0
    let prescribed = 0
    let estimated = 0
    let zeroDiff = 0
    for (const month of months) {
      if (month.prescripto) prescribed += 1
      else active += 1
      if (sobreElMaximo(month)) topped += 1
      if (serieCobros?.porPeriodo[month.periodo]?.tipo === 'estimado') estimated += 1
      if (condicionCeroMes(month) !== undefined) zeroDiff += 1
    }
    return { active, topped, prescribed, estimated, zeroDiff }
  }, [months, serieCobros])

  const filterOptions = useMemo(() => {
    const base = [{ id: 'all', label: 'Todos', count: months.length }]
    if (counts.prescribed > 0) base.push({ id: 'active', label: 'Vigentes', count: counts.active })
    if (counts.topped > 0) base.push({ id: 'topped', label: months.some((m) => m.tope_aplicado) ? 'Con tope' : 'Sobre el máximo', count: counts.topped })
    if (counts.prescribed > 0) base.push({ id: 'prescribed', label: 'Prescriptos', count: counts.prescribed })
    if (counts.estimated > 0 && counts.estimated < months.length) base.push({ id: 'estimated', label: 'Estimados', count: counts.estimated })
    if (counts.zeroDiff > 0) base.push({ id: 'zero_diff', label: 'Piso $ 0', count: counts.zeroDiff })
    return base
  }, [months, counts])

  const visibleMonths = useMemo(() => {
    const cleanQuery = periodQuery.trim().toLowerCase()
    return months.filter((month) => {
      if (filter === 'active' && month.prescripto) return false
      if (filter === 'topped' && !sobreElMaximo(month)) return false
      if (filter === 'prescribed' && !month.prescripto) return false
      if (filter === 'estimated' && serieCobros?.porPeriodo[month.periodo]?.tipo !== 'estimado') return false
      if (filter === 'zero_diff' && condicionCeroMes(month) === undefined) return false
      if (!cleanQuery) return true
      return (
        month.periodo.toLowerCase().includes(cleanQuery) ||
        formatPeriodo(month.periodo).toLowerCase().includes(cleanQuery)
      )
    })
  }, [months, filter, periodQuery, serieCobros])

  const visiblePeriods = new Set(visibleMonths.map(({ periodo }) => periodo))
  const showFooterTotals = filter === 'all' && periodQuery.trim() === ''
  const hasPrescribedBeforeCutoff = counts.prescribed > 0
  const shownColumns = useMemo(
    () => columns.filter(({ key, present }) => {
      if (key === 'origen_cobro') return showOriginColumn
      return !present || months.some(present)
    }),
    [months, showOriginColumn],
  )
  // Una columna que dice lo mismo en todos los meses se dice una vez, debajo. En papel y en el Excel va completa.
  const origenes = new Set(months.map(({ periodo }) => serieCobros?.porPeriodo[periodo]?.etiqueta))
  const origenParejo = showOriginColumn && origenes.size === 1
  const todosVigentes = months.every((month) => !month.prescripto && !month.tope_aplicado && !month.quita_tope && !condicionCeroMes(month))
  const optionalColumns = shownColumns.filter(({ key, present }) => key === 'origen_cobro' || present).length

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
      case 'origen_cobro': {
        const origen = serieCobros?.porPeriodo[month.periodo]
        return (
          <td key="origen_cobro" className={`col-p3 text-start${origenParejo ? ' col-papel' : ''}`}>
            {origen
              ? <StatusPill tone={origenTone(origen)}>{origen.etiqueta}</StatusPill>
              : <span className="text-slate-500">—</span>}
          </td>
        )
      }
      case 'haber_judicial': return amountCell(month, key, 'col-p3', 'normal')
      case 'piso_legal': return amountCell(month, key, 'col-p3', 'normal')
      case 'haber_minimo': return amountCell(month, key, 'col-p3', 'normal')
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
      case 'total': {
        const change = cellChange(month, key)
        return (
          <td key={change.key} style={conBarra(partes.get(month), Number(month.total) > 0 ? Number(month.diferencia) / Number(month.total) : 1)} className={`col-total con-barra text-end whitespace-nowrap${change.className}`}>
            <MoneyDisplay amount={month.total} weight="semibold" />
          </td>
        )
      }
      case 'aporte_inssjp': return amountCell(month, key, 'col-p3', 'normal')
      case 'bonificacion_zona_austral': return amountCell(month, key, 'col-p3', 'normal')
      case 'condicion': return (
        <td key="condicion" className={`col-p2 text-start${todosVigentes ? ' col-papel' : ''}`}>
          <MonthConditions month={month} />
        </td>
      )
    }
  }

  function footerCell({ key, priority }: Column) {
    const amount = key === 'diferencia' ? totals.capital
      : key === 'interes' ? totals.intereses
        : key === 'total' ? totals.total
          : key === 'aporte_inssjp' ? totals.aporte_inssjp
            : key === 'bonificacion_zona_austral' ? totals.bonificacion_zona_austral
              : undefined
    if (key === 'condicion') return <td key={key} className={`col-p2${todosVigentes ? ' col-papel' : ''}`} />
    if (key === 'origen_cobro') return <td key={key} className={`col-p3${origenParejo ? ' col-papel' : ''}`} />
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
        <p role="status" className={changed.size > 0 ? 'm-0 text-xs font-medium text-accent-text' : 'sr-only'}>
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
        onFilterChange={(id) => onFilterChange(id as LiquidationFilter)}
        periodQuery={periodQuery}
        onPeriodQueryChange={setPeriodQuery}
        showPeriodSearch={months.length > 24}
        density={density}
        onDensityChange={setDensity}
        columns={{ level: 'p3', showAll: showAllColumns, onChange: setShowAllColumns }}
      />

      <DataTableRegion label="Tabla mensual desplazable" minWidth={`${48 + (optionalColumns - Number(origenParejo)) * 7}rem`}>
        <table className={density === 'compact' ? 'data-table is-compact' : 'data-table'} data-wide={optionalColumns > 0 || undefined}>
          <caption className="sr-only">Importes de la liquidación por mes</caption>
          <thead>
            <tr>
              {shownColumns.map(({ key, label, priority }, index) => (
                <th
                  key={label}
                  scope="col"
                  className={`${
                    index === 0 || key === 'origen_cobro' || index === shownColumns.length - 1
                      ? 'text-start'
                      : label === 'Total'
                        ? 'col-total text-end'
                        : 'text-end'
                  } ${priorityClass(priority)}${(key === 'origen_cobro' && origenParejo) || (key === 'condicion' && todosVigentes) ? ' col-papel' : ''}`.trim()}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody ref={cuerpo}>
            {grupos.map(({ anio, filas, abierto }) => <Fragment key={anio}>
            {conAnios && filas.some(({ periodo }) => visiblePeriods.has(periodo)) && (
              <FilaDeAnio anio={anio} meses={filas.length} abierto={abierto} columnas={shownColumns.length}
                partes={filas.map((month) => partes.get(month) ?? 0)} onAlternar={alternar} />
            )}
            {filas.map((month) => {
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
                visiblePeriods.has(month.periodo) && abierto ? '' : 'screen-filtered',
              ]
                .filter(Boolean)
                .join(' ')

              return (
                <tr key={month.periodo} data-mes={month.periodo} className={rowClasses} onClick={(evento) => abrirFila(evento, () => setDetail(month))}>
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
                      <span className="block text-xs font-semibold text-teal-800">
                        Inicio vigente
                      </span>
                    )}
                  </th>
                  {shownColumns.map(({ key }) => key === 'periodo' ? null : bodyCell(key, month))}
                </tr>
              )
            })}
            </Fragment>)}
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
      {(origenParejo || todosVigentes) && (
        <p className="planilla-nota no-print">
          {[origenParejo && `Lo cobrado, en todos los meses: ${[...origenes][0]!.toLowerCase()}.`, todosVigentes && 'Todos los meses están vigentes.'].filter(Boolean).join(' ')}
        </p>
      )}

      {detail && (
        <RowDetailSheet
          title={<time dateTime={detail.periodo}>{formatPeriodo(detail.periodo)}</time>}
          subtitle={<MonthConditions month={detail} />}
          onClose={() => setDetail(undefined)}
          items={[
            { label: 'Percibido', value: <MoneyDisplay amount={detail.haber_cobrado} weight="normal" /> },
            ...(showOriginColumn ? [{
              label: 'Origen del cobro',
              value: (() => {
                const origen = serieCobros?.porPeriodo[detail.periodo]
                if (!origen) return <span className="text-slate-600">Sin origen registrado</span>
                return (
                  <>
                    <StatusPill tone={origenTone(origen)}>{origen.etiqueta}</StatusPill>
                    {origen.detalle && origen.detalle !== origen.etiqueta && (
                      <span className="block text-xs text-slate-600 mt-1">{origen.detalle}</span>
                    )}
                  </>
                )
              })(),
            }] : []),
            ...optionalAmount('Curva de la sentencia', detail.haber_judicial),
            ...optionalAmount('Piso legal', detail.piso_legal),
            ...detalleDelRegimen(detail.regimen_especial).flatMap(([label, amount]) => optionalAmount(label, amount)),
            ...(detail.quita_tope ? [
              { label: 'Haber antes del tope', value: <MoneyDisplay amount={detail.quita_tope.base} weight="normal" /> },
              { label: 'Haber máximo del mes', value: <MoneyDisplay amount={detail.quita_tope.limite} weight="normal" /> },
              {
                label: detail.tope_aplicado ? 'Quita del tope' : 'Quita que evita la sentencia',
                value: (
                  <>
                    <MoneyDisplay amount={detail.quita_tope.perdida} weight="medium" />
                    {detail.quita_tope.porcentaje && <span className="block text-xs text-slate-600">{percentText(detail.quita_tope.porcentaje)} del haber antes del tope</span>}
                  </>
                ),
              },
            ] : []),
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
            ...optionalAmount('Bonificación por zona austral', detail.bonificacion_zona_austral),
            ...optionalAmount('Subsidios y bonos cobrados', detail.subsidios),
            ...optionalAmount('Subsidios descontados', detail.descuento_subsidios),
            ...optionalAmount('Pago reconocido descontado', detail.pago_reconocido),
            {
              label: 'Diferencia',
              value: (() => {
                const cero = condicionCeroMes(detail)
                return (
                  <>
                    <MoneyDisplay amount={detail.diferencia} weight="medium" />
                    {cero === 'cobrado_superior' && (
                      <span className="block text-xs text-slate-600">
                        Lo percibido supera al haber reajustado: se aplica piso $ 0,00 (sin saldo ni intereses negativos).
                      </span>
                    )}
                    {cero === 'absorbido' && (
                      <span className="block text-xs text-slate-600">
                        Los descuentos del mes absorben la diferencia hasta $ 0,00 sin pasar a negativo.
                      </span>
                    )}
                  </>
                )
              })(),
            },
            {
              label: 'Coeficiente de interés',
              value: <span className="font-mono text-sm tabular-amount">{detail.coeficiente_interes.replace('.', ',')}</span>,
            },
            { label: 'Intereses', value: <MoneyDisplay amount={detail.interes} weight="medium" /> },
            { label: 'Total', value: <MoneyDisplay amount={detail.total} weight="semibold" />, emphasis: true },
            ...optionalAmount('Aporte al INSSJP', detail.aporte_inssjp),
          ]}
        />
      )}
    </section>
  )
}

/** Los conceptos que entraron, con su importe, para la ficha. */
function conceptosEnFicha(result: LiquidationResult) {
  const { pasoAguinaldo, pasoSuplemento, pasoSubsidios, pasoPagosReconocidos, totalAporteInssjp } = analizarConceptosLiquidacion(result)
  const entraron = ([
    ['Aguinaldo', pasoAguinaldo?.valor], ['Suplemento', pasoSuplemento?.valor], ['Subsidios', pasoSubsidios?.valor],
    ['Pagos reconocidos', pasoPagosReconocidos?.valor], ['PAMI', totalAporteInssjp],
  ] as const).flatMap(([texto, valor]) => valor ? [{ texto, nota: formatPesos(valor) }] : [])
  return entraron.length > 0 ? entraron : [{ texto: 'Capital', nota: formatPesos(result.totales.capital) }, { texto: 'Intereses', nota: formatPesos(result.totales.intereses) }]
}

type Imputacion = NonNullable<LiquidationResult['imputacion_pagos']>

/** Cómo imputó la API cada pago a cuenta (T-73): intereses primero, después capital. La pantalla no suma nada. */
function PaymentsOnAccount({ imputacion, totalPagado }: { imputacion: Imputacion; totalPagado?: string }) {
  const money = (amount: string, weight: 'normal' | 'medium' | 'semibold' = 'normal') => <MoneyDisplay amount={amount} weight={weight} />
  return (
    <section id="liquidacion-pagos" aria-labelledby="liquidacion-pagos-titulo"
      className="report-print surface table-card grid min-w-0 gap-3.5 p-4 sm:p-6 scroll-mt-16"
    >
      <div className="grid gap-1">
        <h3 id="liquidacion-pagos-titulo" className="surface-heading m-0">Pagos a cuenta</h3>
        <p className="m-0 text-sm text-slate-700 prose-measure">
          Cada pago va primero a los intereses devengados hasta su fecha y después al capital vencido. El capital que queda
          sigue devengando desde el pago; los intereses pendientes no generan intereses.
        </p>
      </div>
      <DataTableRegion label="Tabla de pagos a cuenta desplazable" minWidth="44rem">
        <table className="data-table">
          <caption className="sr-only">Imputación de cada pago a cuenta</caption>
          <thead>
            <tr>
              <th scope="col" className="text-start">Fecha</th>
              <th scope="col" className="text-end">Pago</th>
              <th scope="col" className="col-p3 text-end">Intereses a la fecha</th>
              <th scope="col" className="text-end">A intereses</th>
              <th scope="col" className="text-end">A capital</th>
              <th scope="col" className="col-p2 text-end">Capital pendiente</th>
              <th scope="col" className="col-p3 text-end">Intereses pendientes</th>
            </tr>
          </thead>
          <tbody>
            {imputacion.pagos.map((pago, index) => (
              <tr key={`${pago.fecha}-${index}`}>
                <th scope="row" className="text-start">
                  <time dateTime={pago.fecha} className="font-semibold tabular-amount">{formatIsoDate(pago.fecha)}</time>
                  {pago.concepto && <span className="block text-xs font-normal text-slate-600">{pago.concepto}</span>}
                  {pago.excedente && (
                    <span className="block text-xs font-normal text-slate-600">Excedente {formatPesos(pago.excedente)}</span>
                  )}
                </th>
                <td className="text-end whitespace-nowrap">{money(pago.monto, 'medium')}</td>
                <td className="col-p3 text-end whitespace-nowrap">{money(pago.intereses_a_la_fecha)}</td>
                <td className="text-end whitespace-nowrap">{money(pago.a_intereses)}</td>
                <td className="text-end whitespace-nowrap">{money(pago.a_capital)}</td>
                <td className="col-p2 text-end whitespace-nowrap">{money(pago.capital_pendiente)}</td>
                <td className="col-p3 text-end whitespace-nowrap">{money(pago.intereses_pendientes)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="text-start text-xs font-semibold text-slate-800">Al liquidar</th>
              <td className="text-end whitespace-nowrap">{totalPagado ? money(totalPagado, 'semibold') : '—'}</td>
              <td className="col-p3 text-end text-xs text-slate-500">—</td>
              <td className="text-end text-xs text-slate-500">—</td>
              <td className="text-end text-xs text-slate-500">—</td>
              <td className="col-p2 text-end whitespace-nowrap">{money(imputacion.capital_pendiente, 'semibold')}</td>
              <td className="col-p3 text-end whitespace-nowrap">{money(imputacion.intereses_pendientes, 'semibold')}</td>
            </tr>
          </tfoot>
        </table>
      </DataTableRegion>
      <dl className="m-0 grid gap-3.5 sm:grid-cols-3">
        <div className="verdict-kpi is-judicial">
          <dt className="text-sm font-medium text-slate-600">Intereses devengados con los pagos</dt>
          <dd className="m-0 text-lg">{money(imputacion.intereses_devengados, 'semibold')}</dd>
        </div>
        <div className="verdict-kpi is-official">
          <dt className="text-sm font-medium text-slate-600">Capital e intereses pendientes</dt>
          <dd className="m-0 text-sm text-slate-800">
            {money(imputacion.capital_pendiente)} + {money(imputacion.intereses_pendientes)}
          </dd>
        </div>
        <div className="verdict-kpi">
          <dt className="text-sm font-medium text-slate-600">Saldo a cobrar</dt>
          <dd className="m-0 text-lg">{money(imputacion.saldo, 'semibold')}</dd>
          {imputacion.excedente && (
            <dd className="m-0 text-sm font-semibold text-warning">Los pagos superan la deuda en {formatPesos(imputacion.excedente)}.</dd>
          )}
        </div>
      </dl>
    </section>
  )
}

/**
 * Del total al neto, con los importes que informa la API (T-73): total, pagos a cuenta, saldo, aporte al INSSJP.
 * Cada eslabón es un dato de `totales`; la pantalla no resta.
 */
function NetChain({ totales }: { totales: LiquidationResult['totales'] }) {
  if (!totales.saldo && !totales.neto) return null
  const links: { label: string; amount: string; sign?: '−' }[] = [
    { label: 'Total de la liquidación', amount: totales.total },
    ...(totales.pagos_a_cuenta ? [{ label: 'Pagos a cuenta', amount: totales.pagos_a_cuenta, sign: '−' as const }] : []),
    ...(totales.saldo && totales.neto ? [{ label: 'Saldo', amount: totales.saldo }] : []),
    ...(totales.aporte_inssjp ? [{ label: 'Aporte al INSSJP', amount: totales.aporte_inssjp, sign: '−' as const }] : []),
  ]
  return (
    <dl className="liquidacion-cadena m-0" aria-label="Del total a lo que se cobra">
      {links.map(({ label, amount, sign }) => (
        <div key={label} className="liquidacion-cadena-eslabon">
          <dt>{label}</dt>
          <dd className="tabular-amount">{sign && <span aria-hidden="true">{sign} </span>}<MoneyDisplay amount={amount} weight="medium" /></dd>
        </div>
      ))}
    </dl>
  )
}

/** El mes de mayor quita y el último, con sus importes y el enlace a la fila (T-197). Nada si el tope no quita nada. */
function QuitasDelTope({ tope, onAbrir }: { tope: LiquidationResult['tope']; onAbrir: (periodo: string) => void }) {
  if (!tope.maxima) return null
  const { maxima, ultima } = tope
  const mes = (quita: QuitaDelTope, texto: string, conPorcentaje = true) => (
    <dd className="m-0 text-sm text-slate-700">
      {texto}{' '}
      <button type="button" className="text-link font-semibold underline underline-offset-2" onClick={() => onAbrir(quita.periodo)}
        aria-label={`${formatPeriodo(quita.periodo)}, ver el mes`}>
        {formatPeriodo(quita.periodo)}
      </button>
      {sinPerdida(quita) ? ': sin quita.' : (
        <>
          : <span className="whitespace-nowrap">{formatPesos(quita.perdida)}</span> de <span className="whitespace-nowrap">{formatPesos(quita.base)}</span>
          {conPorcentaje && quita.porcentaje && ` (${percentText(quita.porcentaje)})`}.
        </>
      )}
    </dd>
  )
  return (
    <>
      {mes(maxima, 'Mayor quita en', false)}
      {ultima && ultima.periodo !== maxima.periodo && mes(ultima, 'Último mes,')}
      <dd className="m-0 text-sm text-slate-600">Meses con quita: {mesesConQuita(tope.meses_con_quita, tope.meses_sobre_umbral)}.</dd>
    </>
  )
}

export function LiquidationResults({
  result,
  previous,
  serieCobros,
  excepciones,
  focusResult = true,
  abrirMes,
  onMesAbierto,
}: {
  result: LiquidationResult
  /** Resultado mostrado antes de este, para marcar lo que cambió. */
  previous?: LiquidationResult
  /** Origen y completitud de los cobros que respaldan los períodos liquidados. */
  serieCobros?: ResumenSerieCobros
  /** Excepciones activas aplicadas en el cálculo (E3-05). */
  excepciones?: ResumenDeExcepciones
  /** Falso al volver a la pantalla con un resultado guardado: no se mueve el foco. */
  focusResult?: boolean
  /** El mes que se pidió desde el comparativo: se abre una sola vez, al llegar el resultado. */
  abrirMes?: string
  onMesAbierto?: () => void
}) {
  const [pedido, setPedido] = useState<{ periodo: string }>()
  useEffect(() => {
    if (!abrirMes) return
    mostrar('liquidacion-detalle')
    setPedido({ periodo: abrirMes })
    onMesAbierto?.()
  }, [abrirMes, onMesAbierto])
  const title = useRef<HTMLHeadingElement>(null)
  const [enlace] = useState(crearMesLeido)
  const [tableFilter, setTableFilter] = useState<LiquidationFilter>('all')
  useEffect(() => {
    setTableFilter('all')
  }, [result])
  useEffect(() => {
    if (!focusResult) return
    title.current?.focus({ preventScroll: true })
    title.current?.scrollIntoView?.({ block: 'start' })
  }, [result, focusResult])

  // Con pagos a cuenta o aporte al INSSJP, lo que se cobra es el saldo o el neto que informa la API (T-73).
  const finalAmount = result.totales.neto ?? result.totales.saldo ?? result.totales.total
  const finalLabel = result.totales.neto ? 'Neto a cobrar' : result.totales.saldo ? 'Saldo a cobrar' : 'Total de liquidación'

  // Con la movilidad de un régimen especial (T-126), cómo sale el haber de cada mes. El del alta no trae el detalle.
  const regimeMonths = useMemo(() => result.meses.flatMap((month) => month.regimen_especial
    ? [{
        periodo: month.periodo, haber: month.haber_reajustado, regimen: month.regimen_especial,
        ...(month.haber_minimo !== undefined && month.haber_minimo === month.haber_reajustado ? { nota: 'Rige el haber mínimo' } : {}),
      }]
    : []), [result.meses])

  const abrir = (periodo: string) => {
    mostrar('liquidacion-detalle')
    setPedido({ periodo })
  }

  return (
    <section aria-labelledby="liquidacion-resultado" className="report-print grid min-w-0 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="liquidacion-resultado" ref={title} tabIndex={-1} className="surface-heading m-0 scroll-mt-6 text-xl">
          Resultado de liquidación
        </h2>
        <ExportToolbar buildReport={() => liquidationReport(result, apiEnv.mode === 'mock', serieCobros)} etapas={['liquidacion']} seccion="liquidacion" />
      </div>

      <ConstanciaImpresa etapas={['liquidacion']} />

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
            <h3 className="placa-rotulo m-0">{finalLabel}</h3>
            <div className="flex flex-wrap gap-1.5">
              <StatusPill tone="ink">
                Datos {formatPeriodo(result.version_datos)}
              </StatusPill>
              <StatusPill tone="ink">
                {result.tope.aplicado ? 'Tope máximo aplicado' : result.tope.maxima ? 'Tope máximo sin aplicar' : 'Sin quita por tope'}
              </StatusPill>
              {serieCobros && (
                <StatusPill tone="ink">{serieCobros.etiquetaCorta}</StatusPill>
              )}
            </div>
          </div>
          <VerdictAmount amount={finalAmount} source={result} />
          <Reparto rotulo="De qué está hecho el total" partes={[
            {
              id: 'capital', nombre: 'Capital retroactivo', valor: result.totales.capital, tono: 'verde', paso: pasoDelImporte(result.trazabilidad, result.totales.capital),
              nota: result.totales.bonificacion_zona_austral && (
                <>Incluye <MoneyDisplay amount={result.totales.bonificacion_zona_austral} weight="normal" className="whitespace-nowrap" /> de bonificación por zona austral.</>
              ),
            },
            { id: 'intereses', nombre: 'Intereses acumulados', valor: result.totales.intereses, tono: 'oro', tramada: true, paso: pasoDelImporte(result.trazabilidad, result.totales.intereses) },
          ]} pie={finalAmount === result.totales.total ? undefined : `Capital e intereses suman ${formatPesos(result.totales.total)}.`} />
          <VerFundamento titulo={finalLabel} importe={finalAmount} paso={pasoDelImporte(result.trazabilidad, finalAmount)}
            periodo={`${formatPeriodo(result.meses[0].periodo)} a ${formatPeriodo(result.meses.at(-1)!.periodo)}`}
            versionDatos={result.version_datos} criterios={result.criterios} pasos={result.trazabilidad.length}
            onVerPasos={() => mostrar('liquidacion-trazabilidad')} />
          <NetChain totales={result.totales} />
          <p className="m-0 text-sm text-white/85">
            Liquidación sobre {result.meses.length} {result.meses.length === 1 ? 'período mensual' : 'períodos mensuales'} · Vigente desde{' '}
            <time dateTime={result.prescripcion.periodo_desde} className="font-semibold tabular-amount">
              {formatPeriodo(result.prescripcion.periodo_desde)}
            </time>
          </p>
        </div>

        <dl className="verdict-kpis m-0 sm:grid-cols-2">
          <div className="verdict-kpi">
            <dt className="text-sm font-medium text-slate-600">Corte de prescripción</dt>
            <dd className="m-0 text-sm font-semibold text-slate-900">
              Primer período vigente{' '}
              <time className="tabular-amount" dateTime={result.prescripcion.periodo_desde}>
                {formatPeriodo(result.prescripcion.periodo_desde)}
              </time>
            </dd>
            <dd className="m-0 text-sm text-slate-600">{result.prescripcion.criterio}</dd>
          </div>
          <div className="verdict-kpi">
            <dt className="text-sm font-medium text-slate-600">Tope del haber máximo</dt>
            <dd className="m-0 text-sm font-semibold text-slate-900">
              {result.tope.aplicado ? 'Aplica el tope' : 'Tope sin aplicar'} · Quita máxima{' '}
              <span className="tabular-amount whitespace-nowrap">{result.tope.quita_maxima.replace('.', ',')} %</span>
            </dd>
            <QuitasDelTope tope={result.tope} onAbrir={abrir} />
            {regimeMonths.length > 0 && (
              <dd className="m-0 text-sm text-slate-600">No recorta el haber del régimen especial.</dd>
            )}
            {result.tope.supera_umbral && (
              <dd className="m-0 mt-0.5 text-sm font-semibold text-warning">
                La quita alcanza el umbral informado.
              </dd>
            )}
          </div>
        </dl>
      </div>

      {serieCobros && serieCobros.estado !== 'documentada' && serieCobros.estado !== 'vacia' && (
        serieCobros.estado === 'informada' ? (
          <p role="note" className="report-print surface m-0 px-4 py-3 text-sm text-slate-700">
            <strong className="text-slate-900">{serieCobros.etiqueta}.</strong> {serieCobros.descripcion}
          </p>
        ) : (
          <section role="note" className="report-print callout-banner is-warning m-0 grid gap-1">
            <div className="flex items-center gap-2">
              <AlertTriangle aria-hidden="true" size={16} className="shrink-0" />
              <h3 className="m-0 subtitulo">{serieCobros.etiqueta}</h3>
            </div>
            <p className="m-0 text-sm">{serieCobros.descripcion}</p>
          </section>
        )
      )}

      {/* Capa 2 · El gráfico; y la planilla, los descuentos y la cuenta, cada uno en su ficha */}
      <MesLeidoContext value={enlace}>
        {result.meses.length > 1 && <LiquidationChart result={result} />}
        <Tablero inicial={abrirMes ? 'liquidacion-detalle-sec' : undefined} modulos={[
          {
            id: 'liquidacion-detalle-sec', nombre: 'Detalle mensual de liquidación', corto: 'Mes por mes', icono: CalendarDays, peso: 2,
            sello: <StatusPill tone="prescribed">{contar(result.meses.length, 'mes', 'meses')}</StatusPill>,
            resumen: 'Lo percibido, lo reajustado, la diferencia y los intereses.',
            vista: <Tira meses={result.meses.map(({ total, prescripto }) => ({ valor: total, falta: prescripto }))} />,
            contenido: (
              <MonthlyDifferences
                months={result.meses}
                previousMonths={previous?.meses}
                cutoffPeriod={result.prescripcion.periodo_desde}
                totals={result.totales}
                serieCobros={serieCobros}
                filter={tableFilter}
                onFilterChange={setTableFilter}
                pedido={pedido}
              />
            ),
          },
          {
            id: 'liquidacion-conceptos-sec', nombre: 'Control de conceptos y descuentos', corto: 'Conceptos', icono: ListChecks,
            resumen: 'Cada concepto, una sola vez.', vista: <Renglones renglones={conceptosEnFicha(result)} />,
            contenido: (
              <ConceptosYDescuentos result={result} onFilterZeroDiff={() => {
                setTableFilter('zero_diff')
                mostrar('liquidacion-detalle')
              }} />
            ),
          },
          result.imputacion_pagos && {
            id: 'liquidacion-pagos-sec', nombre: 'Pagos a cuenta', icono: Wallet,
            resumen: `${contar(result.imputacion_pagos.pagos.length, 'pago', 'pagos')}, primero a intereses y después a capital.`,
            vista: (
              <Cifra rotulo="Saldo a cobrar" valor={result.imputacion_pagos.saldo}>
                <BarraPartida partes={[{ valor: result.imputacion_pagos.saldo }, { valor: result.totales.pagos_a_cuenta ?? '0', tramada: true }]} />
              </Cifra>
            ),
            contenido: <PaymentsOnAccount imputacion={result.imputacion_pagos} totalPagado={result.totales.pagos_a_cuenta} />,
          },
          regimeMonths.length > 0 && {
            id: 'liquidacion-regimen-sec', nombre: 'Cómo sale el haber de cada mes', corto: 'Régimen', icono: BriefcaseBusiness, tono: 'judicial',
            resumen: `El suplemento sobre el haber general, en ${contar(regimeMonths.length, 'mes', 'meses')}.`,
            vista: <Tira meses={regimeMonths.map(({ haber }) => ({ valor: haber }))} />,
            contenido: (
              <MesesDelRegimen id="liquidacion-regimen" meses={regimeMonths}>
                En el mes del alta rige el haber inicial, sin este detalle.
              </MesesDelRegimen>
            ),
          },
          excepciones && moduloDeExcepciones('liquidacion-excepciones', 'Excepciones y ajustes aplicados', excepciones),
          moduloDeAvisos('liquidacion-advertencias', result.advertencias, 'Advertencias de la liquidación'),
          moduloDeTraza({ id: 'liquidacion-trazabilidad', nombre: 'Trazabilidad de la liquidación', pasos: result.trazabilidad, criterios: result.criterios }),
        ]} />
      </MesLeidoContext>
    </section>
  )
}
