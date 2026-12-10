import type { CSSProperties } from 'react'
import { PALACIO } from '../../components/brand/palacio/obra'

/** El sello del frontón y la gloria que sale de él, en unidades del lienzo del palacio (scripts/generar-grabados.mjs). */
const SELLO = { x: 1200, y: 122 }
const VISTA = { x: 470, y: 10, ancho: 1460, alto: 150 }

/** Cada línea de una fase, por separado: la obra junta las de un mismo grosor en una sola ruta. */
function lineas(id: string) {
  return PALACIO.fases.filter((fase) => fase.id === id)
    .flatMap((fase) => fase.trazos)
    .flatMap(({ d, ancho }) => d.split(/(?=M)/).filter(Boolean).map((tramo) => ({ d: tramo, ancho })))
}

/** Los rayos salen del centro hacia los costados: cada uno espera según lo lejos que nace del sello. */
const RAYOS = [...lineas('gloria').map((rayo) => ({ ...rayo, largo: true })), ...lineas('gloria-fina').map((rayo) => ({ ...rayo, largo: false }))]
  .map((rayo) => {
    const x = Number(/^M\s*(-?[\d.]+)/.exec(rayo.d)?.[1] ?? SELLO.x)
    return { ...rayo, retraso: Math.round((Math.abs(x - SELLO.x) / 720) * 900) }
  })

const AROS = lineas('sello').map((aro, indice) => ({ ...aro, vuelta: 60 + indice * 25, sentido: indice % 2 === 0 ? 'normal' : 'reverse' }))
const VISTA_DEL_SELLO = `${SELLO.x - 30} ${SELLO.y - 30} 60 60`

/**
 * La gloria del cierre (DESIGN.md §11.17): los rayos del frontón del palacio, que se imprimen del centro hacia los
 * costados al entrar en vista, y el medallón del sello, con cada aro girando en su capa (no repinta). Viaja en el
 * mismo chunk que el palacio, con la obra.
 */
export default function GloriaDelCierre() {
  return (
    <>
      <svg className="landing-gloria-rayos" viewBox={`${VISTA.x} ${VISTA.y} ${VISTA.ancho} ${VISTA.alto}`}
        fill="none" strokeLinecap="round" aria-hidden="true" focusable="false">
        {RAYOS.map(({ d, ancho, largo, retraso }, indice) => (
          <path key={indice} d={d} strokeWidth={ancho * (largo ? 1.6 : 1.1)} pathLength={1}
            className={largo ? 'landing-gloria-rayo is-largo' : 'landing-gloria-rayo'}
            style={{ '--retraso': `${retraso}ms` } as CSSProperties} />
        ))}
      </svg>
      <span className="landing-gloria-sello" aria-hidden="true"
        style={{
          '--x': `${((SELLO.x - VISTA.x) / VISTA.ancho) * 100}%`,
          '--y': `${((SELLO.y - VISTA.y) / VISTA.alto) * 100}%`,
          '--lado': `${(60 / VISTA.ancho) * 100}%`,
        } as CSSProperties}>
        {AROS.map(({ d, ancho, vuelta, sentido }, indice) => (
          <span key={indice} className="landing-gloria-aro" style={{ '--vuelta': `${vuelta}s`, '--sentido': sentido } as CSSProperties}>
            <svg viewBox={VISTA_DEL_SELLO} fill="none" strokeLinecap="round" focusable="false">
              <path d={d} strokeWidth={ancho * 1.4} />
            </svg>
          </span>
        ))}
      </span>
    </>
  )
}
