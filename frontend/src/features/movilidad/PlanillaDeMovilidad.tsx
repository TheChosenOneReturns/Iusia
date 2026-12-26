import { Fragment, useEffect, useMemo, useState } from 'react'
import { DataTableControls } from '../../components/ui/DataTableControls'
import { DataTableRegion } from '../../components/ui/DataTableRegion'
import { RowDetailSheet, RowDetailTrigger } from '../../components/ui/RowDetailSheet'
import { StateIllustration } from '../../components/ui/StateIllustration'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { usePorAnio } from '../../components/ui/planilla/anios'
import { abrirFila, conBarra, partesDelMayor } from '../../components/ui/planilla/barras'
import { FilaDeAnio } from '../../components/ui/planilla/FilaDeAnio'
import { useFilasVivas } from '../../components/ui/planilla/useFilasVivas'
import { formulaNames } from '../../lib/courtIntervals'
import { formatPeriodo } from '../../lib/format'
import { useChangedCells } from '../../lib/useChangedCells'
import { usePersistentDensity } from '../../lib/usePersistentDensity'
import { valoresEnTexto } from '../../lib/valoresOficiales'
import type { MovementResult } from './movementDraft'
import { detalleDelRegimen } from './regimenMovil'

export type MobilityRow = MovementResult['meses'][number] & { scenario: string; isJudicial: boolean }
type MobilityFilter = 'all' | 'adjusted'

const comparedFields = ['movilidad', 'haber'] as const
const rowKey = (row: MobilityRow) => row.periodo + row.scenario
const periodoDe = (row: MobilityRow) => row.periodo
const esCero = (valor: string) => !/[1-9]/.test(valor)

/** Lo que se cobra aparte del haber. Si da cero en todos los meses no ocupa una columna: se dice una vez, debajo. */
const APARTE = [
  { campo: 'suplemento_smvm', nombre: 'Suplemento 82 % SMVM', enTexto: 'El suplemento del 82 % del SMVM' },
  { campo: 'bono_previsional', nombre: 'Bono previsional', enTexto: 'El bono previsional' },
  { campo: 'bonificacion_zona_austral', nombre: 'Zona austral', enTexto: 'La bonificación por zona austral' },
] as const

