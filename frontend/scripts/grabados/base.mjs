// Herramientas comunes de los grabados de Iusia (DESIGN.md §3.3): un lienzo de tres grosores de trazo y utilidades
// para rayar figuras con líneas paralelas, como en los billetes y los títulos de valores. Las usan
// scripts/generar-grabados.mjs (los fondos grandes) y scripts/generar-vinetas.mjs (las viñetas de cada pantalla).

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'assets', 'grabados')
mkdirSync(out, { recursive: true })

const r = (value) => Math.round(value * 10) / 10

/** Un grabado: tres grosores de trazo y utilidades para rayar figuras. */
export class Grabado {
  /**
   * `grosor` multiplica los trazos: los retratos se ven chicos y los necesitan más gruesos. `cielo`: cuánto lugar hay por
   * encima del cero, dentro de `H`; el dibujo usa esas alturas con números negativos.
   */
  constructor(W, H, { grosor = 1, cielo = 0 } = {}) {
    this.W = W
    this.H = H
    this.cielo = cielo
    this.grosor = grosor
    this.groups = { fino: [], medio: [], grueso: [] }
    this.fases = []
    this.faseActual = null
  }

  /**
   * Abre una fase de la obra: lo que se dibuje después se graba, en la animación, entre `inicio` y `inicio + duracion`
   * segundos, en el orden en que se dibujó. `guia`: una línea de trazado que después queda tenue. `luz`: cada línea
   * de la fase, aunque sea fina, se dibuja sola y con su luz. `tinta`: el color con que la pinta la interfaz (las láminas
   * del sitio: oro, jade, sello o lacre); sin ella, la tinta del grabado.
   */
  fase(id, inicio, duracion, { guia = false, soloObra = false, luz = false, tinta } = {}) {
    this.faseActual = { id, inicio, duracion, guia, soloObra, luz, tinta, trazos: { fino: [], medio: [], grueso: [] } }
    this.fases.push(this.faseActual)
  }

  /** `soloObra`: el trazo existe en la animación (líneas de trazado) pero no en el SVG estático. */
  agregar(group, d) {
    if (!this.faseActual?.soloObra) this.groups[group].push(d)
    if (this.faseActual) this.faseActual.trazos[group].push(d)
  }

  line(group, x1, y1, x2, y2) {
    this.agregar(group, `M${r(x1)} ${r(y1 + this.cielo)}L${r(x2)} ${r(y2 + this.cielo)}`)
  }

  poly(group, points, closed = false) {
    if (points.length < 2) return
    this.agregar(group, 'M' + points.map(([x, y]) => `${r(x)} ${r(y + this.cielo)}`).join('L') + (closed ? 'Z' : ''))
  }

