import '../../../styles/graficos.css'
import { useEffect, useId, useMemo, useState } from 'react'
import { formatMesLargo } from '../../../lib/format'
import { useEnlaceDeMeses, useMesLeido } from '../../../lib/mesLeido'
import { useEntrada } from '../../../lib/useEntrada'
import { PlumaLectora } from '../PlumaDibujo'
import { dataMinMax, parsePlotNumber, TONE_COLORS, useChartInteraction, type ChartTone } from './chartUtils'
import { marcasDeEscala, marcasDeMeses } from './escala'
import { Lectura } from './Lectura'
import { EjeDeMeses, Hitos, Renglones } from './Plano'
import { Regleta } from './Regleta'
import { MESES_PARA_ACERCAR, useVentana } from './useVentana'

export interface BarSegment {
  label: string
  value: string
  tone: ChartTone
  /** Rayada como en la presentación: se separa de la otra parte también en una fotocopia. */
  tramada?: boolean
}

export interface BarItem {
  /** El período, `AAAA-MM`. */
  id: string
  label: string
  value?: string
  segments?: readonly BarSegment[]
  totalValue?: string
  status?: 'default' | 'muted'
  tooltipRows?: readonly { label: string; value: string }[]
}

export interface InteractiveBarChartProps {
  mode: 'divergent' | 'stacked'
  items: readonly BarItem[]
  formatValue: (raw: string) => string
  cutoffIndex?: number
  cutoffLabel?: string
  legend?: readonly { label: string; tone: ChartTone; muted?: boolean; tramada?: boolean }[]
  ariaLabel: string
  heightClass?: string
  chartKey?: string
}

const PAD = { top: 40, right: 20, bottom: 44 }

/** Una columna con la punta redonda y el pie derecho sobre el cero. */
function columna(x: number, ancho: number, desde: number, hasta: number) {
  const alto = Math.abs(hasta - desde)
  const r = Math.min(5, ancho / 2, alto)
  const hacia = hasta < desde ? 1 : -1
  return `M${x.toFixed(1)},${desde.toFixed(1)} V${(hasta + r * hacia).toFixed(1)} Q${x.toFixed(1)},${hasta.toFixed(1)} ${(x + r).toFixed(1)},${hasta.toFixed(1)} H${(x + ancho - r).toFixed(1)} Q${(x + ancho).toFixed(1)},${hasta.toFixed(1)} ${(x + ancho).toFixed(1)},${(hasta + r * hacia).toFixed(1)} V${desde.toFixed(1)} Z`
}

