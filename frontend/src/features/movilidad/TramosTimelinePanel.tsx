import { AlertTriangle, CalendarRange, Repeat2 } from 'lucide-react'
import { useMemo } from 'react'
import { StatusPill } from '../../components/ui/StatusPill'
import type { CourtIntervalRow } from '../../lib/courtIntervals'
import { formatPeriodo } from '../../lib/format'
import { construirLineaTemporalTramos, type SegmentoTimeline, type VentanaTemporal } from './tramosTimeline'

function rangoTexto(desde: string, hasta: string): string {
  return desde === hasta ? formatPeriodo(desde) : `${formatPeriodo(desde)} – ${formatPeriodo(hasta)}`
}

function claseBarra(tipo: SegmentoTimeline['tipo']): string {
  switch (tipo) {
    case 'sentencia': return 'bg-judicial'
    case 'legal_automatico': return 'bg-official'
    case 'solapado': return 'bg-danger'
    case 'sin_tabla': return 'bg-warning'
  }
}

function tonoOrigen(segmento: SegmentoTimeline): 'judicial' | 'official' | 'warning' | 'prescribed' {
  if (segmento.tipo === 'solapado' || segmento.tipo === 'sin_tabla' || segmento.fueraDeVigenciaNoRecalculable) {
    return 'warning'
  }
  return segmento.tipo === 'sentencia' ? 'judicial' : 'official'
}

/**
 * Vista previa de vigencias, intervalos automáticos de movilidad legal, repeticiones de fórmulas (B24),
 * huecos sin tabla (< 04/1995), tramos fuera de ventana y solapamientos antes de calcular.
 */
