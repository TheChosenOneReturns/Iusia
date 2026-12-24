import { gestosPermitidos } from './movimiento'

/**
 * La pluma suelta (DESIGN.md §15.7): la misma de la guía y de la presentación, que aparece un momento para marcar algo que
 * acaba de pasar y se va. Es un adorno: la tinta queda igual aunque la pluma no venga, y nada espera a que termine.
 */
interface Punto { x: number; y: number }

const DIBUJO = `<svg viewBox="-14 -66 28 68" width="28" height="68" focusable="false"><path class="pluma-cuerpo" d="M-4.1-25-3.1-58C-2.8-63.5 2.8-63.5 3.1-58L4.1-25Z"/><path class="pluma-brillo" d="M-1.9-27-1.5-56"/><path class="pluma-aro" d="M-4.5-28.4h9v3.8h-9z"/><path class="pluma-punta" d="M0 0C-1-4.4-5.2-8.8-5.5-14.4-5.7-18.4-4.4-21.4-3.8-24.6H3.8C4.4-21.4 5.7-18.4 5.5-14.4 5.2-8.8 1-4.4 0 0Z"/><path class="pluma-corte" d="M0-1.5V-12"/><circle class="pluma-ojo" cy="-13.4" r="1.5"/></svg>`

let pluma: HTMLElement | undefined
let turno = 0
let en: Punto | undefined
/** Lo que se está marcando: si se va de la pantalla, la pluma lo suelta. */
let marcando: Element | undefined
/** Dónde estaba al empezar: si la página se corre, la pluma quedaría marcando en el aire. */
let alto = 0

/** La pluma no viene con movimiento reducido ni con «Livianas», y nunca mientras la guía usa la suya. */
export const vienePluma = () => gestosPermitidos() && typeof Element.prototype.animate === 'function' && !document.querySelector('.guia-pluma')

function traer(cerca: Element) {
  const casa = cerca.closest('dialog, [popover]') ?? document.body
  if (!pluma) {
    pluma = document.createElement('span')
    pluma.className = 'pluma-suelta no-print'
    pluma.setAttribute('aria-hidden', 'true')
    pluma.innerHTML = DIBUJO
  }
  if (pluma.parentElement !== casa) {
    casa.append(pluma)
    en = undefined
  }
  return pluma
}

/** Lleva la punta por esos puntos de la ventana. Un diálogo con `transform` corre el origen: se descuenta. */
async function llevar(p: HTMLElement, cuadros: Punto[], opciones: KeyframeAnimationOptions) {
  p.style.translate = '0px 0px'
  const { left, top } = p.getBoundingClientRect()
  const pasos = cuadros.map(({ x, y }) => ({ translate: `${x - left}px ${y - top}px` }))
  en = cuadros.at(-1)
  p.style.translate = pasos.at(-1)!.translate
  await p.animate(pasos, { fill: 'backwards', ...opciones }).finished.catch(() => undefined)
}

