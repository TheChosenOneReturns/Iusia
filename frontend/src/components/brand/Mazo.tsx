import { useEffect, useRef, type CSSProperties } from 'react'
// Con `?url`, Vite y Astro (el sitio público) dan la dirección como texto; sin sufijo, Astro da un objeto.
import banda from '../../assets/mazo/banda.svg?url'
import cabeza from '../../assets/mazo/cabeza.svg?url'
import eco from '../../assets/mazo/eco.svg?url'
import estrado from '../../assets/mazo/estrado.svg?url'
import mango from '../../assets/mazo/mango.svg?url'
import sombra from '../../assets/mazo/sombra.svg?url'
import { golpeDeMazo } from '../../lib/sonido'
import { IMPACTO_MS, movimientoPermitido } from '../../lib/movimiento'

/** Ancho de la escena del martillo en Figma (px): el tamaño pedido la escala entera. */
const ANCHO = 448

/**
 * El mazo del juez (DESIGN.md §15.6): el martillo de Figma «Se levanta la sesión · Martillo de juez», con el nogal
 * pasado a madera violeta y el latón a plata lila (`src/assets/mazo/`; la geometría es la de Figma).
 *
 * - En reposo, levantado sobre el estrado.
 * - Cada vez que cambia `golpe` (un número mayor que cero), toma impulso, cae y suena: es la sentencia. El impacto
 *   ocurre a los `IMPACTO_MS`; el estrado se aplasta apenas, el martillo rebota y un eco se abre desde el estrado.
 * - Con movimiento reducido no se mueve: solo suena y se ve el eco.
 * - La escena mide 448 × 324 en Figma; el martillo levantado sobresale por arriba sin correr nada.
 */
export function Mazo({ golpe = 0, sonar = true, tamano = 96, className }: {
  golpe?: number
  sonar?: boolean
  tamano?: number
  className?: string
}) {
  const raiz = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!golpe) return
    const escena = raiz.current
    if (sonar) golpeDeMazo({ demora: movimientoPermitido() ? IMPACTO_MS / 1000 : 0 })
    if (!escena) return
    // Reinicia la animación aunque el golpe anterior no haya terminado.
    escena.removeAttribute('data-golpe')
    void escena.getBoundingClientRect()
    escena.setAttribute('data-golpe', '')
    const fin = window.setTimeout(() => escena.removeAttribute('data-golpe'), 1500)
    return () => window.clearTimeout(fin)
  }, [golpe, sonar])

  return (
    <span ref={raiz} aria-hidden="true" className={['mazo', className].filter(Boolean).join(' ')}
      style={{ inlineSize: tamano, '--mazo-escala': tamano / ANCHO } as CSSProperties}>
      <span className="mazo-escena">
        <img className="mazo-sombra" src={sombra} width={319} height={67} alt="" draggable={false} />
        <img className="mazo-estrado" src={estrado} width={260} height={76} alt="" draggable={false} />
        <img className="mazo-eco" src={eco} width={200} height={90} alt="" draggable={false} />
        <span className="mazo-brazo">
          <span className="mazo-martillo">
            <img className="mazo-mango" src={mango} width={261} height={36.182} alt="" draggable={false} />
            <img className="mazo-cabeza" src={cabeza} width={99.1111} height={150} alt="" draggable={false} />
            <img className="mazo-banda" src={banda} width={95} height={44} alt="" draggable={false} />
          </span>
        </span>
      </span>
    </span>
  )
}
