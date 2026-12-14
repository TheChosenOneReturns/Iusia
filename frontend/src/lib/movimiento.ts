import { useSyncExternalStore } from 'react'

/** Milisegundos desde que el mazo empieza a moverse hasta el impacto: la animación y el sonido coinciden ahí. */
export const IMPACTO_MS = 420

/** ¿La persona permite movimiento? Sin `matchMedia` (tests), se asume que no hay preferencia. */
export function movimientoPermitido() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/*
 * Modo liviano (DESIGN.md §15.5). En un equipo lento, los adornos animados (el palacio del acceso, el filete, la
 * viñeta, los aros, el elenco) se muestran quietos y las pantallas cambian con un fundido. Lo que orienta (el
 * deslizador del menú, los diálogos) sigue. Se activa solo: por el equipo, o porque los cuadros se atrasan mientras
 * algo se mueve. Se recuerda 30 días en el equipo; después se vuelve a medir.
 */
export type ModoMovimiento = 'completo' | 'liviano'

export const CLAVE_MOVIMIENTO = 'iusia-movimiento'
const VIGENCIA_MS = 30 * 24 * 60 * 60 * 1000
/** Un cuadro que tarda más que esto se nota como un tirón (a 60 Hz, son dos cuadros perdidos). */
const CUADRO_LENTO_MS = 50
/**
 * Al cambiar de pantalla, los cuadros de 50 a 100 ms son casi siempre el armado de la pantalla nueva, que el modo
 * liviano no evita: ahí solo cuentan los de más de 100 ms.
 */
const CUADRO_LENTO_NAVEGANDO_MS = 100
/**
 * Un hueco de casi un segundo no es un tirón: es el sistema que dejó de pedir cuadros (la ventana tapada, la pantalla
 * apagada o bloqueada) aunque la pestaña siga «a la vista». Esos no cuentan: si no, un equipo rápido con la pantalla
 * apagada pasaría a liviano.
 */
const HUECO_DEL_SISTEMA_MS = 900
/** Tirones sumados entre todas las mediciones de la sesión que delatan un equipo que no da abasto. */
const TIRONES_PARA_LIVIANO = 8
/** Al arrancar, el navegador todavía compila y arma la página: esos primeros cuadros no cuentan. */
const GRACIA_MS = 600
/** Cuántas navegaciones se miden: si las primeras van bien, el equipo alcanza. */
const NAVEGACIONES_MEDIDAS = 6

let modo: ModoMovimiento = 'completo'
const oyentes = new Set<() => void>()
let tirones = 0
let navegacionesMedidas = 0
let medicionHasta = 0
let umbralActual = CUADRO_LENTO_MS

export function modoMovimiento() {
  return modo
}

/** ¿Van los adornos animados? No con movimiento reducido ni en modo liviano. */
export function adornosPermitidos() {
  return modo === 'completo' && movimientoPermitido()
}

export function suscribirMovimiento(oyente: () => void) {
  oyentes.add(oyente)
  return () => {
    oyentes.delete(oyente)
  }
}

/** Para los componentes: se vuelven a dibujar si el modo cambia en medio de una animación. */
export function useAdornos() {
  return useSyncExternalStore(suscribirMovimiento, adornosPermitidos, () => false)
}

export function activarLiviano({ recordar = true }: { recordar?: boolean } = {}) {
  if (modo === 'liviano') return
  modo = 'liviano'
  document.documentElement.dataset.movimiento = 'liviano'
  if (recordar) {
    try {
      window.localStorage.setItem(CLAVE_MOVIMIENTO, JSON.stringify({ modo: 'liviano', hasta: Date.now() + VIGENCIA_MS }))
    } catch {
      // Sin almacenamiento: vale para esta sesión.
    }
  }
  for (const oyente of oyentes) oyente()
}

