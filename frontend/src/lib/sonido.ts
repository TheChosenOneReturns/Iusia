import { useSyncExternalStore } from 'react'

/**
 * El golpe del mazo (DESIGN.md §15.6): un golpe de madera sintetizado con Web Audio, sin archivos de audio.
 *
 * - Suena solo como respuesta a algo que hizo la persona (un cálculo, ingresar), nunca al cargar una pantalla.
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

type Contexto = {
  ac: AudioContext
  salida: GainNode
  sala: GainNode
  ruido: AudioBuffer
}

let contexto: Contexto | undefined

/** La cadena de salida: golpe → compresor suave → altavoces, y un envío a la «sala» (reverberación corta). */
function montarCadena(ac: BaseAudioContext): Omit<Contexto, 'ac'> {
  const compresor = ac.createDynamicsCompressor()
  compresor.threshold.value = -14
  compresor.knee.value = 10
  compresor.ratio.value = 4
  compresor.attack.value = 0.002
  compresor.release.value = 0.12
  const salida = ac.createGain()
  salida.gain.value = 0.62
  salida.connect(compresor)
  compresor.connect(ac.destination)

  const reverb = ac.createConvolver()
  reverb.buffer = respuestaDeSala(ac, 1.15)
  const sala = ac.createGain()
  sala.gain.value = 0.2
  sala.connect(reverb)
  reverb.connect(compresor)

  const ruido = ac.createBuffer(1, Math.ceil(ac.sampleRate * 0.12), ac.sampleRate)
  const datos = ruido.getChannelData(0)
  for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1
  return { salida, sala, ruido }
}

function crearContexto(): Contexto | undefined {
  if (contexto) return contexto
  if (typeof window === 'undefined') return undefined
  const Clase = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Clase) return undefined
  const ac = new Clase()
  contexto = { ac, ...montarCadena(ac) }
  return contexto
}

/** Respuesta al impulso de una sala de madera: ruido estéreo con caída exponencial y los agudos más cortos. */
function respuestaDeSala(ac: BaseAudioContext, segundos: number) {
  const largo = Math.ceil(ac.sampleRate * segundos)
  const buffer = ac.createBuffer(2, largo, ac.sampleRate)
  for (let canal = 0; canal < 2; canal++) {
    const datos = buffer.getChannelData(canal)
    let previo = 0
    for (let i = 0; i < largo; i++) {
      const caida = Math.pow(1 - i / largo, 3.2)
      // Un pasabajos simple que se cierra con el tiempo: la sala absorbe primero los agudos.
      const suavizado = 0.35 + 0.6 * (i / largo)
      previo = previo * suavizado + (Math.random() * 2 - 1) * (1 - suavizado)
      datos[i] = previo * caida
    }
  }
  return buffer
}

/** Modos de vibración de la madera del mazo y la base: frecuencia (Hz), caída (s) y amplitud. */
const MODOS: readonly [number, number, number][] = [
  [196, 0.16, 0.42],
  [418, 0.17, 0.85],
  [702, 0.11, 0.52],
  [1063, 0.075, 0.36],
  [1724, 0.05, 0.2],
  [2790, 0.03, 0.1],
]