  /**
   * Una polilínea que se corta donde `oculto(x, y)` es verdadero: lo que queda detrás de otra figura. Los tramos
   * visibles conservan los vértices originales y suman solo los puntos donde la línea entra o sale.
   */
  trazo(group, points, oculto, cerrada = false) {
    if (!oculto) return this.poly(group, points, cerrada)
    const lista = cerrada ? [...points, points[0]] : points
    let tramo = []
    let ultimo = -1
    const cerrar = () => {
      if (tramo.length > 1) this.poly(group, tramo)
      tramo = []
      ultimo = -1
    }
    if (!oculto(...lista[0])) tramo.push(lista[0])
    for (let i = 1; i < lista.length; i++) {
      const [px, py] = lista[i - 1]
      const [x, y] = lista[i]
      const n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / 2))
      for (let k = 1; k <= n; k++) {
        const q = [px + ((x - px) * k) / n, py + ((y - py) * k) / n]
        if (oculto(...q)) {
          cerrar()
          continue
        }
        if (ultimo === i && tramo.length > 1) tramo[tramo.length - 1] = q
        else tramo.push(q)
        ultimo = i
      }
    }
    cerrar()
  }

  /** Un rectángulo con su contorno. */
  rect(group, x1, y1, x2, y2) {
    this.poly(group, [[x1, y1], [x2, y1], [x2, y2], [x1, y2]], true)
  }

  /** Una elipse (o un arco, entre `desde` y `hasta` en radianes; 0 es a la derecha y crece en sentido horario). */
  elipse(group, cx, cy, rx, ry, { desde = 0, hasta = Math.PI * 2, n = 0, giro = 0, oculto } = {}) {
    const pasos = n || Math.max(12, Math.round((Math.abs(hasta - desde) * Math.max(rx, ry)) / 5))
    const cerrada = Math.abs(hasta - desde) >= Math.PI * 2 - 1e-6
    const [c, s] = [Math.cos(giro), Math.sin(giro)]
    this.trazo(group, Array.from({ length: pasos + (cerrada ? 0 : 1) }, (_, i) => {
      const t = desde + ((hasta - desde) * i) / pasos
      const [x, y] = [rx * Math.cos(t), ry * Math.sin(t)]
      return [cx + x * c - y * s, cy + x * s + y * c]
    }), oculto, cerrada)
  }

  /** Una curva paramétrica `f(t)` con t de 0 a 1. */
  curva(group, f, n = 40, oculto) {
    this.trazo(group, Array.from({ length: n + 1 }, (_, i) => f(i / n)), oculto)
  }

  /** Rayado horizontal donde `inside(x, y)` es verdadero, muestreado cada `step` px. */
  hatch(group, inside, x0, x1, y0, y1, gap, { step = 1.5, min = 3 } = {}) {
    for (let y = y0; y <= y1; y += gap) this.segments(group, (x) => inside(x, y), x0, x1, step, min, (a, b) => this.line(group, a, y, b, y))
  }

  /** Rayado vertical donde `inside(x, y)` es verdadero. */
  vhatch(group, inside, x0, x1, y0, y1, gap, { step = 1.5, min = 3 } = {}) {
    for (let x = x0; x <= x1; x += gap) this.segments(group, (y) => inside(x, y), y0, y1, step, min, (a, b) => this.line(group, x, a, x, b))
  }

  /** Rayado en diagonal (ángulo en radianes) donde `inside(x, y)` es verdadero. */
  dhatch(group, inside, x0, x1, y0, y1, gap, angulo, { step = 1.5, min = 3 } = {}) {
    const [c, s] = [Math.cos(angulo), Math.sin(angulo)]
    const cx = (x0 + x1) / 2
    const cy = (y0 + y1) / 2
    const R = Math.hypot(x1 - x0, y1 - y0) / 2 + gap
    for (let v = -R; v <= R; v += gap) {
      const punto = (u) => [cx + u * c - v * s, cy + u * s + v * c]
      this.segments(group, (u) => {
        const [x, y] = punto(u)
        return x >= x0 && x <= x1 && y >= y0 && y <= y1 && inside(x, y)
      }, -R, R, step, min, (a, b) => this.line(group, ...punto(a), ...punto(b)))
    }
  }

  segments(_group, test, from, to, step, min, emit) {
    let start = null
    for (let t = from; t <= to + 1e-6; t += step) {
      const inside = test(t)
      if (inside && start === null) start = t
      if ((!inside || t + step > to + 1e-6) && start !== null) {
        const end = inside ? t : t - step
        if (end - start >= min) emit(start, end)
        start = null
      }
    }
  }

  svg() {
    const strokes = { fino: 0.9, medio: 1.4, grueso: 2.2 }
    const body = Object.entries(this.groups)
      .filter(([, paths]) => paths.length)
      .map(([name, paths]) => `<path stroke-width="${r(strokes[name] * this.grosor)}" d="${paths.join('')}"/>`)
      .join('')
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.W} ${this.H}" fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round">${body}</svg>\n`
  }

  save(name) {
    const svg = this.svg()
    writeFileSync(join(out, name), svg)
    console.log(`${name}: ${(svg.length / 1024).toFixed(1)} KB`)
  }

  /**
   * Escribe la obra por fases como un módulo de TypeScript (para animar la construcción en la interfaz). `origen`: el
   * script que la genera, para el aviso de la primera línea.
   */
  saveObra(ruta, nombre, { origen = 'scripts/generar-grabados.mjs' } = {}) {
    const strokes = { fino: 0.9, medio: 1.4, grueso: 2.2 }
    const fases = this.fases
      .map((f) => ({
        id: f.id,
        inicio: f.inicio,
        duracion: f.duracion,
        guia: f.guia,
        ...(f.luz ? { luz: true } : {}),
        ...(f.tinta ? { tinta: f.tinta } : {}),
        trazos: Object.entries(f.trazos).filter(([, paths]) => paths.length).map(([ancho, paths]) => {
          const d = paths.join('')
          return { ancho: r(strokes[ancho] * this.grosor), largo: largoRuta(d), d }
        }),
      }))
      .filter((f) => f.trazos.length)
    const ts = `// Generado por ${origen}: no editar a mano.
` +
      `import type { Obra } from './tipos'

` +
      `export const ${nombre}: Obra = ${JSON.stringify({ ancho: this.W, alto: this.H, fases })}
