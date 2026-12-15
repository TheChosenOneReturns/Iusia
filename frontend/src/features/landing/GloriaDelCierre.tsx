import type { CSSProperties } from 'react'
import { Marca } from '../../components/brand/Marca'

/** Centro solar y lienzo propio del sol naciente, sin recortes superiores. */
const CENTRO = { x: 260, y: 224 }
const VISTA = { x: 0, y: 0, ancho: 520, alto: 265 }

/** 37 rayos en semicírculo completo (180° a 360°, cada 5°), alternando largos y cortos. */
const RAYOS = Array.from({ length: 37 }, (_, i) => {
  const grados = 180 + i * 5
  const rad = (grados * Math.PI) / 180
  const largo = i % 2 === 0
  const r0 = largo ? 92 : 96
  const r1 = largo ? 198 : 152
  const x1 = (CENTRO.x + r0 * Math.cos(rad)).toFixed(1)
  const y1 = (CENTRO.y + r0 * Math.sin(rad)).toFixed(1)
  const x2 = (CENTRO.x + r1 * Math.cos(rad)).toFixed(1)
  const y2 = (CENTRO.y + r1 * Math.sin(rad)).toFixed(1)
  const distancia = Math.abs(grados - 270) / 90
  return {
    d: `M${x1} ${y1}L${x2} ${y2}`,
    ancho: largo ? 1.55 : 1.15,
    retraso: Math.round(distancia * 420),
    onda: Math.round(distancia * 1600),
  }
})

const ARCOS_SOLARES = [74, 84].map((r) => `M${CENTRO.x - r} ${CENTRO.y} A${r} ${r} 0 0 1 ${CENTRO.x + r} ${CENTRO.y}`)

/**
 * La gloria del cierre (frontend/sitio/DESIGN.md §7, fila 10): sol semicircular completo sobre el medallón de la marca,
 * sin recorte superior, con respiración solar suave, onda radial de luminosidad y anillo orbital fino.
 */
export default function GloriaDelCierre() {
  return (
    <>
      <svg className="landing-gloria-rayos" viewBox={`${VISTA.x} ${VISTA.y} ${VISTA.ancho} ${VISTA.alto}`}
        fill="none" strokeLinecap="round" aria-hidden="true" focusable="false">
        <g className="landing-gloria-corona">
          {ARCOS_SOLARES.map((d, i) => (
            <path key={i} d={d} strokeWidth={i === 0 ? 1.1 : 0.85} className="landing-gloria-arco" />
          ))}
          {RAYOS.map(({ d, ancho, retraso, onda }, indice) => (
            <path key={indice} d={d} strokeWidth={ancho} pathLength={1} className="landing-gloria-rayo"
              style={{ '--retraso': `${retraso}ms`, '--onda': `${onda}ms` } as CSSProperties} />
          ))}
        </g>
        <g className="landing-gloria-orbita">
          <circle cx={CENTRO.x} cy={CENTRO.y} r={64} strokeWidth={0.85} strokeDasharray="3 5" className="landing-gloria-orbita-aro" />
          <circle cx={CENTRO.x - 64} cy={CENTRO.y} r={2.2} className="landing-gloria-orbita-punto" />
          <circle cx={CENTRO.x + 64} cy={CENTRO.y} r={2.2} className="landing-gloria-orbita-punto" />
        </g>
      </svg>
      <span className="landing-gloria-sello" aria-hidden="true"
        style={{
          '--x': `${(CENTRO.x / VISTA.ancho) * 100}%`,
          '--y': `${(CENTRO.y / VISTA.alto) * 100}%`,
        } as CSSProperties}>
        <Marca tamano={72} />
      </span>
    </>
  )
}
