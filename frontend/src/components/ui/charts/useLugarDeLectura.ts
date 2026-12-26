import { useLayoutEffect, useRef } from 'react'
import type { ValorLeido } from './Lectura'

export interface PuntoLeido { valores: readonly ValorLeido[]; extras: readonly { label: string; value: string }[] }

const largo = ({ valores, extras }: PuntoLeido) =>
  valores.reduce((n, { rotulo, texto }) => n + rotulo.length + texto.length * 2, 0) + extras.reduce((n, { label, value }) => n + label.length + value.length + 3, 0)

function nodo(etiqueta: string, clase = '', ...hijos: (Node | string)[]) {
  const elemento = document.createElement(etiqueta)
  if (clase) elemento.className = clase
  elemento.append(...hijos)
  return elemento
}

/**
 * Guarda el lugar de la lectura más alta. Si no, al recorrer la planilla el gráfico de arriba cambiaría de alto, la fila se
 * correría debajo del puntero y el toque caería en otro mes. Las lecturas más largas se miden en una copia que no se ve.
 */
export function useLugarDeLectura(clave: string, puntos: () => readonly PuntoLeido[]) {
  const lugar = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const raiz = lugar.current
    if (!raiz || typeof ResizeObserver === 'undefined') return
    let ancho = -1
    const medir = () => {
      if (raiz.offsetWidth === ancho || !raiz.parentElement) return
      ancho = raiz.offsetWidth
      const copia = raiz.cloneNode(true) as HTMLElement
      Object.assign(copia.style, { minBlockSize: '0', visibility: 'hidden', position: 'absolute', inlineSize: `${ancho}px`, pointerEvents: 'none' })
      raiz.parentElement.append(copia)
      let alto = 0
      for (const { valores, extras } of [...puntos()].sort((a, b) => largo(b) - largo(a)).slice(0, 4)) {
        copia.querySelector('.lectura-valores')?.replaceChildren(...valores.map(({ rotulo, texto }) =>
          nodo('span', 'lectura-valor', ...(valores.length > 1 ? [nodo('small', '', nodo('i', 'iusia-chart-swatch'), rotulo)] : []), nodo('b', '', texto))))
        copia.querySelector('.lectura-extras')?.replaceChildren(...extras.map(({ label, value }) => nodo('span', '', `${label} `, nodo('strong', '', value))))
        alto = Math.max(alto, copia.offsetHeight)
      }
      copia.remove()
      raiz.style.minBlockSize = `${alto}px`
    }
    const vigia = new ResizeObserver(medir)
    vigia.observe(raiz)
    medir()
    return () => vigia.disconnect()
    // Con otros datos u otra vista, `clave` cambia y se vuelve a medir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave])
  return lugar
}
