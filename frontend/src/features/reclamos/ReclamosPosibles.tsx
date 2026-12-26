import { ExternalLink, Gavel, Scale } from 'lucide-react'
import type { components } from '../../api/schema'
import { BarraPartida } from '../../components/ui/Miniaturas'
import { StatusPill } from '../../components/ui/StatusPill'
import { StepTraceList } from '../../components/ui/StepTraceList'
import { MoneyDisplay, NormBadge } from '../../components/ui/TraceabilityPrimitives'
import { formatPesos } from '../../lib/format'
import { criterionLabels, equivalentYears, isEquivalence, lossLabel, percentText, supportLabels, thresholdText } from '../haber-inicial/haberLabels'

type Criterio = components['schemas']['CriterioJudicialHaber']

/** Sobre qué importe va el reclamo: cambia el nombre de las cifras. */
export type Sobre = 'haber' | 'pension'
const textos = {
  haber: { sinTope: 'Haber sin el tope', quita: 'Quita sobre el haber', aplicados: 'a este haber' },
  pension: { sinTope: 'Pensión del grupo sin el tope', quita: 'Quita sobre la pensión', aplicados: 'a esta pensión' },
} as const satisfies Record<Sobre, object>

interface ReclamosPosiblesProps {
  criterios?: readonly Criterio[]
  /** Distinto en cada resultado: en `/entrega` conviven varios. */
  id?: string
  sobre?: Sobre
  /** Los años del cálculo, para comparar los equivalentes (solo en el haber inicial). */
  anios?: number
  /** El importe del resultado: con él, cada reclamo se dibuja al lado de lo que hoy da el cálculo. */
  actual?: string
}

const Frente = ({ actual, criterio }: { actual?: string; criterio: Criterio }) => actual && (
  <div className="reclamo-frente" aria-hidden="true">
    <BarraPartida partes={[{ valor: actual }, { valor: criterio.diferencia, tramada: true }]} />
  </div>
)

