import type { CSSProperties } from 'react'
import { COLUMNA_LAUREL } from '../../assets/grabados/landing/columna-laurel'
import { Marca } from '../../components/brand/Marca'

/** El centro de la gloria y la vista que la encuadra, en unidades del lienzo de la columna (scripts/generar-landing.mjs). */
const CENTRO = { x: 300, y: 181 }
const VISTA = { x: 40, y: 0, ancho: 520, alto: 200 }

/** Cada línea de una fase, por separado: la obra junta las de un mismo grosor en una sola ruta. */
function lineas(id: string) {
  return COLUMNA_LAUREL.fases.filter((fase) => fase.id === id)
    .flatMap((fase) => fase.trazos)
    .flatMap(({ d, ancho }) => d.split(/(?=M)/).filter(Boolean).map((tramo) => ({ d: tramo, ancho })))
}

/** Los rayos salen del centro hacia los costados: cada uno espera según lo lejos que nace de la vertical. */
const RAYOS = lineas('rayos').map((rayo) => {
  const x = Number(/^M\s*(-?[\d.]+)/.exec(rayo.d)?.[1] ?? CENTRO.x)
  return { ...rayo, retraso: Math.round((Math.abs(x - CENTRO.x) / 238) * 420) }
})

/**
 * La gloria del cierre (frontend/sitio/DESIGN.md §7, fila 10): los rayos de la columna del héroe, en oro, que se
 * imprimen del centro hacia los costados al entrar en vista y después respiran (opacidad de 0,7 a 1 en 6 s), con el
 * medallón de la columna de la marca en el centro. Viaja en el mismo chunk que la obra de la columna.
 */
export default function GloriaDelCierre() {
  return (
    <>
      <svg className="landing-gloria-rayos" viewBox={`${VISTA.x} ${VISTA.y} ${VISTA.ancho} ${VISTA.alto}`}
        fill="none" strokeLinecap="round" aria-hidden="true" focusable="false">
        {RAYOS.map(({ d, ancho, retraso }, indice) => (
          <path key={indice} d={d} strokeWidth={ancho * 1.5} pathLength={1} className="landing-gloria-rayo"
            style={{ '--retraso': `${retraso}ms` } as CSSProperties} />
        ))}
      </svg>
      <span className="landing-gloria-sello" aria-hidden="true"
        style={{
          '--x': `${((CENTRO.x - VISTA.x) / VISTA.ancho) * 100}%`,
          '--y': `${((CENTRO.y - VISTA.y) / VISTA.alto) * 100}%`,
        } as CSSProperties}>
        <Marca tamano={72} />
      </span>
    </>
  )
}
