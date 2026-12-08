import { CheckCircle2, ChevronDown, CircleHelp, ExternalLink, Gavel, Signpost, XCircle } from 'lucide-react'
import type { components } from '../../api/schema'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay, NormBadge } from '../../components/ui/TraceabilityPrimitives'
import { formatPesos } from '../../lib/format'
import { criterionLabels, percentText, routeLabels } from './haberLabels'

type HaberInicialResultado = components['schemas']['HaberInicialResultado']
type Alternativa = components['schemas']['AlternativaPrestacion']
type Criterio = components['schemas']['CriterioJudicialHaber']

/**
 * Del cobro del mes a lo que llega al bolsillo, sobre la tinta del veredicto (DESIGN.md §21.1r). Cada eslabón es un dato
 * de la API: el frontend no resta.
 */
export function HaberChain({ result }: { result: HaberInicialResultado }) {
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
              ? <a href="#cobro-mensual-section" className="text-white"><MoneyDisplay amount={amount} weight="medium" /></a>
              : <MoneyDisplay amount={amount} weight="medium" />}
          </dd>
        </div>
      ))}
      {result.tasa_sustitucion && (
        <div className="liquidacion-cadena-eslabon">
          <dt>Del promedio actualizado</dt>
          <dd className="tabular-amount">{percentText(result.tasa_sustitucion)}</dd>
        </div>
      )}
    </dl>
  )
}

function Requisitos({ requisitos }: { requisitos: Alternativa['requisitos'] }) {
  return (
    <ul className="via-requisitos m-0 list-none p-0">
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
    <p className="m-0 text-xs text-slate-600">
      {norma}
      {url.startsWith('https://') && (
        <> · <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">Texto oficial <ExternalLink aria-hidden="true" size={12} /></a></>
      )}
    </p>
  )
}

function ViaCard({ via }: { via: Alternativa }) {
  const { titulo, subtitulo } = routeLabels[via.prestacion]
  const id = `via-${via.prestacion}`
  // Una vía no disponible no ocupa una tarjeta entera: su nombre y por qué, en una línea que se despliega (DESIGN.md §11.8).
  if (!via.disponible) {
    const motivo = via.requisitos.find((r) => !r.cumple)
    return (
      <details className="surface moratoria-no-disponible" aria-labelledby={id}>
        <summary className="moratoria-no-disponible-resumen">
          <StatusPill tone="prescribed" icon={XCircle}>No disponible</StatusPill>
          <span className="grid min-w-0 gap-0.5">
            <span id={id} className="font-semibold text-slate-900">{titulo}</span>
            {motivo && <span className="moratoria-no-disponible-motivo">{motivo.requisito}: {motivo.detalle}</span>}
          </span>
          <ChevronDown aria-hidden="true" size={16} className="campo-opcional-chevron" />
        </summary>
        <div className="grid gap-2.5 px-4 pb-4 text-sm text-slate-700">
          <span className="text-xs text-slate-600">{subtitulo}</span>
          {via.haber && (
            <p className="m-0">Haber de referencia, si llegara a cumplirlos: <MoneyDisplay amount={via.haber} weight="semibold" className="whitespace-nowrap" /></p>
          )}
          <Requisitos requisitos={via.requisitos} />
          <Fuente norma={via.norma} url={via.fuente_url} />
        </div>
      </details>
    )
  }
  return (
    <article className="surface via-card grid content-start gap-3 p-4" aria-labelledby={id} data-disponible>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-0.5">
          <h3 id={id} className="m-0 text-base font-semibold text-slate-900">{titulo}</h3>
          <span className="text-xs text-slate-600">{subtitulo}</span>
        </div>
        <StatusPill tone="positive" icon={CheckCircle2}>Disponible</StatusPill>
      </div>
      {via.haber && (
        <p className="via-haber m-0">
          <MoneyDisplay amount={via.haber} weight="semibold" />
          <span className="text-sm font-normal text-slate-600"> por mes, sin el bono</span>
        </p>
      )}
      <Requisitos requisitos={via.requisitos} />
      {via.notas.length > 0 && (
        <ul className="m-0 grid gap-1 ps-5 text-sm text-slate-700">
          {via.notas.map((nota) => <li key={nota}>{nota}</li>)}
        </ul>
      )}
      {via.a_confirmar.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-slate-800">
            <CircleHelp aria-hidden="true" size={14} className="me-1 inline align-[-2px]" />
            Lo que exige y Iusia no puede comprobar ({via.a_confirmar.length})
          </summary>
          <ul className="mt-1.5 grid gap-1 ps-5 text-slate-700">
            {via.a_confirmar.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </details>
      )}
      <Fuente norma={via.norma} url={via.fuente_url} />
    </article>
  )
}

