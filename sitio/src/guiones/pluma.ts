/** La pluma que escribe, señala y firma. Todas sus posiciones son relativas a `marco`, así sigue a lo que se mueve con él. */
type Punto = { x: number; y: number }

export const seMueve = () => 'mueve' in document.documentElement.dataset
export const esperar = (ms: number) => new Promise<void>((listo) => setTimeout(listo, ms))

export class Pluma {
  private en: Punto | null = null
  private turno = 0
  constructor(private readonly pluma: SVGSVGElement, private readonly marco: HTMLElement) {}

  /** Empieza un guion nuevo y corta el anterior: `sigue()` dice si todavía es su turno. */
  tomar() {
    const mio = ++this.turno
    return () => mio === this.turno
  }

  private relativo({ x, y }: Punto): Punto {
    const marco = this.marco.getBoundingClientRect()
    return { x: x - marco.left, y: y - marco.top }
  }

  private async mover(cuadros: Punto[], ms: number, easing: string) {
    const fin = cuadros.at(-1)!
    this.en = fin
    const viaje = this.pluma.animate(cuadros.map(({ x, y }) => ({ translate: `${x}px ${y}px` })), { duration: ms, easing, fill: 'forwards' })
    await viaje.finished.catch(() => undefined)
    this.pluma.style.translate = `${fin.x}px ${fin.y}px`
    viaje.cancel()
  }

  /** Vuela hasta un punto de la pantalla, en arco. */
  async ir(destino: Punto, ms = 520) {
    const hasta = this.relativo(destino)
    if (!this.en) {
      this.en = { x: hasta.x + 60, y: hasta.y - 50 }
      this.pluma.style.translate = `${this.en.x}px ${this.en.y}px`
      this.pluma.animate({ opacity: [0, 1] }, { duration: 250, fill: 'forwards' })
    }
    const desde = this.en
    const alto = Math.min(70, Math.hypot(hasta.x - desde.x, hasta.y - desde.y) * 0.22)
    const arco = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12
      return { x: desde.x + (hasta.x - desde.x) * t, y: desde.y + (hasta.y - desde.y) * t - Math.sin(Math.PI * t) * alto }
    })
    await this.mover(arco, ms, 'cubic-bezier(0.5, 0, 0.2, 1)')
  }

  /** Escribe un texto: lo descubre de izquierda a derecha con la punta encima. */
  async escribir(texto: HTMLElement, ms?: number) {
    const caja = texto.getBoundingClientRect()
    await this.ir({ x: caja.left, y: caja.bottom - caja.height * 0.2 }, 420)
    const tiempo = ms ?? Math.min(900, 220 + caja.width * 2.6)
    const base = this.relativo({ x: caja.left, y: caja.bottom - caja.height * 0.2 })
    const temblor = Array.from({ length: 15 }, (_, i) => ({ x: base.x + (caja.width * i) / 14, y: base.y + (i % 2 ? -caja.height * 0.32 : 0) }))
    const revela = texto.animate({ clipPath: ['inset(-20% 100% -20% 0)', 'inset(-20% -2% -20% 0)'] }, { duration: tiempo, fill: 'forwards' })
    await this.mover(temblor, tiempo, 'linear')
    revela.cancel()
    texto.dataset.escrito = ''
  }

  /** Dibuja una línea siguiéndola con la punta. `llega`: cuánto tarda en apoyar la pluma. */
  async trazar(linea: SVGPathElement, ms = 900, easing = 'cubic-bezier(0.45, 0, 0.25, 1)', llega = 480) {
    const largo = linea.getTotalLength()
    // Una guía adentro de una máscara no se dibuja: su lugar en la pantalla es el del dibujo entero.
    const a = (linea.closest('mask') ? linea.ownerSVGElement! : linea).getScreenCTM()
    if (!a) return
    const cuadros = Array.from({ length: 41 }, (_, i) => {
      const p = linea.getPointAtLength((largo * i) / 40).matrixTransform(a)
      return this.relativo(p)
    })
    const marco = this.marco.getBoundingClientRect()
    await this.ir({ x: cuadros[0]!.x + marco.left, y: cuadros[0]!.y + marco.top }, llega)
    const tinta = linea.animate({ strokeDashoffset: [1, 0] }, { duration: ms, easing, fill: 'forwards' })
    await this.mover(cuadros, ms, easing)
    tinta.cancel()
    linea.dataset.escrito = ''
  }

  /** Firma: un trazo detrás de otro, levantando apenas la pluma, y se retira. */
  async firmar(dibujo: SVGSVGElement) {
    const guias = [...dibujo.querySelectorAll<SVGPathElement>('mask path')]
    for (const [i, guia] of guias.entries()) {
      const ms = Math.max(90, guia.getTotalLength() * (i === guias.length - 1 ? 0.24 : 0.36))
      await this.trazar(guia, ms, i === guias.length - 1 ? 'cubic-bezier(0.3, 0, 0.3, 1)' : 'linear', i ? 90 : 620)
    }
    if (this.en) await this.ir({ x: this.marco.getBoundingClientRect().left + this.en.x + 34, y: this.marco.getBoundingClientRect().top + this.en.y + 26 }, 500)
  }

  /** Aprieta un botón: baja, espera y sube. */
  async tocar(boton: HTMLElement) {
    const caja = boton.getBoundingClientRect()
    await this.ir({ x: caja.left + caja.width * 0.62, y: caja.top + caja.height * 0.6 })
    boton.animate({ scale: [1, 0.94, 1] }, { duration: 320, easing: 'ease-in-out' })
    this.pluma.animate({ scale: [1, 0.88, 1] }, { duration: 320, easing: 'ease-in-out' })
    await esperar(300)
  }
}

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
