import { useEffect, useRef, type ReactNode } from 'react'
import { useDialogExit } from '../../lib/useDialogExit'

/**
 * Un diálogo modal con salida animada. El título lleva `${id}-titulo` y lo que lo explica, `${id}-detalle`. Si lo abre la
 * guía (`data-guia-abre` en la raíz, DESIGN.md §11.20), no bloquea la página: la tarjeta del recorrido sigue a mano.
 */
export function Dialogo({ id, ancho, onClose, children }: {
  id: string
  ancho?: boolean
  onClose: () => void
  children: (cerrar: () => void) => ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { closing, requestClose } = useDialogExit(dialog, onClose)
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if ('guiaAbre' in document.documentElement.dataset) {
      element.dataset.guiado = ''
      element.popover = 'manual'
      element.showPopover()
    } else if (typeof element.showModal === 'function') {
      if (!element.open) element.showModal()
    } else {
      element.setAttribute('open', '')
    }
  }, [])
  return (
    <dialog ref={dialog} className={`reauth-dialog ${ancho ? 'is-ancho' : ''}`.trim()} aria-labelledby={`${id}-titulo`} aria-describedby={`${id}-detalle`}
      data-closing={closing || undefined} onCancel={(event) => { event.preventDefault(); requestClose() }}>
      {children(requestClose)}
    </dialog>
  )
}
