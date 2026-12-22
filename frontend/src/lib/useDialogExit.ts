import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

const exitMs = 220

/**
 * Cierre animado de un `<dialog>` que se desmonta al cerrar (DESIGN.md §9.3:
 * las salidas son más rápidas que las entradas). Marca el diálogo con
 * `data-closing`, deja correr la transición de salida del CSS y recién
 * después avisa que se cerró. Con movimiento reducido cierra al instante.
 */
export function useDialogExit(dialog: RefObject<HTMLDialogElement | null>, onClose: () => void) {
  const [closing, setClosing] = useState(false)
  const done = useRef(false)
  const mounted = useRef(true)
  const fallbackTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      window.clearTimeout(fallbackTimer.current)
    }
  }, [])

  const requestClose = useCallback(() => {
    if (done.current) return
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const finish = () => {
      if (done.current || !mounted.current) return
      done.current = true
      window.clearTimeout(fallbackTimer.current)
      dialog.current?.close?.()
      onClose()
    }
    if (reduced || !dialog.current) {
      finish()
      return
    }
    setClosing(true)
    const element = dialog.current
    const onEnd = (event: TransitionEvent) => {
      if (event.target === element) finish()
    }
    element.addEventListener('transitionend', onEnd, { once: true })
    // Por si el navegador no dispara transitionend (pestaña oculta, sin transición).
    fallbackTimer.current = window.setTimeout(finish, exitMs + 80)
  }, [dialog, onClose])

  return { closing, requestClose }
}
