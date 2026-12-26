import '../../../styles/graficos.css'
import { useEffect, useId, useMemo, useState } from 'react'
import { formatMesLargo, formatPeriodo } from '../../../lib/format'
import { useEnlaceDeMeses, useMesLeido } from '../../../lib/mesLeido'
import { PlumaLectora } from '../PlumaDibujo'
import {
  dataMinMax,
  parsePlotNumber,
  STROKE_DASH,
  TONE_COLORS,
  useChartInteraction,
  type ChartTone,
  type Point2D,
  type StrokePattern,
} from './chartUtils'
import { areaSuave, bandaSuave, lineaSuave, marcasDeEscala, marcasDeMeses } from './escala'
import { Lectura } from './Lectura'
import { EjeDeMeses, Hitos, Renglones } from './Plano'
import { Regleta } from './Regleta'
import { useTrazo } from './useTrazo'
import { MESES_PARA_ACERCAR, useVentana } from './useVentana'

export interface LineSeries {
  id: string
  label: string
  shortLabel?: string
  tone: ChartTone
  pattern?: StrokePattern
  values: readonly (string | undefined)[]
  formatValue: (raw: string) => string
  area?: boolean
  highlights?: readonly (string | undefined)[]
}

export interface ChartZone {
  fromIndex: number
  toIndex: number
  label: string
  tone?: 'muted' | 'amber'
}

export interface ChartMarker {
  index: number
  label: string
  tone?: ChartTone
}

export interface TooltipExtraRow {
  label: string
  value: string
  tone?: ChartTone
}

export interface InteractiveLineChartProps {
  periods: readonly string[]
  series: readonly LineSeries[]
  /** Dos series con unidades distintas van una debajo de la otra, cada una con su escala: nunca dos escalas en el mismo plano. */
  separadas?: boolean
  gapBetween?: readonly [string, string]
  zones?: readonly ChartZone[]
  markers?: readonly ChartMarker[]
  tooltipExtras?: (index: number) => readonly TooltipExtraRow[]
  ariaLabel: string
  heightClass?: string
  legendInteractive?: boolean
  chartKey?: string
}

const PAD = { top: 40, right: 20, bottom: 44 }
/** Aire entre dos planos, uno debajo del otro. */
const ENTRE_PLANOS = 34

