import { useEffect, useId, useMemo, useState } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { ChevronDown, ExternalLink, Plus, TrendingUp } from 'lucide-react'
import { apiClient, apiEnv } from '../../api/client'
import type { components } from '../../api/schema'
import { PageHeader } from '../../components/ui/PageHeader'
import { InteractiveBarChart, type BarItem } from '../../components/ui/charts/InteractiveBarChart'
import { InteractiveLineChart, type LineSeries } from '../../components/ui/charts/InteractiveLineChart'
import { TONE_COLORS, type ChartTone, type StrokePattern } from '../../components/ui/charts/chartUtils'
import { formatDecimal, formatPeriodo } from '../../lib/format'

type Serie = components['schemas']['SerieIndice']
type SerieDeIndice = components['schemas']['SerieDeIndice']
type Punto = SerieDeIndice['puntos'][number]
type Metrica = 'nivel' | 'variacion'

/** Las series que sirve la API y para qué se usa cada una. */
const series: {
  serie: Serie
  nombre: string
  usa: string
  tone: ChartTone
  pattern: StrokePattern
}[] = [
  { serie: 'ipc', nombre: 'IPC', usa: 'La movilidad mensual del DNU 274/2024 y la fórmula de la Ley 27.426.', tone: 'primary', pattern: 'solid' },
  { serie: 'ripte', nombre: 'RIPTE', usa: 'Las fórmulas de las Leyes 27.426 y 27.609.', tone: 'official', pattern: 'solid' },
  { serie: 'tasa_pasiva_bcra', nombre: 'Tasa pasiva', usa: 'Los intereses de las sentencias, desde el último día de cada mes.', tone: 'judicial', pattern: 'dashed' },
  { serie: 'isbic', nombre: 'ISBIC', usa: 'La actualización judicial de las remuneraciones (Elliff, Blanco).', tone: 'amber', pattern: 'dotted' },
  { serie: 'salarios_indec', nombre: 'Salarios', usa: 'Actualizar importes en Calculadoras. Ningún haber se calcula con esta serie.', tone: 'muted', pattern: 'solid' },
  { serie: 'salarios_indec_2001', nombre: 'Salarios 2001-2015', usa: 'La movilidad de 2002 a 2006 que fijó la Corte en Badaro.', tone: 'muted', pattern: 'dashdot' },
  { serie: 'remuneraciones', nombre: 'Remuneraciones', usa: 'El índice combinado de la SSSS con el que el haber inicial actualiza los sueldos.', tone: 'rose', pattern: 'dashed' },
]

const SERIES_BY_KEY = Object.fromEntries(series.map((s) => [s.serie, s])) as Record<Serie, (typeof series)[number]>

const RANGOS = [
  { meses: 12, etiqueta: '12 meses' },
  { meses: 24, etiqueta: '24 meses' },
  { meses: 60, etiqueta: '5 años' },
  { meses: 0, etiqueta: 'Toda la serie' },
] as const
const VISIBLES = 12

/** Los ejemplos del contrato para la demostración. Las demás series muestran el del RIPTE. */
const EJEMPLOS: Partial<Record<Serie, string>> = {
  remuneraciones: 'remuneraciones', salarios_indec: 'salarios_2001', salarios_indec_2001: 'salarios_2001',
}

async function pedirSerie(serie: Serie, signal: AbortSignal) {
  const ejemplo = apiEnv.mode === 'mock' ? EJEMPLOS[serie] : undefined
  const { data, error } = await apiClient.GET('/v1/indices/{serie}', {
    params: { path: { serie } }, signal, ...(ejemplo ? { headers: { Prefer: `example=${ejemplo}` } } : {}),
  })
  if (!data) throw new Error(error?.mensaje ?? 'El servidor no devolvió la serie.')
  return data
}

const formatPercent = (raw: string) => `${formatDecimal(raw)} %`

