import { CalendarDays, CheckCircle2, Coins, ListChecks, UserRound, XCircle } from 'lucide-react'
import type { components } from '../../api/schema'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatIsoDate, formatPeriodo } from '../../lib/format'
import { aniosCumplidos, detallePromedio } from './caseSummaryData'

type Result = components['schemas']['HaberInicialResultado']
type Request = components['schemas']['HaberInicialSolicitud']

const sexos = { mujer: 'Mujer', varon: 'Varón' } as const

/**
 * La ficha del caso, para la primera lectura del resultado (DESIGN.md §21.1s): quién es, con qué promedio, cuántos
 * años de servicios y cuándo cesa. El promedio y los servicios salen de la respuesta; la edad, de las dos fechas de la
 * solicitud.
 */
export function CaseSummary({ result, request, nombre }: { result: Result; request?: Request; nombre?: string }) {
  const servicios = result.requisitos.find(({ requisito }) => requisito === 'Servicios con aportes')
  const [serviciosTexto, exigidos] = servicios ? servicios.detalle.replace(/\.$/, '').split(/;\s*/) : []
  const persona = request && [
    sexos[request.afiliado.sexo],
    `${aniosCumplidos(request.afiliado.fecha_nacimiento, request.fecha_cese)} años al cese`,
  ].join(' · ')
  const promedio = detallePromedio(result)

  return (
    <section aria-labelledby="ficha-caso-heading" className="ficha-caso">
      <h2 id="ficha-caso-heading" className="sr-only">Ficha del caso</h2>
      <dl className="ficha-caso-datos">
        {(nombre || persona) && (
          <div className="ficha-caso-dato">
            {/* Sin nombre del caso, la persona pasa a ser el dato principal. */}
            <dt><UserRound aria-hidden="true" size={15} /> {nombre ? 'Caso' : 'Afiliado'}</dt>
            <dd>
              <span className="ficha-caso-valor">{nombre || persona}</span>
              {nombre && persona && <span className="ficha-caso-detalle">{persona}</span>}
            </dd>
          </div>
        )}
        <div className="ficha-caso-dato">
          <dt><Coins aria-hidden="true" size={15} /> Promedio actualizado</dt>
          <dd>
            <MoneyDisplay amount={result.promedio_actualizado} className="ficha-caso-valor" />
            {promedio && <span className="ficha-caso-detalle">{promedio}</span>}
          </dd>
        </div>
        {servicios && (
          <div className="ficha-caso-dato">
            <dt><ListChecks aria-hidden="true" size={15} /> Servicios con aportes</dt>
            <dd>
              <span className="ficha-caso-valor">{serviciosTexto}</span>
              <span className="ficha-caso-detalle" data-cumple={servicios.cumple || undefined}>
                {servicios.cumple
                  ? <CheckCircle2 aria-hidden="true" size={13} className="ficha-caso-icono" />
                  : <XCircle aria-hidden="true" size={13} className="ficha-caso-icono" />}
                {servicios.cumple ? 'Cumple' : 'No cumple'}{exigidos ? `: ${exigidos}` : ''}
              </span>
            </dd>
          </div>
        )}
        {request && (
          <div className="ficha-caso-dato">
            <dt><CalendarDays aria-hidden="true" size={15} /> Cese</dt>
            <dd>
              <time dateTime={request.fecha_cese} className="ficha-caso-valor tabular-amount">{formatIsoDate(request.fecha_cese)}</time>
              <span className="ficha-caso-detalle">Alta en {formatPeriodo(result.periodo_alta)}</span>
            </dd>
          </div>
        )}
      </dl>
    </section>
  )
}
