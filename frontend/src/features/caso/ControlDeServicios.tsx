import { CalendarSearch, CheckCircle2, ChevronDown } from 'lucide-react'
import { useId } from 'react'
import { StatusPill } from '../../components/ui/StatusPill'
import { ShellLink } from '../../components/layout/ShellLink'
import { formatPeriodo } from '../../lib/format'
import { sumaDeMeses, type ControlDeServicios as Control, type TramoDeMeses } from './coberturaDeServicios'

const cuantos = (meses: number) => meses === 1 ? '1 mes' : `${meses} meses`
const rango = ({ desde, hasta }: TramoDeMeses) => desde === hasta ? formatPeriodo(desde) : `${formatPeriodo(desde)} a ${formatPeriodo(hasta)}`
/** Los primeros se leen enteros; el resto se cuenta, para no tapar la carga con una lista larga. */
const VISIBLES = 6

function Lista({ tramos }: { tramos: readonly TramoDeMeses[] }) {
  return (
    <ul className="m-0 flex flex-wrap gap-1.5 list-none p-0 text-sm">
      {tramos.slice(0, VISIBLES).map((tramo) => (
        <li key={tramo.desde + (tramo.detalle ?? '')} className="wizard-chip tabular-amount">
          {rango(tramo)} · {cuantos(tramo.meses)}{tramo.detalle && ` · ${tramo.detalle}`}
        </li>
      ))}
      {tramos.length > VISIBLES && (
        <li className="self-center text-xs text-slate-600">
          y {tramos.length - VISIBLES} más, {cuantos(sumaDeMeses(tramos.slice(VISIBLES)))}
        </li>
      )}
    </ul>
  )
}

/** La línea de tiempo: un carril por clase. Es un dibujo de lo que dicen las listas, así que el lector la saltea. */
function Linea({ control }: { control: Control }) {
  const posicion = (periodo: string) => {
    const meses = (p: string) => Number(p.slice(0, 4)) * 12 + Number(p.slice(5, 7))
    return (meses(periodo) - meses(control.desde)) / control.total * 100
  }
  const bloque = (clase: string) => (tramo: TramoDeMeses) => (
    <span key={clase + tramo.desde} className={`control-tramo ${clase}`}
      style={{ insetInlineStart: `${posicion(tramo.desde)}%`, inlineSize: `${tramo.meses / control.total * 100}%` }} />
  )
  const carriles = [
    ['En dependencia', control.cubiertos.dependencia, 'is-dependencia'],
    ['Autónomo', control.cubiertos.autonomo, 'is-autonomo'],
  ] as const
  return (
    <div className="control-linea" aria-hidden="true">
      {carriles.filter(([, tramos]) => tramos.length > 0).map(([nombre, tramos, clase]) => (
        <div key={nombre} className="control-carril">
          <span className="control-nombre">{nombre}</span>
          <span className="control-pista">
            {control.huecos.map(bloque('is-hueco'))}
            {tramos.map(bloque(clase))}
          </span>
        </div>
      ))}
      <div className="control-carril">
        <span />
        <span className="control-extremos tabular-amount"><span>{formatPeriodo(control.desde)}</span><span>{formatPeriodo(control.hasta)}</span></span>
      </div>
    </div>
  )
}

interface ControlProps {
  control?: Control
  /** Desde el paso Servicios, lleva a cargar los importes; en Remuneraciones no hace falta. */
  onCargarImportes?: () => void
}

/**
 * E2-05 · Lo que cubren los servicios cargados, antes de calcular: meses con aportes, huecos, trabajos a la vez e importes
 * que faltan. No suma importes ni dice si alcanza: eso lo responde la API.
 */
