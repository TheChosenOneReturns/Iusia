import { animate } from 'motion/mini'
import { spring, stagger } from 'motion'
import { golpeDeMazo } from '../../lib/sonido'

/**
 * La puesta en escena de la guía (DESIGN.md §11.20). La luz, la tarjeta y la pluma siguen a lo que señalan, aunque la
 * página se mueva, y recorren cada salto con un resorte (`spring`, de Motion). La pluma dibuja el marco, pasa por lo que
 * importa y escribe el caso de verdad. Todo sale de un solo `requestAnimationFrame`, sin renders por cuadro. Sin
 * adornos (movimiento reducido o modo liviano) no hay pluma ni viajes: cada cosa aparece en su lugar.
 */

/** Aire entre lo iluminado y su marco, y entre el marco y la tarjeta. */
const AIRE = 8
const SEPARACION = 16
const MARGEN = 16
/** Con menos ancho, la tarjeta va al pie y lo iluminado queda arriba. */
const ANGOSTO = 768
/** La barra de arriba flota sobre la página: lo que se ilumina no puede quedar debajo. */
const DEBAJO_DE_LA_BARRA = 84
/** Hasta dónde llega esa barra: el marco no sube más, salvo que señale algo que también flota. */
const TECHO = 66
/** Lo que ocupa la barra de abajo, en el teléfono. */
const PISO = 58
/** Un cambio menor se acompaña; uno mayor es un salto y se recorre. */
const SALTO = 6
const ESTELA_MS = 170
const SVG = 'http://www.w3.org/2000/svg'

interface Punto { x: number; y: number }
interface Caja extends Punto { w: number; h: number }
type Medidas = readonly number[]

const visible = (el: Element) => typeof el.checkVisibility !== 'function' || el.checkVisibility({ visibilityProperty: true })
export const buscar = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].find(visible)

/** Cuánto falta para llegar, de 1 a 0, según los milisegundos. */
function alResorte(stiffness: number, damping: number) {
  const curva = spring({ keyframes: [1, 0], stiffness, damping, restDelta: 0.001, restSpeed: 0.01 })
  return (ms: number) => ms >= 1500 ? 0 : curva.next(Math.max(0, ms)).value
}
/** La luz y la tarjeta llegan sin pasarse; la pluma, con un poco de peso. */
const FIRME = alResorte(190, 27)
const SUELTO = alResorte(120, 17)

/** Va pegado a un valor que se mueve; cuando ese valor salta, recorre la distancia. */
class Seguidor {
  private base?: Medidas
  private visto?: Medidas
  private desfase: Medidas = []
  private desde = -Infinity

  constructor(private readonly resto: (ms: number) => number) {}

  /** `corrimiento`: lo que ya se sabe que se movió la página, que no es un salto. */
  leer(base: Medidas, ahora: number, corrimiento: Medidas = []) {
    const { base: antes, visto } = this
    if (antes && visto && base.some((v, i) => Math.min(Math.abs(v - antes[i]), Math.abs(v - antes[i] - (corrimiento[i] ?? 0))) > SALTO)) {
      this.desfase = visto.map((v, i) => v - base[i])
      this.desde = ahora
    }
    this.base = base
    const falta = this.falta(ahora)
    this.visto = falta === 0 ? base : base.map((v, i) => v + (this.desfase[i] ?? 0) * falta)
    return this.visto
  }

  /** Lo pone ahí, sin viaje. */
  fijar(base: Medidas) {
    this.base = this.visto = base
    this.desde = -Infinity
  }

  falta = (ahora: number) => this.resto(ahora - this.desde)
  get donde() { return this.visto }
  get distancia() { return Math.hypot(this.desfase[0] ?? 0, this.desfase[1] ?? 0) }
}

const zonaLibre = () => ({ arriba: DEBAJO_DE_LA_BARRA, abajo: window.innerWidth < ANGOSTO ? window.innerHeight * 0.52 : window.innerHeight - MARGEN })

/** Lo que flota (la barra de arriba, la del caso) no se mueve con la página. */
function flota(el: HTMLElement) {
  if (el.closest('.app-topbar')) return true
  for (let nodo: HTMLElement | null = el; nodo && nodo !== document.body; nodo = nodo.parentElement) {
    if (getComputedStyle(nodo).position === 'fixed') return true
  }
  return false
}

