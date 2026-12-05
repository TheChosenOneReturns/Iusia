/** Milisegundos desde que el mazo empieza a moverse hasta el impacto: la animación y el sonido coinciden ahí. */
export const IMPACTO_MS = 380

/** ¿La persona permite movimiento? Sin `matchMedia` (tests), se asume que no hay preferencia. */
export function movimientoPermitido() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