function mapByPeriod(puntos: readonly Punto[]) {
  const map = new Map<string, Punto>()
  for (const punto of puntos) map.set(punto.periodo, punto)
  return map
}

function IndicesGraficoPanel({
  seriePrincipal,
  enRango,
  comparadas,
  extras,
  meses,
  metrica,
  onMetrica,
  onToggleComparada,
}: {
  seriePrincipal: Serie
  enRango: readonly Punto[]
  comparadas: readonly Serie[]
  extras: Partial<Record<Serie, { data?: SerieDeIndice; isPending: boolean; isError: boolean }>>
  meses: number
  metrica: Metrica
  onMetrica: (metrica: Metrica) => void
  onToggleComparada: (serie: Serie) => void
}) {
  const elegida = SERIES_BY_KEY[seriePrincipal]
  const activeExtras = comparadas.filter((s) => extras[s]?.data)
  const isComparing = comparadas.length > 0
  const allowDualLevel = comparadas.length === 1
  const effectiveMetrica: Metrica = comparadas.length > 1 ? 'variacion' : metrica
  const canCompareChart = enRango.length > 1

  const aligned = useMemo(() => {
    if (!canCompareChart) return null
    const primaryMap = mapByPeriod(enRango)
    if (activeExtras.length === 0) {
      return {
        periods: enRango.map((p) => p.periodo),
        maps: new Map<Serie, Map<string, Punto>>([[seriePrincipal, primaryMap]]),
        missingOverlap: [] as string[],
      }
    }

    const start = enRango[0].periodo
    const end = enRango[enRango.length - 1].periodo
    const periodSet = new Set<string>(enRango.map((p) => p.periodo))
    const maps = new Map<Serie, Map<string, Punto>>([[seriePrincipal, primaryMap]])
    const missingOverlap: string[] = []

    for (const extraKey of activeExtras) {
      const extraData = extras[extraKey]?.data
      if (!extraData) continue
      const fullMap = mapByPeriod(extraData.puntos)
      maps.set(extraKey, fullMap)
      let hits = 0
      for (const pt of extraData.puntos) {
        if (meses === 0 || (pt.periodo >= start && pt.periodo <= end)) {
          periodSet.add(pt.periodo)
          hits += 1
        }
      }
      if (hits === 0) missingOverlap.push(SERIES_BY_KEY[extraKey].nombre)
    }

    const periods = Array.from(periodSet).sort()
    return { periods, maps, missingOverlap }
  }, [canCompareChart, enRango, activeExtras, extras, seriePrincipal, meses])

  const lineSeries: LineSeries[] = useMemo(() => {
    if (!aligned) return []
    const keys: Serie[] = [seriePrincipal, ...activeExtras]
    return keys.map((key, idx) => {
      const meta = SERIES_BY_KEY[key]
      const map = aligned.maps.get(key)
      const isVariacion = effectiveMetrica === 'variacion'
      return {
        id: key,
        label: meta.nombre,
        shortLabel: meta.nombre,
        tone: meta.tone,
        pattern: meta.pattern,
        area: idx === 0 && !isVariacion && activeExtras.length === 0,
        formatValue: isVariacion ? formatPercent : formatDecimal,
        values: aligned.periods.map((periodo) => {
          const punto = map?.get(periodo)
          if (!punto) return undefined
          return isVariacion ? punto.variacion_mensual : punto.valor
        }),
      }
    })
  }, [aligned, seriePrincipal, activeExtras, effectiveMetrica])

  const singleVariationBars: BarItem[] = useMemo(() => {
    if (isComparing || effectiveMetrica !== 'variacion') return []
    return enRango.flatMap((punto) =>
      punto.variacion_mensual !== undefined
        ? [{
            id: punto.periodo,
            label: formatPeriodo(punto.periodo),
            shortLabel: formatPeriodo(punto.periodo),
            value: punto.variacion_mensual,
            tooltipRows: [{ label: 'Valor', value: formatDecimal(punto.valor) }],
          }]
        : [],
    )
  }, [enRango, isComparing, effectiveMetrica])

  if (!canCompareChart) return null

  const showBars = !isComparing && effectiveMetrica === 'variacion' && singleVariationBars.length > 0
  const anyExtraPending = comparadas.some((s) => extras[s]?.isPending)
  const failedExtras = comparadas.filter((s) => extras[s]?.isError).map((s) => SERIES_BY_KEY[s].nombre)

  return (
    <div className="indices-grafico grid gap-3">
      <div className="indices-grafico-controles">
        <div role="group" aria-label="Métrica del gráfico" className="segmented-group indices-metrica">
          <button
            type="button"
            className="segmented-btn"
            aria-pressed={effectiveMetrica === 'nivel'}
            disabled={comparadas.length > 1}
            aria-describedby={comparadas.length > 1 ? 'indices-metrica-motivo' : undefined}
            onClick={() => onMetrica('nivel')}
          >
            {allowDualLevel ? 'Nivel (doble eje)' : 'Nivel del índice'}
          </button>
          <button
            type="button"
            className="segmented-btn"
            aria-pressed={effectiveMetrica === 'variacion'}
            onClick={() => onMetrica('variacion')}
          >
            Variación mensual (%)
          </button>
        </div>

        <div role="group" aria-label="Comparar en el gráfico" className="indices-comparar-chips">
          <span className="text-xs font-semibold text-slate-600">Comparar con:</span>
          {series
            .filter((item) => item.serie !== seriePrincipal)
            .map((item) => {
              const active = comparadas.includes(item.serie)
              return (
                <button
                  key={item.serie}
                  type="button"
                  aria-label={`Comparar con ${item.nombre}`}
                  aria-pressed={active}
                  className="indices-chip"
                  data-active={active || undefined}
                  onClick={() => onToggleComparada(item.serie)}
                >
                  {active
                    ? <span aria-hidden="true" className="iusia-chart-dot-chip" style={{ background: TONE_COLORS[item.tone] }} />
                    : <Plus aria-hidden="true" size={13} strokeWidth={2.2} />}
                  <span>{item.nombre}</span>
                </button>
              )
            })}
        </div>
      </div>

      {comparadas.length > 1 && (
        <p id="indices-metrica-motivo" className="m-0 text-xs text-slate-600">
          Con tres series o más se compara la variación mensual, porque los niveles tienen bases distintas. Para volver al nivel, quitá una.
        </p>
      )}
      {anyExtraPending && (
        <p role="status" className="m-0 text-xs text-slate-600">Cargando serie para comparar…</p>
      )}
      {failedExtras.length > 0 && (
        <p role="status" className="m-0 text-xs text-danger">
          No se pudo cargar para comparar: {failedExtras.join(', ')}.
        </p>
      )}
      {aligned && aligned.missingOverlap.length > 0 && (
        <p role="status" className="m-0 text-xs text-slate-600">
          En este rango ({formatPeriodo(enRango[0].periodo)} a {formatPeriodo(enRango[enRango.length - 1].periodo)}) no hay períodos superpuestos para {aligned.missingOverlap.join(', ')}. Probá «Toda la serie» en el selector de período.
        </p>
      )}

      {showBars ? (
        <InteractiveBarChart
          mode="divergent"
          items={singleVariationBars}
          formatValue={formatPercent}
          ariaLabel={`Variación mensual porcentual de ${elegida.nombre}. Usá las flechas para recorrer los períodos.`}
          legend={[{ label: `${elegida.nombre} (variación mensual)`, tone: elegida.tone }]}
          chartKey={`bar-${seriePrincipal}-${meses}`}
        />
      ) : aligned ? (
        <InteractiveLineChart
          periods={aligned.periods}
          series={lineSeries}
          dualAxis={allowDualLevel && effectiveMetrica === 'nivel' && lineSeries.length === 2}
          zeroBaseline={effectiveMetrica === 'variacion'}
          ariaLabel={`Gráfico comparativo de ${lineSeries.map((s) => s.label).join(' y ')}. Usá las flechas para recorrer los períodos.`}
          chartKey={`line-${seriePrincipal}-${activeExtras.join(',')}-${meses}-${effectiveMetrica}`}
          tooltipExtras={!isComparing && effectiveMetrica === 'nivel'
            ? (idx) => {
                const v = enRango[idx]?.variacion_mensual
                return v !== undefined ? [{ label: 'Variación del mes', value: formatPercent(v) }] : []
              }
            : undefined}
        />
      ) : null}
    </div>
  )
}

