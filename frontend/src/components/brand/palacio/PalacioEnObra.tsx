import { PALACIO } from './obra'

/**
 * El palacio grabado del acceso, que se construye (DESIGN.md §11.1). Es el mismo dibujo de `palacio.svg` (templo con
 * dos alas, explanada, urnas y faroles), separado en fases de obra por `scripts/generar-grabados.mjs`: trazado y
 * explanada, escalinata y zócalos, columnas desde el centro, pilastras y ventanas, entablamento y áticos, frontón con
 * su sello y, al final, el cielo renglón por renglón.
 *
 * - Cada fase es un trazo de pocas rutas: el rayado se graba línea por línea, en el orden en que se dibujó.
 * - `animar` en falso, o con movimiento reducido, aparece terminado.
 * - Solo líneas: sin canvas, sin capas extra y sin bucles.
 */
export function PalacioEnObra({ animar, className }: { animar: boolean; className?: string }) {
  const { ancho, alto, fases } = PALACIO
  return (
    <div aria-hidden="true" className={['palacio-obra', className].filter(Boolean).join(' ')}>
      <svg
        viewBox={`0 0 ${ancho} ${alto}`}
        preserveAspectRatio="xMidYMax slice"
        focusable="false"
        className="palacio"
        data-animar={animar || undefined}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <defs>
          {/* La tinta de los grabados (--grabado-tinta): lila arriba, pervinca abajo */}
          <linearGradient id="palacio-tinta" x1="0" y1="0" x2="0" y2={alto} gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#f1ebff" />
            <stop offset="0.42" stopColor="#c2acff" />
            <stop offset="1" stopColor="#8d8cff" />
          </linearGradient>
        </defs>
        <g stroke="url(#palacio-tinta)">
          {fases.map((fase, i) => fase.trazos.map((trazo) => (
            <path
              key={`${i}-${trazo.ancho}`}
              d={trazo.d}
              strokeWidth={trazo.ancho}
              pathLength={1}
              className={fase.guia ? 'palacio-guia' : 'palacio-trazo'}
              style={{ animationDelay: `${fase.inicio}s`, animationDuration: `${fase.duracion}s` }}
            />
          )))}
        </g>
      </svg>
    </div>
  )
}
