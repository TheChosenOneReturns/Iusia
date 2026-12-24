import { useEffect, useRef, type ReactNode } from 'react'
import { gestosPermitidos } from '../../lib/movimiento'

const FORMAS = {
  /** Un subrayado rápido, con vuelta. */
  subraya: { caja: '0 0 240 14', d: 'M3 7.5C46 3.5 118 2.5 236 4.5 168 6 112 8 84 11.5' },
  /** Un círculo a mano que se pasa del cierre. Más ancho que una elipse, para no pisar las puntas del texto. */
  rodea: { caja: '0 0 240 90', d: 'M64 7C122 1 200 1 223 16 243 31 240 66 216 77 174 90 68 90 27 79 1 69 0 33 17 17 38 2 92 2 140 7' },
} as const

/** Lo que la pluma ya marcó en esta visita: la segunda vez la tinta se dibuja sola. */
const yaVino = new Set<string>()

/**
 * Algo marcado a mano: subrayado o encerrado (DESIGN.md §15.7). La tinta se dibuja al aparecer; con `clave`, la primera
 * vez de la visita viene la pluma a hacerlo. Solo decoración: el texto se lee igual sin la marca.
 */
export function Marcado({ forma = 'subraya', clave, espera = 0, className = '', children }: {
  forma?: keyof typeof FORMAS
  clave?: string
  /** Milisegundos antes de empezar: para dejar que la pantalla termine de entrar. */
  espera?: number
  className?: string
  children: ReactNode
}) {
  const linea = useRef<SVGPathElement>(null)
  const { caja, d } = FORMAS[forma]

  useEffect(() => {
    const path = linea.current
    if (!path || !gestosPermitidos() || typeof path.animate !== 'function') return
    let vigente = true
    let soltar: (() => void) | undefined
    path.style.strokeDashoffset = '1.02'
    const sola = () => {
      path.style.strokeDashoffset = '0'
      path.animate({ strokeDashoffset: [1.02, 0] }, { duration: 560, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' })
    }
    const empezar = () => {
      if (!clave || yaVino.has(clave) || document.visibilityState !== 'visible') return sola()
      yaVino.add(clave)
      import('../../lib/pluma').then((p) => {
        if (!vigente) return
        if (!p.vienePluma()) return sola()
        soltar = () => p.soltar(path)
        return p.trazar(path)
      }).catch(sola)
    }
    let reloj = 0
    const programar = () => { reloj = window.setTimeout(empezar, espera) }
    // Lo que está más abajo se marca cuando se llega.
    const vigia = typeof IntersectionObserver === 'function' ? new IntersectionObserver((entradas) => {
      if (!entradas.some((entrada) => entrada.isIntersecting)) return
      vigia?.disconnect()
      programar()
    }, { rootMargin: '0px 0px -12% 0px' }) : undefined
    if (vigia) vigia.observe(path.ownerSVGElement!)
    else programar()
    return () => {
      vigente = false
      vigia?.disconnect()
      window.clearTimeout(reloj)
      soltar?.()
      path.style.strokeDashoffset = '0'
    }
  }, [clave, espera])

  return (
    <span className={`marcado is-${forma} ${className}`.trim()}>
      {children}
      <svg className="marcado-tinta" viewBox={caja} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path ref={linea} d={d} pathLength={1} />
      </svg>
    </span>
  )
}
