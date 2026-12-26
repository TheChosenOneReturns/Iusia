import { useEffect, useRef } from 'react'
import { useEnlaceDeMeses } from '../../../lib/mesLeido'
import { gestosPermitidos } from '../../../lib/movimiento'

const mesDe = (nodo: EventTarget | null) => (nodo instanceof Element ? nodo.closest<HTMLElement>('tr[data-mes]')?.dataset.mes : undefined)

/**
 * La planilla del otro lado del gráfico: al recorrer sus filas se mueve la pluma, y el mes que se recorre en el gráfico se marca
 * acá. Se marca a mano sobre la fila, sin volver a dibujar la tabla con cada movimiento.
 */
export function useFilasVivas() {
  const cuerpo = useRef<HTMLTableSectionElement>(null)
  const enlace = useEnlaceDeMeses()
  useEffect(() => {
    const tabla = cuerpo.current
    if (!tabla || !enlace) return
    const filas = (mes?: string) => (mes ? tabla.querySelectorAll<HTMLElement>(`tr[data-mes="${mes}"]`) : [])
    const entrar = (evento: Event) => { const mes = mesDe(evento.target); if (mes) enlace.mirar(mes, 'planilla') }
    const salir = () => { if (enlace.leer().origen === 'planilla') enlace.mirar(undefined, undefined) }
    let vez = enlace.leer().vez
    const pintar = () => {
      const { mes, origen, fijo, vez: ahora } = enlace.leer()
      tabla.querySelectorAll('tr[data-leido], tr[data-fijo]').forEach((fila) => { fila.removeAttribute('data-leido'); fila.removeAttribute('data-fijo') })
      if (origen === 'grafico') filas(mes).forEach((fila) => fila.setAttribute('data-leido', ''))
      filas(fijo).forEach((fila) => fila.setAttribute('data-fijo', ''))
      if (ahora === vez) return
      vez = ahora
      // Fijado en el gráfico: la fila queda a la vista. Espera un cuadro por si su año estaba plegado.
      if (fijo) requestAnimationFrame(() => requestAnimationFrame(() => {
        const [fila] = filas(fijo)
        fila?.setAttribute('data-fijo', '')
        fila?.scrollIntoView?.({ block: 'nearest', behavior: gestosPermitidos() ? 'smooth' : 'auto' })
      }))
    }
    tabla.addEventListener('pointerover', entrar)
    tabla.addEventListener('focusin', entrar)
    tabla.addEventListener('pointerleave', salir)
    tabla.addEventListener('focusout', salir)
    const callar = enlace.escuchar(pintar)
    return () => {
      callar()
      tabla.removeEventListener('pointerover', entrar)
      tabla.removeEventListener('focusin', entrar)
      tabla.removeEventListener('pointerleave', salir)
      tabla.removeEventListener('focusout', salir)
    }
  }, [enlace])
  return cuerpo
}
