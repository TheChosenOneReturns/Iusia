import { useEffect, useState } from 'react'

/**
 * Devuelve el foco al elemento que abrió un diálogo cuando el diálogo se
 * desmonta (WCAG 2.4.3). El `<dialog>` nativo lo hace al llamar a close(),
 * pero acá los diálogos se desmontan sin cerrarse.
 *
 * El elemento se toma en el primer render, antes del commit: un `autoFocus`
 * dentro del diálogo mueve el foco antes de que corran los efectos.
 */
export function useRestoreFocus() {
  const [opener] = useState(() =>
    typeof document !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null,
  )

  useEffect(() => () => {
    if (opener && opener.isConnected && opener !== document.body) {
      requestAnimationFrame(() => opener.focus({ preventScroll: true }))
    }
  }, [opener])
}