/**
 * Índices oficiales (DESIGN.md §11.14): las series con que calcula el motor, con su fuente, para explicar de dónde
 * sale un coeficiente. Muestra los valores y las variaciones tal como los devuelve `GET /v1/indices/{serie}`, y
 * permite superponer series para compararlas bajo demanda.
 */
export function IndicesPage() {
  const [serie, setSerie] = useState<Serie>('ipc')
  const [meses, setMeses] = useState<number>(24)
  const [comparadas, setComparadas] = useState<Serie[]>([])
  const [metrica, setMetrica] = useState<Metrica>('nivel')
  const [todas, setTodas] = useState(false)
  const grupo = useId()

  useEffect(() => setTodas(false), [serie, meses])

  const consulta = useQuery({
    queryKey: ['indice', serie],
    queryFn: ({ signal }) => pedirSerie(serie, signal),
    staleTime: 10 * 60 * 1000,
    retry: false,
  })

  const extraQueries = useQueries({
    queries: comparadas.map((extraSerie) => ({
      queryKey: ['indice', extraSerie],
      queryFn: ({ signal }: { signal: AbortSignal }) => pedirSerie(extraSerie, signal),
      staleTime: 10 * 60 * 1000,
      retry: false,
    })),
  })

  const extrasBySerie = useMemo(() => {
    const out: Partial<Record<Serie, { data?: SerieDeIndice; isPending: boolean; isError: boolean }>> = {}
    comparadas.forEach((s, index) => {
      const q = extraQueries[index]
      if (q) out[s] = { data: q.data, isPending: q.isPending, isError: q.isError }
    })
    return out
  }, [comparadas, extraQueries])

  function selectMainSerie(next: Serie) {
    setSerie(next)
    setComparadas((current) => current.filter((s) => s !== next))
  }

  function toggleComparada(target: Serie) {
    setComparadas((current) => {
      const exists = current.includes(target)
      const next = exists ? current.filter((s) => s !== target) : [...current, target]
      if (current.length === 0 && next.length > 0) setMetrica('variacion')
      else if (next.length === 0 && current.length > 0) setMetrica('nivel')
      return next
    })
  }

  const elegida = SERIES_BY_KEY[serie]
  const datos = consulta.data
  const enRango = useMemo(() => (datos ? (meses ? datos.puntos.slice(-meses) : datos.puntos) : []), [datos, meses])
  const filas = useMemo(() => [...enRango].reverse(), [enRango])
  const ultimo = datos?.puntos.at(-1)
  const visibles = todas ? filas : filas.slice(0, VISIBLES)

  return (
    <div className="indices grid min-w-0 gap-6">
      <PageHeader icon={TrendingUp} title="Índices oficiales" vineta="abaco">
        Las series con que calcula Iusia, con su fuente: para explicar de dónde sale un coeficiente o una movilidad.
      </PageHeader>

      <div className="indices-controles">
        <div role="group" aria-labelledby={`${grupo}-serie`} className="segmented-group indices-series">
          <span id={`${grupo}-serie`} className="visually-hidden">Serie</span>
          {series.map((item) => (
            <button key={item.serie} type="button" aria-pressed={serie === item.serie} className="segmented-btn"
              onClick={() => selectMainSerie(item.serie)}>
              {item.nombre}
            </button>
          ))}
        </div>
        <label className="indices-rango">
          <span className="text-sm font-semibold text-slate-800">Período</span>
          <div className="campo-desplegable min-w-44">
            <select value={meses} onChange={(event) => setMeses(Number(event.target.value))} className="wizard-control min-h-11 w-full min-w-0 rounded-md border px-3 py-2 text-base">
              {RANGOS.map((rango) => <option key={rango.meses} value={rango.meses}>{rango.etiqueta}</option>)}
            </select>
            <ChevronDown aria-hidden="true" size={17} className="campo-desplegable-chevron" />
          </div>
        </label>
      </div>

      {consulta.isPending && <p role="status" className="m-0 text-slate-700">Leyendo la serie…</p>}
      {consulta.isError && <p role="alert" className="callout-banner is-danger m-0">{consulta.error.message}</p>}

      {datos && ultimo && (
        <>
          <section aria-labelledby="indices-resumen" className="surface indices-resumen">
            <div className="grid gap-1">
              <h2 id="indices-resumen" className="surface-heading m-0">{datos.descripcion}</h2>
              <p className="m-0 text-sm text-slate-700">{elegida.usa}</p>
              {datos.nota && <p className="m-0 text-sm text-slate-700 prose-measure">{datos.nota}</p>}
            </div>
            <dl className="indices-datos m-0">
              <div><dt>Último dato</dt><dd><span className="tabular-amount">{formatDecimal(ultimo.valor)}</span> <span className="text-sm text-slate-600">· {formatPeriodo(ultimo.periodo)}</span></dd></div>
              {ultimo.variacion_mensual && <div><dt>Variación del mes</dt><dd className="tabular-amount">{formatDecimal(ultimo.variacion_mensual)} %</dd></div>}
              <div><dt>Cobertura</dt><dd>{formatPeriodo(datos.puntos[0].periodo)} a {formatPeriodo(ultimo.periodo)}</dd></div>
              <div><dt>Unidad</dt><dd>{datos.unidad}</dd></div>
              <div className="indices-fuente">
                <dt>Fuente</dt>
                <dd>
                  {datos.fuente_url
                    ? <a href={datos.fuente_url} target="_blank" rel="noreferrer" className="text-link underline">{datos.fuente}<ExternalLink aria-hidden="true" size={13} className="ms-1 inline align-baseline" /></a>
                    : datos.fuente}
                </dd>
              </div>
            </dl>
            <IndicesGraficoPanel
              seriePrincipal={serie}
              enRango={enRango}
              comparadas={comparadas}
              extras={extrasBySerie}
              meses={meses}
              metrica={metrica}
              onMetrica={setMetrica}
              onToggleComparada={toggleComparada}
            />
          </section>

          <section aria-labelledby="indices-tabla" className="surface grid gap-3 p-4 sm:p-6">
            <h2 id="indices-tabla" className="surface-heading m-0">Mes por mes</h2>
            <div className="data-table-wrap">
              <table className="data-table indices-tabla" aria-labelledby="indices-tabla">
                <thead>
                  <tr>
                    <th scope="col">Período</th>
                    <th scope="col" className="text-right">Valor</th>
                    <th scope="col" className="text-right">Variación mensual</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((punto) => (
                    <tr key={punto.periodo}>
                      <th scope="row">{formatPeriodo(punto.periodo)}</th>
                      <td className="text-right tabular-amount">{formatDecimal(punto.valor)}</td>
                      <td className="text-right tabular-amount">{punto.variacion_mensual ? `${formatDecimal(punto.variacion_mensual)} %` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filas.length > VISIBLES && (
              <button type="button" className="inicio-secundario justify-self-start" aria-expanded={todas} onClick={() => setTodas(!todas)}>
                {todas ? 'Ver los últimos 12 meses' : `Ver los ${filas.length} meses`}
              </button>
            )}
          </section>
        </>
      )}
    </div>
  )
}