/** Los meses de la movilidad: el haber con su barra y, al lado, el ajuste con su norma. Al tocar un mes se abre su detalle. */
export function PlanillaDeMovilidad({ rows, previousRows, conSentencia, anchorPeriod }: {
  rows: readonly MobilityRow[]
  previousRows?: readonly MobilityRow[]
  conSentencia: boolean
  /** Período que llega desde otra etapa: la tabla lo muestra y lo marca 4 s (DESIGN.md §8). */
  anchorPeriod?: string
}) {
  const [filter, setFilter] = useState<MobilityFilter>('all')
  const [periodQuery, setPeriodQuery] = useState('')
  const [density, setDensity] = usePersistentDensity()
  const [showAllColumns, setShowAllColumns] = useState(false)
  const [detail, setDetail] = useState<MobilityRow>()
  const [anchored, setAnchored] = useState<string>()
  const cuerpo = useFilasVivas()

  const aparte = APARTE.map((columna) => ({ ...columna, valores: rows.flatMap((row) => row[columna.campo] ?? []) })).filter(({ valores }) => valores.length > 0)
  const columnas = aparte.filter(({ valores }) => !valores.every(esCero))
  const enCero = aparte.filter(({ valores }) => valores.every(esCero))
  const hasMinimum = rows.some((row) => row.haber_garantizado !== undefined)
  const extraColumns = columnas.length + Number(hasMinimum)

  const adjustedCount = useMemo(() => rows.filter((row) => !esCero(row.movilidad)).length, [rows])
  const filterOptions = adjustedCount === rows.length || adjustedCount === 0 ? undefined : [
    { id: 'all', label: 'Todos los meses', count: rows.length },
    { id: 'adjusted', label: 'Con ajuste', count: adjustedCount },
  ]
  const visibleRows = useMemo(() => {
    const cleanQuery = periodQuery.trim().toLowerCase()
    return rows.filter((row) => {
      if (filter === 'adjusted' && esCero(row.movilidad)) return false
      return !cleanQuery || row.periodo.includes(cleanQuery) || formatPeriodo(row.periodo).includes(cleanQuery)
    })
  }, [rows, filter, periodQuery])
  const visibleRowSet = new Set(visibleRows)
  const changed = useChangedCells(rows, previousRows, rowKey, comparedFields)
  const cellChange = (row: MobilityRow, field: (typeof comparedFields)[number]) =>
    changed.has(`${rowKey(row)}|${field}`) ? { className: ' is-changed', key: `${field}-cambio` } : { className: '', key: field }

  const { grupos, alternar, abrir, conAnios } = usePorAnio(rows, periodoDe, filter !== 'all' || periodQuery.trim() !== '')
  const partes = useMemo(() => new Map(partesDelMayor(rows.map(({ haber }) => haber)).map((parte, i) => [rows[i]!, parte])), [rows])

  useEffect(() => { if (anchorPeriod) abrir(anchorPeriod.slice(0, 4)) }, [anchorPeriod, abrir])
  useEffect(() => {
    if (!anchorPeriod) return
    const row = document.getElementById(`movilidad-mes-${anchorPeriod}`)
    if (!row) return
    setAnchored(anchorPeriod)
    // Espera a que su año se abra, si estaba plegado.
    const cuadro = requestAnimationFrame(() => row.scrollIntoView?.({ block: 'center' }))
    const timer = window.setTimeout(() => setAnchored(undefined), 4000)
    return () => { cancelAnimationFrame(cuadro); window.clearTimeout(timer) }
  }, [anchorPeriod])

  return (
    <section
      className="report-print surface table-card grid min-w-0 content-start gap-3.5 p-4 sm:p-6"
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
        showPeriodSearch={rows.length > 24}
        density={density}
        onDensityChange={setDensity}
        columns={{ level: 'p2', showAll: showAllColumns, onChange: setShowAllColumns }}
      />

      <DataTableRegion label="Tabla mensual desplazable" minWidth={extraColumns > 0 ? `${30 + extraColumns * 8}rem` : undefined}>
        <table className={density === 'compact' ? 'data-table is-compact' : 'data-table'}>
          <caption className="sr-only">Importes y fuentes por mes</caption>
          <thead>
            <tr>
              <th scope="col" className="text-start">Período</th>
              <th scope="col" className="col-p2 text-start">Fórmula, norma y fuente</th>
              <th scope="col" className="text-end whitespace-nowrap">Movilidad</th>
              <th scope="col" className="col-total text-end">Haber</th>
              {hasMinimum && <th scope="col" className="col-p2 text-end">Haber garantizado</th>}
              {columnas.map(({ campo, nombre }) => <th key={campo} scope="col" className="col-p2 text-end">{nombre}</th>)}
            </tr>
          </thead>
          <tbody ref={cuerpo}>
            {grupos.map(({ anio, filas, abierto }) => (
              <Fragment key={anio}>
                {conAnios && filas.some((row) => visibleRowSet.has(row)) && (
                  <FilaDeAnio anio={anio} meses={new Set(filas.map(periodoDe)).size} abierto={abierto} columnas={4 + extraColumns}
                    partes={filas.filter((row) => row.isJudicial === conSentencia).map((row) => partes.get(row) ?? 0)} onAlternar={alternar} />
                )}
                {filas.map((row, i) => {
                  const rowChanged = comparedFields.some((field) => changed.has(`${rowKey(row)}|${field}`))
                  // La fórmula se nombra donde cambia: repetida en cada renglón tapaba lo que sí cambia, la norma del mes.
                  const prefijo = `${formulaNames[row.formula]} · `
                  const anterior = filas.slice(0, i).reverse().find((otra) => otra.isJudicial === row.isJudicial)
                  return (
                    <tr
                      key={rowKey(row)}
                      id={row.isJudicial ? undefined : `movilidad-mes-${row.periodo}`}
                      data-mes={row.periodo}
                      data-anchored={anchored === row.periodo || undefined}
                      onClick={(evento) => abrirFila(evento, () => setDetail(row))}
                      className={[
                        conSentencia ? (row.isJudicial ? 'is-judicial' : 'is-official') : '',
                        rowChanged ? 'has-changes' : '',
                        visibleRowSet.has(row) && abierto ? '' : 'screen-filtered',
                      ].filter(Boolean).join(' ')}
                    >
                      <th scope="row" key={rowChanged ? 'periodo-cambio' : 'periodo'} className="text-start font-medium tabular-amount whitespace-nowrap">
                        <RowDetailTrigger
                          label={`Ver detalle de ${formatPeriodo(row.periodo)}${conSentencia ? ` (${row.scenario})` : ''}`}
                          onOpen={() => setDetail(row)}
                        >
                          <time dateTime={row.periodo}>{formatPeriodo(row.periodo)}</time>
                        </RowDetailTrigger>
                        {conSentencia && <div><StatusPill tone={row.isJudicial ? 'judicial' : 'official'}>{row.scenario}</StatusPill></div>}
                      </th>
                      <td className="col-p2 celda-norma">
                        <p className="celda-formula" data-repetida={anterior?.formula === row.formula || undefined} data-nombrada={row.norma.startsWith(formulaNames[row.formula]) || undefined}>{formulaNames[row.formula]}</p>
                        <p>{row.norma.startsWith(prefijo) ? <><span data-repetida>{prefijo}</span>{row.norma.slice(prefijo.length)}</> : row.norma}</p>
                        {!row.norma.toLowerCase().includes(row.fuente.toLowerCase()) && <p className="celda-fuente">{row.fuente}</p>}
                      </td>
                      <td key={cellChange(row, 'movilidad').key} data-cero={esCero(row.movilidad) || undefined}
                        className={`text-end whitespace-nowrap tabular-amount${cellChange(row, 'movilidad').className}`}>
                        {row.movilidad.replace('.', ',')} %
                      </td>
                      <td key={cellChange(row, 'haber').key} style={conBarra(partes.get(row))} className={`col-total con-barra text-end whitespace-nowrap${cellChange(row, 'haber').className}`}>
                        <MoneyDisplay amount={row.haber} weight="semibold" />
                      </td>
                      {hasMinimum && (
                        <td className="col-p2 text-end whitespace-nowrap">
                          {row.haber_garantizado && row.haber_garantizado !== row.haber
                            ? <><MoneyDisplay amount={row.haber_garantizado} weight="normal" /><span className="block text-xs text-slate-600">el mínimo</span></>
                            : <span className="text-slate-500">—</span>}
                        </td>
                      )}
                      {columnas.map(({ campo }) => (
                        <td key={campo} className="col-p2 text-end whitespace-nowrap">
                          {row[campo] ? <MoneyDisplay amount={row[campo]} weight="normal" /> : <span className="text-slate-500">—</span>}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </Fragment>
            ))}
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
      {enCero.map(({ campo, enTexto }) => <p key={campo} className="planilla-nota">{enTexto} da $ 0,00 en todos los meses.</p>)}

      {detail && (
        <RowDetailSheet
          title={<time dateTime={detail.periodo}>{formatPeriodo(detail.periodo)}</time>}
          subtitle={conSentencia && (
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
  )
}
