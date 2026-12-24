/** La pluma que escribe, señala y firma. Hay una sola por página: acompaña el recorrido (`hilo.ts`) y en cada pieza hace su gesto. */
type Punto = { x: number; y: number }
export type Sigue = () => boolean

export const seMueve = () => 'mueve' in document.documentElement.dataset
export const esperar = (ms: number) => new Promise<void>((listo) => setTimeout(listo, ms))

export class Pluma {
  private en: Punto | null = null
  private turno = 0
  private viaje: Animation | null = null
  /** Qué pieza la tiene. Mientras tanto, no sigue el hilo. */
  pieza: Element | null = null
  /** Adónde va cuando termina. Sin hilo, se desvanece. */
  alSoltar: () => void = () => this.irse()

  /** Sus posiciones son relativas a `marco`, así sigue a lo que se mueve con él. */
  constructor(private readonly pluma: SVGSVGElement, private marco: HTMLElement) { this.casa = marco }
  private readonly casa: HTMLElement

  /** Empieza un guion nuevo y corta el anterior: `sigue()` dice si todavía es su turno. */
  tomar(): Sigue {
    const mio = ++this.turno
    if (this.viaje) {
      const { left: x, top: y } = this.pluma.getBoundingClientRect()
      this.viaje.cancel()
      this.viaje = null
      this.poner(this.relativo({ x, y }))
    }
    return () => mio === this.turno
  }

  /** Pasa a moverse con otra caja (una ventana que queda quieta, por ejemplo) sin cambiar de lugar. */
  mudar(marco: HTMLElement) {
    if (marco === this.marco) return
    const { left: x, top: y } = this.pluma.getBoundingClientRect()
    this.marco = marco
    marco.append(this.pluma)
    if (this.en) this.poner(this.relativo({ x, y }))
  }

  /** La apoya en un punto del marco, sin viaje. `inclina`: cuánto se recuesta. */
  poner(punto: Punto, inclina = 36) {
    this.en = punto
    this.pluma.style.translate = `${punto.x}px ${punto.y}px`
    this.pluma.style.setProperty('--inclina', `${inclina}deg`)
  }

  private relativo({ x, y }: Punto): Punto {
    const marco = this.marco.getBoundingClientRect()
    return { x: x - marco.left, y: y - marco.top }
  }

  private mostrar(si: boolean) {
    if (si === ('visible' in this.pluma.dataset)) return
    this.pluma.toggleAttribute('data-visible', si)
  }
  irse() {
    const sigue = this.tomar()
    void esperar(700).then(() => { if (sigue()) { this.mostrar(false); this.en = null } })
  }

  private async mover(cuadros: Punto[], ms: number, easing: string) {
    const fin = cuadros.at(-1)!
    this.en = fin
    const viaje = this.viaje = this.pluma.animate(cuadros.map(({ x, y }) => ({ translate: `${x}px ${y}px` })), { duration: ms, easing, fill: 'forwards' })
    await viaje.finished.catch(() => undefined)
    if (this.viaje !== viaje) return
    this.viaje = null
    this.poner(fin)
    viaje.cancel()
  }

  /** Dice si nadie la tomó desde ahora: lo que se corta a mitad de camino no sigue moviéndola. */
  private mientras(): Sigue {
    const mio = this.turno
    return () => mio === this.turno
  }