/** El primer costado donde la tarjeta entra sin tapar lo iluminado. Si no hay, abajo a la derecha, sobre lo iluminado. */
function lugarDeLaTarjeta(caja: Caja, ancho: number, alto: number): Punto {
  const { innerWidth: w, innerHeight: h } = window
  const dentro = (v: number, max: number) => Math.max(MARGEN, Math.min(v, max - MARGEN))
  const derecha = caja.x + caja.w
  const abajo = caja.y + caja.h
  const y = dentro(caja.y, h - alto)
  const x = dentro(caja.x, w - ancho)
  if (derecha + SEPARACION + ancho + MARGEN <= w) return { x: derecha + SEPARACION, y }
  if (caja.x - SEPARACION - ancho >= MARGEN) return { x: caja.x - SEPARACION - ancho, y }
  if (abajo + SEPARACION + alto + MARGEN <= h) return { x, y: abajo + SEPARACION }
  if (caja.y - SEPARACION - alto >= MARGEN) return { x, y: dentro(caja.y - SEPARACION - alto, h - alto) }
  return { x: dentro(derecha - ancho - SEPARACION, w - ancho), y: dentro(h - alto - MARGEN, h - alto) }
}

const suavizar = (p: number) => p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2

export interface Trazo {
  /** Dónde se apoya la pluma. Sin lugar, es lo que queda cargado al leerse la hoja. */
  en?: string
  /** Lo que queda en el caso cuando pasa. */
  escribe?: Record<string, unknown>
  /** Un texto que se escribe letra por letra en un campo del caso. */
  letras?: { campo: string; texto: string }
  /** Es un botón o una opción: lo toca en lugar de escribir. */
  toca?: boolean
  /** Lo que queda en ese campo, si la pantalla lo guarda ella y no el caso. */
  pone?: string
}

/** Un acto de la escena chica de la tarjeta (`Escenita.tsx`): lleva una pieza a otra, o toca una. Después, cambia la fase. */
export interface Acto { toma?: string; hasta?: string; toca?: string; fase: string; espera?: number }

/** Completa un campo como si lo escribiera la persona: React se entera igual. */
export function completarCampo(selector: string, valor: string) {
  const campo = buscar(selector) as HTMLInputElement | HTMLSelectElement | undefined
  if (!campo || campo.value === valor) return
  const esLista = campo instanceof HTMLSelectElement
  Object.getOwnPropertyDescriptor((esLista ? HTMLSelectElement : HTMLInputElement).prototype, 'value')!.set!.call(campo, valor)
  campo.dispatchEvent(new Event(esLista ? 'change' : 'input', { bubbles: true }))
}

/** Una pestaña o una opción que ya está elegida, o una sección ya abierta. */
export const estaElegida = (el: Element) => ['aria-selected', 'aria-pressed', 'aria-expanded'].some((estado) => el.getAttribute(estado) === 'true')

export interface Guion {
  trazos?: readonly Trazo[]
  /** La pluma pasa por cada uno, hasta seis. */
  recorre?: string
  /** Al pasar por un enlace, la página va hasta su sección; al final, vuelve. */
  lleva?: boolean
  /** Se abre mientras dura el paso. */
  abre?: string
  /** Lo que apareció al abrirlo, si es una ventana: la luz pasa ahí. */
  muestra?: string
  /** Un botón de la tarjeta que la pluma toca para mostrar qué cambia. */
  prueba?: string
  /** La pluma trae una hoja y la suelta sobre lo iluminado, que la lee. */
  hoja?: boolean
  /** Al final señala lo que la persona va a tocar. */
  invita?: boolean
  /** Lo que la pluma representa en la tarjeta. */
  actos?: readonly Acto[]
}

export interface Piezas {
  capa: HTMLElement
  luz: HTMLElement
  tarjeta: HTMLElement
  marco: SVGRectElement
  estela: SVGPathElement
  pluma: SVGGElement
}

interface Tarea { desde: number; ms: number; cuadro: (avance: number) => void; fin: (completa: boolean) => void }

export class Escena {
  private cuadro = 0
  private readonly luz = new Seguidor(FIRME)
  private readonly carta = new Seguidor(FIRME)
  private readonly mano = new Seguidor(SUELTO)
  private selector?: string
  private incluye?: string
  /** Lo que se señalaba antes de abrir una ventana: si la persona la cierra, la luz vuelve. */
  private antes?: { selector: string; incluye?: string }
  private objetivo?: HTMLElement
  /** Adónde va la página: mientras se desliza, la luz ya apunta al lugar final. */
  private destino?: { y: number; vence: number }
  /** A qué altura de la página estaba lo iluminado la última vez que se lo encuadró. */
  private altura = 0
  private scroll = window.scrollY
  private punto?: () => Punto | undefined
  private pegada = false
  private hundida = 0
  private inclinacion = 0
  private rastro: (Punto & { t: number })[] = []
  private tareas: Tarea[] = []
  /** Lo que la pluma dejó dibujado y a qué acompaña. */
  private readonly sellos = new Map<SVGElement, HTMLElement | undefined>()
  private enElAire = false
  /** Cuánto corre el dedo la tarjeta, en el teléfono. */
  arrastre = 0