/** Un golpe: el chasquido del impacto, el cuerpo de la madera y el peso de la base. */
function golpe({ ac, salida, sala, ruido }: Contexto, t: number, fuerza: number) {
  const bus = ac.createGain()
  bus.gain.value = fuerza
  bus.connect(salida)
  bus.connect(sala)

  // Chasquido: una ráfaga de ruido muy corta, filtrada en la zona del «toc».
  const chasquido = ac.createBufferSource()
  chasquido.buffer = ruido
  const pasaaltos = ac.createBiquadFilter()
  pasaaltos.type = 'highpass'
  pasaaltos.frequency.value = 700
  const banda = ac.createBiquadFilter()
  banda.type = 'bandpass'
  banda.frequency.value = 2500
  banda.Q.value = 0.85
  const envolvente = ac.createGain()
  envolvente.gain.setValueAtTime(0.0001, t)
  envolvente.gain.exponentialRampToValueAtTime(0.85, t + 0.0015)
  envolvente.gain.exponentialRampToValueAtTime(0.0001, t + 0.032)
  chasquido.connect(pasaaltos).connect(banda).connect(envolvente).connect(bus)
  chasquido.start(t)
  chasquido.stop(t + 0.06)

  // Cuerpo: senoidales amortiguadas, cada una con una caída de afinación mínima al golpear.
  for (const [frecuencia, caida, amplitud] of MODOS) {
    const oscilador = ac.createOscillator()
    oscilador.type = 'sine'
    oscilador.frequency.setValueAtTime(frecuencia * 1.05, t)
    oscilador.frequency.exponentialRampToValueAtTime(frecuencia, t + 0.018)
    const nivel = ac.createGain()
    nivel.gain.setValueAtTime(0.0001, t)
    nivel.gain.exponentialRampToValueAtTime(amplitud * 0.5, t + 0.0012)
    nivel.gain.exponentialRampToValueAtTime(0.0001, t + caida)
    oscilador.connect(nivel).connect(bus)
    oscilador.start(t)
    oscilador.stop(t + caida + 0.02)
  }

  // Peso: el golpe sordo de la base, una senoidal grave que cae de afinación.
  const peso = ac.createOscillator()
  peso.type = 'sine'
  peso.frequency.setValueAtTime(140, t)
  peso.frequency.exponentialRampToValueAtTime(72, t + 0.06)
  const nivelPeso = ac.createGain()
  nivelPeso.gain.setValueAtTime(0.0001, t)
  nivelPeso.gain.exponentialRampToValueAtTime(0.55, t + 0.003)
  nivelPeso.gain.exponentialRampToValueAtTime(0.0001, t + 0.15)
  peso.connect(nivelPeso).connect(bus)
  peso.start(t)
  peso.stop(t + 0.17)
}

/**
 * Hace sonar el mazo.
 * @param demora segundos hasta el impacto, para que coincida con la animación.
 * @param golpes uno para un resultado; el último siempre es el más fuerte.
 */
let ultimoGolpe = -Infinity

export function golpeDeMazo({ demora = 0, golpes = 1 }: { demora?: number; golpes?: number } = {}) {
  if (!leer() || typeof document === 'undefined' || document.visibilityState !== 'visible') return
  // Un efecto que corre dos veces seguidas (StrictMode, dos veredictos a la vez) no dobla el golpe.
  const ahora = performance.now()
  if (ahora - ultimoGolpe < 150) return
  ultimoGolpe = ahora
  const ctx = crearContexto()
  if (!ctx) return
  void ctx.ac.resume().catch(() => undefined)
  const inicio = ctx.ac.currentTime + Math.max(0, demora)
  for (let i = 0; i < golpes; i++) {
    golpe(ctx, inicio + i * 0.36, i === golpes - 1 ? 1 : 0.72)
  }
}

/**
 * Desbloquea el audio con el primer gesto de la persona. Chrome y Safari solo dejan sonar un AudioContext creado o
 * reanudado tras un gesto; el resultado de un cálculo llega después, cuando la respuesta vuelve del motor.
 */
export function prepararSonido() {
  if (typeof window === 'undefined') return
  const desbloquear = () => {
    if (!leer()) return
    const ctx = crearContexto()
    void ctx?.ac.resume().catch(() => undefined)
    window.removeEventListener('pointerdown', desbloquear)
    window.removeEventListener('keydown', desbloquear)
  }
  window.addEventListener('pointerdown', desbloquear, { passive: true })
  window.addEventListener('keydown', desbloquear)
}

/** Para pruebas y para la galería de desarrollo: renderiza un golpe fuera de línea y devuelve sus muestras. */
export async function renderizarGolpe(segundos = 1.4): Promise<AudioBuffer | undefined> {
  if (typeof OfflineAudioContext === 'undefined') return undefined
  const ac = new OfflineAudioContext(2, Math.ceil(44100 * segundos), 44100)
  golpe({ ac: ac as unknown as AudioContext, ...montarCadena(ac) }, 0.05, 1)
  return ac.startRendering()
}
