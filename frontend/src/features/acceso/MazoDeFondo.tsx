import { useEffect, useRef } from 'react'
import base from '../../assets/mazo/base.svg?url'
import martillo from '../../assets/mazo/martillo.svg?url'

/** Qué resolvió la sala: se admite el ingreso, o no. `vez` cambia con cada intento. */
export interface Resolucion {
  tipo: 'admite' | 'rechaza'
  vez: number
}

/**
 * El mazo grabado del acceso (DESIGN.md §11.1): es parte del fondo, detrás de la tarjeta. Lo dibuja
 * `scripts/generar-mazo.mjs`.
 *
 * - Descansa levantado sobre su base.
 * - Al ingresar cae una vez: el impacto es a los `IMPACTO_MS`, junto con el sonido, y abre una onda en la sala.
 * - Si no se admite, da dos golpes cortos desde abajo, como quien llama al orden, y vuelve a su lugar.
 * - Con movimiento reducido no se mueve.
 */
export function MazoDeFondo({ resolucion }: { resolucion?: Resolucion }) {
  const raiz = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const escena = raiz.current
    if (!resolucion || !escena) return
    // Reinicia la animación aunque la anterior no haya terminado.
    escena.removeAttribute('data-hace')
    void escena.getBoundingClientRect()
    escena.setAttribute('data-hace', resolucion.tipo)
  }, [resolucion])

  return (
    <div ref={raiz} className="sala-mazo" aria-hidden="true">
      <span className="sala-onda" />
      <span className="sala-onda es-segunda" />
      <img className="sala-base" src={base} width={440} height={150} alt="" draggable={false} />
      <img className="sala-martillo" src={martillo} width={1040} height={360} alt="" draggable={false} />
    </div>
  )
}
