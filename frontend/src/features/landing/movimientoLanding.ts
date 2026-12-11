import type { PointerEvent } from 'react'
import { movimientoPermitido } from '../../lib/movimiento'

/** Físicas calcográficas para la landing: precisas, firmes y sin rebote exagerado. */
export const EASE_IMPRENTA = [0.22, 1, 0.36, 1] as const
export const RESORTE_TACTIL = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.7 }
export const RESORTE_PLIEGO = { type: 'spring' as const, stiffness: 280, damping: 30, mass: 0.85 }
export const RESORTE_SUAVE = { type: 'spring' as const, stiffness: 180, damping: 24, mass: 0.9 }
export const RESORTE_MAGNETICO = { type: 'spring' as const, stiffness: 320, damping: 22, mass: 0.5 }

/**
 * Actualiza `--mx` y `--my` según la posición del puntero dentro de la tarjeta para proyectar un reflejo
 * holográfico sutil en el borde o fondo de tintas (solo ratón/lápiz y con movimiento permitido).
 */
export function onPointerBrillo(event: PointerEvent<HTMLElement>) {
  if (event.pointerType === 'touch' || !movimientoPermitido()) return
  const rect = event.currentTarget.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return
  event.currentTarget.style.setProperty('--mx', `${Math.round(event.clientX - rect.left)}px`)
  event.currentTarget.style.setProperty('--my', `${Math.round(event.clientY - rect.top)}px`)
}
