import { ExternalLink } from 'lucide-react'
import type { ReactNode } from 'react'
import { Marcado } from '../../components/ui/Marcado'
import { RequisitosMedidos } from '../../components/ui/RequisitosMedidos'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { pastillas } from './pastillas'
import { estadoDeVia, nombresDeVia, type Via } from './encuadreDraft'

/** Una vía del encuadre (T-171), entera: lo que paga, lo que tiene y exige, lo que falta y su norma. */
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
  return (
    <article className="surface via-card via-hoja" aria-labelledby={id} data-disponible={estado === 'cumple' || undefined}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={id} className="surface-heading m-0">{nombresDeVia[via.codigo]}</h3>
        <span className="flex flex-wrap gap-1.5">
          {mayor && <StatusPill tone="official">La que más paga</StatusPill>}
          <StatusPill tone={tone} icon={icon}>{texto}</StatusPill>
        </span>
      </div>
      {via.haber && (estado !== 'no_cumple' || via.codigo !== 'puam') && (
        <div className="via-hoja-haber">
          <p className="via-haber m-0">
            {estado !== 'cumple' && (
              <span className="block font-sans text-sm font-normal text-slate-600">
                {estado === 'no_cumple' ? 'Haber de referencia, si llegara a cumplirlos' : 'Importe de referencia'}
              </span>
            )}
            {mayor
              ? <Marcado forma="rodea" clave="encuadre" espera={500}><MoneyDisplay amount={via.haber} weight="semibold" /></Marcado>
              : <MoneyDisplay amount={via.haber} weight="semibold" />}
            <span className="block font-sans text-sm font-normal text-slate-600">por mes, sin el bono</span>
            {tope > 0 && estado !== 'no_cumple' && <span className="via-barra" aria-hidden="true"><i style={{ inlineSize: `${Math.min(100, (Number(via.haber) / tope) * 100)}%` }} /></span>}
          </p>
          {accion}
        </div>
      )}
      <RequisitosMedidos requisitos={via.requisitos} />
      {via.faltan.length > 0 && (
        <div className="callout-banner is-warning m-0 text-sm">
          <p className="m-0 font-semibold">Falta cargar</p>
          <ul className="m-0 list-disc ps-5">{via.faltan.map(({ campo, texto: dato }) => <li key={campo}>{dato}</li>)}</ul>
        </div>
      )}
      {via.notas.length > 0 && (
        <ul className="m-0 grid list-disc gap-1 ps-5 text-sm text-slate-700">{via.notas.map((nota) => <li key={nota}>{nota}</li>)}</ul>
      )}
      {via.a_confirmar.length > 0 && (
        <div className="grid gap-1.5 text-sm text-slate-700">
          <h4 className="m-0 subtitulo text-slate-900">Qué hay que confirmar ante ANSES</h4>
          <ul className="m-0 grid list-disc gap-1 ps-5">{via.a_confirmar.map((condicion) => <li key={condicion}>{condicion}</li>)}</ul>
        </div>
      )}
      <p className="m-0 text-sm text-slate-600">
        {via.norma} · <a href={via.fuente_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">Texto oficial <ExternalLink aria-hidden="true" size={12} /></a>
      </p>
      {!via.haber && accion}
    </article>
  )
}
