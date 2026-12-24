import { useEffect, useLayoutEffect, useRef } from 'react'
import { gestosPermitidos } from './movimiento'

/**
 * Lo que está más abajo espera quieto en su primer cuadro y entra cuando se llega (`data-espera`, movimiento.css). Con
 * `alLlegar`, la entrada la larga quien la acompaña, llamando a `mostrar`; puede devolver cómo cortar lo que empezó. Sin
 * adornos o sin observador, está entero desde el principio.
 */
export function useEntrada<E extends Element>(clave?: unknown, alLlegar?: (elemento: E, mostrar: () => void) => (() => void) | undefined) {
  const ref = useRef<E>(null)
  const llegar = useRef(alLlegar)
  useEffect(() => { llegar.current = alLlegar })
  useLayoutEffect(() => {
    const elemento = ref.current
    if (!elemento || !gestosPermitidos() || typeof IntersectionObserver !== 'function') return
    let cortar: (() => void) | undefined
    const mostrar = () => elemento.removeAttribute('data-espera')
    elemento.setAttribute('data-espera', '')
    const vigia = new IntersectionObserver((entradas) => {
      if (!entradas.some(({ isIntersecting }) => isIntersecting)) return
      vigia.disconnect()
      if (llegar.current) cortar = llegar.current(elemento, mostrar)
      else mostrar()
    }, llegar.current ? { threshold: 0.5 } : { rootMargin: '0px 0px -12% 0px' })
    vigia.observe(elemento)
    return () => {
      vigia.disconnect()
      mostrar()
      cortar?.()
    }
  }, [clave])
  return ref
}
