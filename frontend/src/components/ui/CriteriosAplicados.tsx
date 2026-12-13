import { BadgeCheck, ChevronDown, CircleDashed, Scale } from 'lucide-react'
import { useId } from 'react'
import type { components } from '../../api/schema'
import { formatIsoDate } from '../../lib/format'
import { StatusPill } from './StatusPill'
import { NormBadge } from './TraceabilityPrimitives'

type Criterio = components['schemas']['Criterio']

interface CriteriosAplicadosProps {
  /** Los `criterios` del resultado, tal como los manda la API (B-12). */
  criterios?: readonly Criterio[]
}

/**
 * Los criterios de interpretación que usó el cálculo (T-114): cada uno plegado, como los pasos, con su estado a la vista.
 * La pantalla no decide nada: el nombre, la norma y si un previsionalista lo validó vienen de la API.
 */
export function CriteriosAplicados({ criterios }: CriteriosAplicadosProps) {
  const titulo = useId()
  if (!criterios?.length) return null
  const pendientes = criterios.filter((criterio) => criterio.estado === 'pendiente').length

  return (
    <div role="group" aria-labelledby={titulo} className="criterios-aplicados grid min-w-0 gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id={titulo} className="m-0 flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Scale aria-hidden="true" size={16} strokeWidth={1.75} className="shrink-0 text-slate-600" />
          {criterios.length === 1 ? 'Criterio de interpretación' : `${criterios.length} criterios de interpretación`}
        </p>
        {/* Con un solo criterio, su propia etiqueta ya dice el estado. */}
        {criterios.length > 1 && (pendientes > 0 ? (
          <StatusPill tone="warning" icon={CircleDashed}>
            {pendientes === criterios.length ? 'Todos sin validar' : `${pendientes} sin validar`}
          </StatusPill>
        ) : (
          <StatusPill tone="positive" icon={BadgeCheck}>Todos validados</StatusPill>
        ))}
      </div>
      <p className="m-0 text-xs text-slate-600">
        Decisiones que la norma deja abiertas, que salen de un fallo o que toma un instructivo de ANSES.
        {pendientes > 0 && ' «Sin validar» quiere decir que todavía no las revisó un previsionalista.'}
      </p>
      <ul role="list" className="m-0 grid list-none gap-2 p-0">
        {criterios.map((criterio) => (
          <li key={criterio.id} className="min-w-0">
            <details className="trace-details criterio-aplicado print-keep" data-estado={criterio.estado}>
              <summary className="trace-summary">
                <span className="flex min-w-0 items-center gap-2.5">
                  <ChevronDown aria-hidden="true" size={15} className="trace-chevron" />
                  <span className="font-semibold text-slate-900">{criterio.nombre}</span>
                </span>
                {criterio.estado === 'validado' ? (
                  <StatusPill tone="positive" icon={BadgeCheck}>Validado</StatusPill>
                ) : (
                  <StatusPill tone="warning" icon={CircleDashed}>Sin validar</StatusPill>
                )}
              </summary>
              <div className="trace-body">
                <p className="m-0 text-sm text-slate-800">{criterio.descripcion}</p>
                <div className="justify-self-start">
                  <NormBadge norma={criterio.norma} fuenteUrl={criterio.fuente_url} fuente={criterio.fuente_url ? 'Texto oficial' : undefined} />
                </div>
                {criterio.estado === 'validado' && criterio.validado && (
                  <p className="m-0 text-xs text-slate-600">Validado por un previsionalista el {formatIsoDate(criterio.validado)}.</p>
                )}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  )
}
