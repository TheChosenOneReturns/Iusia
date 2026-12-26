/**
 * Entrar y salir por la puerta del palacio (DESIGN.md §9.3). La cámara avanza hacia la puerta del templo del acceso, que
 * crece hasta ser la pantalla entera: adentro está Iusia. Al salir, el camino inverso.
 *
 * Son las dos capturas de una View Transition, movidas con la misma cuenta:
 * - al entrar, la fachada va adelante con un hueco fijo donde está la puerta, y se agranda desde ahí. Solo se anima el
 *   tamaño: lo mueve la tarjeta gráfica, y no se traba aunque el navegador esté armando la pantalla que llega;
 * - al salir, la aplicación va adelante y se recorta hasta la medida de la puerta. La fachada es la captura nueva, que se
 *   pinta en vivo: con el hueco puesto, el navegador la pintaba a medias.
 */
export interface Puerta { x: number; y: number; ancho: number; alto: number }

/** Lo que dura cruzarla. */
export const CRUCE_MS = 960
const CUADROS = 28
/** Adentro también hay fondo: la aplicación llega desde este tamaño, apoyada en el piso. */
const LEJOS = 0.9
/** Termina de crecer en esta parte del camino, antes de que el hueco llegue a los bordes: si no, se vería un filo de luz. */
const CERCA = 0.42

/** Dónde está la puerta en la pantalla. Si el palacio no llegó a dibujarse, donde estaría. */
export function medirPuerta(): Puerta {
  const caja = document.querySelector('.palacio-puerta')?.getBoundingClientRect()
  if (caja && caja.width > 0) return { x: caja.left + caja.width / 2, y: caja.top + caja.height / 2, ancho: caja.width, alto: caja.height }
  return { x: window.innerWidth * 0.26, y: window.innerHeight * 0.75, ancho: 60, alto: 190 }
}

/** El recorte de la fachada: toda la pantalla menos la puerta. */
export function huecoDeLaPuerta({ x, y, ancho, alto }: Puerta) {
  const [izquierda, derecha, arriba, abajo] = [x - ancho / 2, x + ancho / 2, y - alto / 2, y + alto / 2].map((n) => `${n.toFixed(1)}px`)
  return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${izquierda} ${arriba}, ${izquierda} ${abajo}, ${derecha} ${abajo}, ${derecha} ${arriba}, ${izquierda} ${arriba})`
}

const suave = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

/** Los cuadros del cruce, de afuera hacia adentro. `recorte`: la aplicación vista por la puerta, para cuando va adelante. */
export function cuadrosDelCruce({ x, y, ancho, alto }: Puerta, W: number, H: number) {
  // Cuánto tiene que crecer la puerta para que no quede nada de la fachada a la vista.
  const hastaDentro = 1.03 * Math.max((2 * Math.max(x, W - x)) / ancho, (2 * Math.max(y, H - y)) / alto)
  const px = (n: number) => `${Math.max(0, n).toFixed(1)}px`
  const pasos = Array.from({ length: CUADROS + 1 }, (_, i) => {
    const offset = i / CUADROS
    const avance = suave(offset)
    // Exponencial: cada paso acerca lo mismo que el anterior, como al caminar.
    return { offset, escala: hastaDentro ** avance, fondo: LEJOS + (1 - LEJOS) * Math.min(1, avance / CERCA) }
  })
  const fachada: Keyframe[] = pasos.map(({ offset, escala }) => ({ offset, transform: `scale(${escala.toFixed(4)})` }))
  // Primero se ve la luz de la puerta y enseguida, lo de adentro. No empieza en cero: así el navegador la pinta mientras espera.
  const adentro: Keyframe[] = pasos.map(({ offset, fondo }) => ({
    offset,
    opacity: Math.max(0.01, Math.min(1, offset / 0.24)),
    transform: `scale(${fondo.toFixed(4)})`,
  }))
  const recorte: Keyframe[] = pasos.map(({ escala, fondo }, i) => {
    // El hueco, en las medidas de la captura, que se achica desde el piso (100 % del alto) y desde el eje de la puerta.
    const [medioAncho, medioAlto] = [((ancho / 2) * escala) / fondo, ((alto / 2) * escala) / fondo]
    const centro = H - (H - y) / fondo
    return {
      ...adentro[i],
      clipPath: `inset(${px(centro - medioAlto)} ${px(W - x - medioAncho)} ${px(H - centro - medioAlto)} ${px(x - medioAncho)})`,
    }
  })
  return { fachada, adentro, recorte }
}

/** Un cuadro más largo que esto es que todavía está pintando. */
const CUADRO_LARGO_MS = 40
/** Con este tiempo sin cuadros largos, ya terminó. */
const CALMA_MS = 90
/** Más que esto no se espera. */
const ESPERA_MS = 1200

/**
 * Avisa cuando el navegador puede mover sin trabarse. La primera vez que un equipo ve estas pantallas, la placa de video
 * tarda medio segundo en prepararlas: sin esperar, ese tiempo se comía el cruce. Las demás veces es un instante.
 */
function cuandoEsteListo(avisar: () => void) {
  const inicio = performance.now()
  let anterior = inicio
  let calmaDesde = inicio
  const mirar = () => {
    const ahora = performance.now()
    if (ahora - anterior > CUADRO_LARGO_MS) calmaDesde = ahora
    anterior = ahora
    if (ahora - calmaDesde >= CALMA_MS || ahora - inicio > ESPERA_MS) avisar()
    else requestAnimationFrame(mirar)
  }
  requestAnimationFrame(mirar)
}

/**
 * Mueve las dos capturas. Se llama con la transición lista (`ready`), antes de su primer cuadro. Devuelve cómo soltarlas:
 * sin eso, sus medidas quedarían puestas para la transición siguiente.
 */
export function cruzarPuerta(sentido: 'entrar' | 'salir', puerta: Puerta): (() => void) | undefined {
  const raiz = document.documentElement
  if (typeof raiz.animate !== 'function') return undefined
  const { fachada, adentro, recorte } = cuadrosDelCruce(puerta, window.innerWidth, window.innerHeight)
  raiz.style.setProperty('--puerta', `${puerta.x}px ${puerta.y}px`)
  raiz.style.setProperty('--piso', `${puerta.x}px 100%`)
  raiz.style.setProperty('--hueco', huecoDeLaPuerta(puerta))
  const entra = sentido === 'entrar'
  const mover = (cuadros: Keyframe[], captura: 'old' | 'new') => raiz.animate(cuadros, {
    duration: CRUCE_MS,
    direction: entra ? 'normal' : 'reverse',
    fill: 'both',
    pseudoElement: `::view-transition-${captura}(root)`,
  })
  const capturas = [mover(fachada, entra ? 'old' : 'new'), entra ? mover(adentro, 'new') : mover(recorte, 'old')]
  raiz.dataset.cruce = 'espera'
  for (const captura of capturas) captura.pause()
  let suelta = false
  cuandoEsteListo(() => {
    if (suelta) return
    delete raiz.dataset.cruce
    for (const captura of capturas) captura.play()
  })
  return () => {
    suelta = true
    delete raiz.dataset.cruce
    for (const captura of capturas) captura.cancel()
  }
}
