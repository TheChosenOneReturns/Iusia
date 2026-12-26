import { Pin } from 'lucide-react'
import type { ReactNode } from 'react'
import { useLugarDeLectura, type PuntoLeido } from './useLugarDeLectura'

export interface ValorLeido { id: string; rotulo: string; texto: string; color: string; trazo?: string }

/**
 * Lo que dice el gráfico en el punto elegido, en grande y siempre en el mismo lugar (DESIGN.md §21.1br): al recorrerlo cambian
 * la fecha y los importes. Repite en la pantalla lo que el gráfico ya anuncia con `aria-live`.
 */
export function Lectura({ titulo, valores, extras, fijo = false, clave, puntos }: PuntoLeido & {
  titulo: ReactNode
  fijo?: boolean
  /** Qué gráfico es: con otros datos se vuelve a guardar el lugar. */
  clave: string
  /** Todo lo que se puede llegar a leer, para que el alto no cambie al recorrerlo. */
  puntos: () => readonly PuntoLeido[]
}) {
  const lugar = useLugarDeLectura(clave, puntos)
  return (
    <div ref={lugar} className="lectura" aria-hidden="true">
      <span className="lectura-titulo">{titulo}{fijo && <Pin size={13} strokeWidth={2.2} />}</span>
      <span className="lectura-valores">
        {valores.map(({ id, rotulo, texto, color, trazo }) => (
          <span key={id} className="lectura-valor">
            {valores.length > 1 && <small><i className={`iusia-chart-swatch ${trazo && trazo !== 'solid' ? `is-${trazo}` : ''}`} style={{ borderColor: color }} />{rotulo}</small>}
            <b key={texto}>{texto}</b>
          </span>
        ))}
      </span>
      <span className="lectura-extras">{extras.map(({ label, value }) => <span key={label}>{label} <strong>{value}</strong></span>)}</span>
    </div>
  )
}