  constructor(private readonly piezas: Piezas, private readonly suave: boolean, origen?: HTMLElement | null) {
    piezas.capa.toggleAttribute('data-pluma', suave)
    const r = origen?.isConnected ? origen.getBoundingClientRect() : undefined
    this.mano.fijar(r?.width ? [r.left + r.width / 2, r.top + r.height / 2] : [innerWidth - 40, 40])
    this.dibujar(performance.now())
  }

  terminar() {
    cancelAnimationFrame(this.cuadro)
    this.cortar()
    this.bajar()
  }

  /** Una ventana va sobre toda la página: la guía sube con ella, para que la luz y la pluma le queden encima. */
  private subir() {
    const { capa } = this.piezas
    capa.popover = 'manual'
    capa.showPopover()
  }

  private bajar() {
    this.piezas.capa.removeAttribute('popover')
  }

  /** Corta lo que la pluma estaba haciendo. */
  cortar() {
    const pendientes = this.tareas
    this.tareas = []
    this.hundida = 0
    this.sellos.forEach((_, forma) => forma.remove())
    this.sellos.clear()
    pendientes.forEach(({ fin }) => fin(false))
  }

  /** Apaga la luz: todavía no se sabe dónde está lo que sigue. */
  apagar() {
    this.cortar()
    this.selector = this.objetivo = this.destino = undefined
  }

  iluminar(selector: string, incluye?: string) {
    this.cortar()
    this.bajar()
    this.antes = undefined
    this.selector = selector
    this.incluye = incluye
    this.objetivo = buscar(selector)
    this.enElAire = Boolean(this.objetivo && flota(this.objetivo))
    if (this.suave) this.piezas.marco.style.strokeDashoffset = '1'
    this.encuadrar()
  }

  /** Deja a la vista lo iluminado y su tarjeta, sin mover la página si ya entran los dos. */
  private encuadrar() {
    const el = this.objetivo
    if (!el || this.enElAire) return
    const { left, right, top, bottom, height } = el.getBoundingClientRect()
    this.altura = top + window.scrollY
    const { arriba, abajo } = zonaLibre()
    const lugar = abajo - arriba
    const seVe = top >= arriba && bottom <= abajo
    if (innerWidth < ANGOSTO) {
      if (!seVe) this.deslizar(top - arriba - AIRE)
      return
    }
    const { offsetWidth: ancho, offsetHeight: alto } = this.piezas.tarjeta
    const alCostado = AIRE + SEPARACION + ancho + MARGEN
    // Con lugar al costado, la tarjeta no compite por el alto.
    const tarjeta = innerWidth - right >= alCostado || left >= alCostado ? 0 : alto + SEPARACION + 2 * AIRE
    if (seVe && (!tarjeta || bottom + tarjeta <= innerHeight || top - tarjeta >= MARGEN)) return
    const junto = height + tarjeta
    // Si no entran los dos, la tarjeta va arriba y lo iluminado muestra su comienzo, que es donde está lo importante.
    this.deslizar(top - (junto <= lugar ? arriba + (lugar - junto) / 2 : arriba + tarjeta + AIRE))
  }

  /** La página creció o se achicó y lo iluminado quedó afuera: se lo vuelve a buscar. */
  private recuperar({ top, bottom }: DOMRect) {
    if (this.enElAire || this.destino || Math.abs(top + window.scrollY - this.altura) < 24) return
    const entra = bottom - top < innerHeight - TECHO
    if (entra ? bottom > innerHeight || top < TECHO : top > innerHeight - 2 * TECHO || bottom < 2 * TECHO) this.encuadrar()
  }

  /** Lo mínimo para que se vea dónde escribe la pluma. */
  private asomar(el: HTMLElement) {
    if (flota(el)) return
    const { top, bottom } = el.getBoundingClientRect()
    const { arriba, abajo } = zonaLibre()
    if (top < arriba + AIRE) this.deslizar(top - arriba - 3 * AIRE)
    else if (bottom > abajo - AIRE) this.deslizar(bottom - abajo + 3 * AIRE)
  }

  private deslizar(cuanto: number) {
    const tope = document.documentElement.scrollHeight - innerHeight
    const y = Math.round(Math.max(0, Math.min(window.scrollY + cuanto, tope)))
    if (Math.abs(y - window.scrollY) < 2) return
    if (this.suave) this.destino = { y, vence: performance.now() + 1100 }
    window.scrollTo({ top: y, behavior: this.suave ? 'smooth' : 'instant' })
  }

