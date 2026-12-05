import { useEffect, useRef } from 'react'
import { golpeDeMazo } from '../../lib/sonido'
import { IMPACTO_MS, movimientoPermitido } from '../../lib/movimiento'

/**
 * El mazo del juez (DESIGN.md §15.6), en grabado: cabeza con dos fajas, mango torneado y la base donde golpea.
 *
 * - En reposo descansa sobre la base.
 * - Cada vez que cambia `golpe` (un número mayor que cero), se levanta, golpea y suena: es la sentencia.
 *   El impacto ocurre a los `IMPACTO_MS`, con dos ondas que se abren desde la base.
 * - Con movimiento reducido no se mueve: solo suena y se ven las ondas.
 */
export function Mazo({ golpe = 0, sonar = true, tamano = 96, className }: {
  golpe?: number
  sonar?: boolean
  tamano?: number
  className?: string
}) {
  const raiz = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (!golpe) return
    const svg = raiz.current
    if (sonar) golpeDeMazo({ demora: movimientoPermitido() ? IMPACTO_MS / 1000 : 0 })
    if (!svg) return
    // Reinicia la animación aunque el golpe anterior no haya terminado.
    svg.removeAttribute('data-golpe')
    void svg.getBoundingClientRect()
    svg.setAttribute('data-golpe', '')
    const fin = window.setTimeout(() => svg.removeAttribute('data-golpe'), 1200)
    return () => window.clearTimeout(fin)
  }, [golpe, sonar])

  return (
    <svg ref={raiz} className={['mazo', className].filter(Boolean).join(' ')} viewBox="0 0 160 124"
      width={tamano} height={(tamano * 124) / 160} aria-hidden="true" focusable="false">
      <g className="mazo-impacto">
        <ellipse className="mazo-onda" cx="56" cy="97" rx="34" ry="7.5" />
        <ellipse className="mazo-onda mazo-onda-2" cx="56" cy="97" rx="34" ry="7.5" />
        <path className="mazo-astillas" pathLength={1}
          d="M17 88l-9-5M95 88l9-5M26 79l-5-8M86 79l5-8" />
      </g>
      <g className="mazo-base">
        <path className="mazo-base-cuerpo" d="M20 98a36 8 0 0 0 72 0v10a36 8 0 0 1-72 0z" />
        <path className="mazo-base-rayas" d="M26 104.6c8 2.4 18 3.4 30 3.4s22-1 30-3.4M23 101.6c9 3 20 4.4 33 4.4s24-1.4 33-4.4" />
        <ellipse className="mazo-base-tapa" cx="56" cy="98" rx="36" ry="8" />
        <ellipse className="mazo-base-anillo" cx="56" cy="98" rx="25" ry="5.2" />
      </g>
      <g className="mazo-brazo">
        <path className="mazo-mango" d="M70 66.4 141 68.4q6.4.6 6.4 2.1T141 72.6L70 74.6z" />
        <path className="mazo-mango-rayas" d="M86 68.6v5.4M98 69v4.8M110 69.3v4.3M122 69.6v3.8" />
        <rect className="mazo-virola" x="69" y="65.2" width="6.5" height="10.6" rx="1.6" />
        <circle className="mazo-pomo" cx="147.4" cy="70.5" r="4.8" />
        <rect className="mazo-cabeza" x="41" y="50" width="30" height="41" rx="5" />
        <path className="mazo-cabeza-rayas" d="M46 62v17M50 61v19M62 61v19M66 62v17" />
        <rect className="mazo-faja" x="39.2" y="53.6" width="33.6" height="5.4" rx="2" />
        <rect className="mazo-faja" x="39.2" y="82" width="33.6" height="5.4" rx="2" />
      </g>
    </svg>
  )
}
