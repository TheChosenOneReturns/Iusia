import type { PointerEvent } from 'react'
import { movimientoPermitido } from '../../lib/movimiento'

/** Físicas calcográficas para la landing: precisas, firmes y sin rebote exagerado. */
export const EASE_IMPRENTA = [0.22, 1, 0.36, 1] as const
export const RESORTE_TACTIL = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.7 }
export const RESORTE_PLIEGO = { type: 'spring' as const, stiffness: 280, damping: 30, mass: 0.85 }
export const RESORTE_SUAVE = { type: 'spring' as const, stiffness: 180, damping: 24, mass: 0.9 }
export const RESORTE_MAGNETICO = { type: 'spring' as const, stiffness: 320, damping: 22, mass: 0.5 }

/**
 * sitio-billete-holo: corre la capa de brillo del billete hasta el puntero con `translate` (solo ratón o lápiz y con
 * movimiento permitido). No toca variables heredadas: así no recalcula los estilos de toda la tarjeta en cada
 * movimiento ni vuelve a pintar el degradé.
 */
export function moverBrillo(event: PointerEvent<HTMLElement>) {
  if (event.pointerType === 'touch' || !movimientoPermitido()) return
  const brillo = event.currentTarget.querySelector<HTMLElement>('.landing-billete-brillo')
  if (!brillo) return
  const rect = event.currentTarget.getBoundingClientRect()
  brillo.style.translate = `${Math.round(event.clientX - rect.left)}px ${Math.round(event.clientY - rect.top)}px`
}
