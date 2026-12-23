import { AlertTriangle, ArrowRight, Link2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { ShellLink } from '../layout/ShellLink'
import { secondaryButton } from '../../features/caso/CaseFields'
import type { OrigenBase, ResultadoDesactualizado } from '../../lib/caso/baseDelCaso'
import { formatPeriodo, formatPesos } from '../../lib/format'

/**
 * Tarjeta explícita de traspaso de base y período (E1-05). Se usa tanto en el acceso lateral/menú como en los accesos
 * guiados cuando el destino ya tiene datos cargados: nunca reemplaza ni sobrescribe en silencio.
 */
export function PropuestaDeBase({
  origen,
  tieneDatosPrevios,
  resumenActual,
  detalleExtra,
  notaConservacion,
  onAplicar,
  onCancelar,
}: {
  origen: OrigenBase
  tieneDatosPrevios: boolean
  resumenActual?: string
  detalleExtra?: string
  notaConservacion?: string
  onAplicar: () => void
  onCancelar: () => void
}) {
  return (
    <section role="region" aria-label="Propuesta de base y período" className="base-propuesta no-print">
      <div className="base-propuesta-cuerpo">
        <p className="base-propuesta-titulo m-0">
          <Link2 aria-hidden="true" size={16} className="shrink-0" />
          <span>
            {tieneDatosPrevios
              ? `Hay una base más reciente en ${origen.etiqueta}`
              : `Base disponible desde ${origen.etiqueta}`}
          </span>
        </p>
        <p className="m-0 text-sm text-slate-800">
          Haber <strong className="tabular-amount">{formatPesos(origen.haber)}</strong> ·{' '}
          {origen.periodo_hasta
            ? <>período <strong className="tabular-amount">{formatPeriodo(origen.periodo)}</strong> a <strong className="tabular-amount">{formatPeriodo(origen.periodo_hasta)}</strong></>
            : <>período <strong className="tabular-amount">{formatPeriodo(origen.periodo)}</strong></>}
          {detalleExtra ? ` · ${detalleExtra}` : ''}
          {origen.ruta && (
            <>
              {' · '}
              <ShellLink to={origen.ruta} className="font-semibold underline">Ver origen</ShellLink>
            </>
          )}
        </p>
        {tieneDatosPrevios && (
          <p className="base-propuesta-actual m-0 text-xs text-slate-700">
            En pantalla ya tenés: {resumenActual ?? 'datos cargados'}.
            {notaConservacion ? ` ${notaConservacion}` : ''}{' '}
            Si cancelás, se conservan tal como están.
          </p>
        )}
      </div>
      <div className="base-propuesta-acciones">
        <button type="button" className="inicio-primario" onClick={onAplicar}>
          {tieneDatosPrevios ? 'Reemplazar base y período' : 'Usar esta base y período'}
          <ArrowRight aria-hidden="true" size={15} />
        </button>
        <button type="button" className={secondaryButton} onClick={onCancelar}>
          {tieneDatosPrevios ? 'Cancelar y conservar lo escrito' : 'Cancelar y comenzar aparte'}
        </button>
      </div>
    </section>
  )
}

/**
 * Nota persistente de procedencia de la base cargada en pantalla. Sobrevive a la navegación (sin depender de
 * `location.state`), avisa si fue editada a mano y ofrece recuperar una propuesta descartada si existe.
 */
export function OrigenDeBase({
  children,
  modificado,
  etiquetaOrigen,
  hayPropuestaDescartada,
  onVerPropuesta,
}: {
  children?: ReactNode
  modificado?: boolean
  etiquetaOrigen?: string
  hayPropuestaDescartada?: boolean
  onVerPropuesta?: () => void
}) {
  if (!children && !hayPropuestaDescartada) return null
  return (
    <div className="handoff-note grid gap-1.5">
      {children && (
        <p className="m-0">
          {children}
          {modificado && etiquetaOrigen && (
            <span className="block text-xs font-medium mt-1">
              Base editada manualmente a partir de {etiquetaOrigen}.
            </span>
          )}
        </p>
      )}
      {hayPropuestaDescartada && onVerPropuesta && (
        <p className="m-0 text-xs">
          Hay una base disponible en el caso.{' '}
          <button type="button" className="font-semibold underline cursor-pointer bg-transparent border-0 p-0 text-inherit"
            onClick={onVerPropuesta}>
            Ver base disponible del caso
          </button>
        </p>
      )}
    </div>
  )
}

/**
 * Aviso accesible cuando un cambio de base dejó resultados previos desactualizados.
 */
export function AvisoResultadosDesactualizados({
  items,
  rutaActual,
  sinEnlaces = false,
  className = '',
}: {
  items: readonly ResultadoDesactualizado[]
  rutaActual?: string
  /** Lo que ya se entregó no se corrige desde ahí: los enlaces llevarían al caso abierto. */
  sinEnlaces?: boolean
  className?: string
}) {
  if (items.length === 0) return null
  return (
    <div role="status" className={`callout-banner is-warning print-keep ${className}`.trim()}>
      <p className="m-0 flex items-center gap-2 font-semibold">
        <AlertTriangle aria-hidden="true" size={16} className="shrink-0" />
        <span>
          {items.length === 1
            ? 'Un resultado quedó desactualizado por cambio de base'
            : `${items.length} resultados quedaron desactualizados por cambio de base`}
        </span>
      </p>
      <ul className="base-desactualizada-lista m-0 ps-5">
        {items.map((item) => (
          <li key={item.etapa}>
            <strong>{item.titulo}:</strong> {item.motivo}
            {!sinEnlaces && rutaActual !== item.ruta && (
              <>
                {' '}
                <ShellLink to={item.ruta} className="no-print font-semibold underline">
                  Revisar {item.titulo}
                </ShellLink>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
