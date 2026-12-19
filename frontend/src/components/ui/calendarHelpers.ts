import { useEffect, useLayoutEffect, type RefObject } from 'react'

export const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
] as const

export const MONTHS_SHORT = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
] as const

export const QUICK_DECADES = [1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020] as const

export function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function todayParts() {
  const now = new Date()
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() }
}

export function positionCalendarPopover(root: HTMLElement, popover: HTMLElement) {
  const box = root.getBoundingClientRect()
  const popWidth = popover.offsetWidth || 328
  const popHeight = popover.offsetHeight || 320
  const spaceBelow = window.innerHeight - box.bottom
  const spaceAbove = box.top
  const placement = spaceBelow < popHeight + 12 && spaceAbove > spaceBelow ? 'top' : 'bottom'
  const rawTop = placement === 'top' ? box.top - popHeight - 8 : box.bottom + 8
  const maxTop = Math.max(12, window.innerHeight - popHeight - 12)
  const maxLeft = Math.max(12, window.innerWidth - popWidth - 12)
  const top = Math.max(12, Math.min(rawTop, maxTop))
  const left = Math.max(12, Math.min(box.left, maxLeft))
  popover.style.top = `${top}px`
  popover.style.left = `${left}px`
  popover.dataset.placement = placement
}

/**
 * Sincroniza la posición en viewport y los cierres (clic externo y Escape) de los popovers de calendario.
 */
export function useCalendarPopoverLifecycle({
  open,
  rootRef,
  popoverRef,
  layoutDeps,
  onEscape,
  onOutsideClick,
}: {
  open: boolean
  rootRef: RefObject<HTMLElement | null>
  popoverRef: RefObject<HTMLElement | null>
  layoutDeps: readonly unknown[]
  onEscape: () => void
  onOutsideClick: () => void
}) {
  useLayoutEffect(() => {
    if (!open) return
    const updatePosition = () => {
      if (!rootRef.current || !popoverRef.current) return
      positionCalendarPopover(rootRef.current, popoverRef.current)
    }

    updatePosition()
    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('resize', updatePosition)
    return () => {
      window.removeEventListener('scroll', updatePosition, true)
      window.removeEventListener('resize', updatePosition)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ...layoutDeps])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (rootRef.current?.contains(target) || popoverRef.current?.contains(target)) return
      onOutsideClick()
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      onEscape()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, rootRef, popoverRef, onEscape, onOutsideClick])
}
