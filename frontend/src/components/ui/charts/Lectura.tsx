import { Pin } from 'lucide-react'
import type { ReactNode } from 'react'

export interface ValorLeido { id: string; rotulo: string; texto: string; color: string; trazo?: string }

/**
 * Lo que dice el gráfico en el punto elegido, en grande y siempre en el mismo lugar (DESIGN.md §21.1br): al recorrerlo cambian
 * la fecha y los importes. Repite en la pantalla lo que el gráfico ya anuncia con `aria-live`.
 */
export function Lectura({ titulo, valores, extras, fijo = false }: { titulo: ReactNode; valores: readonly ValorLeido[]; extras: readonly { label: string; value: string }[]; fijo?: boolean }) {
  return (
    <div className="lectura" aria-hidden="true">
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
