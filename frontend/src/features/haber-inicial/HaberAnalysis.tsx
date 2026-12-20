import { CheckCircle2, ChevronDown, Clock3, ExternalLink, Gavel, Scale, Signpost, XCircle } from 'lucide-react'
import type { components } from '../../api/schema'
import { CondicionesVia } from '../derecho/CondicionesVia'
import { estadoVia, importeDeVia, requisitosDeVia } from '../derecho/evaluacionVia'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay, NormBadge, StepTraceList } from '../../components/ui/TraceabilityPrimitives'
import { formatPesos } from '../../lib/format'
import { criterionLabels, equivalentYears, isEquivalence, percentText, routeLabels, supportLabels, thresholdText } from './haberLabels'

type HaberInicialResultado = components['schemas']['HaberInicialResultado']
type Alternativa = components['schemas']['AlternativaPrestacion']
type Criterio = components['schemas']['CriterioJudicialHaber']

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
  const estado = estadoVia(via)
  const pendiente = estado === 'pendiente'
  const requisitos = requisitosDeVia(via)
  const importe = importeDeVia(via)
  if (estado === 'no_cumple') {
    const motivo = requisitos.find((r) => !r.cumple)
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
          {importe && (
            <p className="m-0">Haber de referencia, si llegara a cumplirlos: <MoneyDisplay amount={importe} weight="semibold" className="whitespace-nowrap" /></p>
          )}
          <Requisitos requisitos={requisitos} />
          <CondicionesVia via={via} />
          <Fuente norma={via.norma} url={via.fuente_url} />
        </div>
      </details>
    )
  }
  return (
    <article className="surface via-card grid content-start gap-3 p-4" aria-labelledby={id} data-disponible={!pendiente || undefined}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-0.5">
          <h3 id={id} className="m-0 text-base font-semibold text-slate-900">{titulo}</h3>
          <span className="text-xs text-slate-600">{subtitulo}</span>
        </div>
        <StatusPill tone={pendiente ? 'warning' : 'positive'} icon={pendiente ? Clock3 : CheckCircle2}>
          {pendiente ? 'A confirmar' : 'Cumple lo evaluado'}
        </StatusPill>
      </div>
      {via.prestacion === 'puam' && !importe && (
        <p className="m-0 text-sm text-slate-700">Falta el importe de referencia para este período. Revisá los montos publicados.</p>
      )}
      {importe && (
        <p className="via-haber m-0">
          {pendiente && <span className="text-sm font-normal text-slate-600">Importe de referencia · </span>}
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
  const cumple = result.requisitos.length > 0 && result.requisitos.every((r) => r.cumple)
  return (
    <section id="vias-section" aria-labelledby="vias-heading" className="grid min-w-0 gap-3 scroll-mt-16">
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
            {thresholdText(criterio)}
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
          <dt className="text-xs text-slate-600">{criterio.criterio === 'sin_tope_maximo' || criterio.criterio === 'sin_tope_remuneracion_actualizada' ? 'Quita sobre el haber' : 'Quita sobre la PC'}</dt>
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
function EquivalenciaCard({ criterio, anios }: { criterio: Criterio; anios: number }) {
  const id = `reclamo-${criterio.criterio}`
  const equivalentes = equivalentYears(criterio)
  return (
    <article className="surface reclamo-card grid content-start gap-3 p-4" aria-labelledby={id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 id={id} className="m-0 text-base font-semibold text-slate-900">{criterionLabels[criterio.criterio]}</h4>
        {criterio.respaldo && (
          <StatusPill tone={criterio.respaldo === 'camara_federal' ? 'judicial' : 'warning'} icon={Gavel}>
            {supportLabels[criterio.respaldo]}
          </StatusPill>
        )}
      </div>
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div>
          <dt className="text-xs text-slate-600">Haber con esta lectura</dt>
          <dd className="m-0"><MoneyDisplay amount={criterio.haber} /></dd>
        </div>
        <div>
          <dt className="text-xs text-slate-600">Diferencia por mes</dt>
          <dd className="m-0 font-semibold tabular-amount text-judicial">+ {formatPesos(criterio.diferencia)}</dd>
        </div>
        {equivalentes && (
          <div>
            <dt className="text-xs text-slate-600">Años para la PC y la PAP</dt>
            <dd className="m-0 font-semibold tabular-amount">
              {equivalentes} <span className="text-xs font-normal text-slate-600">en lugar de {anios}</span>
            </dd>
          </div>
        )}
        <div>
          <dt className="text-xs text-slate-600">Quita sobre la PC y la PAP</dt>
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
export function JudicialCriteria({ result }: { result: HaberInicialResultado }) {
  const criterios = result.criterios_judiciales
  if (!criterios?.length) return null
  const topes = criterios.filter((criterio) => !isEquivalence(criterio))
  const equivalencias = criterios.filter(isEquivalence)
  return (
    <section id="reclamos-section" aria-labelledby="reclamos-heading" className="grid min-w-0 gap-3 scroll-mt-16">
      <div className="grid gap-1">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><Gavel aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h2 id="reclamos-heading" className="surface-heading m-0">Reclamos posibles</h2>
        </div>
        <p className="m-0 text-sm text-slate-700 prose-measure">
          {topes.length > 0 && (topes.some(({ respaldo }) => respaldo)
            ? 'Topes que se aplicaron a este haber y que la Corte Suprema o una cámara federal declararon inconstitucionales en algún caso: cada tarjeta dice quién. '
            : 'Topes que se aplicaron a este haber y que la Corte Suprema declaró inconstitucionales en algún caso. ')}
          No es lo que paga ANSES: sirve para evaluar un reclamo, que se resuelve caso por caso.
        </p>
      </div>
      {topes.length > 0 && (
        <div className="moratoria-opciones">
          {topes.map((criterio) => <ReclamoCard key={criterio.criterio} criterio={criterio} />)}
        </div>
      )}
      {equivalencias.length > 0 && (
        <section aria-labelledby="equivalencia-heading" className="grid min-w-0 gap-3">
          <div className="grid gap-1">
            <h3 id="equivalencia-heading" className="m-0 text-base font-semibold text-slate-900">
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
              <EquivalenciaCard key={criterio.criterio} criterio={criterio} anios={result.anios_computados.total} />
            ))}
          </div>
        </section>
      )}
    </section>
  )
}