  /** Vuela hasta un punto de la pantalla, en arco. */
  async ir(destino: Punto, ms = 520) {
    const hasta = this.relativo(destino)
    if (!this.en) this.poner({ x: hasta.x + 60, y: hasta.y - 50 })
    this.mostrar(true)
    const desde = this.en!
    const lejos = Math.hypot(hasta.x - desde.x, hasta.y - desde.y)
    const alto = Math.min(70, lejos * 0.22)
    this.pluma.style.setProperty('--inclina', '36deg')
    const arco = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12
      return { x: desde.x + (hasta.x - desde.x) * t, y: desde.y + (hasta.y - desde.y) * t - Math.sin(Math.PI * t) * alto }
    })
    // Lo que está lejos lleva un poco más: no salta.
    await this.mover(arco, Math.max(ms, Math.min(950, lejos * 0.9)), 'cubic-bezier(0.5, 0, 0.2, 1)')
  }

  /** Escribe un texto: lo descubre de izquierda a derecha con la punta encima. */
  async escribir(texto: HTMLElement, ms?: number) {
    const sigue = this.mientras()
    const caja = texto.getBoundingClientRect()
    await this.ir({ x: caja.left, y: caja.bottom - caja.height * 0.2 }, 420)
    if (!sigue()) return
    const tiempo = ms ?? Math.min(900, 220 + caja.width * 2.6)
    const ahora = texto.getBoundingClientRect()
    const base = this.relativo({ x: ahora.left, y: ahora.bottom - ahora.height * 0.2 })
    const temblor = Array.from({ length: 15 }, (_, i) => ({ x: base.x + (caja.width * i) / 14, y: base.y + (i % 2 ? -caja.height * 0.32 : 0) }))
    const revela = texto.animate({ clipPath: ['inset(-20% 100% -20% 0)', 'inset(-20% -2% -20% 0)'] }, { duration: tiempo, fill: 'forwards' })
    await this.mover(temblor, tiempo, 'linear')
    revela.cancel()
    texto.dataset.escrito = ''
  }

  /** Dibuja una línea siguiéndola con la punta. `llega`: cuánto tarda en apoyar la pluma. Si la cortan, la línea `queda` entera. */
  async trazar(linea: SVGPathElement, ms = 900, { easing = 'cubic-bezier(0.45, 0, 0.25, 1)', llega = 480, queda = true } = {}) {
    const sigue = this.mientras()
    const largo = linea.getTotalLength()
    // Una guía adentro de una máscara no se dibuja: su lugar en la pantalla es el del dibujo entero.
    const lugar = () => (linea.closest('mask') ? linea.ownerSVGElement! : linea).getScreenCTM()
    if (!lugar()) return
    await this.ir(linea.getPointAtLength(0).matrixTransform(lugar()!), llega)
    if (!sigue()) return
    const a = lugar()!
    const cuadros = Array.from({ length: 41 }, (_, i) => this.relativo(linea.getPointAtLength((largo * i) / 40).matrixTransform(a)))
    const tinta = linea.animate({ strokeDashoffset: [1, 0] }, { duration: ms, easing, fill: 'forwards' })
    await this.mover(cuadros, ms, easing)
    tinta.cancel()
    if (sigue() || queda) linea.dataset.escrito = ''
  }

  /** Firma: un trazo detrás de otro, levantando apenas la pluma, y se retira. */
  async firmar(dibujo: SVGSVGElement, sigue: Sigue = () => true) {
    const guias = [...dibujo.querySelectorAll<SVGPathElement>('mask path')]
    for (const [i, guia] of guias.entries()) {
      if (!sigue()) return
      const ms = Math.max(90, guia.getTotalLength() * (i === guias.length - 1 ? 0.24 : 0.36))
      await this.trazar(guia, ms, { easing: i === guias.length - 1 ? 'cubic-bezier(0.3, 0, 0.3, 1)' : 'linear', llega: i ? 90 : 620 })
    }
    if (sigue() && this.en) await this.ir({ x: this.marco.getBoundingClientRect().left + this.en.x + 34, y: this.marco.getBoundingClientRect().top + this.en.y + 26 }, 500)
  }

  /** Aprieta un botón: baja, espera y sube. */
  async tocar(boton: Element, donde = 0.62) {
    const sigue = this.mientras()
    const caja = boton.getBoundingClientRect()
    await this.ir({ x: caja.left + caja.width * donde, y: caja.top + caja.height * 0.6 })
    if (!sigue()) return
    boton.animate({ scale: [1, 0.94, 1] }, { duration: 320, easing: 'ease-in-out' })
    this.pluma.animate({ scale: [1, 0.88, 1] }, { duration: 320, easing: 'ease-in-out' })
    await esperar(300)
  }

  /**
   * Lo que hace una vez en una pieza, cuando ya se ve. Si la persona toca la pieza o la pasa de largo, se corta.
   * `alFinal` deja todo terminado, se haya cortado o no, y sabe si alguien la tocó. `abajo`: cuánto tiene que haber subido,
   * en parte de la pantalla. Lo que apenas asoma por arriba no cuenta: le sacaría la pluma a lo que se está mirando.
   */
  gesto(pieza: HTMLElement, guion: (sigue: Sigue) => Promise<void>, { alFinal = (_tocada: boolean) => {}, abajo = 30, vuelve = true } = {}) {
    let tocada = false
    let cortar = () => { tocada = true }
    const toco = () => { tocada = true; cortar() }
    pieza.addEventListener('pointerdown', toco, { capture: true, once: true })
    pieza.addEventListener('keydown', toco, { capture: true, once: true })
    unaVez(pieza, async () => {
      if (tocada) return alFinal(true)
      const sigue = this.tomar()
      this.pieza = pieza
      this.mudar(this.casa)
      let terminado = false
      const terminar = () => { if (!terminado) { terminado = true; alFinal(tocada) } }
      const lejos = new IntersectionObserver((entradas) => { if (!entradas.at(-1)!.isIntersecting) cortar() }, { rootMargin: '-6% 0px' })
      cortar = () => {
        terminar()
        if (sigue()) { this.tomar(); this.soltar(vuelve) }
      }
      lejos.observe(pieza)
      await guion(sigue)
      lejos.disconnect()
      terminar()
      if (sigue()) this.soltar(vuelve)
    }, `-8% 0px -${abajo}% 0px`)
  }
  /** La deja libre: vuelve al hilo. */
  soltar(vuelve = true) {
    this.pieza = null
    if (vuelve) this.alSoltar()
  }
}

