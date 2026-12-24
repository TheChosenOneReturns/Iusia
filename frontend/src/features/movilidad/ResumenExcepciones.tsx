import { ChevronDown, History, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { StatusPill } from '../../components/ui/StatusPill'
import type { ResumenDeExcepciones } from './excepcionesCalculo'
import type { VersionSupuestos } from './versionesSupuestos'

const formatoFechaHora = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' })

function formatearFecha(iso: string): string {
  const fecha = new Date(iso)
  return Number.isNaN(fecha.getTime()) ? iso : formatoFechaHora.format(fecha)
}

/**
 * Resume solo los ajustes/excepciones activos que inciden en el cálculo (B40, B21), dejando los parámetros
 * por defecto bajo demanda y permitiendo restaurar versiones previas de supuestos sin perder cobros ni base.
 */
export function ResumenExcepciones({
  titulo = 'Excepciones y ajustes activos',
  resumen,
  versiones = [],
  onRestaurarVersion,
  avisoRestauracion,
  soloLectura = false,
}: {
  titulo?: string
  resumen: ResumenDeExcepciones
  versiones?: readonly VersionSupuestos<unknown>[]
  onRestaurarVersion?: (id: number) => void
  avisoRestauracion?: string
  soloLectura?: boolean
}) {
  const mostrarVersiones = !soloLectura && versiones.length > 0 && Boolean(onRestaurarVersion)
  // Sin nada activo ni versiones para volver, el formulario ya muestra todo: alcanza con un renglón.
  const vacio = !soloLectura && resumen.activos.length === 0 && !mostrarVersiones && !avisoRestauracion

  return (
    <section
      aria-label={titulo}
      className={vacio ? 'grid min-w-0 [overflow-wrap:anywhere]'
        : 'report-print grid min-w-0 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:p-4 [overflow-wrap:anywhere]'}
    >
      {!vacio && <><div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal aria-hidden="true" size={16} className="shrink-0 text-slate-700" />
          <h3 className="m-0 text-sm font-bold text-slate-900">{titulo}</h3>
        </div>
        <StatusPill tone={resumen.activos.length > 0 ? 'official' : 'prescribed'}>
          {resumen.activos.length > 0
            ? `${resumen.activos.length} ${resumen.activos.length === 1 ? 'activo' : 'activos'}`
            : 'Por defecto'}
        </StatusPill>
      </div>

      {resumen.activos.length === 0 ? (
        <p className="m-0 text-xs text-slate-600">
          Sin excepciones activas: se aplican los parámetros por defecto.
        </p>
      ) : (
        <ul className="m-0 grid min-w-0 list-none gap-2 p-0">
          {resumen.activos.map((item) => (
            <li key={item.clave} className="grid min-w-0 gap-0.5 rounded-md border border-slate-200 bg-paper p-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <strong className="text-slate-900">{item.titulo}</strong>
                <StatusPill tone={item.tono}>{item.valor}</StatusPill>
              </div>
              <span className="text-slate-700">{item.efecto}</span>
              {item.referencia && <span className="font-medium text-slate-800">{item.referencia}</span>}
              {item.nota && <span className="text-slate-600">{item.nota}</span>}
              {item.cambio && (
                <span className="text-slate-500">
                  Modificado por {item.cambio.autor} · {formatearFecha(item.cambio.fecha)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      </>}

      {avisoRestauracion && (
        <p role="status" className="callout-banner is-info m-0 text-xs">
          {avisoRestauracion}
        </p>
      )}

      {resumen.restantes.length > 0 && !soloLectura && (
        <details className="no-print group min-w-0 text-xs text-slate-700">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-semibold text-slate-800 [&::-webkit-details-marker]:hidden">
            <ChevronDown aria-hidden="true" size={14} className="shrink-0 group-open:rotate-180" />
            {resumen.activos.length === 0 ? 'Sin ajustes especiales' : 'Otros ajustes'}: ver {resumen.restantes.length === 1 ? 'el que se puede activar' : `los ${resumen.restantes.length} que se pueden activar`}
          </summary>
          <ul className="m-0 mt-2 grid min-w-0 list-none gap-1.5 p-0">
            {resumen.restantes.map((item) => (
              <li key={item.clave} className="grid gap-0.5 rounded border border-slate-200/80 bg-paper/70 px-2.5 py-2">
                <span className="font-semibold text-slate-800">{item.titulo}: <span className="font-normal text-slate-600">{item.valor}</span></span>
                <span className="text-slate-600">{item.efecto}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {mostrarVersiones && (
        <details className="no-print group min-w-0 text-xs text-slate-700">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-semibold text-slate-800 [&::-webkit-details-marker]:hidden">
            <History aria-hidden="true" size={14} className="shrink-0" />
            Versiones previas de supuestos ({versiones.length})
            <ChevronDown aria-hidden="true" size={14} className="shrink-0 group-open:rotate-180" />
          </summary>
          <ol className="m-0 mt-2 grid min-w-0 list-none gap-2 p-0" aria-label="Versiones previas de supuestos">
            {versiones.map((version) => (
              <li key={version.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-paper px-2.5 py-2">
                <div className="grid min-w-0 gap-0.5">
                  <span className="font-semibold text-slate-900">{version.resumenCambio}</span>
                  <span className="text-slate-600">
                    {version.autor} · {formatearFecha(version.fecha)}
                  </span>
                </div>
                <button
                  type="button"
                  className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-paper px-2.5 py-1 text-xs font-semibold text-slate-800 hover:border-slate-500 hover:bg-slate-50"
                  onClick={() => onRestaurarVersion?.(version.id)}
                >
                  <RotateCcw aria-hidden="true" size={13} /> Restaurar esta versión
                </button>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  )
}
