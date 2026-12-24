import { CheckCircle2, ChevronDown, Clock3, ExternalLink, XCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import { Marcado } from '../../components/ui/Marcado'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { estadoDeVia, nombresDeVia, type Via } from './encuadreDraft'

const pastillas = {
  cumple: { tone: 'positive', icon: CheckCircle2, texto: 'Cumple lo evaluado' },
  a_confirmar: { tone: 'warning', icon: Clock3, texto: 'A confirmar' },
  falta_dato: { tone: 'warning', icon: Clock3, texto: 'Falta un dato' },
  no_cumple: { tone: 'prescribed', icon: XCircle, texto: 'No cumple' },
} as const

function Detalle({ via }: { via: Via }) {
  return (
    <>
      <ul className="via-requisitos m-0 list-none p-0" data-pluma="tilda">
        {via.requisitos.map(({ requisito, cumple, detalle }) => (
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
      {via.faltan.length > 0 && (
        <div className="callout-banner is-warning m-0 text-sm">
          <p className="m-0 font-semibold">Falta cargar</p>
          <ul className="m-0 list-disc ps-5">{via.faltan.map(({ campo, texto }) => <li key={campo}>{texto}</li>)}</ul>
        </div>
      )}
      {via.notas.length > 0 && (
        <ul className="m-0 grid list-disc gap-1 ps-5 text-sm text-slate-700">{via.notas.map((nota) => <li key={nota}>{nota}</li>)}</ul>
      )}
      {via.a_confirmar.length > 0 && (
        <details className="avisos-plegados text-sm text-slate-700">
          <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-slate-900">Qué hay que confirmar ante ANSES</summary>
          <ul className="m-0 grid list-disc gap-1 ps-5">{via.a_confirmar.map((condicion) => <li key={condicion}>{condicion}</li>)}</ul>
        </details>
      )}
      <p className="m-0 text-xs text-slate-600">
        {via.norma} · <a href={via.fuente_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">Texto oficial <ExternalLink aria-hidden="true" size={12} /></a>
      </p>
    </>
  )
}

/** Una vía del encuadre (T-171). Las que no se cumplen quedan en una línea, con el primer requisito que falta. */
export function ViaDelEncuadre({ via, mayor, tope, accion }: {
  via: Via
  mayor: boolean
  /** El haber más alto de las que se comparan: la barra solo ubica cada importe frente a ese. */
  tope: number
  accion?: ReactNode
}) {
  const estado = estadoDeVia(via)
  const { tone, icon, texto } = pastillas[estado]
  const id = `encuadre-${via.codigo}`
  const nombre = nombresDeVia[via.codigo]
  if (estado === 'no_cumple') {
    const motivo = via.requisitos.find(({ cumple }) => !cumple)
    return (
      <details className="surface moratoria-no-disponible" aria-labelledby={id}>
        <summary className="moratoria-no-disponible-resumen">
          <StatusPill tone={tone} icon={icon}>{texto}</StatusPill>
          <span className="grid min-w-0 gap-0.5">
            <span id={id} className="font-semibold text-slate-900">{nombre}</span>
            {motivo && <span className="moratoria-no-disponible-motivo">{motivo.requisito}: {motivo.detalle}</span>}
          </span>
          <ChevronDown aria-hidden="true" size={16} className="campo-opcional-chevron" />
        </summary>
        <div className="grid gap-2.5 px-4 pb-4 text-sm text-slate-700">
          {via.haber && via.codigo !== 'puam' && (
            <p className="m-0">Haber de referencia, si llegara a cumplirlos: <MoneyDisplay amount={via.haber} weight="semibold" className="whitespace-nowrap" /></p>
          )}
          <Detalle via={via} />
        </div>
      </details>
    )
  }
  return (
    <article className="surface via-card grid content-start gap-3 p-4" aria-labelledby={id} data-disponible={estado === 'cumple' || undefined}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={id} className="m-0 text-base font-semibold text-slate-900">{nombre}</h3>
        <span className="flex flex-wrap gap-1.5">
          {mayor && <StatusPill tone="official">La que más paga</StatusPill>}
          <StatusPill tone={tone} icon={icon}>{texto}</StatusPill>
        </span>
      </div>
      {via.haber && (
        <p className="via-haber m-0">
          {estado !== 'cumple' && <span className="block font-sans text-sm font-normal text-slate-600">Importe de referencia</span>}
          {mayor
            ? <Marcado forma="rodea" clave="encuadre" espera={500}><MoneyDisplay amount={via.haber} weight="semibold" /></Marcado>
            : <MoneyDisplay amount={via.haber} weight="semibold" />}
          <span className="block font-sans text-sm font-normal text-slate-600">por mes, sin el bono</span>
          {tope > 0 && <span className="via-barra" aria-hidden="true"><i style={{ inlineSize: `${Math.min(100, (Number(via.haber) / tope) * 100)}%` }} /></span>}
        </p>
      )}
      <Detalle via={via} />
      {accion}
    </article>
  )
}