export function InteractiveLineChart({
  periods,
  series,
  separadas = false,
  gapBetween,
  zones = [],
  markers = [],
  tooltipExtras,
  ariaLabel,
  heightClass,
  legendInteractive = true,
  chartKey,
}: InteractiveLineChartProps) {
  const gradPrefix = useId().replace(/:/g, '')
  const [focusedSeries, setFocusedSeries] = useState<string | null>(null)
  const count = periods.length
  const { vista, elegida, entera, ir } = useVentana(count, chartKey)
  const enlace = useEnlaceDeMeses()
  const externo = useMesLeido()
  const [ancho, setAncho] = useState(720)
  const angosto = ancho < 520
  const izquierda = angosto ? 12 : 82
  const { containerRef, viewWidth, viewHeight, hoverIndex, handlers } = useChartInteraction(count, izquierda, PAD.right, {
    ...vista, onElegir: enlace ? (i) => enlace.fijar(periods[i]) : undefined,
  })
  useEffect(() => setAncho(viewWidth), [viewWidth])

  // Lo que se recorre acá se marca en la planilla.
  useEffect(() => {
    if (!enlace) return
    if (hoverIndex !== undefined) enlace.mirar(periods[hoverIndex], 'grafico')
    else if (enlace.leer().origen === 'grafico') enlace.mirar(undefined, undefined)
  }, [enlace, hoverIndex, periods])

  const doble = separadas && series.length === 2

  const planos = useMemo(() => {
    const grupos = doble ? series.map((s) => [s]) : [series]
    // La escala es la de lo que se ve: al acercarse, la línea ocupa la lámina.
    const [desde, hasta] = [Math.floor(vista.a), Math.ceil(vista.b)]
    return grupos.flatMap((grupo) => {
      const visibles = dataMinMax(grupo.flatMap((s) => s.values.slice(desde, hasta + 1))) ?? dataMinMax(grupo.flatMap((s) => s.values))
      if (!visibles) return []
      const holgura = (visibles.maxPos - visibles.minPos || Math.abs(visibles.maxPos) || 1) * 0.04
      const piso = visibles.minPos >= 0 ? Math.max(0, visibles.minPos - holgura) : visibles.minPos - holgura
      const marcas = marcasDeEscala(piso, visibles.maxPos + holgura, doble ? 2 : 4)
      return [{ grupo, marcas, min: Math.min(marcas[0]!, piso), max: Math.max(marcas.at(-1)!, visibles.maxPos) }]
    })
  }, [series, doble, vista.a, vista.b])

  const geometry = useMemo(() => {
    if (planos.length === 0 || count === 0) return null
    const plotW = Math.max(1, viewWidth - izquierda - PAD.right)
    const alto = Math.max(1, viewHeight - PAD.top - PAD.bottom - ENTRE_PLANOS * (planos.length - 1)) / planos.length
    const ancho = vista.b - vista.a
    const xAt = (index: number) => izquierda + (ancho <= 0 ? plotW / 2 : ((index - vista.a) / ancho) * plotW)
    const armados = planos.map(({ grupo, marcas, min, max }, orden) => {
      const arriba = PAD.top + orden * (alto + ENTRE_PLANOS)
      const yAt = (valor: number) => arriba + ((max - valor) / (max - min || 1)) * alto
      const mapped = grupo.map((item) => {
        const coords: (Point2D | null)[] = item.values.map((raw, i) => {
          const num = parsePlotNumber(raw)
          return num === null ? null : { x: xAt(i), y: yAt(num) }
        })
        let lastIndex = Math.min(count - 1, Math.ceil(vista.b))
        while (lastIndex >= 0 && !coords[lastIndex]) lastIndex -= 1
        return {
          ...item, coords, lastIndex,
          linePath: lineaSuave(coords),
          areaPath: item.area || doble ? areaSuave(coords, arriba + alto) : '',
        }
      })
      return { mapped, marcas, yAt, arriba, abajo: arriba + alto, formato: grupo[0]!.formatValue }
    })
    const todas = armados.flatMap(({ mapped }) => mapped)
    const [una, otra] = gapBetween && !doble ? gapBetween.map((id) => todas.find((s) => s.id === id)) : []
    return {
      plotW, xAt, armados, mapped: todas,
      gapPath: una && otra ? bandaSuave(una.coords, otra.coords) : '',
      gapColor: una ? TONE_COLORS[una.tone] : TONE_COLORS.judicial,
      abajo: armados.at(-1)!.abajo,
    }
  }, [planos, count, viewWidth, viewHeight, izquierda, vista.a, vista.b, gapBetween, doble])

  const trazo = useTrazo(chartKey, geometry?.mapped[0]?.coords ?? [])

  if (!geometry) return null

  const enVista = (i: number) => i >= Math.floor(vista.a) && i <= Math.ceil(vista.b)
  const propio = hoverIndex !== undefined && hoverIndex >= 0 && hoverIndex < count ? hoverIndex : undefined
  const deLaPlanilla = externo.origen === 'planilla' && externo.mes ? periods.indexOf(externo.mes) : -1
  const fijo = externo.fijo ? periods.indexOf(externo.fijo) : -1
  const activeIndex = propio ?? (deLaPlanilla >= 0 ? deLaPlanilla : fijo >= 0 ? fijo : undefined)
  const activeX = activeIndex !== undefined && enVista(activeIndex) ? geometry.xAt(activeIndex) : undefined
  const recorte = { x: izquierda - 6, width: geometry.plotW + 12 }

  const readout = propio !== undefined
    ? `${formatPeriodo(periods[propio]!)}: ${series
        .map((s) => {
          const val = s.values[propio]
          return val !== undefined ? `${s.shortLabel ?? s.label} ${s.formatValue(val)}` : null
        })
        .filter(Boolean)
        .join(', ')}`
    : ''

  // Sin nada elegido, la lectura es la del último punto a la vista.
  const leido = activeIndex ?? Math.min(count - 1, Math.max(...geometry.mapped.map((s) => s.lastIndex)))
  const leer = (i: number) => ({
    valores: series.flatMap((s) => {
      const raw = s.values[i]
      return raw === undefined ? [] : [{ id: s.id, rotulo: s.shortLabel ?? s.label, texto: s.formatValue(raw), color: TONE_COLORS[s.tone], trazo: s.pattern }]
    }),
    extras: tooltipExtras?.(i) ?? [],
  })
  const conDestacados = geometry.mapped.some((s) => s.highlights?.some(Boolean))

  return (
    <div className="iusia-chart-frame grid min-w-0 gap-3">
      {leido >= 0 && <Lectura titulo={<time dateTime={periods[leido]}>{formatMesLargo(periods[leido]!)}</time>} {...leer(leido)}
        fijo={activeIndex !== undefined && activeIndex === fijo} clave={chartKey ?? ''} puntos={() => periods.map((_, i) => leer(i))} />}
      <div
        ref={containerRef}
        className="mobility-chart iusia-chart-canvas"
        role="group"
        tabIndex={0}
        aria-label={ariaLabel}
        {...handlers}
      >
        <svg
          key={chartKey}
          viewBox={`0 0 ${viewWidth} ${viewHeight}`}
          className={`iusia-chart-svg ${heightClass ?? (doble ? 'h-96 lg:h-[28rem]' : 'h-64 sm:h-72 lg:h-80')} w-full min-w-0 select-none`}
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <clipPath id={`${gradPrefix}-plano`}><rect {...recorte} y={0} height={viewHeight} /></clipPath>
            <pattern id={`${gradPrefix}-rayado`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-52)">
              <rect width="7" height="7" style={{ fill: geometry.gapColor }} fillOpacity={0.12} />
              <rect width="2.4" height="7" style={{ fill: geometry.gapColor }} fillOpacity={0.6} />
            </pattern>
            {geometry.mapped.map((s) => s.areaPath && (
              <linearGradient key={s.id} id={`${gradPrefix}-${s.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopOpacity="0.42" style={{ stopColor: TONE_COLORS[s.tone] }} />
                <stop offset="100%" stopOpacity="0" style={{ stopColor: TONE_COLORS[s.tone] }} />
              </linearGradient>
            ))}
          </defs>

          {/* Zonas sombreadas (ej. períodos prescriptos) */}
          <g clipPath={`url(#${gradPrefix}-plano)`}>
            {zones.map((zone) => {
              const from = Math.max(0, Math.min(count - 1, zone.fromIndex))
              const to = Math.max(from, Math.min(count - 1, zone.toIndex))
              const x1 = geometry.xAt(from)
              const width = Math.max(6, geometry.xAt(Math.min(count - 1, to + 0.5)) - x1)
              return (
                <g key={`${zone.label}-${from}`}>
                  <rect x={x1} y={PAD.top} width={width} height={geometry.abajo - PAD.top} rx={3}
                    className={zone.tone === 'amber' ? 'iusia-chart-zone is-amber' : 'iusia-chart-zone'} />
                  {width >= 78 && <text x={Math.max(x1, izquierda) + 10} y={geometry.abajo - 10} className="iusia-chart-zone-label">{zone.label}</text>}
                </g>
              )
            })}
          </g>

          {geometry.armados.map(({ marcas, yAt, formato, arriba, mapped }) => (
            <g key={arriba}>
              <Renglones marcas={marcas} y={yAt} x1={izquierda} x2={viewWidth - PAD.right} angosto={angosto} formato={formato} />
              {doble && <text x={viewWidth - PAD.right} y={arriba - 12} textAnchor="end" className="iusia-chart-marker-label">{mapped[0]!.label}</text>}
            </g>
          ))}
          <EjeDeMeses marcas={marcasDeMeses(periods, vista.a, vista.b, geometry.plotW)} x={geometry.xAt} y={geometry.abajo + 20} />
          <Hitos hitos={markers} x={geometry.xAt} arriba={PAD.top} abajo={geometry.abajo} izquierda={izquierda} derecha={viewWidth - PAD.right} />

          {/* Capa animada de trazos y área */}
          <g clipPath={`url(#${gradPrefix}-plano)`}>
            <g ref={trazo} className="iusia-chart-draw">
              {geometry.gapPath && <path d={geometry.gapPath} className="iusia-chart-brecha" fill={`url(#${gradPrefix}-rayado)`} />}
              {geometry.mapped.map((s) => s.areaPath && (
                <path key={`area-${s.id}`} d={s.areaPath} fill={`url(#${gradPrefix}-${s.id})`}
                  style={{ opacity: focusedSeries && focusedSeries !== s.id ? 0.25 : 1 }} className="iusia-chart-series-fade iusia-chart-area" />
              ))}
              {geometry.mapped.map((s) => (
                <path key={`line-${s.id}`} d={s.linePath} fill="none"
                  style={{ stroke: TONE_COLORS[s.tone], opacity: focusedSeries !== null && focusedSeries !== s.id ? 0.22 : 1 }}
                  strokeWidth={focusedSeries === s.id ? 3.6 : 2.8} strokeLinecap="round" strokeLinejoin="round"
                  strokeDasharray={STROKE_DASH[s.pattern ?? 'solid']} className="iusia-chart-series-fade" />
              ))}
              {/* Puntos destacados (topes o mínimo garantizado) */}
              {geometry.mapped.flatMap((s) => (s.highlights ?? []).map((note, idx) => {
                const pt = s.coords[idx]
                return note && pt && (
                  <circle key={`hi-${s.id}-${idx}`} cx={pt.x} cy={pt.y} r={3.4} strokeWidth={1.5}
                    style={{ fill: TONE_COLORS.amber, stroke: 'var(--lamina-fondo)', opacity: focusedSeries !== null && focusedSeries !== s.id ? 0.22 : 1 }} />
                )
              }))}
            </g>
          </g>

          {activeX !== undefined && (
            <line x1={Math.round(activeX) + 0.5} y1={PAD.top - 6} x2={Math.round(activeX) + 0.5} y2={geometry.abajo} className="iusia-chart-crosshair" data-fijo={activeIndex === fijo || undefined} />
          )}
          {geometry.mapped.map((s) => {
            const pt = s.coords[activeIndex ?? s.lastIndex]
            if (!pt || (activeIndex !== undefined && activeX === undefined)) return null
            const radius = activeIndex !== undefined ? 5.6 : 4.6
            const estilo = { fill: 'var(--lamina-fondo)', stroke: TONE_COLORS[s.tone] }
            return s.pattern === 'dashed'
              ? <rect key={`dot-${s.id}`} x={pt.x - radius + 0.5} y={pt.y - radius + 0.5} width={(radius - 0.5) * 2} height={(radius - 0.5) * 2} rx={1.5} style={estilo} strokeWidth={2.5} />
              : <circle key={`dot-${s.id}`} cx={pt.x} cy={pt.y} r={radius} style={estilo} strokeWidth={2.5} />
          })}
          {activeX !== undefined && geometry.mapped[0]?.coords[activeIndex!] && (
            <PlumaLectora x={geometry.mapped[0].coords[activeIndex!]!.x} y={geometry.mapped[0].coords[activeIndex!]!.y} />
          )}
        </svg>
        <p className="visually-hidden" aria-live="polite">{readout}</p>
      </div>

      {count >= MESES_PARA_ACERCAR && (
        <Regleta periodos={periods} valores={series[0]!.values.map(parsePlotNumber)} ventana={elegida} entera={entera} onIr={ir} />
      )}

      {/* Leyenda interactiva */}
      {(series.length > 1 || zones.length > 0 || conDestacados) && (
        <ul role="list" className="iusia-chart-legend">
          {series.map((s) => {
            const interactive = legendInteractive && series.length > 1
            return (
              <li
                key={s.id}
                className={`iusia-chart-legend-item ${interactive ? 'is-interactive' : ''}`}
                data-dimmed={focusedSeries !== null && focusedSeries !== s.id || undefined}
                onMouseEnter={interactive ? () => setFocusedSeries(s.id) : undefined}
                onMouseLeave={interactive ? () => setFocusedSeries(null) : undefined}
              >
                <span aria-hidden="true" className={`iusia-chart-swatch ${s.pattern && s.pattern !== 'solid' ? `is-${s.pattern}` : ''}`} style={{ borderColor: TONE_COLORS[s.tone] }} />
                <span>{s.label}</span>
              </li>
            )
          })}
          {[...new Set(zones.map((z) => z.label))].map((nombre) => (
            <li key={`zone-leg-${nombre}`} className="iusia-chart-legend-item">
              <span aria-hidden="true" className="iusia-chart-zone-chip" />
              <span>{nombre}</span>
            </li>
          ))}
          {conDestacados && (
            <li className="iusia-chart-legend-item">
              <span aria-hidden="true" className="iusia-chart-dot-chip" style={{ background: TONE_COLORS.amber }} />
              <span>Tope o mínimo aplicado</span>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
