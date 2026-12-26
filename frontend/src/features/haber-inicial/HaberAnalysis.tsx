import { CheckCircle2, Clock3, ExternalLink, Signpost, XCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import type { components } from '../../api/schema'
import { CondicionesVia } from '../derecho/CondicionesVia'
import { estadoVia, importeDeVia, requisitosDeVia } from '../derecho/evaluacionVia'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { promedioDeAutonomo } from './caseSummaryData'
import { percentText, viaDelRegimenGeneral, viaLabel } from './haberLabels'

type HaberInicialResultado = components['schemas']['HaberInicialResultado']
type Alternativa = components['schemas']['AlternativaPrestacion']

/**
 * Del cobro del mes a lo que llega al bolsillo, sobre la tinta del veredicto (DESIGN.md §21.1r). Cada eslabón es un dato
 * de la API: el frontend no resta.
 */
export function HaberChain({ result, onCobroClick }: { result: HaberInicialResultado; onCobroClick?: () => void }) {
  const neto = result.neto_estimado
  const links = [
    ...(result.total_mensual ? [{ label: 'Cobro del mes', amount: result.total_mensual, sign: '' }] : []),
    ...(neto ? [
      { label: 'Aporte al INSSJP', amount: neto.aporte_inssjp, sign: '−' },
      { label: 'Neto estimado', amount: neto.neto, sign: '' },
    ] : []),
  ]
  if (links.length === 0 && !result.tasa_sustitucion) return null
  return (
    <dl className="liquidacion-cadena m-0" aria-label="Del cobro del mes a lo que llega al bolsillo">
      {links.map(({ label, amount, sign }) => (
        <div key={label} className="liquidacion-cadena-eslabon">
          <dt>{label}</dt>
          <dd className="tabular-amount">
            {sign && <span aria-hidden="true">{sign} </span>}
            {label === 'Cobro del mes'
              ? (
                <a
                  href="#cobro-mensual-section"
                  className="text-white"
                  onClick={onCobroClick
                    ? (event) => {
                      event.preventDefault()
                      onCobroClick()
                    }
                    : undefined}
                >
                  <MoneyDisplay amount={amount} weight="medium" />
                </a>
              )
              : <MoneyDisplay amount={amount} weight="medium" />}
          </dd>
        </div>
      ))}
      {result.tasa_sustitucion && (
        <div className="liquidacion-cadena-eslabon">
          <dt>{promedioDeAutonomo(result) ? 'Del promedio en dependencia' : 'Del promedio actualizado'}</dt>
          <dd className="tabular-amount">{percentText(result.tasa_sustitucion)}</dd>
        </div>
      )}
    </dl>
  )
}

function Requisitos({ requisitos }: { requisitos: Alternativa['requisitos'] }) {
  return (
    <ul className="via-requisitos m-0 list-none p-0" data-pluma="tilda">
      {requisitos.map(({ requisito, cumple, detalle }) => (
        <li key={requisito} data-cumple={cumple || undefined}>
          {cumple
            ? <CheckCircle2 aria-hidden="true" size={15} className="via-requisito-icono" />
            : <XCircle aria-hidden="true" size={15} className="via-requisito-icono" />}
          <span>
            <span className="sr-only">{cumple ? 'Cumple: ' : 'No cumple: '}</span>
            <span className="font-semibold text-slate-900">{requisito}.</span> {detalle}
          </span>
        </li>
      ))}
    </ul>
  )
}

function Fuente({ norma, url }: { norma: string; url: string }) {
  return (
    <p className="m-0 text-sm text-slate-600">
      {norma}
      {url.startsWith('https://') && (
        <> · <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">Texto oficial <ExternalLink aria-hidden="true" size={12} /></a></>
      )}
    </p>
  )
}

function ViaCard({ via, onUsarGeneral }: { via: Alternativa; onUsarGeneral?: ReactNode }) {
  const { titulo, subtitulo } = viaLabel(via)
  const id = `via-${via.prestacion}`
  const estado = estadoVia(via)
  const pendiente = estado === 'pendiente'
  const falta = estado === 'no_cumple'
  const requisitos = requisitosDeVia(via)
  const importe = importeDeVia(via)
  return (
    <article className="surface via-card grid content-start gap-3 p-4" aria-labelledby={id} data-disponible={(!pendiente && !falta) || undefined} data-falta={falta || undefined}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-0.5">
          <h3 id={id} className="m-0 subtitulo text-slate-900">{titulo}</h3>
          <span className="text-xs text-slate-600">{subtitulo}</span>
        </div>
        <StatusPill tone={falta ? 'prescribed' : pendiente ? 'warning' : 'positive'} icon={falta ? XCircle : pendiente ? Clock3 : CheckCircle2}>
          {falta ? 'No disponible' : pendiente ? 'A confirmar' : 'Cumple lo evaluado'}
        </StatusPill>
      </div>
      {via.prestacion === 'puam' && !importe && !falta && (
        <p className="m-0 text-sm text-slate-700">Falta el importe de referencia para este período. Revisá los montos publicados.</p>
      )}
      {importe && (
        <p className="via-haber m-0">
          {(pendiente || falta) && <span className="block text-sm font-normal text-slate-600">{falta ? 'Si llegara a cumplirlos' : 'Importe de referencia'}</span>}
          <MoneyDisplay amount={importe} weight="semibold" />
          <span className="text-sm font-normal text-slate-600"> por mes, sin el bono</span>
        </p>
      )}
      <Requisitos requisitos={requisitos} />
      {via.notas.length > 0 && (
        <ul className="m-0 grid gap-1 ps-5 text-sm text-slate-700">
          {via.notas.map((nota) => <li key={nota}>{nota}</li>)}
        </ul>
      )}
      <CondicionesVia via={via} />
      {onUsarGeneral}
      <Fuente norma={via.norma} url={via.fuente_url} />
    </article>
  )
}

/**
 * Otras vías de acceso con los mismos datos (T-82): la edad avanzada, la jubilación ordinaria y la PUAM, con lo que dice la
 * API de cada una. No compara importes: cada vía muestra el suyo.
 */
export function AccessRoutes({ result, usarGeneral }: {
  result: HaberInicialResultado
  /** El botón que recalcula el caso por el régimen general (T-165); va en la tarjeta de esa vía. */
  usarGeneral?: ReactNode
}) {
  const vias = result.alternativas
  if (!vias?.length) return null
  const cumple = result.requisitos.length > 0 && result.requisitos.every((r) => r.cumple)
  return (
    <section id="vias-section" aria-labelledby="vias-heading" className="surface grid min-w-0 gap-4 p-4 scroll-mt-16 sm:p-6">
      <div className="grid gap-1">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><Signpost aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h2 id="vias-heading" className="surface-heading m-0">Otras vías de acceso</h2>
        </div>
        <p className="m-0 text-sm text-slate-700 prose-measure">
          {cumple
            ? 'Revisá qué requisitos se evaluaron para cada vía y cuáles faltan confirmar.'
            : 'El haber de la prestación solicitada es de referencia. La consulta no acredita todos los requisitos. Revisá las alternativas y sus condiciones.'}
        </p>
      </div>
      <div className="moratoria-opciones">
        {vias.map((via) => (
          <ViaCard key={via.prestacion} via={via} onUsarGeneral={via === viaDelRegimenGeneral(vias) ? usarGeneral : undefined} />
        ))}
      </div>
    </section>
  )
}