const dibujo = document.querySelector<SVGSVGElement>('[data-pluma]')
/** La pluma de la página. No existe con movimiento reducido. */
export const pluma = dibujo && seMueve() ? new Pluma(dibujo, dibujo.parentElement!) : null

/** Corre `alEntrar` cada vez que el elemento cruza la franja del medio de la pantalla. */
export function alEntrar(elementos: Iterable<Element>, alEntrar: (elemento: HTMLElement) => void, rootMargin = '-45% 0px -45% 0px') {
  const vigia = new IntersectionObserver((entradas) => {
    for (const { isIntersecting, target } of entradas) if (isIntersecting) alEntrar(target as HTMLElement)
  }, { rootMargin })
  for (const elemento of elementos) vigia.observe(elemento)
  return vigia
}
/** Una sola vez, cuando la pieza ya se ve. */
export function unaVez(elemento: Element, hacer: () => void, rootMargin = '0px 0px -28% 0px') {
  const vigia = new IntersectionObserver((entradas) => {
    if (!entradas.some((e) => e.isIntersecting)) return
    vigia.disconnect()
    hacer()
  }, { rootMargin })
  vigia.observe(elemento)
}

/** Una marca a mano sobre un texto: queda debajo o alrededor, lista para que la pluma la trace. */
export function marca(texto: HTMLElement, forma: 'raya' | 'vuelta') {
  const { width: w, height: h } = texto.getBoundingClientRect()
  const [vx, vy] = forma === 'raya' ? [0, 0] : [Math.min(22, w * 0.09), h * 0.2]
  const d = forma === 'raya'
    ? `M1 5C${w * 0.18} 1 ${w * 0.36} 7 ${w * 0.55} 4S${w * 0.86} 2 ${w - 1} 5`
    : (([W, H]) => `M${W * 0.88} ${H * 0.13}C${W * 0.66} ${-H * 0.05} ${W * 0.24} ${-H * 0.02} ${W * 0.07} ${H * 0.27}C${-W * 0.05} ${H * 0.55} ${W * 0.08} ${H * 0.97} ${W * 0.44} ${H}S${W * 1.02} ${H * 0.86} ${W * 0.99} ${H * 0.45}C${W * 0.96} ${H * 0.14} ${W * 0.72} ${H * 0.02} ${W * 0.5} ${H * 0.05}`)([w + vx * 2, h + vy * 2])
  const [ancho, alto] = forma === 'raya' ? [w, 8] : [w + vx * 2, h + vy * 2]
  if (getComputedStyle(texto).position === 'static') texto.style.position = 'relative'
  texto.insertAdjacentHTML('beforeend', `<svg class="a-mano" aria-hidden="true" viewBox="0 0 ${ancho} ${alto}" preserveAspectRatio="none" style="left:${-vx}px;width:calc(100% + ${vx * 2}px);height:${alto}px;${forma === 'raya' ? 'top:calc(100% - 2px)' : `top:${-vy}px`}"><path pathLength="1" d="${d}"/></svg>`)
  return texto.querySelector<SVGPathElement>('.a-mano:last-child path')!
}
