import { useEffect, useState, type CSSProperties } from 'react'
import { movimientoPermitido } from '../../../lib/movimiento'
import { PALACIO } from './obra'
import type { FaseObra } from './tipos'

/** Lo que dura la obra entera, en segundos: después ya no queda nada que dibujar. */
const FIN = Math.max(...PALACIO.fases.map((fase) => fase.inicio + fase.duracion))
/** El sello del frontón (scripts/generar-grabados.mjs): la luz se asienta ahí cuando termina de grabarse. */
const SELLO = { x: 1200, y: 122, r: 25 }
const FIN_DEL_SELLO = Math.max(...PALACIO.fases.filter((fase) => fase.id === 'sello').map((fase) => fase.inicio + fase.duracion))

const lienzo = {
  viewBox: `0 0 ${PALACIO.ancho} ${PALACIO.alto}`,
  preserveAspectRatio: 'xMidYMax slice',
  focusable: 'false' as const,
  fill: 'none',
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

const tiempo = (fase: FaseObra): CSSProperties => ({ animationDelay: `${fase.inicio}s`, animationDuration: `${fase.duracion}s` })

/**
 * La estela de la luz que dibuja, como fracción de la ruta. Se mide en tiempo, no en largo: la luz deja ver lo que
 * recorrió en los últimos 35 ms, así un trazo lento lleva un punto encendido y un rayado rápido, un barrido.
 */
function estela(fase: FaseObra, largo: number, factor: number) {
  const unidades = Math.min(Math.max((largo / fase.duracion) * 0.035, 16), 260) * factor
  return Math.min(unidades / Math.max(largo, 1), 0.6)
}

/**
 * El palacio grabado del acceso, que se construye (DESIGN.md §11.1). Es el mismo dibujo de `palacio.svg` (templo con
 * dos alas, explanada, urnas y faroles), separado en fases de obra por `scripts/generar-grabados.mjs`: trazado y
 * explanada, escalinata y zócalos, columnas desde el centro, pilastras y ventanas, entablamento y áticos, frontón con
 * su sello y, al final, el cielo renglón por renglón.
 *
 * La luz del lienzo:
 * - cada trazo se graba con una luz en la punta, que deja una estela corta y se apaga cuando la línea termina;
 * - una luz rasante cruza el lienzo mientras se construye y hace brillar las líneas por donde pasa;
 * - detrás del templo sube una lumbre a medida que la obra crece, y al final se asienta en el sello del frontón.
 *
 * `animar` en falso, o con movimiento reducido, aparece terminado y con la lumbre quieta. Las luces de los trazos
 * solo existen mientras dura la obra. Solo líneas y degradés: sin canvas ni filtros.
 */
export function PalacioEnObra({ animar, className }: { animar: boolean; className?: string }) {
  const { alto, fases } = PALACIO
  const [luces, setLuces] = useState(() => animar && movimientoPermitido())
  useEffect(() => {
    if (!luces) return
    const id = window.setTimeout(() => setLuces(false), (FIN + 0.3) * 1000)
    return () => window.clearTimeout(id)
  }, [luces])

  return (
    <div aria-hidden="true" className={['palacio-obra', className].filter(Boolean).join(' ')} data-animar={animar || undefined}>
      <span className="palacio-lumbre" />
      <div className="palacio-lienzo">
        <svg {...lienzo} className="palacio">
          <defs>
            {/* La tinta de los grabados (--grabado-tinta): lila arriba, pervinca abajo */}
            <linearGradient id="palacio-tinta" x1="0" y1="0" x2="0" y2={alto} gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#f1ebff" />
              <stop offset="0.42" stopColor="#c2acff" />
              <stop offset="1" stopColor="#8d8cff" />
            </linearGradient>
            <radialGradient id="palacio-sello-luz">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="0.3" stopColor="#e4d8ff" stopOpacity="0.85" />
              <stop offset="1" stopColor="#c9b5ff" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx={SELLO.x} cy={SELLO.y} r={SELLO.r * 3.4} fill="url(#palacio-sello-luz)" className="palacio-sello-luz"
            style={{ animationDelay: `${FIN_DEL_SELLO - 0.35}s` }} />
          <g stroke="url(#palacio-tinta)">
            {fases.map((fase, i) => fase.trazos.map((trazo) => (
              <path
                key={`${i}-${trazo.ancho}`}
                d={trazo.d}
                strokeWidth={trazo.ancho}
                pathLength={1}
                className={fase.guia ? 'palacio-guia' : 'palacio-trazo'}
                style={tiempo(fase)}
              />
            )))}
          </g>
        </svg>
        {luces && (
          <svg {...lienzo} className="palacio-luces">
            {fases.map((fase, i) => fase.trazos.map((trazo) => (
              <g key={`${i}-${trazo.ancho}`} data-guia={fase.guia || undefined}>
                <path d={trazo.d} strokeWidth={Math.max(trazo.ancho * 7, 7)} pathLength={1} className="palacio-luz palacio-luz-halo"
                  style={{ ...tiempo(fase), '--luz': estela(fase, trazo.largo, 2.2) } as CSSProperties} />
                <path d={trazo.d} strokeWidth={trazo.ancho * 2.3} pathLength={1} className="palacio-luz"
                  style={{ ...tiempo(fase), '--luz': estela(fase, trazo.largo, 1) } as CSSProperties} />
              </g>
            )))}
          </svg>
        )}
      </div>
      <span className="palacio-rasante" />
      <span className="palacio-rasante palacio-rasante-velo" />
    </div>
  )
}