  /** El marco de lo iluminado, dentro de la ventana. */
  private medir(ahora: number): Caja | undefined {
    if (!this.selector) return undefined
    if (!this.objetivo?.isConnected) this.objetivo = buscar(this.selector)
    if (!this.objetivo && this.antes) {
      Object.assign(this, this.antes)
      this.antes = undefined
      this.objetivo = buscar(this.selector)
      this.enElAire = false
    }
    if (!this.objetivo) return undefined
    const lugar = this.objetivo.getBoundingClientRect()
    this.recuperar(lugar)
    let { left, top, right, bottom } = lugar
    const otro = this.incluye ? buscar(this.incluye)?.getBoundingClientRect() : undefined
    if (otro) [left, top, right, bottom] = [Math.min(left, otro.left), Math.min(top, otro.top), Math.max(right, otro.right), Math.max(bottom, otro.bottom)]
    const falta = this.destino ? this.destino.y - window.scrollY : 0
    if (this.destino && (Math.abs(falta) < 1 || ahora > this.destino.vence)) this.destino = undefined
    else { top -= falta; bottom -= falta }
    const x = Math.max(4, left - AIRE)
    const y = Math.max(this.enElAire ? 4 : TECHO, top - AIRE)
    const piso = innerHeight - (innerWidth < ANGOSTO && !this.enElAire ? PISO : 4)
    return { x, y, w: Math.max(0, Math.min(innerWidth - 4, right + AIRE) - x), h: Math.max(0, Math.min(piso, bottom + AIRE) - y) }
  }

  private dibujar = (ahora: number) => {
    this.cuadro = requestAnimationFrame(this.dibujar)
    const { capa, luz, marco } = this.piezas
    const caja = this.medir(ahora)
    const corrido = this.scroll - window.scrollY
    this.scroll = window.scrollY

    capa.toggleAttribute('data-iluminado', Boolean(caja))
    // Sin nada que señalar, la luz se cierra sobre sí misma.
    const [lx = innerWidth / 2, ly = innerHeight / 2, lw = 0, lh = 0] = this.luz.donde ?? []
    const base = caja ? [caja.x, caja.y, caja.w, caja.h] : [lx + lw / 2, ly + lh / 2, 0, 0]
    if (!this.suave) this.luz.fijar(base)
    const [x, y, w, h] = this.suave ? this.luz.leer(base, ahora, [0, corrido]) : base
    const lugar = [x, y, Math.max(0, w), Math.max(0, h)].map((v) => Math.round(v * 2) / 2)
    const clave = lugar.join()
    if (luz.dataset.en !== clave) {
      luz.dataset.en = clave
      luz.style.cssText = `left:${lugar[0]}px;top:${lugar[1]}px;width:${lugar[2]}px;height:${lugar[3]}px`
      ;['x', 'y', 'width', 'height'].forEach((nombre, i) => marco.setAttribute(nombre, String(lugar[i])))
    }

    this.ubicarTarjeta(caja, ahora)
    this.sellos.forEach((el, forma) => { if (el?.isConnected) acomodar(forma, el) })
    for (const tarea of [...this.tareas]) {
      const avance = Math.min(1, (ahora - tarea.desde) / tarea.ms)
      tarea.cuadro(avance)
      if (avance < 1) continue
      this.tareas = this.tareas.filter((otra) => otra !== tarea)
      tarea.fin(true)
    }
    if (this.suave) this.moverLaPluma(ahora)
  }

  private ubicarTarjeta(caja: Caja | undefined, ahora: number) {
    const { capa, tarjeta } = this.piezas
    const angosto = innerWidth < ANGOSTO
    // En el teléfono la tarjeta va al pie, salvo que lo que se señala esté ahí.
    capa.toggleAttribute('data-arriba', Boolean(caja && angosto && caja.y + AIRE > innerHeight * 0.5))
    let base: Medidas
    if (angosto) {
      tarjeta.style.left = tarjeta.style.top = ''
      base = [tarjeta.offsetLeft, tarjeta.offsetTop]
    } else {
      const { offsetWidth: ancho, offsetHeight: alto } = tarjeta
      const lugar = caja ? lugarDeLaTarjeta(caja, ancho, alto) : { x: (innerWidth - ancho) / 2, y: (innerHeight - alto) / 2 }
      base = [Math.round(lugar.x), Math.round(lugar.y)]
      tarjeta.style.left = `${base[0]}px`
      tarjeta.style.top = `${base[1]}px`
    }
    const [x, y] = this.suave ? this.carta.leer(base, ahora) : base
    const dx = Math.round((x - base[0] + this.arrastre) * 10) / 10
    const dy = Math.round((y - base[1]) * 10) / 10
    tarjeta.style.translate = dx || dy ? `${dx}px ${dy}px` : 'none'
  }