/**
 * Otras vías de acceso con los mismos datos (T-82): la edad avanzada, la jubilación ordinaria y la PUAM, con lo que dice la
 * API de cada una. No compara importes: cada vía muestra el suyo.
 */
export function AccessRoutes({ result }: { result: HaberInicialResultado }) {
  const vias = result.alternativas
  if (!vias?.length) return null
  const cumple = result.requisitos.every((r) => r.cumple)
  return (
    <section id="vias-section" aria-labelledby="vias-heading" className="grid min-w-0 gap-3 scroll-mt-16">
      <div className="grid gap-1">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><Signpost aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h2 id="vias-heading" className="surface-heading m-0">Otras vías de acceso</h2>
        </div>
        <p className="m-0 text-sm text-slate-700 prose-measure">
          {cumple
            ? 'Con los mismos datos, también se puede pedir:'
            : 'No se cumplen los requisitos de la prestación pedida: el haber de arriba es solo una referencia. Con los mismos datos:'}
        </p>
      </div>
      <div className="moratoria-opciones">
        {vias.map((via) => <ViaCard key={via.prestacion} via={via} />)}
      </div>
    </section>
  )
}

function ReclamoCard({ criterio }: { criterio: Criterio }) {
  const id = `reclamo-${criterio.criterio}`
  return (
    <article className="surface reclamo-card grid content-start gap-3 p-4" aria-labelledby={id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={id} className="m-0 text-base font-semibold text-slate-900">{criterionLabels[criterio.criterio]}</h3>
        {criterio.alcanza_umbral !== undefined && (
          <StatusPill tone={criterio.alcanza_umbral ? 'warning' : 'prescribed'}>
            {criterio.alcanza_umbral ? 'Llega al 15 %' : 'No llega al 15 %'}
          </StatusPill>
        )}
      </div>
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-slate-600">Haber sin el tope</dt>
          <dd className="m-0"><MoneyDisplay amount={criterio.haber} /></dd>
        </div>
        <div>
          <dt className="text-xs text-slate-600">Diferencia por mes</dt>
          <dd className="m-0 font-semibold tabular-amount text-judicial">+ {formatPesos(criterio.diferencia)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-600">{criterio.criterio === 'sin_tope_maximo' ? 'Quita sobre el haber' : 'Quita sobre la PC'}</dt>
          <dd className="m-0 font-semibold tabular-amount">{percentText(criterio.quita)}</dd>
        </div>
      </dl>
      <p className="m-0 text-sm text-slate-700">{criterio.descripcion}</p>
      <p className="m-0 flex flex-wrap items-center gap-2 text-sm">
        <StatusPill tone="judicial" icon={Gavel}>Precedente</StatusPill>
        <span className="text-slate-800">{criterio.precedente}</span>
      </p>
      <div><NormBadge norma={criterio.norma} fuenteUrl={criterio.fuente_url} /></div>
    </article>
  )
}

/** Los topes aplicados que la Corte declaró inconstitucionales en algún caso, con el haber sin cada uno (T-82). */
export function JudicialCriteria({ result }: { result: HaberInicialResultado }) {
  const criterios = result.criterios_judiciales
  if (!criterios?.length) return null
  return (
    <section id="reclamos-section" aria-labelledby="reclamos-heading" className="grid min-w-0 gap-3 scroll-mt-16">
      <div className="grid gap-1">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><Gavel aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h2 id="reclamos-heading" className="surface-heading m-0">Reclamos posibles</h2>
        </div>
        <p className="m-0 text-sm text-slate-700 prose-measure">
          Topes que se aplicaron a este haber y que la Corte Suprema declaró inconstitucionales en algún caso. No es lo que
          paga ANSES: sirve para evaluar un reclamo, que se resuelve caso por caso.
        </p>
      </div>
      <div className="moratoria-opciones">
        {criterios.map((criterio) => <ReclamoCard key={criterio.criterio} criterio={criterio} />)}
      </div>
    </section>
  )
}
