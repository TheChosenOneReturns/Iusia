import { animate } from 'motion/mini'
import { spring } from 'motion'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { useAdornos } from '../../lib/movimiento'

/** Al filtrar, cada ficha viaja a su lugar nuevo y las que se suman aparecen. Se puede volver a filtrar en el medio. */
export function useReordenar(lista: RefObject<HTMLElement | null>, clave: unknown) {
  const suave = useAdornos()
  const lugares = useRef<Map<string, DOMRect>>(undefined)
  useLayoutEffect(() => {
    const fichas = [...(lista.current?.querySelectorAll<HTMLElement>('[data-ficha]') ?? [])]
    const antes = lugares.current
    const corrido = window.scrollY
    const medir = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return new DOMRect(r.x, r.y + corrido, r.width, r.height) }
    lugares.current = new Map(fichas.map((el) => [el.dataset.ficha!, medir(el)]))
    if (!antes || !suave) return
    fichas.forEach((el, i) => {
      const a = lugares.current!.get(el.dataset.ficha!)!
      const de = antes.get(el.dataset.ficha!)
      if (de && Math.abs(de.x - a.x) < 1 && Math.abs(de.y - a.y) < 1) return
      if (de) animate(el, { transform: [`translate(${de.x - a.x}px, ${de.y - a.y}px)`, 'translate(0px, 0px)'] }, { type: spring, visualDuration: 0.42, bounce: 0.14 })
      else animate(el, { opacity: [0, 1], transform: ['scale(0.94)', 'scale(1)'] }, { type: spring, visualDuration: 0.36, bounce: 0.1, delay: 0.05 + Math.min(i, 8) * 0.025 })
    })
  }, [lista, clave, suave])
}
