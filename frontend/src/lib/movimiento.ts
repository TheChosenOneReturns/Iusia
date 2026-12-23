import { useSyncExternalStore } from 'react'
import { showToast } from './toast'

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
 * deslizador del menú, los diálogos) sigue.
 *
 * Manda la persona (Cuenta → Preferencias → Animaciones). En automático se activa solo, por el equipo o porque, con la
 * página ya cargada, va lento buena parte del tiempo. Lo medido vale una jornada y se avisa: antes duraba una semana y
 * parecía que las animaciones se habían perdido. Los gestos cortos (la pluma, las casillas, lo que entra al bajar) siguen.
 */
export type ModoMovimiento = 'completo' | 'liviano'
export type PreferenciaAnimaciones = 'automaticas' | 'completas' | 'livianas'

/** Lo que eligió la persona: `completas` o `livianas`. Sin valor, automático. */
export const CLAVE_ANIMACIONES = 'iusia-animaciones'
/** Lo que se midió en automático. El `-3` descarta lo que guardaron las versiones anteriores del detector. */
export const CLAVE_MOVIMIENTO = 'iusia-movimiento-3'
const CLAVES_ANTERIORES = ['iusia-movimiento', 'iusia-movimiento-2']
const VIGENCIA_MS = 10 * 60 * 60 * 1000

/*
 * Qué es un equipo lento. El tiempo medido se parte en tramos de medio segundo: un tramo es lento si el 15 % de sus
 * cuadros tarda más de 45 ms, o si casi no hubo cuadros. Medido con Chrome y el procesador frenado (2026-12-15), con
 * la página ya cargada y el palacio del acceso dibujándose, los tramos lentos son hasta el 6 % en una computadora
 * normal o dos veces más lenta; hasta el 31 %, tres veces más lenta; el 44 %, cuatro veces, y del 69 al 88 %, seis.
 * La primera visita a un servidor de desarrollo recién arrancado congela unos 2 s y llega al 25 %: por eso no alcanza
 * con contar cuadros lentos (la primera versión del detector lo hacía y pasaba a liviano un equipo rápido).
 */
const TRAMO_MS = 500
const CUADRO_LENTO_MS = 45
const CUADROS_LENTOS_DEL_TRAMO = 0.15
const CUADROS_MINIMOS_DEL_TRAMO = 3
/** Con menos de seis segundos medidos, una carga pesada todavía puede pasar por un equipo lento. */
const TRAMOS_PARA_DECIDIR = 12
const TRAMOS_LENTOS = 0.4
/**
 * Un hueco de casi un segundo no es un tirón: es el sistema que dejó de pedir cuadros (la ventana tapada, la pantalla
 * apagada o bloqueada) aunque la pestaña siga «a la vista». Esos no cuentan.
 */
const HUECO_DEL_SISTEMA_MS = 900
/** Se mide después de cargar: antes, el navegador compila y arma la página. */
const ESPERA_TRAS_CARGAR_MS = 500
const MEDICION_AL_ARRANCAR_MS = 8000
const MEDICION_AL_NAVEGAR_MS = 1500
/** Cuántas navegaciones se miden: si las primeras van bien, el equipo alcanza. */
const NAVEGACIONES_MEDIDAS = 6

interface Muestra { tramos: number; lentos: number }
const muestraNueva = (): Muestra => ({ tramos: 0, lentos: 0 })

let modo: ModoMovimiento = 'completo'
let preferencia: PreferenciaAnimaciones = 'automaticas'
const oyentes = new Set<() => void>()
let midiendo = false
/** Los tramos de todas las navegaciones medidas: cada una sola trae tres. */
let muestraAlNavegar = muestraNueva()
let navegacionesMedidas = 0

const avisar = () => {
  for (const oyente of oyentes) oyente()
}

export function modoMovimiento() {
  return modo
}

/** ¿Van los adornos animados? No con movimiento reducido ni en modo liviano. */
export function adornosPermitidos() {
  return modo === 'completo' && movimientoPermitido()
}