export function TramosTimeline({
  intervals,
  ventana,
  titulo = 'Línea temporal de movilidad',
}: {
  intervals: readonly CourtIntervalRow[]
  ventana?: VentanaTemporal
  titulo?: string
}) {
  const resumen = useMemo(() => construirLineaTemporalTramos(intervals, ventana), [intervals, ventana])
  const hayAlertas = resumen.solapamientos.length > 0
    || resumen.fueraDeVigenciaNoRecalculables.length > 0
    || resumen.huecosSinTabla.length > 0
    || resumen.badaroFueraDeRango.length > 0
    || resumen.tramosFueraDeVentana.length > 0

  if (!resumen.ventana && !hayAlertas && resumen.tramosIncompletos === 0) return null

  const contenido = (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <CalendarRange aria-hidden="true" size={16} className="shrink-0 text-slate-700" />
          <strong className="text-sm text-slate-900">{titulo}</strong>
          {resumen.ventana && (
            <span className="text-xs text-slate-600 tabular-amount">
              {rangoTexto(resumen.ventana.desde, resumen.ventana.hasta)} · {resumen.ventana.meses} {resumen.ventana.meses === 1 ? 'mes' : 'meses'}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {resumen.solapamientos.length > 0 && (
            <StatusPill tone="warning" icon={AlertTriangle}>
              {resumen.solapamientos.length} {resumen.solapamientos.length === 1 ? 'solapamiento' : 'solapamientos'}
            </StatusPill>
          )}
          {resumen.repeticiones.length > 0 && (
            <StatusPill tone="prescribed" icon={Repeat2}>
              {resumen.repeticiones.length} {resumen.repeticiones.length === 1 ? 'fórmula repetida' : 'fórmulas repetidas'}
            </StatusPill>
          )}
          {resumen.huecosSinTabla.length > 0 && (
            <StatusPill tone="warning" icon={AlertTriangle}>Sin tabla &lt; 04/1995</StatusPill>
          )}
          {!hayAlertas && resumen.ventana && (
            <StatusPill tone="positive">Cadena continua</StatusPill>
          )}
        </div>
      </div>

      {resumen.solapamientos.length > 0 && (
        <div role="alert" className="callout-banner is-danger m-0 grid gap-1 text-sm">
          <strong>Hay tramos superpuestos</strong>
          <ul className="m-0 grid gap-0.5 ps-4">
            {resumen.solapamientos.map((item) => <li key={`${item.tramoA}-${item.tramoB}`}>{item.descripcion}</li>)}
          </ul>
        </div>
      )}

      {resumen.fueraDeVigenciaNoRecalculables.length > 0 && (
        <div role="note" className="callout-banner is-warning m-0 grid gap-1 text-sm">
          <strong>Fórmulas fuera de su vigencia oficial</strong>
          <ul className="m-0 grid gap-0.5 ps-4">
            {resumen.fueraDeVigenciaNoRecalculables.map((texto) => <li key={texto}>{texto}</li>)}
          </ul>
        </div>
      )}

      {resumen.huecosSinTabla.length > 0 && (
        <p role="note" className="callout-banner is-warning m-0 text-sm">
          <strong>Períodos sin tabla oficial:</strong> {resumen.huecosSinTabla.join(' · ')}. Antes de 04/1995 hace falta un tramo «Regla del título» si el fallo cubre esos meses.
        </p>
      )}

      {resumen.tramosFueraDeVentana.length > 0 && (
        <p role="note" className="m-0 text-sm text-slate-700 [overflow-wrap:anywhere]">
          {resumen.tramosFueraDeVentana.length === 1
            ? `El Tramo ${resumen.tramosFueraDeVentana[0]} queda fuera del período analizado y no tendrá efecto.`
            : `Los tramos ${resumen.tramosFueraDeVentana.join(', ')} quedan fuera del período analizado y no tendrán efecto.`}
        </p>
      )}

      {resumen.repeticiones.length > 0 && (
        <p role="note" className="m-0 text-sm text-slate-700 [overflow-wrap:anywhere]">
          Fórmulas que reaparecen en la cadena: {resumen.repeticiones.map((r) => `${r.etiqueta} (${r.apariciones} tramos)`).join(' · ')}.
        </p>
      )}

      {resumen.ventana && resumen.segmentos.length > 0 && (
        <>
          <div className="flex h-2.5 w-full min-w-0 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
            {resumen.segmentos.map((seg) => (
              <span
                key={`${seg.desde}-${seg.hasta}-${seg.tipo}-${seg.indiceTramo ?? 0}`}
                className={`${claseBarra(seg.tipo)} h-full shrink-0 border-e border-white/50 last:border-e-0`}
                style={{ flexGrow: seg.meses, flexBasis: 0 }}
              />
            ))}
          </div>

          <ol className="m-0 grid min-w-0 list-none gap-2 p-0" aria-label="Tramos de la línea temporal">
            {resumen.segmentos.map((seg) => (
              <li
                key={`${seg.desde}-${seg.hasta}-${seg.tipo}-${seg.indiceTramo ?? 0}`}
                className="grid min-w-0 gap-1 rounded-md border border-slate-200 bg-paper p-2.5 text-sm [overflow-wrap:anywhere]"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-semibold text-slate-900 tabular-amount">
                    {rangoTexto(seg.desde, seg.hasta)} · {seg.meses} {seg.meses === 1 ? 'mes' : 'meses'}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    <StatusPill tone={tonoOrigen(seg)}>
                      {seg.tipo === 'sentencia'
                        ? `Tramo ${seg.indiceTramo}`
                        : seg.tipo === 'legal_automatico'
                          ? 'Legal automático'
                          : seg.tipo === 'solapado'
                            ? 'Solapado'
                            : 'Sin tabla'}
                    </StatusPill>
                    {seg.recalculado && <StatusPill tone="judicial">Recalculada</StatusPill>}
                    {seg.repetida && <StatusPill tone="prescribed">Se repite</StatusPill>}
                  </div>
                </div>
                <span className="font-medium text-slate-800">{seg.etiquetaFormula}</span>
                <span className="text-slate-600">{seg.fuente}</span>
              </li>
            ))}
          </ol>
        </>
      )}

      {resumen.tramosIncompletos > 0 && (
        <p className="m-0 text-sm text-slate-600">
          {resumen.tramosIncompletos === 1
            ? 'Hay 1 tramo incompleto o invertido que todavía no aparece en la línea temporal.'
            : `Hay ${resumen.tramosIncompletos} tramos incompletos o invertidos que todavía no aparecen en la línea temporal.`}
        </p>
      )}
    </div>
  )

  // Sin tramos cargados, dejamos la línea legal automática plegada para no recargar pantallas estrechas.
  if (!resumen.tieneTramosSentencia && resumen.tramosIncompletos === 0 && resumen.ventana) {
    return (
      <details className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
        <summary className="cursor-pointer font-semibold text-slate-800">
          Ver línea temporal legal automática ({rangoTexto(resumen.ventana.desde, resumen.ventana.hasta)})
        </summary>
        <div className="mt-3">{contenido}</div>
      </details>
    )
  }

  return (
    <div role="region" aria-label={titulo} className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3">
      {contenido}
    </div>
  )
}
