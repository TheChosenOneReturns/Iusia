import type { CSSProperties } from 'react'

export type Momento = 'amanecer' | 'dia' | 'atardecer' | 'noche'

/**
 * El cielo del pórtico sigue la hora de quien mira (DESIGN.md §11.2): el sol cruza de las 6 a las 20 y la luna, de las 20
 * a las 6. `--viaje` va de 0 a 1 y ubica el astro en su arco. Solo decoración.
 */
export function cieloDe(ahora: Date): { momento: Momento; estilo: CSSProperties } {
  const hora = ahora.getHours() + ahora.getMinutes() / 60
  const momento = hora >= 5.5 && hora < 9 ? 'amanecer' : hora >= 9 && hora < 17.5 ? 'dia' : hora >= 17.5 && hora < 20.5 ? 'atardecer' : 'noche'
  const viaje = momento === 'noche' ? ((hora - 20.5 + 24) % 24) / 9 : (hora - 5.5) / 15
  return { momento, estilo: { '--viaje': viaje.toFixed(3) } as CSSProperties }
}
