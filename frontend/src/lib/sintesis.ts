import { ENTRE_GOLPES_MS, type Sonido } from './sonido'

/**
 * Cómo se arma cada sonido de la sala (DESIGN.md §15.6), con Web Audio y sin archivos de audio. Llega aparte, con el primer
 * gesto de la persona: quien no toca nada no lo baja. Se usa siempre a través de `sonido.ts`.
 */
export type Contexto = {
  ac: AudioContext
  salida: GainNode
  sala: GainNode
  ruido: AudioBuffer
}

/** La cadena de salida: golpe → compresor suave → altavoces, y un envío a la «sala» (reverberación corta). */
export function montarCadena(ac: BaseAudioContext): Omit<Contexto, 'ac'> {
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

/**
 * Un golpe: el chasquido del impacto, el cuerpo de la madera y el peso de la base. `tono` afina la madera (menos de uno,
 * más grande y más grave); `seco` lo deja sin la reverberación de la sala, como contra una mesa.
 */
export function golpe({ ac, salida, sala, ruido }: Contexto, t: number, fuerza: number, { tono = 1, seco = false } = {}) {
  const bus = ac.createGain()
  bus.gain.value = fuerza
  bus.connect(salida)
  if (!seco) bus.connect(sala)

  // Chasquido: una ráfaga de ruido muy corta, filtrada en la zona del «toc».
  const chasquido = ac.createBufferSource()
  chasquido.buffer = ruido
  const pasaaltos = ac.createBiquadFilter()
  pasaaltos.type = 'highpass'
  pasaaltos.frequency.value = 700
  const banda = ac.createBiquadFilter()
  banda.type = 'bandpass'
  banda.frequency.value = 2500 * tono
  banda.Q.value = 0.85
  const envolvente = ac.createGain()
  envolvente.gain.setValueAtTime(0.0001, t)
  envolvente.gain.exponentialRampToValueAtTime(0.85, t + 0.0015)
  envolvente.gain.exponentialRampToValueAtTime(0.0001, t + 0.032)
  chasquido.connect(pasaaltos).connect(banda).connect(envolvente).connect(bus)
  chasquido.start(t)
  chasquido.stop(t + 0.06)

  // Cuerpo: senoidales amortiguadas, cada una con una caída de afinación mínima al golpear.
  for (const [modo, caida, amplitud] of MODOS) {
    const frecuencia = modo * tono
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
  peso.frequency.setValueAtTime(140 * tono, t)
  peso.frequency.exponentialRampToValueAtTime(72 * tono, t + 0.06)
  const nivelPeso = ac.createGain()
  nivelPeso.gain.setValueAtTime(0.0001, t)
  nivelPeso.gain.exponentialRampToValueAtTime(0.55, t + 0.003)
  nivelPeso.gain.exponentialRampToValueAtTime(0.0001, t + 0.15)
  peso.connect(nivelPeso).connect(bus)
  peso.start(t)
  peso.stop(t + 0.17)
}

/** Una nota que se apaga sola, para la resonancia de la sala. */
function nota({ ac, salida, sala }: Contexto, t: number, frecuencia: number, volumen: number, dura: number, tipo: OscillatorType = 'sine') {
  const oscilador = ac.createOscillator()
  oscilador.type = tipo
  oscilador.frequency.value = frecuencia
  const nivel = ac.createGain()
  nivel.gain.setValueAtTime(0.0001, t)
  nivel.gain.exponentialRampToValueAtTime(volumen, t + 0.03)
  nivel.gain.exponentialRampToValueAtTime(0.0001, t + dura)
  oscilador.connect(nivel)
  nivel.connect(salida)
  nivel.connect(sala)
  oscilador.start(t)
  oscilador.stop(t + dura + 0.05)
}

/** Un roce de papel o de tinta: ruido que pasa de una altura a otra. */
function roce({ ac, salida, ruido }: Contexto, t: number, [desde, hasta]: readonly [number, number], volumen: number, dura: number) {
  const fuente = ac.createBufferSource()
  fuente.buffer = ruido
  fuente.loop = true
  const banda = ac.createBiquadFilter()
  banda.type = 'bandpass'
  banda.Q.value = 0.9
  banda.frequency.setValueAtTime(desde, t)
  banda.frequency.exponentialRampToValueAtTime(hasta, t + dura)
  const nivel = ac.createGain()
  nivel.gain.setValueAtTime(0.0001, t)
  nivel.gain.exponentialRampToValueAtTime(volumen, t + dura * 0.3)
  nivel.gain.exponentialRampToValueAtTime(0.0001, t + dura)
  fuente.connect(banda).connect(nivel).connect(salida)
  fuente.start(t)
  fuente.stop(t + dura + 0.02)
}

/** Qué suena en cada caso. Ninguno pasa de dos segundos. */
export const SONIDOS: Record<Sonido, (ctx: Contexto, t: number) => void> = {
  // El golpe de siempre y, detrás, un acorde grave y abierto que se apaga en la sala.
  admision(ctx, t) {
    golpe(ctx, t, 1)
    for (const [i, frecuencia] of [146.8, 220, 293.7, 440].entries()) nota(ctx, t + 0.05 + i * 0.045, frecuencia, 0.16 / (1 + i * 0.4), 2 - i * 0.2)
  },
  // Dos golpes secos, más graves, y un tono que baja: algo no se admitió.
  orden(ctx, t) {
    golpe(ctx, t, 0.5, { tono: 0.74, seco: true })
    golpe(ctx, t + ENTRE_GOLPES_MS / 1000, 0.62, { tono: 0.66, seco: true })
    nota(ctx, t + ENTRE_GOLPES_MS / 1000 + 0.02, 98, 0.1, 0.34, 'triangle')
  },
  // El sello de goma: apoya con peso y se despega del papel.
  sello(ctx, t) {
    golpe(ctx, t, 0.3, { tono: 0.55, seco: true })
    roce(ctx, t, [420, 240], 0.16, 0.07)
    roce(ctx, t + 0.12, [1500, 2600], 0.045, 0.07)
  },
  aviso(ctx, t) {
    golpe(ctx, t, 0.24, { tono: 1.4 })
  },
  foja(ctx, t) {
    roce(ctx, t, [1500, 4600], 0.2, 0.2)
    roce(ctx, t + 0.13, [3800, 1900], 0.11, 0.12)
  },
}

/** Para pruebas: renderiza un sonido fuera de línea y devuelve sus muestras. Sin nombre, el golpe del mazo. */
export async function renderizarSonido(que?: Sonido, segundos = 1.8): Promise<AudioBuffer | undefined> {
  if (typeof OfflineAudioContext === 'undefined') return undefined
  const ac = new OfflineAudioContext(2, Math.ceil(44100 * segundos), 44100)
  const ctx = { ac: ac as unknown as AudioContext, ...montarCadena(ac) }
  if (que) SONIDOS[que](ctx, 0.05)
  else golpe(ctx, 0.05, 1)
  return ac.startRendering()
}