`
    writeFileSync(ruta, ts)
    console.log(`${ruta.split(/[\/]/).pop()}: ${(ts.length / 1024).toFixed(1)} KB, ${fases.length} fases`)
  }
}

/**
 * El largo de una ruta de polilíneas (M, L y Z), en unidades del lienzo. La animación lo usa para que la luz que
 * dibuja deje siempre la misma estela, sin importar cuánto mida el trazo.
 */
function largoRuta(d) {
  let largo = 0
  let x = 0
  let y = 0
  let x0 = 0
  let y0 = 0
  for (const [, comando, xs, ys] of d.matchAll(/([MLZ])(?:(-?[\d.]+) (-?[\d.]+))?/g)) {
    if (comando === 'Z') {
      largo += Math.hypot(x0 - x, y0 - y)
      x = x0
      y = y0
      continue
    }
    const nx = Number(xs)
    const ny = Number(ys)
    if (comando === 'L') largo += Math.hypot(nx - x, ny - y)
    else {
      x0 = nx
      y0 = ny
    }
    x = nx
    y = ny
  }
  return Math.round(largo)
}

/** Generador pseudoaleatorio con semilla: el mismo grabado en cada corrida. */
export function semilla(seed) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** El cielo: líneas horizontales que se abren hacia abajo y se cortan en la silueta. */
export function cielo(g, solid, { desde = 44, hasta = 600, x0 = 0, x1 = g.W, paso = 4.2, abre = 1.012 } = {}) {
  for (let y = desde, gap = paso; y < hasta; y += gap, gap = Math.min(gap * abre, 9)) {
    let start = null
    for (let x = x0; x <= x1; x += 4) {
      const inside = solid(x, y)
      if (!inside && start === null) start = x
      if ((inside || x >= x1) && start !== null) {
        if (x - start > 8) g.line('fino', start, y, inside ? x - 6 : x, y)
        start = null
      }
    }
  }
}

/**
 * El campo de una viñeta de billete: líneas horizontales dentro de un óvalo, cortadas en la silueta del objeto. Se
 * abren apenas hacia abajo, como el cielo, y dejan un margen alrededor de la figura (`aire`).
 */
export function campo(g, solid, cx, cy, rx, ry, { gap = 4.4, abre = 1.006, aire = 5 } = {}) {
  const libre = (x, y) => {
    if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 > 1) return false
    for (const [dx, dy] of [[0, 0], [aire, 0], [-aire, 0], [0, aire], [0, -aire]]) if (solid(x + dx, y + dy)) return false
    return true
  }
  for (let y = cy - ry + 2, paso = gap; y < cy + ry; y += paso, paso = Math.min(paso * abre, gap * 1.8)) {
    g.segments('fino', (x) => libre(x, y), cx - rx, cx + rx, 2, 6, (a, b) => g.line('fino', a, y, b, y))
  }
}

/** Un sol de rayos rectos desde (cx, cy), recortado en un óvalo y en la silueta del objeto. */
export function rayos(g, solid, cx, cy, { rx, ry, ox = cx, oy = cy, paso = 2.6, desde = 30, aplasta = 1 } = {}) {
  for (let deg = -180; deg < 180; deg += paso) {
    const a = (deg * Math.PI) / 180
    let tramo = []
    const cerrar = () => {
      if (tramo.length > 2) g.line('fino', ...tramo[0], ...tramo[tramo.length - 1])
      tramo = []
    }
    for (let rad = desde; rad <= Math.max(rx, ry) * 2; rad += 2) {
      const x = cx + rad * Math.cos(a)
      const y = cy + rad * Math.sin(a) * aplasta
      const dentro = ((x - ox) / rx) ** 2 + ((y - oy) / ry) ** 2 <= 1
      if (!dentro && tramo.length === 0 && rad > Math.max(rx, ry)) break
      dentro && !solid(x, y) ? tramo.push([x, y]) : cerrar()
    }
    cerrar()
  }
}

/**
 * Una rama de laurel: un tallo `f(t)` con hojas en pares que se achican hacia la punta. `grupo`: el grosor del tallo y
 * de las hojas (las láminas del sitio las quieren como contornos, para que cada hoja se trace con su luz).
 */
export function laurel(g, f, { hojas = 10, largo = 15, ancho = 3.6, abre = 0.85, oculto, grupo = 'fino' } = {}) {
  const n = hojas * 3
  const tallo = Array.from({ length: n + 1 }, (_, i) => f(i / n))
  g.trazo(grupo, tallo, oculto)
  for (let i = 3; i <= n; i += 3) {
    const [x, y] = tallo[i]
    const [px, py] = tallo[i - 1]
    const ang = Math.atan2(y - py, x - px)
    for (const lado of [-1, 1]) {
      const la = ang + lado * abre
      const len = largo * (1 - (i / n) * 0.45)
      const tip = [x + len * Math.cos(la), y + len * Math.sin(la)]
      const mid = [(x + tip[0]) / 2, (y + tip[1]) / 2]
      const nx = -Math.sin(la) * ancho
      const ny = Math.cos(la) * ancho
      g.trazo(grupo, [[x, y], [mid[0] + nx, mid[1] + ny], tip, [mid[0] - nx, mid[1] - ny]], oculto, true)
    }
  }
}

/** ¿Está (x, y) dentro del polígono? (regla par-impar) */
export function enPoligono(x, y, puntos) {
  let dentro = false
  for (let i = 0, j = puntos.length - 1; i < puntos.length; j = i++) {
    const [xi, yi] = puntos[i]
    const [xj, yj] = puntos[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro
  }
  return dentro
}
