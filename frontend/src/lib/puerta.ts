/**
 * Entrar y salir por la puerta del palacio (DESIGN.md §9.3). La cámara avanza hacia la puerta del templo del acceso; su luz
 * crece hasta llenar la pantalla y, al abrirse, adentro está Iusia. Al salir, el camino inverso.
 *
 * Son las dos capturas de una View Transition, la fachada y la aplicación, y una luz entre las dos. Nunca se ven juntas: el
 * cambio pasa mientras la luz tapa todo. Por eso no hace falta recortar nada, y solo se mueven tamaños y transparencias, que
 * los lleva la tarjeta gráfica aunque el navegador esté armando la pantalla que llega.
 *
 * Lo que está más cerca que la fachada (la tarjeta, el mazo) y lo que llega primero (la marca, el menú) viaja aparte, en
 * `movimiento.css`, con la misma duración.
 */
export interface Puerta { x: number; y: number; ancho: number; alto: number }

/** Lo que dura cruzarla. Salir es más corto: nadie espera para irse. */
export const CRUCE_MS = { entrar: 1250, salir: 1050 }
/** Cuánto se acerca la fachada. Más que esto, sus líneas se ven borrosas: para entonces ya la tapa la luz. */
const ACERCA = 4.5
/**
 * La luz es un óvalo alto, como la puerta: la mitad de su alto y de su ancho, en partes del lado mayor de la pantalla, y
 * hasta dónde es pareja antes de apagarse (movimiento.css la dibuja con estas medidas).
 */
const LUZ = { alto: 0.5, ancho: 0.31, pareja: 0.32 }
/**
 * La luz se dibuja chica y se agranda: es difusa, así que no se nota, y la placa de video prepara una imagen dieciséis veces
 * menor. Con el tamaño de la pantalla se perdía la primera mitad del cruce.
 */
const DIBUJADA = 1 / 4
/** Casi transparente, no invisible: así el navegador ya la pinta mientras espera, y no al empezar a moverse. */
const APENAS = 0.004
/** Los momentos del cruce, en partes de su duración: la luz tapa todo, y desde ahí se abre. */
const TAPA = 0.56
const ABRE = 0.94
/** La luz se abre desde un claro del tamaño de una puerta hasta pasar los bordes. */
const CLARO = 9
const LEJOS = 0.95
const CUADROS = 24

const entre = (n: number, tope: number) => Math.min(tope, Math.max(0, n))

/**
 * Dónde está la puerta en la pantalla. Si el palacio no llegó a dibujarse, donde estaría. Con el teléfono acostado queda más
 * abajo que la pantalla: se cruza por el borde, porque al agrandar la fachada desde un punto de afuera se vería dónde termina.
 */
export function medirPuerta(): Puerta {
  const [W, H] = [window.innerWidth, window.innerHeight]
  const caja = document.querySelector('.palacio-puerta')?.getBoundingClientRect()
  if (caja && caja.width > 0) return { x: entre(caja.left + caja.width / 2, W), y: entre(caja.top + caja.height / 2, H), ancho: caja.width, alto: caja.height }
  return { x: W * 0.26, y: H * 0.75, ancho: 60, alto: 190 }
}

const pasos = Array.from({ length: CUADROS + 1 }, (_, i) => i / CUADROS)
/** Arranca despacio y se deja llevar, como al caminar hacia una luz. */
const seAcerca = (t: number) => 0.3 * t + 0.7 * t * t
const seAsienta = (t: number) => 1 - (1 - t) ** 3
const escala = (n: number) => `scale(${n.toFixed(4)})`
const deLuz = (n: number) => escala(n / DIBUJADA)

/** Los cuadros del cruce, de afuera hacia adentro. */
export function cuadrosDelCruce({ x, y, alto }: Puerta, W: number, H: number) {
  const lado = Math.max(W, H)
  // Empieza un poco más grande que la puerta, como su resplandor, y termina cuando su parte pareja pasa la esquina más lejana.
  const desde = (alto * 0.7) / (lado * LUZ.alto)
  const hasta = Math.hypot(Math.max(x, W - x) / LUZ.ancho, Math.max(y, H - y) / LUZ.alto) / (lado * LUZ.pareja)
  const fachada: Keyframe[] = pasos.map((t) => ({ offset: t * TAPA, transform: escala(ACERCA ** seAcerca(t)) }))
  const luz: Keyframe[] = pasos.map((t) => ({
    offset: t * TAPA,
    opacity: Math.max(APENAS, Math.min(1, (t / 0.6) ** 1.5)),
    transform: deLuz(desde * (hasta / desde) ** seAcerca(t)),
  }))
  const llega = pasos.map((t) => TAPA + t * (ABRE - TAPA))
  const quieta = luz.at(-1)!.transform
  return {
    fachada: [...fachada, { offset: 1, transform: fachada.at(-1)!.transform }] as Keyframe[],
    // Tapada por la luz, la fachada deja su lugar a la aplicación.
    relevo: [{ offset: 0, opacity: 1 - APENAS }, { offset: TAPA - 0.02, opacity: 1 }, { offset: TAPA, opacity: 0 }, { offset: 1, opacity: 0 }] as Keyframe[],
    luz: [...luz, { offset: TAPA + 0.12, opacity: 0, transform: quieta }, { offset: 1, opacity: 0, transform: quieta }] as Keyframe[],
    // La misma luz con un claro en el medio, que crece: Iusia aparece desde la puerta hacia los bordes.
    claro: [
      { offset: 0, opacity: APENAS, transform: deLuz(1) },
      { offset: TAPA - 0.03, opacity: APENAS, transform: deLuz(1) },
      ...pasos.map((t, i) => ({ offset: llega[i], opacity: 1 - Math.max(0, (t - 0.7) / 0.3), transform: deLuz(CLARO ** t) })),
      { offset: 1, opacity: 0, transform: deLuz(CLARO) },
    ] as Keyframe[],
    adentro: [{ offset: 0, transform: escala(LEJOS) }, ...pasos.map((t) => ({ offset: TAPA + t * (1 - TAPA), transform: escala(LEJOS + (1 - LEJOS) * seAsienta(t)) }))] as Keyframe[],
  }
}

/** Un cuadro más largo que esto es que todavía está pintando. */
const CUADRO_LARGO_MS = 40
/** Con este tiempo sin cuadros largos, ya terminó. */
const CALMA_MS = 90
/** Más que esto no se espera. Solo se llega cerca la primera vez que un equipo abre Iusia. */
const ESPERA_MS = 1700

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
  const { fachada, relevo, luz, claro, adentro } = cuadrosDelCruce(puerta, window.innerWidth, window.innerHeight)
  const entra = sentido === 'entrar'
  const [afuera, dentro] = entra ? ['old', 'new'] : ['new', 'old']
  raiz.style.setProperty('--puerta-x', `${puerta.x}px`)
  raiz.style.setProperty('--puerta-y', `${puerta.y}px`)
  raiz.style.setProperty('--cruce', `${CRUCE_MS[sentido]}ms`)
  const mover = (cuadros: Keyframe[], capa: string) => raiz.animate(cuadros, {
    duration: CRUCE_MS[sentido],
    direction: entra ? 'normal' : 'reverse',
    fill: 'both',
    pseudoElement: `::view-transition-${capa}`,
  })
  const capturas = [
    mover(fachada, `${afuera}(root)`),
    mover(relevo, `${afuera}(root)`),
    mover(adentro, `${dentro}(root)`),
    mover(luz, 'group(luz)'),
    mover(claro, 'group(claro)'),
  ]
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