  private moverLaPluma(ahora: number) {
    const punto = this.punto?.()
    const antes = this.mano.donde ?? [0, 0]
    let [x, y] = antes
    if (punto) {
      if (this.pegada) this.mano.fijar([punto.x, punto.y])
      ;[x, y] = this.pegada ? [punto.x, punto.y] : this.mano.leer([punto.x, punto.y], ahora)
    }
    // El viaje hace un arco: la pluma se levanta del papel y vuelve a apoyarse.
    const falta = Math.max(0, Math.min(1, this.mano.falta(ahora)))
    const alto = this.pegada ? 0 : Math.min(110, this.mano.distancia * 0.2) * 4 * falta * (1 - falta)
    const dibujada = { x, y: y - alto, t: ahora }
    const vieja = this.rastro.at(-1)
    this.inclinacion += (Math.max(-16, Math.min(16, (x - (vieja?.x ?? x)) * 0.9)) - this.inclinacion) * 0.18
    this.piezas.pluma.setAttribute('transform', `translate(${x.toFixed(1)} ${(y - alto).toFixed(1)}) rotate(${(36 + this.inclinacion).toFixed(1)}) translate(0 ${(this.hundida * 5).toFixed(1)})`)
    this.rastro = [...this.rastro.filter(({ t }) => ahora - t < ESTELA_MS), dibujada]
    this.piezas.estela.setAttribute('d', trazoDeTinta(this.rastro))
  }

  // ── Lo que hace la pluma ──

  /** Corre `cuadro` con el avance, de 0 a 1. Devuelve `false` si el paso cambió en el medio. */
  private durante(ms: number, cuadro: (avance: number) => void = () => {}) {
    return new Promise<boolean>((fin) => this.tareas.push({ desde: performance.now(), ms, cuadro, fin }))
  }

  private viajar(punto: () => Punto | undefined) {
    const [x, y] = this.mano.donde ?? [0, 0]
    const a = punto()
    this.punto = punto
    this.pegada = false
    return this.durante(230 + Math.min(330, Math.hypot((a?.x ?? x) - x, (a?.y ?? y) - y) * 0.45))
  }

  private seguir(ms: number, punto: (avance: number) => Punto | undefined, cuadro?: (avance: number) => void) {
    let avance = 0
    this.pegada = true
    this.punto = () => punto(avance)
    return this.durante(ms, (p) => { avance = p; cuadro?.(p) })
  }

  private sobre(el: HTMLElement, fx: number, fy: number) {
    return () => {
      if (!el.isConnected) return undefined
      const r = el.getBoundingClientRect()
      return { x: r.left + r.width * fx, y: r.top + r.height * fy }
    }
  }

  private esquina = (): Punto | undefined => {
    const [x, y, w] = this.luz.donde ?? []
    return x === undefined ? undefined : { x: x + w, y: y + 6 }
  }

  /** Dibuja el marco de un trazo, con la pluma en la punta de la línea. */
  private async enmarcar() {
    const { marco } = this.piezas
    if (!(await this.viajar(() => { const [x, y] = this.luz.donde ?? [0, 0]; return { x: x + 16, y } }))) return false
    const listo = await this.seguir(620, (p) => {
      const largo = marco.getTotalLength()
      if (!largo) return undefined
      const { x, y } = marco.getPointAtLength(largo * suavizar(p))
      return { x, y }
    }, (p) => { marco.style.strokeDashoffset = String(1 - suavizar(p)) })
    marco.style.strokeDashoffset = '0'
    return listo
  }

  /** Se hunde y suelta una onda, como un botón apretado. */
  private async tocar(el: HTMLElement) {
    if (!(await this.viajar(this.sobre(el, el.offsetWidth > 260 ? 0.12 : 0.8, 0.7)))) return false
    const [x, y] = this.mano.donde!
    this.estampar('circle', { cx: x, cy: y, r: 26 }, 'guia-onda', { transform: ['scale(0.2)', 'scale(1.1)'], opacity: [1, 0] }, 0.55)
    return this.durante(190, (p) => { this.hundida = Math.sin(p * Math.PI) })
  }

  /** Un recuadro de tinta que se traza y se borra. */
  private remarcar(el: HTMLElement) {
    const forma = this.estampar('rect', { rx: Math.min(12, el.offsetHeight / 3), pathLength: 1 }, 'guia-tinta', { opacity: [1, 1, 0] }, 0.95, el)
    animate(forma, { strokeDashoffset: ['1', '0'] }, { duration: 0.3, ease: 'easeOut' })
  }

  private estampar(tipo: 'rect' | 'circle', atributos: Record<string, number>, clase: string, cuadros: Record<string, (string | number)[]>, duration: number, el?: HTMLElement) {
    const forma = document.createElementNS(SVG, tipo)
    forma.setAttribute('class', clase)
    for (const [nombre, valor] of Object.entries(atributos)) forma.setAttribute(nombre, String(valor))
    if (el) acomodar(forma, el)
    this.piezas.marco.after(forma)
    this.sellos.set(forma, el)
    void animate(forma, cuadros, { duration, ease: 'easeOut' }).finished.finally(() => { forma.remove(); this.sellos.delete(forma) })
    return forma
  }

