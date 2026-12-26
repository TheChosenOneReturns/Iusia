import { ChevronDown } from 'lucide-react'
import { contar } from '../../../lib/format'

/** El renglón de un año: cuántos meses tiene y, en chico, cómo vinieron. Al tocarlo se abre o se pliega. */
export function FilaDeAnio({ anio, meses, abierto, columnas, partes, onAlternar }: {
  anio: string
  meses: number
  abierto: boolean
  columnas: number
  /** De 0 a 1: el alto de cada mes en la tira. Solo ubica los importes que dio la API. */
  partes: readonly number[]
  onAlternar: (anio: string) => void
}) {
  return (
    <tr className="fila-anio">
      <th colSpan={columnas} scope="rowgroup">
        <button type="button" aria-expanded={abierto} onClick={() => onAlternar(anio)}>
          <strong>{anio}</strong>
          <small>{contar(meses, 'mes', 'meses')}</small>
          <span className="anio-tira" aria-hidden="true">{partes.map((p, i) => <i key={i} style={{ blockSize: `${Math.max(6, p * 100).toFixed(0)}%` }} />)}</span>
          <ChevronDown aria-hidden="true" size={17} />
        </button>
      </th>
    </tr>
  )
}
