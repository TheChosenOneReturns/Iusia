/**
 * El hilo de tinta que une la portada, del comienzo a la firma. Cada sección tiene su tramo, detrás de lo que se lee: entra
 * por donde salió el anterior, cruza por la franja libre de arriba y baja por el margen. Se dibuja al bajar y la pluma va en
 * la punta; si está ocupada en una pieza, el hilo la espera. Al subir, la pluma vuelve sobre lo escrito.
 */
import { pluma } from './pluma'
type Punto = { x: number; y: number }
interface Tramo { seccion: HTMLElement; linea: SVGPathElement; arriba: number; puntos: Punto[]; hondo: number[]; izquierda: boolean }

const PUNTOS = 110
const main = document.querySelector<HTMLElement>('main')!
const ALTURA = 0.6
let tramos: Tramo[] = []

/** Un rulo: sigue hacia `s` (1, derecha), da una vuelta y sale por donde venía. */
const rulo = (x: number, y: number, r: number, s: number) => `C${x + s * r * 1.9} ${y} ${x + s * r * 1.6} ${y - r * 2.1} ${x + s * r * 0.3} ${y - r * 2}C${x - s * r * 1} ${y - r * 1.9} ${x - s * r * 0.7} ${y + r * 0.1} ${x + s * r * 1.5} ${y + r * 0.1}`

function dibujar(seccion: HTMLElement, i: number, desde: number, ultima: boolean) {
  const w = seccion.clientWidth, h = seccion.clientHeight
  const contenido = seccion.querySelector<HTMLElement>('.contenido, .ancho')
  // El margen libre a cada lado de lo que se lee.
  const margen = contenido
    ? contenido.getBoundingClientRect().left - seccion.getBoundingClientRect().left + (contenido.matches('.contenido') ? parseFloat(getComputedStyle(contenido).paddingLeft) : 0)
    : parseFloat(getComputedStyle(seccion).paddingLeft)
  const chico = w < 760
  const hueco = Math.min(margen * 0.54, 84)
  // Alterna los lados y llega a la firma por la izquierda, que es por donde se empieza a escribir.
  const izquierda = !chico && i % 2 === 1
  const x = izquierda ? margen - hueco : w - margen + hueco
  const banda = Math.max(84, Math.min(120, parseFloat(getComputedStyle(seccion).paddingTop) || 84))
  const y0 = banda * 0.5, s = Math.sign(x - desde) || -1, d = x - desde
  let trazo = `M${desde} 0`
  if (chico && i) {
    // En el teléfono baja siempre por la derecha: entra, da un rulo y vuelve al borde.
    const medio = w * (0.5 + (i % 3) * 0.12)
    trazo += `C${desde} ${y0 * 0.9} ${desde - 30} ${y0 * 1.05} ${medio + 40} ${y0}C${medio + 20} ${y0 * 0.98} ${medio + 14} ${y0} ${medio} ${y0}${rulo(medio, y0, 13, -1)}C${medio - 44} ${y0 * 1.1} ${medio - 30} ${banda * 0.82} ${medio + 10} ${banda * 0.8}S${x} ${banda * 0.72} ${x} ${banda * 1.25}`
  } else {
    const p = desde + d * (0.34 + (i % 3) * 0.13), r = 17 + (i % 2) * 6
    trazo += `C${desde} ${y0 * 0.8} ${desde + d * 0.06} ${y0 * 1.15} ${desde + d * 0.18} ${y0}S${p - s * 60} ${y0 * 0.9} ${p} ${y0 * 1.05}${rulo(p, y0 * 1.05, r, s)}`
    if (i % 3 === 1) trazo += rulo(p + s * r * 3.2, y0 * 1.05 + r * 0.1, r * 0.72, s).replace(/^C/, `S${p + s * r * 2.6} ${y0 * 1.05 + r * 0.1} ${p + s * r * 3.2} ${y0 * 1.05 + r * 0.1}C`)
    trazo += `S${x} ${y0 * 0.9} ${x} ${banda * 1.3}`
  }
  const firma = ultima ? seccion.querySelector('[data-firma-manuscrita] svg')?.getBoundingClientRect() : undefined
  const caja = seccion.getBoundingClientRect()
  const fin = firma ? firma.top - caja.top + firma.height * 0.55 : h
  // Por el margen baja a mano: apenas ondulado.
  const largo = fin - banda * 1.3 - (firma ? 60 : 0), ondas = Math.max(1, Math.round(largo / 260)), a = Math.min(6, hueco * 0.16)
  for (let n = 1; n <= ondas; n++) {
    const y = banda * 1.3 + (largo * n) / ondas, paso = largo / ondas
    const lado = n === ondas ? 0 : n % 2 ? a : -a
    trazo += `C${x + (n === 1 ? 0 : -lado)} ${y - paso * 0.66} ${x + lado} ${y - paso * 0.34} ${x + lado} ${y}`
  }
  if (firma && !chico) trazo += `C${x} ${fin} ${x + 40} ${fin + 34} ${firma.left - caja.left - 70} ${fin + 6}S${firma.left - caja.left - 20} ${fin - 6} ${firma.left - caja.left + 6} ${fin}`
  return { trazo, x, izquierda }
}

