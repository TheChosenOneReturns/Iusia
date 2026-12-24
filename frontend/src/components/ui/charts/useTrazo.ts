import { useEffect, useLayoutEffect, useRef } from 'react'
import { gestosPermitidos } from '../../../lib/movimiento'
import type { Point2D } from './chartUtils'

const SUAVE = 'cubic-bezier(0.5, 0, 0.3, 1)'
const MS = 1250

/**
 * La primera vez que se llega a un gráfico, la pluma lo dibuja: la punta va sobre la línea y el trazo aparece detrás. Con otro
 * `clave` (otra serie u otro período) se dibuja de nuevo, sin la pluma. Sin adornos, la línea está desde el principio.
 */
export function useTrazo(clave: string | undefined, puntos: readonly (Point2D | null)[]) {
  const grupo = useRef<SVGGElement>(null)
  const camino = useRef(puntos)
  const vino = useRef(false)
  useEffect(() => { camino.current = puntos })

  useLayoutEffect(() => {
    const g = grupo.current
    if (!g || !gestosPermitidos() || typeof g.animate !== 'function' || typeof IntersectionObserver !== 'function') return
    let vigente = true
    let soltar: (() => void) | undefined
    const dibujo = g.ownerSVGElement
    g.style.clipPath = 'inset(0 100% 0 0)'
    dibujo?.setAttribute('data-dibujando', '')
    const descubrir = () => {
      g.style.clipPath = ''
      const trazo = g.animate({ clipPath: ['inset(-20% 100% -20% 0)', 'inset(-20% -2% -20% 0)'] }, { duration: MS, easing: SUAVE })
      trazo.onfinish = () => dibujo?.removeAttribute('data-dibujando')
    }
    const vigia = new IntersectionObserver((entradas) => {
      if (!entradas.some(({ isIntersecting }) => isIntersecting)) return
      vigia.disconnect()
      if (vino.current) return descubrir()
      vino.current = true
      import('../../../lib/pluma').then((p) => {
        if (!vigente) return
        const lugar = g.ownerSVGElement
        if (!lugar || !p.vienePluma()) return descubrir()
        soltar = () => p.soltar(lugar)
        return p.acompanar(lugar, () => {
          const ctm = g.getScreenCTM()
          return ctm ? camino.current.flatMap((punto) => (punto ? [new DOMPoint(punto.x, punto.y).matrixTransform(ctm)] : [])) : []
        }, MS, SUAVE, descubrir)
      }).catch(descubrir)
    }, { threshold: 0.35 })
    vigia.observe(g.ownerSVGElement!)
    return () => {
      vigente = false
      vigia.disconnect()
      soltar?.()
      g.style.clipPath = ''
      dibujo?.removeAttribute('data-dibujando')
    }
  }, [clave])

  return grupo
}
