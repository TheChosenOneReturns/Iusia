import '../../styles/resultados.css'
import { ExternalLink } from 'lucide-react'
import { useId, useRef, useState, type ReactNode } from 'react'
import type { components } from '../../api/schema'
import type { Retrato } from '../../lib/retrato'
import { useEntrada } from '../../lib/useEntrada'
import { MoneyDisplay } from './TraceabilityPrimitives'

type Paso = components['schemas']['Paso']
export type TonoDeParte = 'verde' | 'oro' | 'lila' | 'rosa' | 'celeste'

export interface Parte {
  id: string
  nombre: string
  valor: string
  tono: TonoDeParte
  /** Rayada: se distingue sin el color, como los intereses al lado del capital. */
  tramada?: boolean
  nota?: ReactNode
  /** De la trazabilidad: con esto la parte se toca y muestra su cuenta. */
  paso?: Paso
  /** Una cuenta que no sale de un paso, como la de cada beneficiario. */
  cuenta?: readonly { rotulo: string; valor: ReactNode }[]
  /** Quien la cobra, en un medallón. */
  retrato?: Retrato
  /** No recibe nada: se ve en gris, con el motivo. */
  apagada?: boolean
}

const cuentaDelPaso = ({ formula, norma, fuente, fuente_url: url }: Paso) => [
  { rotulo: 'La cuenta', valor: <span className="tabular-amount">{formula}</span> },
  { rotulo: 'La norma', valor: norma },
  {
    rotulo: 'La fuente',
    valor: url?.startsWith('https://')
      ? <a href={url} target="_blank" rel="noopener noreferrer">{fuente ?? 'Texto oficial'} <ExternalLink aria-hidden="true" size={13} /><span className="sr-only"> (se abre en otra pestaña)</span></a>
      : fuente ?? 'Sale de los datos del caso',
  },
]

/** Lo que mide una parte en la barra: solo ubica en la pantalla los importes que dio la API. */
const ancho = (valor: string, total: number) => (total > 0 ? Math.max(0, (Number(valor) / total) * 100) : 0)

/**
 * De qué está hecho un importe (DESIGN.md §21.1bq): una barra repartida y, debajo, cada parte con su importe. Al tocar una,
 * la pluma la subraya y se abre su cuenta: la fórmula, la norma y la fuente. Va sobre la tinta del veredicto.
 */
export function Reparto({ rotulo, partes, entero, pie }: {
  rotulo: string
  partes: readonly Parte[]
  /** Si las partes no llenan la barra, el importe entero: lo que falta queda rayado. */
  entero?: string
  pie?: ReactNode
}) {
  const id = useId()
  const barra = useEntrada<HTMLDivElement>()
  const [elegida, setElegida] = useState<string>()
  const tintas = useRef(new Map<string, SVGPathElement>())
  const total = entero === undefined ? partes.reduce((suma, { valor }) => suma + Math.max(0, Number(valor)), 0) : Number(entero)
  const abierta = partes.find((parte) => parte.id === elegida)
  const cuenta = abierta?.cuenta ?? (abierta?.paso && cuentaDelPaso(abierta.paso))

  function elegir(parte: Parte) {
    const nueva = parte.id === elegida ? undefined : parte.id
    setElegida(nueva)
    const tinta = tintas.current.get(parte.id)
    if (!nueva || !tinta) return
    import('../../lib/pluma').then((p) => {
      if (p.vienePluma()) return p.trazar(tinta, { ms: 340, vuelo: 220, prioridad: true })
    }).catch(() => undefined)
  }

  return (
    <div className="reparto" data-elige={abierta ? '' : undefined}>
      <div ref={barra} className="reparto-barra" aria-hidden="true">
        {partes.map(({ id: clave, valor, tono, tramada }) => ancho(valor, total) > 0 && (
          <i key={clave} data-tono={tono} data-tramada={tramada || undefined} data-elegida={clave === elegida || undefined} style={{ flexGrow: ancho(valor, total) }} />
        ))}
        {entero !== undefined && <i className="reparto-resto" style={{ flexGrow: Math.max(0, 100 - partes.reduce((suma, { valor }) => suma + ancho(valor, total), 0)) }} />}
      </div>
      <ul role="list" aria-label={rotulo} className="reparto-partes" data-retratos={partes.some(({ retrato }) => retrato) || undefined}>
        {partes.map((parte) => {
          const cuerpo = (
            <>
              {parte.retrato && <span className="reparto-medalla" data-retrato={parte.retrato} aria-hidden="true" />}
              <span className="reparto-nombre">{parte.nombre}</span>
              <MoneyDisplay amount={parte.valor} className="reparto-valor" />
              {parte.nota && <span className="reparto-nota">{parte.nota}</span>}
            </>
          )
          return (
            <li key={parte.id} data-tono={parte.tono} data-tramada={parte.tramada || undefined} data-elegida={parte.id === elegida || undefined} data-apagada={parte.apagada || undefined}>
              {parte.paso || parte.cuenta ? (
                <button type="button" className="reparto-parte" aria-expanded={parte.id === elegida} aria-controls={parte.id === elegida ? id : undefined} onClick={() => elegir(parte)}>
                  {cuerpo}
                  <svg className="reparto-tinta" viewBox="0 0 240 12" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                    <path ref={(linea) => { if (linea) tintas.current.set(parte.id, linea); else tintas.current.delete(parte.id) }} d="M2 7C52 3.4 118 3 238 5.4" pathLength={1} />
                  </svg>
                </button>
              ) : <div className="reparto-parte">{cuerpo}</div>}
            </li>
          )
        })}
      </ul>
      {cuenta && (
        <dl id={id} key={elegida} className="reparto-cuenta no-print">
          {cuenta.map(({ rotulo: titulo, valor }) => <div key={titulo}><dt>{titulo}</dt><dd>{valor}</dd></div>)}
        </dl>
      )}
      {pie && <p className="reparto-pie">{pie}</p>}
    </div>
  )
}