  /** Toca una pestaña, para mostrar lo que hay adentro. */
  async pulsar(selector: string) {
    this.iluminar(selector)
    const el = this.objetivo
    return !this.suave || !el || ((await this.durante(140)) && this.tocar(el))
  }

  /** La escena chica de la tarjeta: la pluma lleva una pieza a otra, la suelta o la toca. */
  private async representar(actos: readonly Acto[]) {
    const escenita = this.piezas.tarjeta.querySelector<HTMLElement>('.escenita')
    if (!escenita) return true
    const pieza = (nombre?: string) => nombre ? escenita.querySelector<HTMLElement>(`[data-pieza="${nombre}"]`) : null
    for (const { toma, hasta, toca, fase, espera = 700 } of actos) {
      if (!(await this.durante(espera))) return false
      const boton = pieza(toca)
      if (boton && !(await this.tocar(boton))) return false
      const [el, destino] = [pieza(toma), pieza(hasta)]
      if (el && destino) {
        if (!(await this.viajar(this.sobre(el, 0.5, 0.6)))) return false
        const centro = (uno: Element) => { const r = uno.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } }
        const [a, b, marco] = [centro(el), centro(destino), escenita.getBoundingClientRect()]
        const llevado = (p: number) => { const e = suavizar(p); return { x: (b.x - a.x) * e, y: (b.y - a.y) * e - Math.sin(e * Math.PI) * 14 } }
        const llego = await this.seguir(620, (p) => {
          const ahora = escenita.getBoundingClientRect()
          const { x, y } = llevado(p)
          return { x: a.x + x + ahora.left - marco.left, y: a.y + y + ahora.top - marco.top }
        }, (p) => { const { x, y } = llevado(p); el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`; el.style.scale = String(1 - 0.3 * suavizar(p)) })
        if (!llego) return false
      }
      escenita.dataset.fase = fase
      // Lo que se soltó ya es parte del destino; si después vuelve, vuelve a su lugar.
      escenita.querySelectorAll<HTMLElement>('[data-pieza]').forEach((una) => { if (una !== el) una.style.translate = una.style.scale = '' })
    }
    return true
  }

  private async hacer({ en, escribe, letras, toca, pone }: Trazo, escribir: (campos: Record<string, unknown>) => void) {
    const el = en ? buscar(en) : undefined
    if (!el) {
      if (escribe) escribir(escribe)
      return true
    }
    this.asomar(el)
    if (toca) {
      if (!(await this.tocar(el))) return false
      if (escribe) escribir(escribe)
      return this.durante(170)
    }
    const renglon = (p: number) => {
      if (!el.isConnected) return undefined
      const r = el.getBoundingClientRect()
      return { x: r.left + 14 + p * Math.min(r.width * 0.5, 150), y: r.top + r.height * 0.66 + Math.sin(p * 24) * 2.4 }
    }
    if (!(await this.viajar(() => renglon(0)))) return false
    let hecho = 0
    const listo = await this.seguir(letras ? 90 * letras.texto.length : 330, renglon, (p) => {
      if (letras) {
        const cuantas = Math.ceil(p * letras.texto.length)
        if (cuantas > hecho) escribir({ [letras.campo]: letras.texto.slice(0, hecho = cuantas) })
      } else if (p >= 0.6 && !hecho) {
        hecho = 1
        if (escribe) escribir(escribe)
        if (pone !== undefined) completarCampo(en!, pone)
      }
    })
    if (listo && el.isConnected) this.remarcar(el)
    return listo && this.durante(120)
  }

  /** El guion de un paso. Devuelve `true` si llegó al final. */
  async actuar(guion: Guion, escribir: (campos: Record<string, unknown>) => void, alAbrir: () => void) {
    if (!this.suave || !(await this.enmarcar())) return false
    if (guion.hoja && this.objetivo && !(await this.traerLaHoja(this.objetivo))) return false
    for (const trazo of guion.trazos ?? []) {
      if (!(await this.hacer(trazo, escribir))) return false
      this.objetivo = this.selector ? buscar(this.selector) : undefined
      // Lo escrito puede agrandar lo iluminado. En el teléfono la página sigue a la pluma, campo por campo.
      if (innerWidth >= ANGOSTO) this.encuadrar()
    }
    if (guion.abre) {
      const boton = buscar(guion.abre)
      if (guion.muestra && !('showPopover' in this.piezas.capa)) return this.viajar(this.esquina)
      if (boton && boton.getAttribute('aria-expanded') !== 'true') {
        if (!(await this.tocar(boton))) return false
        if (guion.muestra) document.documentElement.dataset.guiaAbre = ''
        boton.click()
        alAbrir()
        const abrio = await this.durante(guion.muestra ? 60 : 260)
        delete document.documentElement.dataset.guiaAbre
        if (!abrio || (guion.muestra && !(await this.pasarA(guion.muestra)))) return false
      }
    }
    const opcion = guion.prueba ? buscar(guion.prueba) : undefined
    if (opcion) {
      if (!(await this.durante(700)) || !(await this.tocar(opcion))) return false
      opcion.click()
      if (!(await this.durante(900))) return false
    }
    if (guion.recorre && !(await this.recorrer(guion.recorre, Boolean(guion.lleva)))) return false
    if (guion.actos && !(await this.representar(guion.actos))) return false
    if (guion.trazos || guion.recorre) this.encuadrar()
    if (guion.invita && this.objetivo) return this.tocar(this.objetivo)
    return this.viajar(this.esquina)
  }

  /** La luz pasa a la ventana que se abrió. */
  private async pasarA(selector: string) {
    const ventana = buscar(selector)
    if (!ventana) return true
    this.antes = { selector: this.selector!, incluye: this.incluye }
    this.selector = selector
    this.incluye = undefined
    this.objetivo = ventana
    this.enElAire = true
    this.piezas.marco.style.strokeDashoffset = '1'
    this.subir()
    return (await this.durante(520)) && this.enmarcar()
  }

  /** La pluma trae una hoja, la suelta y una línea de luz la lee. */
  private async traerLaHoja(el: HTMLElement) {
    const hoja = document.createElementNS(SVG, 'g')
    hoja.setAttribute('class', 'guia-hoja')
    // Dibujo propio: una planilla con sus renglones y la esquina doblada.
    hoja.innerHTML = '<path class="guia-hoja-papel" d="M0 0H48L62 14V84H0Z"/><path class="guia-hoja-doblez" d="M48 0V14H62Z"/><path class="guia-hoja-renglones" d="M10 14H34M10 28H52M10 38H52M10 48H46M10 58H52M10 68H40"/><rect class="guia-hoja-luz" x="-7" y="-5" width="76" height="3" rx="1.5"/>'
    this.piezas.pluma.before(hoja)
    this.sellos.set(hoja, undefined)
    const centro = () => {
      const r = el.getBoundingClientRect()
      const { arriba, abajo } = zonaLibre()
      return { x: r.left + r.width / 2, y: (Math.max(r.top, arriba) + Math.min(r.bottom, abajo)) / 2 }
    }
    const poner = ({ x, y }: Punto, giro: number) => hoja.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${giro.toFixed(1)}) scale(1.4) translate(-31 -42)`)
    const fuera = () => ({ x: innerWidth * 0.72, y: -70 })
    poner(fuera(), 14)
    if (!(await this.viajar(fuera))) return false
    const [x0, y0] = [fuera().x, fuera().y]
    const llego = await this.seguir(820, (p) => {
      const c = centro()
      const e = suavizar(p)
      return { x: x0 + (c.x + 43 - x0) * e, y: y0 + (c.y - 59 - y0) * e - Math.sin(e * Math.PI) * 40 }
    }, (p) => { const [x, y] = this.mano.donde!; poner({ x: x - 43, y: y + 59 }, 14 * (1 - p)) })
    if (!llego) return false
    const luz = hoja.lastElementChild!
    if (!(await this.durante(760, (p) => { poner(centro(), 0); luz.setAttribute('y', String(-5 + 92 * suavizar(p))) }))) return false
    const guardada = await this.durante(320, (p) => { const c = centro(); poner({ x: c.x, y: c.y + 26 * p * p }, 0); hoja.style.opacity = String(1 - p) })
    hoja.remove()
    this.sellos.delete(hoja)
    return guardada
  }

  private async recorrer(selector: string, lleva: boolean) {
    const inicio = window.scrollY
    for (const el of [...document.querySelectorAll<HTMLElement>(selector)].filter(visible).slice(0, 6)) {
      if (!lleva && this.antes) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      else if (!lleva) this.asomar(el)
      if (!(await this.viajar(this.sobre(el, el.offsetWidth > 260 ? 0.1 : 0.7, 0.62)))) return false
      this.remarcar(el)
      const seccion = lleva && el instanceof HTMLAnchorElement ? document.getElementById(el.hash.slice(1)) : null
      // La barra acompaña solo hacia abajo: una sección que está antes se la llevaría de la pantalla.
      if (seccion && seccion.getBoundingClientRect().top > el.getBoundingClientRect().top) {
        const antes = window.scrollY
        this.deslizar(seccion.getBoundingClientRect().top - DEBAJO_DE_LA_BARRA * 2)
        // Con las secciones plegadas la página casi no se mueve: no hace falta esperarla.
        const cuanto = Math.abs((this.destino?.y ?? antes) - antes)
        this.destino = undefined
        if (!(await this.durante(200 + Math.min(600, cuanto * 1.4)))) return false
      } else if (!(await this.durante(150))) return false
    }
    if (!lleva) return true
    window.scrollTo({ top: inicio, behavior: 'smooth' })
    return this.durante(600)
  }

  /** Sin nada que señalar, la pluma espera en la esquina de la tarjeta. */
  descansar() {
    return this.suave ? this.viajar(() => { const r = this.piezas.tarjeta.getBoundingClientRect(); return { x: r.right - 18, y: r.top + 4 } }) : undefined
  }

  /** El cierre: la pluma firma la tarjeta y el lacre la sella. */
  async firmar(rubrica: SVGPathElement, lacre: HTMLElement) {
    if (!this.suave) return
    rubrica.style.strokeDashoffset = '1'
    const largo = rubrica.getTotalLength()
    const en = (p: number): Punto | undefined => {
      const matriz = rubrica.getScreenCTM()
      if (!matriz || !rubrica.isConnected) return undefined
      const { x, y } = rubrica.getPointAtLength(largo * p).matrixTransform(matriz)
      return { x, y }
    }
    if (!(await this.viajar(() => en(0)))) return
    await this.seguir(1500, (p) => en(suavizar(p)), (p) => { rubrica.style.strokeDashoffset = String(1 - suavizar(p)) })
    rubrica.style.strokeDashoffset = '0'
    // Firmada, la pluma se corre: no tapa ni la firma ni el texto.
    if (!(await this.descansar())) return
    lacre.dataset.puesto = ''
    void animate(lacre, { opacity: [0, 1, 1], transform: ['translateY(-3.25rem) rotate(-28deg) scale(1.7)', 'translateY(-1.5rem) rotate(-18deg) scale(1.35)', 'translateY(0px) rotate(-9deg) scale(1)'] }, { duration: 0.34, ease: 'easeIn' })
    if (!(await this.durante(330))) return
    // El golpe: suena si la persona tiene el sonido activado, y la tarjeta lo acusa.
    golpeDeMazo()
    void animate(this.piezas.tarjeta, { transform: ['translateY(0px)', 'translateY(5px)', 'translateY(0px)'] }, { duration: 0.26, ease: 'easeOut' })
  }
}

/** Un recuadro alrededor de un elemento, con tres píxeles de aire. */
function acomodar(forma: SVGElement, el: HTMLElement) {
  const r = el.getBoundingClientRect()
  const medidas = { x: r.left - 3, y: r.top - 3, width: r.width + 6, height: r.height + 6 }
  for (const [nombre, valor] of Object.entries(medidas)) forma.setAttribute(nombre, valor.toFixed(1))
}

/** Un trazo de pluma por los puntos: fino donde empezó, ancho en la punta. */
function trazoDeTinta(puntos: readonly Punto[]) {
  const n = puntos.length - 1
  if (n < 2 || Math.hypot(puntos[n].x - puntos[0].x, puntos[n].y - puntos[0].y) < 5) return ''
  const ida: string[] = []
  const vuelta: string[] = []
  puntos.forEach(({ x, y }, i) => {
    const a = puntos[Math.max(0, i - 1)]
    const b = puntos[Math.min(n, i + 1)]
    const largo = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const ancho = 2.1 * i / n
    const nx = -(b.y - a.y) / largo * ancho
    const ny = (b.x - a.x) / largo * ancho
    ida.push(`${(x + nx).toFixed(1)} ${(y + ny).toFixed(1)}`)
    vuelta.unshift(`${(x - nx).toFixed(1)} ${(y - ny).toFixed(1)}`)
  })
  return `M${ida.join('L')}L${vuelta.join('L')}Z`
}

/** El texto del paso entra desde el lado hacia el que se avanza, y la tarjeta cambia de alto sin saltar. */
export function cambiarDeHoja(tarjeta: HTMLElement, cuerpo: HTMLElement, altoAntes: number, adelante: boolean) {
  const alto = tarjeta.offsetHeight
  if (altoAntes && Math.abs(alto - altoAntes) > 2) {
    tarjeta.style.overflow = 'clip'
    void animate(tarjeta, { height: [`${altoAntes}px`, `${alto}px`] }, { type: spring, visualDuration: 0.3, bounce: 0 }).finished
      .finally(() => { tarjeta.style.height = tarjeta.style.overflow = '' })
  }
  animate([...cuerpo.children], { opacity: [0, 1], transform: [`translateX(${adelante ? 26 : -26}px)`, 'translateX(0px)'] },
    { type: spring, visualDuration: 0.34, bounce: 0.12, delay: stagger(0.055) })
}
