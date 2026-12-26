import { useSyncExternalStore } from 'react'
import type { Contexto } from './sintesis'

/**
 * Los sonidos de la sala (DESIGN.md §15.6), sintetizados con Web Audio, sin archivos de audio:
 *
 * - el **mazo**, cuando llega un resultado (`golpeDeMazo`);
 * - la **admisión**, al ingresar: el golpe y la resonancia de la sala;
 * - el **llamado al orden**, cuando algo no se pudo: dos golpes secos y apagados;
 * - el **sello**, cuando algo quedó guardado; el **aviso**, un toque en la madera; y la **foja**, al pasar de hoja.
 *
 * - Suenan solo como respuesta a algo que hizo la persona, nunca al cargar una pantalla.
 * - Se apaga en Cuenta › Preferencias; la elección se recuerda en el equipo.
 * - Sin Web Audio (tests, navegadores viejos) no hace nada.
 */

const CLAVE = 'iusia-sonido'
const EVENTO = 'iusia-sonido'

function leer(): boolean {
  try {
    return localStorage.getItem(CLAVE) !== 'apagado'
  } catch {
    return true
  }
}

export function sonidoActivo() {
  return leer()
}

export function setSonidoActivo(activo: boolean) {
  try {
    localStorage.setItem(CLAVE, activo ? 'encendido' : 'apagado')
  } catch {
    // Sin almacenamiento, la preferencia dura lo que la pestaña.
  }
  window.dispatchEvent(new Event(EVENTO))
}

function suscribir(avisar: () => void) {
  window.addEventListener(EVENTO, avisar)
  window.addEventListener('storage', avisar)
  return () => {
    window.removeEventListener(EVENTO, avisar)
    window.removeEventListener('storage', avisar)
  }
}

/** La preferencia de sonido, reactiva entre pestañas. */
export function useSonido(): [boolean, (activo: boolean) => void] {
  const activo = useSyncExternalStore(suscribir, leer, () => true)
  return [activo, setSonidoActivo]
}

export type Sonido = 'admision' | 'orden' | 'sello' | 'aviso' | 'foja'

/** Cuánto pasa entre los dos golpes del llamado al orden: el mazo del acceso los da con el mismo ritmo. */
export const ENTRE_GOLPES_MS = 210

let ac: AudioContext | undefined
let sala: Promise<{ sintesis: typeof import('./sintesis'); ctx: Contexto } | undefined> | undefined
let ultimoGolpe = -Infinity
let ultimoSonido = -Infinity

/** El audio se crea dentro del gesto, que es lo que pide el navegador; lo que arma los sonidos llega enseguida. */
function abrirSala() {
  if (typeof window === 'undefined') return undefined
  const Clase = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Clase) return undefined
  ac ??= new Clase()
  void ac.resume().catch(() => undefined)
  const abierto = ac
  sala ??= import('./sintesis')
    .then((sintesis) => ({ sintesis, ctx: { ac: abierto, ...sintesis.montarCadena(abierto) } }))
    // Sin conexión, la próxima vez se vuelve a pedir.
    .catch(() => { sala = undefined; return undefined })
  return sala
}

/** Un sonido que llega más tarde que esto ya no acompaña a lo que se ve: no suena. */
const TARDE_MS = 350

function tocar(demora: number, que: (sintesis: typeof import('./sintesis'), ctx: Contexto, t: number) => void) {
  const pedido = performance.now()
  void abrirSala()?.then((abierta) => {
    if (!abierta) return
    const falta = Math.max(0, demora) * 1000 - (performance.now() - pedido)
    if (falta > -TARDE_MS) que(abierta.sintesis, abierta.ctx, abierta.ctx.ac.currentTime + Math.max(0, falta) / 1000)
  })
}

/**
 * Hace sonar algo de la sala. Si acaba de sonar otra cosa, espera la próxima: un aviso y un resultado juntos no se pisan.
 * @param demora segundos hasta que suena, para que coincida con lo que se mueve.
 */
export function sonar(que: Sonido, { demora = 0 }: { demora?: number } = {}) {
  if (!leer() || typeof document === 'undefined' || document.visibilityState !== 'visible') return
  // Sin un gesto de la persona, el navegador no deja sonar nada: no hay que dejarlo pendiente para después.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
  const ahora = performance.now()
  if (ahora - ultimoSonido < 280 || ahora - ultimoGolpe < 280) return
  ultimoSonido = ahora
  tocar(demora, (sintesis, ctx, t) => sintesis.SONIDOS[que](ctx, t))
}

/**
 * Hace sonar el mazo.
 * @param demora segundos hasta el impacto, para que coincida con la animación.
 * @param golpes uno para un resultado; el último siempre es el más fuerte.
 */
export function golpeDeMazo({ demora = 0, golpes = 1 }: { demora?: number; golpes?: number } = {}) {
  if (!leer() || typeof document === 'undefined' || document.visibilityState !== 'visible') return
  // Un efecto que corre dos veces seguidas (StrictMode, dos veredictos a la vez) no dobla el golpe.
  const ahora = performance.now()
  if (ahora - ultimoGolpe < 150) return
  ultimoGolpe = ahora
  tocar(demora, (sintesis, ctx, inicio) => {
    for (let i = 0; i < golpes; i++) sintesis.golpe(ctx, inicio + i * 0.36, i === golpes - 1 ? 1 : 0.72)
  })
}

/**
 * Desbloquea el audio con el primer gesto de la persona. Chrome y Safari solo dejan sonar un AudioContext creado o
 * reanudado tras un gesto; el resultado de un cálculo llega después, cuando la respuesta vuelve del motor.
 */
export function prepararSonido() {
  if (typeof window === 'undefined') return
  const desbloquear = () => {
    if (!leer()) return
    void abrirSala()
    window.removeEventListener('pointerdown', desbloquear)
    window.removeEventListener('keydown', desbloquear)
  }
  window.addEventListener('pointerdown', desbloquear, { passive: true })
  window.addEventListener('keydown', desbloquear)
}