export function ControlDeServicios({ control, onCargarImportes }: ControlProps) {
  const titulo = useId()
  if (!control) return null
  const pendientes = sumaDeMeses(control.rentasPendientes) + sumaDeMeses(control.remuneracionesPendientes)
  const porCalendario = control.modo === 'ultimos_10_anios_calendario'
  const aRevisar = control.huecos.length > 0 || control.sinAportes.length > 0 || pendientes > 0
  return (
    <section className="control-servicios" aria-labelledby={titulo}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={titulo} className="m-0 flex items-center gap-2 text-sm font-bold text-slate-950">
          <CalendarSearch aria-hidden="true" size={16} strokeWidth={1.75} className="text-slate-600" />
          Qué cubren los servicios
        </h3>
        {aRevisar
          ? <StatusPill tone="warning">Hay meses para revisar</StatusPill>
          : <StatusPill tone="positive" icon={CheckCircle2}>Sin huecos ni importes pendientes</StatusPill>}
      </div>
      <p className="m-0 text-sm text-slate-700">
        {cuantos(control.conAportes)} con aportes de los {control.total} que van de {formatPeriodo(control.desde)} a {formatPeriodo(control.hasta)}.
        {' '}Cada mes cuenta una vez, aunque haya habido más de un trabajo.
      </p>
      <Linea control={control} />
      {(aRevisar || control.simultaneos.length > 0) && (
        <details className="control-detalle print-keep" open={pendientes > 0 || undefined}>
          <summary>
            <ChevronDown aria-hidden="true" size={15} className="trace-chevron" />
            {[
              control.huecos.length > 0 && `${cuantos(sumaDeMeses(control.huecos))} sin servicios`,
              control.sinAportes.length > 0 && `${cuantos(sumaDeMeses(control.sinAportes))} sin aportes`,
              control.simultaneos.length > 0 && `${cuantos(sumaDeMeses(control.simultaneos))} con más de un trabajo`,
              pendientes > 0 && `${cuantos(pendientes)} sin importe`,
            ].filter(Boolean).join(' · ')}
          </summary>
          {onCargarImportes && pendientes > 0 && (
            <p className="m-0 mb-3">
              <button type="button" className="text-link font-semibold text-sm" onClick={onCargarImportes}>Ir a cargar los importes</button>
            </p>
          )}
          <dl className="m-0 grid gap-3">
            {control.rentasPendientes.length > 0 && (
              <div>
                <dt>Rentas de autónomo que faltan cargar</dt>
                <dd>
                  <Lista tramos={control.rentasPendientes} />
                  <p>El promedio sale de las rentas cargadas: si faltan meses, el haber puede quedar mal. Van a valores del cese, según la categoría de cada mes.</p>
                </dd>
              </div>
            )}
            {control.remuneracionesPendientes.length > 0 && (
              <div>
                <dt>{porCalendario ? 'Remuneraciones que faltan en los 10 años anteriores al cese' : 'Remuneraciones que faltan entre los últimos 120 meses en dependencia'}</dt>
                <dd>
                  <Lista tramos={control.remuneracionesPendientes} />
                  <p>{porCalendario ? 'Sin ellas, el promedio sale solo de los demás meses.' : 'Sin ellas, el promedio toma meses anteriores en su lugar.'}</p>
                </dd>
              </div>
            )}
            {control.huecos.length > 0 && (
              <div>
                <dt>Sin servicios cargados</dt>
                <dd>
                  <Lista tramos={control.huecos} />
                  <p>
                    Puede ser un trabajo sin cargar o un período sin aportes.{' '}
                    <ShellLink to="/moratoria" className="text-link font-semibold">Ver qué meses se pueden regularizar</ShellLink>
                  </p>
                </dd>
              </div>
            )}
            {control.sinAportes.length > 0 && (
              <div>
                <dt>Con servicio, pero sin aportes</dt>
                <dd><Lista tramos={control.sinAportes} /></dd>
              </div>
            )}
            {control.simultaneos.length > 0 && (
              <div>
                <dt>Con más de un trabajo a la vez</dt>
                <dd>
                  <Lista tramos={control.simultaneos} />
                  <p>Cargá el importe de cada trabajo en su propia fila. Si se suman, no se puede calcular el reclamo por el tope a la suma.</p>
                </dd>
              </div>
            )}
          </dl>
        </details>
      )}
    </section>
  )
}