function medir(tramo: Tramo) {
  const largo = tramo.linea.getTotalLength()
  tramo.puntos = Array.from({ length: PUNTOS + 1 }, (_, i) => tramo.linea.getPointAtLength((largo * i) / PUNTOS))
  let hondo = 0
  tramo.hondo = tramo.puntos.map(({ y }) => (hondo = Math.max(hondo, y)))
}

/** Rehace el hilo con las medidas de ahora. Lo que ya estaba escrito sigue escrito. */
function armar(secciones: HTMLElement[]) {
  let desde = main.clientWidth * 0.72
  tramos = secciones.map((seccion, i) => {
    let linea = seccion.querySelector<SVGPathElement>(':scope > .hilo path')
    if (!linea) {
      seccion.insertAdjacentHTML('beforeend', '<svg class="hilo" aria-hidden="true"><path pathLength="1"/></svg>')
      linea = seccion.querySelector<SVGPathElement>(':scope > .hilo path')!
    }
    const { trazo, x, izquierda } = dibujar(seccion, i, desde, i === secciones.length - 1)
    desde = x
    linea.setAttribute('d', trazo)
    const tramo: Tramo = { seccion, linea, arriba: seccion.offsetTop, puntos: [], hondo: [], izquierda }
    medir(tramo)
    return tramo
  })
}

/** Hasta dónde llega el hilo a una altura de la página: la sección y qué parte de su tramo. */
function hasta(y: number) {
  const i = tramos.findLastIndex((t) => t.arriba <= y)
  if (i < 0) return 0
  const { hondo, arriba } = tramos[i]!
  const n = hondo.findLastIndex((p) => p <= y - arriba)
  return Math.min(tramos.length - 0.0001, i + Math.max(0, n) / PUNTOS)
}
function punta(avance: number) {
  const tramo = tramos[Math.floor(avance)]!
  const n = (avance % 1) * PUNTOS, i = Math.floor(n), a = tramo.puntos[i]!, b = tramo.puntos[Math.min(PUNTOS, i + 1)]!
  return { x: a.x + (b.x - a.x) * (n - i), y: tramo.arriba + a.y + (b.y - a.y) * (n - i), tramo }
}

export function empezar(secciones: HTMLElement[]) {
  armar(secciones)
  if (!pluma) return
  let avance = 0, escrito = -1, cuadro = 0, antes = 0, activa: Tramo | undefined
  let estado: 'lejos' | 'volviendo' | 'siguiendo' = 'lejos'
  const meta = () => hasta(scrollY + innerHeight * ALTURA)
  const empezo = () => scrollY + innerHeight * ALTURA > tramos[0]!.arriba

  function pintar() {
    if (avance > escrito) {
      const i = Math.floor(avance)
      for (let j = Math.max(0, Math.floor(escrito)); j < i; j++) tramos[j]!.linea.style.strokeDashoffset = '0'
      tramos[i]!.linea.style.strokeDashoffset = String(1 - (avance % 1))
      escrito = avance
    }
    const { x, y, tramo } = punta(avance)
    if (tramo !== activa) {
      activa?.linea.parentElement!.removeAttribute('data-activo')
      tramo.linea.parentElement!.setAttribute('data-activo', '')
      activa = tramo
    }
    // En el margen izquierdo va casi derecha, para no pisar lo que se lee.
    pluma!.poner({ x, y }, tramo.izquierda && x < 130 ? 6 : 36)
  }
  function seguir(ahora: number) {
    cuadro = 0
    if (pluma!.pieza) estado = 'lejos'
    if (estado !== 'siguiendo') return
    const quiere = meta()
    // Si alguien saltó lejos, el hilo aparece hecho hasta cerca.
    if (quiere - avance > 1.2) avance = quiere - 0.8
    if (avance - quiere > 1.2) avance = quiere + 0.6
    avance += (quiere - avance) * (1 - Math.exp(-Math.min(50, ahora - antes) / 130))
    antes = ahora
    if (Math.abs(quiere - avance) < 0.0006) avance = quiere
    pintar()
    if (avance !== quiere) cuadro = requestAnimationFrame(seguir)
  }
  function mirar() {
    if (cuadro) return
    antes = performance.now() - 16
    cuadro = requestAnimationFrame(seguir)
  }
  /** La pluma vuelve a la punta del hilo. Lo que quedó más arriba de la pantalla ya está escrito. */
  async function volver() {
    estado = 'volviendo'
    const sigue = pluma!.tomar()
    pluma!.mudar(main)
    avance = Math.min(meta(), Math.max(avance, hasta(scrollY + innerHeight * 0.14)))
    const { x, y } = punta(avance)
    const caja = main.getBoundingClientRect()
    await pluma!.ir({ x: x + caja.left, y: y + caja.top }, 620)
    if (!sigue()) { estado = 'lejos'; return }
    estado = 'siguiendo'
    mirar()
  }
  pluma.alSoltar = () => { if (empezo()) void volver(); else estado = 'lejos' }

  addEventListener('scroll', () => {
    if (pluma!.pieza) estado = 'lejos'
    else if (estado === 'siguiendo') mirar()
    else if (estado === 'lejos' && empezo()) void volver()
  }, { passive: true })

  // Una sección que cambia de alto (un acordeón, otro ancho) corre a las de abajo.
  let espera = 0
  const vigia = new ResizeObserver(() => {
    clearTimeout(espera)
    espera = window.setTimeout(() => { armar(secciones); if (estado === 'siguiendo') mirar() }, 140)
  })
  for (const seccion of secciones) vigia.observe(seccion)
}
