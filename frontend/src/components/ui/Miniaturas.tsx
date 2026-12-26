import { CheckCircle2, CircleDashed, XCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import type { components } from '../../api/schema'
import { formatPesos } from '../../lib/format'
import { medidaDelRequisito } from '../../lib/requisitos'
import { MoneyDisplay } from './TraceabilityPrimitives'

/*
 * Los dibujos de las fichas (DESIGN.md §21.1bu). Cada uno muestra lo que ya trae el resultado: el ancho o el alto solo ubican en
 * la pantalla los importes que dio la API. Lo que se dibuja está escrito al lado o adentro del módulo.
 */

const parte = (valor: string | number, entero: number) => (entero > 0 ? Math.min(100, Math.max(0, (Number(valor) / entero) * 100)) : 0)

/** Un importe grande con lo que es. */
export function Cifra({ rotulo, valor, signo, children }: { rotulo: ReactNode; valor: string; signo?: '+' | '−'; children?: ReactNode }) {
  return (
    <span className="mini-cifra">
      <small>{rotulo}</small>
      <b className="whitespace-nowrap">{signo && `${signo} `}<MoneyDisplay amount={valor} /></b>
      {children}
    </span>
  )
}

/** De un entero, qué parte es cada cosa. */
export function BarraPartida({ partes }: { partes: readonly { valor: string | number; tramada?: boolean }[] }) {
  const entero = partes.reduce((suma, { valor }) => suma + Math.max(0, Number(valor)), 0)
  return (
    <span className="mini-barra" aria-hidden="true">
      {partes.map(({ valor, tramada }, i) => parte(valor, entero) > 0 && <i key={i} data-tramada={tramada || undefined} style={{ flexGrow: parte(valor, entero) }} />)}
    </span>
  )
}

/** Dos o tres importes, uno debajo del otro, con su barra. */
export function Comparadas({ filas }: { filas: readonly { rotulo: string; valor: string; destaca?: boolean }[] }) {
  const mayor = Math.max(0, ...filas.map(({ valor }) => Number(valor)))
  return (
    <span className="mini-comparadas">
      {filas.map(({ rotulo, valor, destaca }) => (
        <span key={rotulo} data-destaca={destaca || undefined}>
          <small>{rotulo}</small><MoneyDisplay amount={valor} weight="semibold" className="whitespace-nowrap" />
          <span className="mini-barra" aria-hidden="true"><i style={{ inlineSize: `${Math.max(2, parte(valor, mayor))}%` }} /></span>
        </span>
      ))}
    </span>
  )
}

const iconos = { si: CheckCircle2, no: XCircle, falta: CircleDashed }

/** Renglones con su marca. Si no entran todos, dice cuántos faltan. */
export function Renglones({ renglones, hasta = 3 }: { renglones: readonly { texto: ReactNode; nota?: ReactNode; estado?: keyof typeof iconos }[]; hasta?: number }) {
  const visibles = renglones.length > hasta ? renglones.slice(0, hasta - 1) : renglones
  return (
    <span className="mini-renglones">
      {visibles.map(({ texto, nota, estado }, i) => {
        const Icono = estado && iconos[estado]
        return <span key={i} data-estado={estado}>{Icono && <Icono aria-hidden="true" size={16} />}<span>{texto}</span>{nota !== undefined && <small>{nota}</small>}</span>
      })}
      {visibles.length < renglones.length && <span><small>y {renglones.length - visibles.length} más</small></span>}
    </span>
  )
}

/** Cada requisito con su marca y, si se puede leer, cuánto tiene de lo que se exige. */
export function RequisitosEnFicha({ requisitos }: { requisitos: readonly components['schemas']['Requisito'][] }) {
  return (
    <Renglones renglones={requisitos.map(({ requisito, cumple, detalle }) => {
      const medida = medidaDelRequisito(detalle)
      return { texto: requisito, estado: cumple ? 'si' : 'no', nota: medida && `${medida.tiene} de ${medida.exige} ${medida.unidad}` } as const
    })} />
  )
}

/** La cuenta como una cadena: un eslabón por paso y, al final, lo que dio. */
export function Cadena({ pasos }: { pasos: readonly components['schemas']['Paso'][] }) {
  const ultimo = pasos.at(-1)
  return (
    <span className="mini-cadena">
      <span aria-hidden="true">{pasos.slice(0, 9).map((_, i) => <i key={i} />)}</span>
      {ultimo && <small>Termina en {ultimo.paso.charAt(0).toLowerCase() + ultimo.paso.slice(1)}</small>}
    </span>
  )
}

/** Muchos meses, cada uno con su alto. Los marcados van con el color entero. */
export function Tira({ meses }: { meses: readonly { valor: string | number; marcado?: boolean; falta?: boolean }[] }) {
  const mayor = Math.max(0, ...meses.map(({ valor }) => Number(valor)))
  const conMarca = meses.some(({ marcado }) => marcado)
  return (
    <svg className="mini-tira" viewBox={`0 0 ${meses.length * 4} 60`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {(['resto', 'marcados', 'faltan'] as const).map((grupo) => (
        <path key={grupo} data-grupo={conMarca || grupo === 'faltan' ? grupo : 'marcados'} d={meses.map(({ valor, marcado, falta }, i) => {
          if ((falta ? 'faltan' : marcado ? 'marcados' : 'resto') !== grupo) return ''
          const alto = falta ? 60 : Math.max(3, parte(valor, mayor) * 0.6)
          return `M${i * 4 + 0.5} 60V${(60 - alto).toFixed(1)}h3V60z`
        }).join('')} />
      ))}
    </svg>
  )
}

/** Un porcentaje como un anillo. */
export function Anillo({ porcentaje, children }: { porcentaje: string; children?: ReactNode }) {
  return (
    <span className="mini-anillo">
      <svg viewBox="0 0 44 44" aria-hidden="true" focusable="false"><circle cx="22" cy="22" r="18" /><circle cx="22" cy="22" r="18" pathLength={100} strokeDasharray={`${parte(porcentaje, 100)} 100`} /></svg>
      <b>{porcentaje.replace('.', ',').replace(/,00$/, '')} %</b>
      {children && <small>{children}</small>}
    </span>
  )
}

/** Dónde cae un importe entre el mínimo y el máximo. */
export function ReglaDeTopes({ minimo, valor, maximo, escrito = false }: {
  minimo: string
  valor: string
  maximo: string
  /** Con el importe sobre su marca. */
  escrito?: boolean
}) {
  const lugar = parte(valor, Number(maximo))
  return (
    <span className="mini-regla">
      <span aria-hidden="true"><i style={{ insetInlineStart: `${parte(minimo, Number(maximo))}%` }} /><b style={{ insetInlineStart: `${lugar}%` }} />{escrito && <em style={{ insetInlineStart: `clamp(4.5rem, ${lugar}%, 100% - 4.5rem)` }}>{formatPesos(valor)}</em>}</span>
      <small>Mínimo <MoneyDisplay amount={minimo} weight="normal" className="whitespace-nowrap" /></small>
      <small>Máximo <MoneyDisplay amount={maximo} weight="normal" className="whitespace-nowrap" /></small>
    </span>
  )
}

/** Un texto que se corta en tres renglones: el entero está adentro. */
export function Extracto({ children }: { children: ReactNode }) {
  return <span className="mini-extracto">{children}</span>
}