/**
 * ¿Van los gestos que contestan algo (la pluma, el subrayado, lo que entra al bajar)? Son cortos y de a uno: también en
 * modo liviano, salvo que la persona haya elegido «Livianas».
 */
export function gestosPermitidos() {
  return preferencia !== 'livianas' && movimientoPermitido()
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

function pasarA(nuevo: ModoMovimiento) {
  if (nuevo === modo) return
  modo = nuevo
  if (nuevo === 'liviano') document.documentElement.dataset.movimiento = 'liviano'
  else delete document.documentElement.dataset.movimiento
  avisar()
}

/** Dos núcleos o menos, poca memoria o el ahorro de datos pedido: se sabe sin medir. */
export function equipoModesto(nav: Navigator = navigator) {
  const extra = nav as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  return (nav.hardwareConcurrency > 0 && nav.hardwareConcurrency <= 2)
    || (typeof extra.deviceMemory === 'number' && extra.deviceMemory <= 2)
    || extra.connection?.saveData === true
}

function leerPreferencia(): PreferenciaAnimaciones {
  try {
    const guardada = window.localStorage.getItem(CLAVE_ANIMACIONES)
    if (guardada === 'completas' || guardada === 'livianas') return guardada
  } catch {
    // Sin almacenamiento: automático.
  }
  return 'automaticas'
}

/** Lo medido en automático, si sigue vigente. */
function medidoLento(): boolean {
  try {
    const guardado = window.localStorage.getItem(CLAVE_MOVIMIENTO)
    if (!guardado) return false
    const { hasta } = JSON.parse(guardado) as { hasta?: number }
    if (typeof hasta === 'number' && hasta > Date.now()) return true
    window.localStorage.removeItem(CLAVE_MOVIMIENTO)
  } catch {
    // Un valor ilegible o sin almacenamiento: se mide de nuevo.
  }
  return false
}

function recordarLento() {
  try {
    window.localStorage.setItem(CLAVE_MOVIMIENTO, JSON.stringify({ hasta: Date.now() + VIGENCIA_MS }))
  } catch {
    // Sin almacenamiento: vale para esta sesión.
  }
}

/**
 * Mide los cuadros durante `ms`, de a tramos, mientras la pestaña está a la vista y sin contar los huecos del sistema.
 * Con doce tramos o más, si al menos el 40 % es lento, pasa a liviano. Cuesta un `requestAnimationFrame` por cuadro, y
 * solo corre al arrancar y en las primeras navegaciones, en automático.
 */
export function medirCuadros(ms: number, muestra: Muestra = muestraNueva()) {
  if (midiendo || modo === 'liviano' || preferencia !== 'automaticas' || !movimientoPermitido()
    || typeof requestAnimationFrame !== 'function') return
  midiendo = true
  const inicio = performance.now()
  let anterior: number | undefined
  let tramo = { desde: inicio, cuadros: 0, lentos: 0 }
  // Al ocultarse la pestaña, el tramo en curso se descarta: no mide el equipo.
  const alCambiar = () => {
    anterior = undefined
  }
  document.addEventListener('visibilitychange', alCambiar)
  const terminar = () => {
    midiendo = false
    document.removeEventListener('visibilitychange', alCambiar)
  }
  const cerrarTramo = (t: number) => {
    muestra.tramos += 1
    if (tramo.cuadros < CUADROS_MINIMOS_DEL_TRAMO || tramo.lentos / tramo.cuadros >= CUADROS_LENTOS_DEL_TRAMO) muestra.lentos += 1
    tramo = { desde: t, cuadros: 0, lentos: 0 }
  }
  const cuadro = (t: number) => {
    const aLaVista = document.visibilityState === 'visible'
    const hueco = anterior === undefined ? undefined : t - anterior
    if (!aLaVista || hueco === undefined || hueco >= HUECO_DEL_SISTEMA_MS) tramo = { desde: t, cuadros: 0, lentos: 0 }
    else {
      tramo.cuadros += 1
      if (hueco > CUADRO_LENTO_MS) tramo.lentos += 1
      if (t - tramo.desde >= TRAMO_MS) cerrarTramo(t)
    }
    anterior = aLaVista ? t : undefined
    if (muestra.tramos >= TRAMOS_PARA_DECIDIR && muestra.lentos / muestra.tramos >= TRAMOS_LENTOS) {
      terminar()
      recordarLento()
      pasarA('liviano')
      showToast('Esta computadora va lenta: los dibujos quedan quietos por hoy.', 'info', { label: 'Animarlos igual', onClick: () => elegirAnimaciones('completas') })
      return
    }
    if (t - inicio >= ms || modo === 'liviano') terminar()
    else requestAnimationFrame(cuadro)
  }
  requestAnimationFrame(cuadro)
}

/** Cada navegación con transición se mide, hasta las primeras seis, y los cuadros se suman entre todas. */
export function medirNavegacion() {
  if (navegacionesMedidas >= NAVEGACIONES_MEDIDAS) return
  navegacionesMedidas += 1
  medirCuadros(MEDICION_AL_NAVEGAR_MS, muestraAlNavegar)
}

function alTerminarDeCargar(accion: () => void) {
  const luego = () => window.setTimeout(accion, ESPERA_TRAS_CARGAR_MS)
  if (document.readyState === 'complete') luego()
  else window.addEventListener('load', luego, { once: true })
}

/** En automático: lo medido, el equipo o, si nada lo decide, los primeros segundos con la página ya cargada. */
function empezarEnAutomatico() {
  if (medidoLento() || equipoModesto()) pasarA('liviano')
  else {
    pasarA('completo')
    alTerminarDeCargar(() => medirCuadros(MEDICION_AL_ARRANCAR_MS))
  }
}

/** Al arrancar la app (main.tsx): primero lo que eligió la persona y, si no eligió, automático. */
export function iniciarMovimiento() {
  try {
    for (const clave of CLAVES_ANTERIORES) window.localStorage.removeItem(clave)
  } catch {
    // Sin almacenamiento no hay nada que borrar.
  }
  preferencia = leerPreferencia()
  if (preferencia === 'automaticas') empezarEnAutomatico()
  else pasarA(preferencia === 'livianas' ? 'liviano' : 'completo')
}

/** Lo que eligió la persona en Cuenta: se aplica en el momento y se recuerda. Automático vuelve a medir. */
export function elegirAnimaciones(nueva: PreferenciaAnimaciones) {
  preferencia = nueva
  try {
    if (nueva === 'automaticas') {
      window.localStorage.removeItem(CLAVE_ANIMACIONES)
      window.localStorage.removeItem(CLAVE_MOVIMIENTO)
    } else {
      window.localStorage.setItem(CLAVE_ANIMACIONES, nueva)
    }
  } catch {
    // Sin almacenamiento: vale para esta sesión.
  }
  if (nueva === 'automaticas') {
    muestraAlNavegar = muestraNueva()
    navegacionesMedidas = 0
    pasarA(equipoModesto() ? 'liviano' : 'completo')
  } else {
    pasarA(nueva === 'livianas' ? 'liviano' : 'completo')
  }
  avisar()
}

export function usePreferenciaAnimaciones() {
  return useSyncExternalStore(suscribirMovimiento, () => preferencia, () => 'automaticas' as const)
}

export function useModoMovimiento() {
  return useSyncExternalStore(suscribirMovimiento, modoMovimiento, () => 'completo' as const)
}

/** Solo para los tests: vuelve al estado de arranque. */
export function reiniciarMovimientoParaTests() {
  modo = 'completo'
  preferencia = 'automaticas'
  midiendo = false
  muestraAlNavegar = muestraNueva()
  navegacionesMedidas = 0
  delete document.documentElement.dataset.movimiento
  oyentes.clear()
}
