import '../../styles/resultados.css'
import { BadgeCheck, CircleDashed, ExternalLink, Scale } from 'lucide-react'
import { useId } from 'react'
import { criteriosDeEscenarios, revisionDe, sinRegistro, type Criterio, type Escenario } from '../../lib/criterios'
import { formatIsoDate } from '../../lib/format'
import { Fichero } from './Fichero'
import { StatusPill } from './StatusPill'
import { NormBadge } from './TraceabilityPrimitives'

interface CriteriosAplicadosProps {
  /** Los `criterios` del resultado, tal como los manda la API (B-12). */
  criterios?: readonly Criterio[]
  escenarios?: Escenario[]
}

/**
 * Los criterios de interpretación que usó el cálculo (T-114): la lista con su estado y, al elegir uno, lo que dice.
 * La pantalla no decide nada: el nombre, la norma y si un previsionalista lo validó vienen de la API.
 */
export function CriteriosAplicados({ criterios, escenarios }: CriteriosAplicadosProps) {
  const titulo = useId()
  const { criterios: fichas, faltantes } = escenarios
    ? criteriosDeEscenarios(...escenarios)
    : criteriosDeEscenarios(['', { criterios }])
  const aviso = faltantes.map(nombre => (
    <p key={nombre} className="m-0 text-sm text-slate-700">{nombre && `${nombre} · `}{sinRegistro}</p>
  ))
  if (!fichas.length) return aviso
  const revisiones = fichas.map(c => ({ criterio: c, revision: revisionDe(c) }))
  const pendientes = revisiones.filter(({ revision }) => !revision.validado).length

  return (
    <div role="group" aria-labelledby={titulo} className="criterios-aplicados grid min-w-0 gap-2.5">
      {aviso}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id={titulo} className="m-0 flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Scale aria-hidden="true" size={16} strokeWidth={1.75} className="shrink-0 text-slate-600" />
          {fichas.length === 1 ? 'Criterio de interpretación' : `${fichas.length} criterios de interpretación`}
        </p>
        {/* Con un solo criterio, su propia etiqueta ya dice el estado. */}
        {fichas.length > 1 && !faltantes.length && (pendientes > 0 ? (
          <StatusPill tone="warning" icon={CircleDashed}>
            {pendientes === fichas.length ? 'Todos sin validar' : `${pendientes} sin validar`}
          </StatusPill>
        ) : (
          <StatusPill tone="positive" icon={BadgeCheck}>Todos validados</StatusPill>
        ))}
      </div>
      <p className="m-0 text-sm text-slate-600">
        Estas decisiones se aplicaron al cálculo, aunque no hayan cambiado el monto.
        {pendientes > 0 && ' Antes de entregar el informe, consultá con un previsionalista los criterios sin validar.'}
      </p>
      <Fichero papel elegida={-1} rotulo="Criterios que usó el cálculo" hojas={revisiones.map(({ criterio, revision }, index) => ({
        id: `${criterio.id}-${index}`,
        nombre: criterio.nombre,
        datos: { 'data-estado': revision.validado ? 'validado' : 'pendiente' },
        valor: revision.validado
          ? <StatusPill tone="positive" icon={BadgeCheck}>Validado</StatusPill>
          : <StatusPill tone="warning" icon={CircleDashed}>Sin validar</StatusPill>,
        cuerpo: (
          <>
            {criterio.escenarios.length ? <p className="m-0 text-sm font-semibold text-slate-700">{criterio.escenarios.join(' · ')}</p> : null}
            {revision.motivo && <p className="callout-banner is-warning m-0">{revision.motivo}</p>}
            <p className="m-0 text-sm text-slate-800">{criterio.descripcion}</p>
            <div className="min-w-0 justify-self-start">
              <NormBadge norma={criterio.norma} fuenteUrl={revision.fuente} fuente={revision.fuente ? 'Consultar fuente' : 'Sin enlace a la fuente'} />
            </div>
            <p className="m-0 flex flex-wrap gap-x-3 gap-y-1 text-sm text-slate-600">
              <code className="min-w-0 [overflow-wrap:anywhere]">{criterio.id}</code>
              {revision.issue && <span>Consulta #{revision.issue}</span>}
              {revision.pr && <span>PR #{revision.pr}</span>}
              {revision.fecha && <span>Fecha informada · {formatIsoDate(revision.fecha)}</span>}
              {revision.dictamen ? (
                <a href={revision.dictamen} target="_blank" rel="noreferrer" className="text-link inline-flex items-center gap-1 font-semibold">
                  Ver el dictamen <ExternalLink aria-hidden="true" size={12} />
                  <span className="solo-impresion">{revision.dictamen}</span>
                </a>
              ) : revision.validado && <span>{revision.responsable}</span>}
            </p>
          </>
        ),
      }))} />
    </div>
  )
}
