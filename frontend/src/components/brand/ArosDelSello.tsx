import '../../styles/palacio.css'
import { useId, type CSSProperties } from 'react'
import rosetaSvg from '../../assets/guilloche/roseta.svg?raw'

/** Las seis rutas de la roseta (`scripts/generar-guilloche.mjs`): tres aros de epitrocoides, cada uno en dos fases. */
const RUTAS = [...rosetaSvg.matchAll(/<path\b[^>]*\sd="([^"]+)"/g)].map(([, d]) => d)

/**
 * Cada aro gira solo, como en el torno de un grabador: el del medio, al revés. Entran de adentro hacia afuera, con
 * la obra del palacio.
 */
const AROS = [
  { rutas: RUTAS.slice(0, 2), vuelta: 90, sentido: 1, entra: 0.2 },
  { rutas: RUTAS.slice(2, 4), vuelta: 120, sentido: -1, entra: 0.5 },
  { rutas: RUTAS.slice(4, 6), vuelta: 160, sentido: 1, entra: 0.8 },
]

/**
 * Los aros del sello en el acceso (DESIGN.md §11.1): la roseta de guilloché de la casa, centrada en la marca como el
 * medallón de un billete.
 *
 * - Al llegar, cada aro se traza como con un espirógrafo, con un cometa de luz en la punta (`animar`).
 * - Después giran sin parar, cada uno a su ritmo; el giro va en la tarjeta gráfica y no repinta nada.
 * - Una luz quieta los hace brillar al pasar, y destellan cuando el sello del frontón se enciende.
 *
 * Con movimiento reducido aparecen quietos y ya trazados. Solo decoración.
 */
export function ArosDelSello({ animar, className }: { animar: boolean; className?: string }) {
  const tinta = `aros-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`
  return (
    <div aria-hidden="true" className={['aros', className].filter(Boolean).join(' ')} data-animar={animar || undefined}>
      <svg className="aros-defs" width="0" height="0" focusable="false">
        <defs>
          {/* El holograma de la casa (--iridiscente), en diagonal: jade, cian, violeta, lila y pervinca. */}
          <linearGradient id={tinta} x1="0" y1="0" x2="400" y2="400" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#3fd6a8" />
            <stop offset="0.28" stopColor="#5fb4ff" />
            <stop offset="0.52" stopColor="#8b6cf5" />
            <stop offset="0.76" stopColor="#c9b5ff" />
            <stop offset="1" stopColor="#6d7dff" />
          </linearGradient>
        </defs>
      </svg>
      {AROS.map(({ rutas, vuelta, sentido, entra }, indice) => {
        const ritmo = { '--vuelta': `${vuelta}s`, '--sentido': sentido > 0 ? 'normal' : 'reverse', '--entra': `${entra}s` } as CSSProperties
        return (
          <div key={indice} className="aro" style={ritmo}>
            {/* El giro va en un div y no en el svg: así Chrome lo lleva en la tarjeta gráfica, sin tocar el hilo principal. */}
            <div className="aro-giro">
              <svg viewBox="0 0 400 400" focusable="false" fill="none" stroke={`url(#${tinta})`}>
                {rutas.map((d, fase) => <path key={fase} d={d} pathLength={1} className="aro-linea" />)}
                {animar && rutas.map((d, fase) => (
                  <g key={fase} className="aro-cometa">
                    <path d={d} pathLength={1} className="aro-cometa-halo" />
                    <path d={d} pathLength={1} className="aro-cometa-punta" />
                  </g>
                ))}
              </svg>
            </div>
            {/* El brillo: una copia clara del aro, que gira igual, vista a través de dos haces de luz quietos. */}
            <div className="aro-luz">
              <div className="aro-giro">
                <svg viewBox="0 0 400 400" focusable="false" fill="none">
                  {rutas.map((d, fase) => <path key={fase} d={d} className="aro-brillo" />)}
                </svg>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