async function volar(p: HTMLElement, hasta: Punto, ms: number) {
  if (!en || !('visible' in p.dataset)) {
    en = { x: hasta.x + 46, y: hasta.y - 54 }
    p.dataset.visible = ''
  }
  const desde = en
  const alto = Math.min(46, Math.hypot(hasta.x - desde.x, hasta.y - desde.y) * 0.2)
  await llevar(p, Array.from({ length: 9 }, (_, i) => {
    const t = i / 8
    return { x: desde.x + (hasta.x - desde.x) * t, y: desde.y + (hasta.y - desde.y) * t - Math.sin(Math.PI * t) * alto }
  }), { duration: ms, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' })
}

/** Empieza un gesto y corta el anterior. Devuelve si todavía es su turno. */
function empezar(elemento: Element) {
  marcando = elemento
  alto = elemento.getBoundingClientRect().top
  window.addEventListener('scroll', alCorrerse, { capture: true, passive: true })
  const mio = ++turno
  return () => mio === turno
}

function irse(sigue: () => boolean) {
  window.setTimeout(() => { if (sigue() && marcando) soltar(marcando) }, 160)
}

/** Suelta lo que estaba marcando (la pantalla cambió): la pluma se va en el momento. */
export function soltar(elemento: Element) {
  if (marcando !== elemento) return
  marcando = undefined
  turno += 1
  window.removeEventListener('scroll', alCorrerse, { capture: true })
  if (pluma) delete pluma.dataset.visible
}

/** Con la página en movimiento la pluma se va, y la tinta se termina sola. */
function alCorrerse() {
  if (marcando && Math.abs(marcando.getBoundingClientRect().top - alto) > 12) soltar(marcando)
}

const esperar = (ms: number) => new Promise<void>((ok) => { window.setTimeout(ok, ms) })

/** Espera a que la pluma termine lo que está haciendo. Devuelve si quedó libre a tiempo. */
async function libre(ms: number) {
  for (const hasta = performance.now() + ms; marcando?.isConnected; await esperar(60)) if (performance.now() > hasta) return false
  return true
}

/** Espera a que la página deje de correrse: lo que aparece al bajar se marca cuando la persona se detiene a mirarlo. */
async function quieta(ms: number) {
  let ultimo = window.scrollY
  let desde = performance.now()
  for (const hasta = desde + ms; performance.now() < hasta;) {
    await esperar(50)
    if (Math.abs(window.scrollY - ultimo) > 2) { ultimo = window.scrollY; desde = performance.now() }
    else if (performance.now() - desde > 140) return true
  }
  return false
}

const aLaVista = ({ x, y }: Punto) => x > 0 && x < window.innerWidth && y > 0 && y < window.innerHeight

/** Los puntos de una línea dibujada, en la ventana. */
export function puntosDe(linea: SVGPathElement, cuantos = 28): Punto[] {
  const lugar = linea.getScreenCTM()
  if (!lugar) return []
  const largo = linea.getTotalLength()
  return Array.from({ length: cuantos + 1 }, (_, i) => linea.getPointAtLength((largo * i) / cuantos).matrixTransform(lugar))
}

/**
 * Dibuja una línea (`pathLength="1"`) con la punta encima. Un resultado (`prioridad`) corta lo que haya; lo demás espera su turno. Si no llega, o si se corta antes de
 * apoyar, la tinta se dibuja sola: nunca queda sin hacer.
 */
export async function trazar(linea: SVGPathElement, { ms = 520, vuelo = 340, prioridad = false }: { ms?: number; vuelo?: number; prioridad?: boolean } = {}) {
  const easing = 'cubic-bezier(0.45, 0, 0.25, 1)'
  const entintar = () => {
    linea.style.strokeDashoffset = '0'
    linea.animate({ strokeDashoffset: [1.02, 0] }, { duration: ms, easing })
  }
  if (!prioridad && !(await libre(2200))) return entintar()
  const puntos = puntosDe(linea)
  if (!puntos.length) return entintar()
  const sigue = empezar(linea)
  const p = traer(linea)
  await volar(p, puntos[0]!, vuelo)
  entintar()
  if (!sigue()) return
  await llevar(p, puntosDe(linea), { duration: ms, easing })
  irse(sigue)
}

/** Una tinta quieta en su primer cuadro, hasta que la punta llega. */
function tintaEnPausa(elemento: Element, cuadros: PropertyIndexedKeyframes, opciones: KeyframeAnimationOptions) {
  const tinta = elemento.animate(cuadros, { fill: 'backwards', ...opciones })
  tinta.pause()
  tinta.currentTime = 0
  return tinta
}

/** Tilda una casilla y tacha lo que se hizo, renglón por renglón. Si se corta, la tinta queda como la dejan los estilos. */
export async function tildarYTachar(casilla: HTMLElement, texto: HTMLElement) {
  const sigue = empezar(casilla)
  const p = traer(casilla)
  const c = casilla.getBoundingClientRect()
  const punto = (x: number, y: number) => ({ x: c.left + c.width * x, y: c.top + c.height * y })
  const total = [...texto.getClientRects()].reduce((suma, { width }) => suma + width, 0)
  const ms = Math.min(900, Math.max(300, total * 1.4))
  const tilde = tintaEnPausa(casilla, { clipPath: ['inset(0 100% 0 0)', 'inset(0 0 0 0)'] }, { duration: 260, easing: 'ease-in-out', pseudoElement: '::before' })
  const tachado = tintaEnPausa(texto, { backgroundSize: ['0% 2px', '100% 2px'] }, { duration: ms, easing: 'linear' })
  try {
    await volar(p, punto(0, 0.5), 130)
    if (!sigue()) return
    tilde.play()
    await llevar(p, [punto(0, 0.5), punto(0.32, 0.98), punto(1.24, -0.2)], { duration: 260, easing: 'ease-in-out' })
    // Los renglones se miden recién ahora: la fila pudo cambiar de alto al guardarse.
    for (const [i, { left, top, width, height }] of [...texto.getClientRects()].entries()) {
      if (!sigue()) return
      const y = top + height * 0.56
      if (i === 0) {
        await volar(p, { x: left, y }, 110)
        tachado.play()
      }
      await llevar(p, [{ x: left, y }, { x: left + width, y: y - 1 }], { duration: (ms * width) / total, easing: 'linear' })
    }
    irse(sigue)
  } finally {
    if (tilde.playState === 'paused') tilde.cancel()
    if (tachado.playState === 'paused') tachado.cancel()
  }
}

/**
 * Acompaña una línea que se descubre de izquierda a derecha (un gráfico): la punta va por esos puntos mientras `descubrir`
 * corre la cortina. Si la pluma no llega a tiempo, la línea se descubre sola.
 */
export async function acompanar(lugar: Element, puntos: () => Punto[], ms: number, easing: string, descubrir: () => void) {
  if (!(await quieta(700)) || !(await libre(500))) return descubrir()
  const camino = puntos()
  if (camino.length < 2 || !aLaVista(camino[0]!)) return descubrir()
  const sigue = empezar(lugar)
  const p = traer(lugar)
  await volar(p, camino[0]!, 300)
  descubrir()
  if (!sigue()) return
  await llevar(p, puntos(), { duration: ms, easing })
  irse(sigue)
}

/** Lleva la punta de una parada a otra; en cada una avisa, para que lo que se arrastra la siga. Devuelve si llegó al final. */
export async function arrastrar(lugar: Element, paradas: readonly (() => Punto)[], llega: (i: number) => void, puede: () => boolean) {
  if (!(await quieta(2500)) || !(await libre(2500)) || !puede() || !aLaVista(paradas[0]!())) return false
  const sigue = empezar(lugar)
  const p = traer(lugar)
  for (const [i, parada] of paradas.entries()) {
    if (!sigue() || !puede()) break
    await volar(p, parada(), i === 0 ? 460 : 240)
    if (!sigue() || !puede()) break
    llega(i)
    await new Promise((ok) => { window.setTimeout(ok, i === 0 ? 420 : 130) })
    if (i === paradas.length - 1) {
      irse(sigue)
      return true
    }
  }
  if (marcando === lugar) soltar(lugar)
  return false
}

/** Tilda uno por uno los íconos de «cumple» o «hecho»: el tilde se dibuja con la punta encima. Los que no llega a hacer quedan como estaban. */
export async function tildar(iconos: readonly Element[]) {
  if (!(await quieta(1500)) || !(await libre(2500)) || document.visibilityState !== 'visible') return
  const tildes = iconos.flatMap((icono) => [...icono.querySelectorAll('path')].slice(-1)).filter((path) => {
    const { left, top, width } = path.getBoundingClientRect()
    return width > 0 && aLaVista({ x: left, y: top })
  }).slice(0, 5)
  if (!tildes.length) return
  const sigue = empezar(tildes[0]!)
  const p = traer(tildes[0]!)
  const trazos = tildes.map((path) => {
    const largo = path.getTotalLength()
    const puntos = puntosDe(path, 8)
    // Un tilde dibujado de derecha a izquierda se escribe igual al revés.
    const alReves = (puntos[0]?.x ?? 0) > (puntos.at(-1)?.x ?? 0)
    const dash = `${largo} ${largo * 2}`
    return { path, alReves, tinta: tintaEnPausa(path, { strokeDasharray: [dash, dash], strokeDashoffset: [alReves ? -largo - 1 : largo + 1, 0] }, { duration: 210, easing: 'ease-out' }) }
  })
  try {
    for (const [i, { path, alReves, tinta }] of trazos.entries()) {
      const camino = () => (alReves ? puntosDe(path, 8).reverse() : puntosDe(path, 8))
      if (!sigue() || !path.isConnected) return
      await volar(p, camino()[0]!, i === 0 ? 300 : 170)
      if (!sigue()) return
      tinta.play()
      await llevar(p, camino(), { duration: 210, easing: 'ease-out' })
    }
    irse(sigue)
  } finally {
    for (const { tinta } of trazos) if (tinta.playState === 'paused') tinta.cancel()
  }
}