/** Dos núcleos o menos, poca memoria o el ahorro de datos pedido: se sabe sin medir. */
export function equipoModesto(nav: Navigator = navigator) {
  const extra = nav as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  return (nav.hardwareConcurrency > 0 && nav.hardwareConcurrency <= 2)
    || (typeof extra.deviceMemory === 'number' && extra.deviceMemory <= 2)
    || extra.connection?.saveData === true
}

/** Lo recordado en el equipo y vigente. `completo` lo deja fijo sin medir (sirve para comparar en un equipo lento). */
function recordado(): ModoMovimiento | undefined {
  try {
    const guardado = window.localStorage.getItem(CLAVE_MOVIMIENTO)
    if (!guardado) return undefined
    const { modo: elegido, hasta } = JSON.parse(guardado) as { modo?: string; hasta?: number }
    if ((elegido === 'liviano' || elegido === 'completo') && typeof hasta === 'number' && hasta > Date.now()) return elegido
    window.localStorage.removeItem(CLAVE_MOVIMIENTO)
  } catch {
    // Un valor ilegible o sin almacenamiento: se mide de nuevo.
  }
  return undefined
}

/**
 * Mide los cuadros durante `ms`: cuenta los que tardan más que `umbral` (y menos de 900 ms) mientras la pestaña está a
 * la vista. Los tirones se suman entre mediciones; al llegar a ocho, el modo pasa a liviano. Medir cuesta un
 * `requestAnimationFrame` por cuadro y solo corre al arrancar y en las primeras navegaciones.
 */
export function medirCuadros(ms: number, { gracia = 0, umbral = CUADRO_LENTO_MS } = {}) {
  if (modo === 'liviano' || !movimientoPermitido() || typeof requestAnimationFrame !== 'function') return
  const ahora = performance.now()
  const corriendo = medicionHasta > ahora
  medicionHasta = Math.max(medicionHasta, ahora + ms)
  // Si una navegación cae dentro de la medición del arranque, desde ahí vale el umbral más alto.
  umbralActual = corriendo ? Math.max(umbralActual, umbral) : umbral
  if (corriendo) return
  const desde = ahora + gracia
  let anterior: number | undefined
  const alVolver = () => {
    anterior = undefined
  }
  document.addEventListener('visibilitychange', alVolver)
  const cuadro = (t: number) => {
    const aLaVista = document.visibilityState === 'visible'
    const hueco = anterior === undefined ? 0 : t - anterior
    if (aLaVista && t > desde && hueco > umbralActual && hueco < HUECO_DEL_SISTEMA_MS) {
      tirones += 1
      if (tirones >= TIRONES_PARA_LIVIANO) activarLiviano()
    }
    anterior = aLaVista ? t : undefined
    if (modo === 'completo' && t < medicionHasta) requestAnimationFrame(cuadro)
    else document.removeEventListener('visibilitychange', alVolver)
  }
  requestAnimationFrame(cuadro)
}

/** Cada navegación con transición se mide, hasta las primeras seis. */
export function medirNavegacion() {
  if (navegacionesMedidas >= NAVEGACIONES_MEDIDAS) return
  navegacionesMedidas += 1
  medirCuadros(1500, { umbral: CUADRO_LENTO_NAVEGANDO_MS })
}

/** Al arrancar la app (main.tsx): lo recordado, el equipo y, si nada lo decide, los primeros ocho segundos. */
export function iniciarMovimiento() {
  const elegido = recordado()
  if (elegido === 'completo') {
    navegacionesMedidas = NAVEGACIONES_MEDIDAS
    return
  }
  if (elegido === 'liviano' || equipoModesto()) activarLiviano({ recordar: false })
  else medirCuadros(8000, { gracia: GRACIA_MS })
}

/** Solo para los tests: vuelve al estado de arranque. */
export function reiniciarMovimientoParaTests() {
  modo = 'completo'
  tirones = 0
  navegacionesMedidas = 0
  medicionHasta = 0
  umbralActual = CUADRO_LENTO_MS
  delete document.documentElement.dataset.movimiento
  oyentes.clear()
}