function ReclamoCard({ criterio, grupo, sobre, actual }: { criterio: Criterio; grupo: string; sobre: Sobre; actual?: string }) {
  const id = `${grupo}-${criterio.criterio}`
  const texto = textos[sobre]
  return (
    <article className="surface reclamo-card grid content-start gap-3 p-4" aria-labelledby={id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={id} className="m-0 subtitulo text-slate-900">{criterionLabels[criterio.criterio]}</h3>
        {criterio.alcanza_umbral !== undefined && (
          <StatusPill tone={criterio.alcanza_umbral ? 'warning' : 'prescribed'}>
            {thresholdText(criterio)}
          </StatusPill>
        )}
      </div>
      <Frente actual={actual} criterio={criterio} />
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-sm text-slate-600">{texto.sinTope}</dt>
          <dd className="m-0"><MoneyDisplay amount={criterio.haber} /></dd>
        </div>
        <div>
          <dt className="text-sm text-slate-600">Diferencia por mes</dt>
          <dd className="m-0 font-semibold tabular-amount text-judicial">+ {formatPesos(criterio.diferencia)}</dd>
        </div>
        <div>
          <dt className="text-sm text-slate-600">{sobre === 'pension' ? texto.quita : lossLabel(criterio)}</dt>
          <dd className="m-0 font-semibold tabular-amount">{percentText(criterio.quita)}</dd>
        </div>
      </dl>
      <p className="m-0 text-sm text-slate-700">{criterio.descripcion}</p>
      <p className="m-0 flex flex-wrap items-center gap-2 text-sm">
        <StatusPill tone="judicial" icon={Gavel}>{criterio.respaldo ? supportLabels[criterio.respaldo] : 'Precedente'}</StatusPill>
        <span className="text-slate-800">{criterio.precedente}</span>
      </p>
      {criterio.en_contra && (
        <p className="m-0 flex flex-wrap items-center gap-2 text-sm">
          <StatusPill tone="warning" icon={Scale}>Con condiciones</StatusPill>
          <span className="text-slate-800">{criterio.en_contra}</span>
        </p>
      )}
      <div><NormBadge norma={criterio.norma} fuenteUrl={criterio.fuente_url} /></div>
    </article>
  )
}

/**
 * Una lectura de la equivalencia (T-127): los años, el haber, quién la sostiene, los fallos en contra y la cuenta entera.
 * Lo que no es de la Corte se dice siempre, porque cambia cuánto vale el reclamo.
 */
function EquivalenciaCard({ criterio, grupo, anios, actual }: { criterio: Criterio; grupo: string; anios?: number; actual?: string }) {
  const id = `${grupo}-${criterio.criterio}`
  const equivalentes = equivalentYears(criterio)
  return (
    <article className="surface reclamo-card grid content-start gap-3 p-4" aria-labelledby={id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 id={id} className="m-0 subtitulo text-slate-900">{criterionLabels[criterio.criterio]}</h4>
        {criterio.respaldo && (
          <StatusPill tone={criterio.respaldo === 'camara_federal' ? 'judicial' : 'warning'} icon={Gavel}>
            {supportLabels[criterio.respaldo]}
          </StatusPill>
        )}
      </div>
      <Frente actual={actual} criterio={criterio} />
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div>
          <dt className="text-sm text-slate-600">Haber con esta lectura</dt>
          <dd className="m-0"><MoneyDisplay amount={criterio.haber} /></dd>
        </div>
        <div>
          <dt className="text-sm text-slate-600">Diferencia por mes</dt>
          <dd className="m-0 font-semibold tabular-amount text-judicial">+ {formatPesos(criterio.diferencia)}</dd>
        </div>
        {equivalentes && (
          <div>
            <dt className="text-sm text-slate-600">Años para la PC y la PAP</dt>
            <dd className="m-0 font-semibold tabular-amount">
              {equivalentes} {anios !== undefined && <span className="text-xs font-normal text-slate-600">en lugar de {anios}</span>}
            </dd>
          </div>
        )}
        <div>
          <dt className="text-sm text-slate-600">Quita sobre la PC y la PAP</dt>
          <dd className="m-0 font-semibold tabular-amount">{percentText(criterio.quita)}</dd>
        </div>
      </dl>
      <p className="m-0 text-sm text-slate-700">{criterio.descripcion}</p>
      {/* En un div: con una sola tarjeta, la lista que es hija directa toma el diseño de las cifras. */}
      <div>
        <dl className="reclamo-fallos m-0 grid gap-2 text-sm">
          <div>
            <dt className="font-semibold text-slate-900">A favor</dt>
            <dd className="m-0 text-slate-700">
              {criterio.precedente}{' '}
              {criterio.fuente_url?.startsWith('https://') && (
                <a className="inline-flex items-center gap-1 text-link underline hover:text-link-hover" href={criterio.fuente_url}>
                  Leer el fallo (copia no oficial)
                  <ExternalLink aria-hidden="true" size={11} className="shrink-0" />
                </a>
              )}
            </dd>
          </div>
          {criterio.en_contra && (
            <div>
              <dt className="font-semibold text-slate-900">En contra</dt>
              <dd className="m-0 text-slate-700">{criterio.en_contra}</dd>
            </div>
          )}
        </dl>
      </div>
      <div><NormBadge norma={criterio.norma} /></div>
      {criterio.trazabilidad && (
        <StepTraceList steps={criterio.trazabilidad} label={`Pasos del reclamo: ${criterionLabels[criterio.criterio]}`} />
      )}
    </article>
  )
}

/**
 * Los reclamos posibles con el haber de cada uno: los topes que la Corte (T-82) o una cámara (T-151) declararon inconstitucionales en algún caso y,
 * aparte, los años diferenciales equivalentes en la PC y la PAP, que son de cámara y tienen fallos en contra (T-127).
 */
export function ReclamosPosibles({ criterios, id = 'reclamos', sobre = 'haber', anios, actual }: ReclamosPosiblesProps) {
  if (!criterios?.length) return null
  const topes = criterios.filter((criterio) => !isEquivalence(criterio))
  const equivalencias = criterios.filter(isEquivalence)
  return (
    <section id={`${id}-section`} aria-labelledby={`${id}-heading`} className="surface grid min-w-0 gap-4 p-4 scroll-mt-16 sm:p-6">
      <div className="grid gap-1">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><Gavel aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h2 id={`${id}-heading`} className="surface-heading m-0">Reclamos posibles</h2>
        </div>
        <p className="m-0 text-sm text-slate-700 prose-measure">
          {topes.length > 0 && (topes.some(({ respaldo }) => respaldo)
            ? `Topes que se aplicaron ${textos[sobre].aplicados} y que la Corte Suprema o una cámara federal declararon inconstitucionales en algún caso: cada tarjeta dice quién. `
            : `Topes que se aplicaron ${textos[sobre].aplicados} y que la Corte Suprema declaró inconstitucionales en algún caso. `)}
          No es lo que paga ANSES: sirve para evaluar un reclamo, que se resuelve caso por caso.
        </p>
      </div>
      {topes.length > 0 && (
        <div className="moratoria-opciones">
          {topes.map((criterio) => <ReclamoCard key={criterio.criterio} criterio={criterio} grupo={id} sobre={sobre} actual={actual} />)}
        </div>
      )}
      {equivalencias.length > 0 && (
        <section aria-labelledby={`${id}-equivalencia`} className="grid min-w-0 gap-3">
          <div className="grid gap-1">
            <h3 id={`${id}-equivalencia`} className="m-0 subtitulo text-slate-900">
              Años diferenciales equivalentes en la PC y la PAP
            </h3>
            <p className="m-0 text-sm text-slate-700 prose-measure">
              ANSES usa la proporción entre los años del régimen y los 30 del régimen general para dar el derecho, pero no para
              calcular la PC y la PAP. No hay un fallo de la Corte Suprema que conozcamos, y los de cámara no coinciden.
              {equivalencias.length > 1 && ' Son dos lecturas de la misma regla: se comparan, no se suman.'}
            </p>
          </div>
          <div className="moratoria-opciones equivalencia-opciones">
            {equivalencias.map((criterio) => (
              <EquivalenciaCard key={criterio.criterio} criterio={criterio} grupo={id} anios={anios} actual={actual} />
            ))}
          </div>
        </section>
      )}
    </section>
  )
}