export function InteractiveBarChart({
  mode,
  items,
  formatValue,
  cutoffIndex,
  cutoffLabel,
  legend = [],
  ariaLabel,
  heightClass = 'h-64 sm:h-72 lg:h-80',
  chartKey,
}: InteractiveBarChartProps) {
  const prefijo = useId().replace(/:/g, '')
  const count = items.length
  const periodos = useMemo(() => items.map(({ id }) => id), [items])
  const { vista, elegida, entera, ir } = useVentana(count, chartKey)
  const enlace = useEnlaceDeMeses()
  const externo = useMesLeido()
  const [ancho, setAncho] = useState(720)
  const angosto = ancho < 520
  const izquierda = angosto ? 12 : 82
  const { containerRef, viewWidth, viewHeight, hoverIndex, handlers } = useChartInteraction(count, izquierda, PAD.right, {
    ...vista, columnas: true, onElegir: enlace ? (i) => enlace.fijar(periodos[i]) : undefined,
  })
  useEffect(() => setAncho(viewWidth), [viewWidth])
  useEffect(() => {
    if (!enlace) return
    if (hoverIndex !== undefined) enlace.mirar(periodos[hoverIndex], 'grafico')
    else if (enlace.leer().origen === 'grafico') enlace.mirar(undefined, undefined)
  }, [enlace, hoverIndex, periodos])

  const escala = useMemo(() => {
    const visibles = items.slice(Math.floor(vista.a), Math.ceil(vista.b) + 1)
    const limites = dataMinMax(visibles.map((item) => (mode === 'divergent' ? item.value : item.totalValue)))
    if (!limites) return null
    const marcas = marcasDeEscala(Math.min(0, limites.minPos), Math.max(0, limites.maxPos) || 1)
    return { marcas, min: marcas[0]!, max: marcas.at(-1)! }
  }, [items, mode, vista.a, vista.b])

  const geometry = useMemo(() => {
    if (!escala || count === 0) return null
    const plotW = Math.max(1, viewWidth - izquierda - PAD.right)
    const abajo = viewHeight - PAD.bottom
    const yAt = (valor: number) => PAD.top + ((escala.max - valor) / (escala.max - escala.min || 1)) * (abajo - PAD.top)
    const lugar = plotW / (vista.b - vista.a + 1)
    const xAt = (i: number) => izquierda + (i - vista.a + 0.5) * lugar
    const anchoDeBarra = Math.max(2, Math.min(44, lugar * 0.74))
    const cero = yAt(0)
    const barras = items.map((item, i) => {
      const cx = xAt(i)
      const valor = parsePlotNumber(item.value) ?? 0
      let pie = 0
      const partes = mode === 'divergent'
        ? [{ tone: (valor >= 0 ? 'official' : 'amber') as ChartTone, tramada: false, desde: cero, hasta: yAt(valor) }]
        : (item.segments ?? []).flatMap(({ value, tone, tramada = false }) => {
            const alto = Math.max(0, parsePlotNumber(value) ?? 0)
            const desde = yAt(pie) - (pie > 0 ? 2 : 0)
            pie += alto
            return alto > 0 && desde - yAt(pie) > 0.4 ? [{ tone, tramada, desde, hasta: yAt(pie) }] : []
          })
      return { item, cx, x: cx - anchoDeBarra / 2, valor, partes, punta: Math.min(cero, ...partes.map(({ hasta }) => hasta)) }
    })
    return { plotW, abajo, yAt, xAt, lugar, anchoDeBarra, cero, barras }
  }, [escala, count, items, mode, viewWidth, viewHeight, izquierda, vista.a, vista.b])

  const barras = useEntrada<SVGGElement>(chartKey)

  if (!escala || !geometry) return null

  const propio = hoverIndex !== undefined && hoverIndex >= 0 && hoverIndex < count ? hoverIndex : undefined
  const deLaPlanilla = externo.origen === 'planilla' && externo.mes ? periodos.indexOf(externo.mes) : -1
  const fijo = externo.fijo ? periodos.indexOf(externo.fijo) : -1
  const activeIndex = propio ?? (deLaPlanilla >= 0 ? deLaPlanilla : fijo >= 0 ? fijo : undefined)
  const activa = activeIndex !== undefined ? geometry.barras[activeIndex] : undefined
  const aLaVista = activeIndex !== undefined && activeIndex >= Math.floor(vista.a) && activeIndex <= Math.ceil(vista.b)

  const leidaPropia = propio !== undefined ? items[propio]! : undefined
  const readout = leidaPropia ? `${leidaPropia.label}: ${formatValue((mode === 'divergent' ? leidaPropia.value : leidaPropia.totalValue) ?? '0')}` : ''

  // Sin nada elegido, la lectura es la de la última barra a la vista.
  const leida = items[activeIndex ?? Math.min(count - 1, Math.ceil(vista.b))]!
  const leer = (item: BarItem) => ({
    valores: mode === 'divergent'
      ? item.value === undefined ? [] : [{ id: 'valor', rotulo: 'Valor', texto: formatValue(item.value), color: TONE_COLORS.official }]
      : [
          ...(item.totalValue === undefined ? [] : [{ id: 'total', rotulo: 'Total del mes', texto: formatValue(item.totalValue), color: 'transparent' }]),
          ...(item.segments ?? []).map((seg) => ({ id: seg.label, rotulo: seg.label, texto: formatValue(seg.value), color: TONE_COLORS[seg.tone] })),
        ],
    extras: item.tooltipRows ?? [],
  })
  const tonos = [...new Set(geometry.barras.flatMap(({ partes }) => partes.map(({ tone }) => tone)))]

  return (
    <div className="iusia-chart-frame grid min-w-0 gap-3">
      <Lectura titulo={formatMesLargo(leida.id)} {...leer(leida)} fijo={activeIndex !== undefined && activeIndex === fijo} clave={chartKey ?? ''} puntos={() => items.map(leer)} />
      <div ref={containerRef} className="mobility-chart iusia-chart-canvas" role="group" tabIndex={0} aria-label={ariaLabel} {...handlers}>
        <svg key={chartKey} viewBox={`0 0 ${viewWidth} ${viewHeight}`} className={`iusia-chart-svg ${heightClass} w-full min-w-0 select-none`} aria-hidden="true" focusable="false">
          <defs>
            <clipPath id={`${prefijo}-plano`}><rect x={izquierda - 2} y={0} width={geometry.plotW + 4} height={viewHeight} /></clipPath>
            {tonos.map((tone) => (
              <pattern key={tone} id={`${prefijo}-${tone}`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-52)">
                <rect width="7" height="7" style={{ fill: TONE_COLORS[tone] }} fillOpacity={0.3} />
                <rect width="3" height="7" style={{ fill: TONE_COLORS[tone] }} />
              </pattern>
            ))}
          </defs>
          <Renglones marcas={escala.marcas} y={geometry.yAt} x1={izquierda} x2={viewWidth - PAD.right} angosto={angosto} formato={formatValue} />
          <EjeDeMeses marcas={marcasDeMeses(periodos, vista.a, vista.b, geometry.plotW)} x={geometry.xAt} y={geometry.abajo + 20} />
          {cutoffIndex !== undefined && cutoffIndex >= 0 && cutoffIndex < count && (
            <Hitos hitos={[{ index: cutoffIndex - 0.5, label: cutoffLabel ?? '' }]} x={geometry.xAt} arriba={PAD.top} abajo={geometry.abajo} izquierda={izquierda} derecha={viewWidth - PAD.right} />
          )}
          {activa && aLaVista && (
            <rect x={activa.cx - geometry.lugar / 2} y={PAD.top - 6} width={geometry.lugar} height={geometry.abajo - PAD.top + 6} rx={4} className="iusia-chart-hover-band" />
          )}
          <g clipPath={`url(#${prefijo}-plano)`}>
            <g ref={barras} key={chartKey} className="iusia-chart-bars-enter">
              {geometry.barras.map((barra, i) => (
                <g key={barra.item.id} className="iusia-chart-bar" data-baja={barra.valor < 0 || undefined}
                  style={{ animationDelay: `${Math.min(i * 26, 560)}ms`, opacity: barra.item.status === 'muted' ? 0.34 : activeIndex !== undefined && activeIndex !== i ? 0.55 : 1 }}>
                  {barra.partes.map(({ tone, tramada, desde, hasta }, j) => (
                    <path key={j} d={j === barra.partes.length - 1 ? columna(barra.x, geometry.anchoDeBarra, desde, hasta) : `M${barra.x.toFixed(1)},${desde.toFixed(1)} h${geometry.anchoDeBarra.toFixed(1)} V${hasta.toFixed(1)} h-${geometry.anchoDeBarra.toFixed(1)} Z`}
                      style={{ fill: tramada ? `url(#${prefijo}-${tone})` : TONE_COLORS[tone] }} />
                  ))}
                </g>
              ))}
            </g>
          </g>
          {activa && aLaVista && <PlumaLectora x={activa.cx} y={activa.punta} />}
        </svg>
        <p className="visually-hidden" aria-live="polite">{readout}</p>
      </div>

      {count >= MESES_PARA_ACERCAR && (
        <Regleta periodos={periodos} valores={items.map((item) => parsePlotNumber(mode === 'divergent' ? item.value : item.totalValue))} ventana={elegida} entera={entera} onIr={ir} />
      )}

      {legend.length > 1 && (
        <ul role="list" className="iusia-chart-legend">
          {legend.map((entry) => (
            <li key={entry.label} className="iusia-chart-legend-item">
              <span aria-hidden="true" className="iusia-chart-swatch-box" data-tramada={entry.tramada || undefined}
                style={{ backgroundColor: TONE_COLORS[entry.tone], opacity: entry.muted ? 0.4 : 1 }} />
              <span>{entry.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
