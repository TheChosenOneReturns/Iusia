import type { CasoResumen } from '../../lib/casos/types'
import { cumple, vistas, type Vista } from './senales'

/**
 * La actividad del estudio (E4-05, DESIGN.md §21.1bc): cada número es un filtro de la tabla de abajo y cuenta las
 * filas que va a mostrar, con los demás filtros ya puestos. No compara personas ni mide productividad.
 */
export function ActividadDeCasos({ casos, elegida, vigente, onElegir }: {
  /** Los de la tabla sin este filtro. */
  casos: CasoResumen[]
  elegida: Vista | null
  vigente?: string
  onElegir: (vista: Vista | null) => void
}) {
  return (
    <div className="casos-actividad no-print">
      <div role="group" aria-label="Ver los casos por situación" className="casos-cifras">
        {(Object.keys(vistas) as Vista[]).map((vista) => {
          const cantidad = casos.filter((caso) => cumple(caso, vista, vigente)).length
          const puesta = vista === elegida
          return (
            // Un número en cero no abre nada, salvo para sacar el filtro.
            <button key={vista} type="button" className="casos-cifra" aria-pressed={puesta} disabled={cantidad === 0 && !puesta}
              onClick={() => onElegir(puesta ? null : vista)}>
              <strong>{cantidad}</strong> <span>{vistas[vista].titulo}</span>
            </button>
          )
        })}
      </div>
      {elegida && (
        <p className="casos-cifras-detalle">
          <span><strong>{vistas[elegida].titulo}.</strong> {vistas[elegida].explica}</span>
          <button type="button" className="casos-accion" onClick={() => onElegir(null)}>Ver todos</button>
        </p>
      )}
    </div>
  )
}
