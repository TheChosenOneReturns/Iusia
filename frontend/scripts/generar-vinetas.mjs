// Genera las viñetas grabadas de cada pantalla de Iusia (DESIGN.md §3.3.2): un objeto del oficio dentro de un campo
// de líneas, como las viñetas de los billetes. Van detrás del encabezado de cada pantalla, en el color del módulo.
//
// Uso (desde frontend/): node scripts/generar-vinetas.mjs
// Escribe en src/assets/grabados/ (600 × 340 cada una):
//   - reloj.svg: un reloj de bolsillo con números romanos y una roseta de guilloché. Movilidad.
//   - reloj-arena.svg: un reloj de arena con la arena a medio caer. Moratoria.
//   - monedas.svg: tres pilas de monedas y una de canto. Liquidación de sentencias.
//   - faro.svg: un faro sobre las rocas, con su haz y un velero. Retiro por invalidez.
//   - arbol.svg: un árbol con cinco medallones vacíos en las ramas. Pensión por fallecimiento.
//   - legajos.svg: dos pilas de expedientes atados en cruz. Casos guardados.
//   - abaco.svg: un ábaco que marca 1.253.182, el haber del caso de ejemplo. Cálculo rápido.
//   - pluma.svg: una pluma en el tintero sobre una hoja escrita. Carga del caso.
//   - sello.svg: un sobre cerrado con un sello de lacre y sus cintas. Entrega.
//   - escudo.svg: un escudo heráldico laureado con medallón de guilloché y tilde de habilitación. Derecho a jubilarse.
// Todo es dibujo propio hecho con líneas: ninguna viñeta copia una imagen ni un objeto real.

import { Grabado, campo, enPoligono, laurel, rayos, semilla } from './grabados/base.mjs'

const W = 600
const H = 340
/** El óvalo del campo, común a todas: casi todo el lienzo. */
const OVALO = { cx: 300, cy: 172, rx: 294, ry: 166 }
const fueraDelOvalo = (x, y) => ((x - OVALO.cx) / OVALO.rx) ** 2 + ((y - OVALO.cy) / OVALO.ry) ** 2 > 1

/** La «I» de Iusia como columna: ábaco, fuste estriado y basa (para monedas y sellos). */
function columnaI(g, cx, cy, h, oculto) {
  const w = h * 0.5
  const top = cy - h / 2
  const bottom = cy + h / 2
  const cap = h * 0.13
  g.trazo('medio', [[cx - w * 0.62, top], [cx + w * 0.62, top], [cx + w * 0.62, top + cap], [cx - w * 0.62, top + cap]], oculto, true)
  g.trazo('medio', [[cx - w * 0.36, top + cap], [cx - w * 0.36, bottom - cap]], oculto)
  g.trazo('medio', [[cx + w * 0.36, top + cap], [cx + w * 0.36, bottom - cap]], oculto)
  for (const f of [-0.14, 0.14]) g.trazo('fino', [[cx + w * f, top + cap + 2], [cx + w * f, bottom - cap - 2]], oculto)
  g.trazo('medio', [[cx - w * 0.62, bottom - cap], [cx + w * 0.62, bottom - cap], [cx + w * 0.62, bottom], [cx - w * 0.62, bottom]], oculto, true)
}

/** Distancia de un punto a un segmento. */
function aSegmento(x, y, [ax, ay], [bx, by]) {
  const vx = bx - ax
  const vy = by - ay
  const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)))
  return Math.hypot(x - (ax + vx * t), y - (ay + vy * t))
}

/** Bézier cuadrática. */
const bezier = ([x0, y0], [x1, y1], [x2, y2]) => (t) => [
  (1 - t) ** 2 * x0 + 2 * (1 - t) * t * x1 + t * t * x2,
  (1 - t) ** 2 * y0 + 2 * (1 - t) * t * y1 + t * t * y2,
]

// ── reloj.svg: reloj de bolsillo con números romanos, una roseta de guilloché y un sol de rayos (Movilidad).
{
  const g = new Grabado(W, H)
  const cx = 300
  const cy = 186
  const R = 134
  const dist = (x, y) => Math.hypot(x - cx, y - cy)
  // Agujas a las 10 y 10: ángulos de pantalla (0 a la derecha, crece en sentido horario).
  const aguja = (gradosReloj) => {
    const a = ((gradosReloj - 90) * Math.PI) / 180
    return [Math.cos(a), Math.sin(a)]
  }
  const agujas = [
    { d: aguja(305), cola: 14, largo: 44, anillo: 51, ra: 7.5, punta: 66, w: 3 },
    { d: aguja(60), cola: 18, largo: 92, anillo: 99, ra: 5.5, punta: 117, w: 2.4 },
  ]
  const p = ({ d }, s, n = 0) => [cx + d[0] * s - d[1] * n, cy + d[1] * s + d[0] * n]
  const enLasAgujas = (x, y) => dist(x, y) <= 12 || agujas.some((a) => {
    if (aSegmento(x, y, p(a, -a.cola), p(a, a.largo)) <= a.w + 2.5) return true
    const [ax, ay] = p(a, a.anillo)
    if (Math.hypot(x - ax, y - ay) <= a.ra + 2.5) return true
    return aSegmento(x, y, p(a, a.anillo + a.ra), p(a, a.punta)) <= 4.5
  })
  const laurelLejos = (x, y) => {
    const r = dist(x, y)
    const ang = Math.atan2(y - cy, x - cx)
    return r >= R + 6 && r <= R + 44 && ang > 0.12 && ang < Math.PI - 0.12
  }
  const solido = (x, y) => dist(x, y) <= R + 7 || (Math.abs(x - cx) <= 20 && y <= cy - R + 2) || laurelLejos(x, y)
  rayos(g, solido, cx, cy, { rx: OVALO.rx, ry: OVALO.ry, ox: OVALO.cx, oy: OVALO.cy, paso: 2.4, desde: R + 9 })

  // Bisel moleteado
  g.elipse('grueso', cx, cy, R, R)
  g.elipse('medio', cx, cy, R - 5, R - 5)
  for (let deg = 0; deg < 360; deg += 1.6) {
    const a = (deg * Math.PI) / 180
    g.line('fino', cx + (R - 4.4) * Math.cos(a), cy + (R - 4.4) * Math.sin(a), cx + (R - 0.6) * Math.cos(a), cy + (R - 0.6) * Math.sin(a))
  }
  g.elipse('medio', cx, cy, R - 12, R - 12)
  // Minutero
  for (let m = 0; m < 60; m++) {
    const a = ((m * 6 - 90) * Math.PI) / 180
    const r1 = m % 5 === 0 ? R - 27 : R - 21
    g.line(m % 5 === 0 ? 'medio' : 'fino', cx + r1 * Math.cos(a), cy + r1 * Math.sin(a), cx + (R - 15) * Math.cos(a), cy + (R - 15) * Math.sin(a))
  }
  // Números romanos, orientados hacia el centro, con el «IIII» de los relojeros
  const glifos = {
    I: { w: 0.26, trazos: [[[0, 0], [0, 1]]], remates: [[[-0.13, 0], [0.13, 0]], [[-0.13, 1], [0.13, 1]]] },
    V: { w: 0.66, trazos: [[[-0.3, 1], [0, 0], [0.3, 1]]], remates: [[[-0.42, 1], [-0.18, 1]], [[0.18, 1], [0.42, 1]]] },
    X: { w: 0.66, trazos: [[[-0.3, 0], [0.3, 1]], [[0.3, 0], [-0.3, 1]]], remates: [[[-0.42, 0], [-0.18, 0]], [[0.18, 0], [0.42, 0]], [[-0.42, 1], [-0.18, 1]], [[0.18, 1], [0.42, 1]]] },
  }
  const numeros = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
  const h = 19
  const r0 = 86
  numeros.forEach((texto, k) => {
    const alfa = (k * 30 * Math.PI) / 180
    const arriba = [Math.sin(alfa), -Math.cos(alfa)]
    const derecha = [Math.cos(alfa), Math.sin(alfa)]
    const ancho = [...texto].reduce((s, c) => s + glifos[c].w, 0) + (texto.length - 1) * 0.16
    let x = -ancho / 2
    for (const c of texto) {
      const gl = glifos[c]
      const ox = x + gl.w / 2
      // Del IIII al VIII el número gira media vuelta para leerse derecho.
      const invertido = k >= 4 && k <= 8
      const aPantalla = ([u, v]) => {
        const rr = r0 + (invertido ? 1 - v : v) * h
        const lado = (invertido ? -1 : 1) * (ox + u) * h
        return [cx + rr * arriba[0] + lado * derecha[0], cy + rr * arriba[1] + lado * derecha[1]]
      }
      for (const tr of gl.trazos) g.poly('medio', tr.map(aPantalla))
      for (const tr of gl.remates) g.poly('fino', tr.map(aPantalla))
      x += gl.w + 0.16
    }
  })
  g.elipse('medio', cx, cy, 80, 80)
  g.elipse('fino', cx, cy, 77, 77)
  // Roseta de guilloché: 30 círculos sobre un círculo, que dejan limpio el centro y se cortan en las agujas
  for (let k = 0; k < 30; k++) {
    const a = (k / 30) * Math.PI * 2
    g.elipse('fino', cx + 26 * Math.cos(a), cy + 26 * Math.sin(a), 46, 46, { n: 76, oculto: enLasAgujas })
  }
  g.trazo('fino', Array.from({ length: 181 }, (_, i) => {
    const t = (i / 180) * Math.PI * 2
    const rr = 15 + 2.2 * Math.sin(12 * t)
    return [cx + rr * Math.cos(t), cy + rr * Math.sin(t)]
  }), enLasAgujas)
  // Agujas Breguet: vástago, anillo y punta
  for (const a of agujas) {
    for (const n of [-a.w * 0.55, 0, a.w * 0.55]) g.poly('medio', [p(a, -a.cola, n * 0.8), p(a, a.largo, n * 0.6)])
    const [ax, ay] = p(a, a.anillo)
    g.elipse('medio', ax, ay, a.ra, a.ra)
    g.elipse('fino', ax, ay, a.ra - 2.2, a.ra - 2.2)
    const base = a.anillo + a.ra
    for (const n of [-2.6, -1.3, 0, 1.3, 2.6]) g.poly('medio', [p(a, base, n), p(a, a.punta, 0)])
  }
  g.elipse('medio', cx, cy, 9, 9)
  g.elipse('fino', cx, cy, 5.5, 5.5)
  g.elipse('fino', cx, cy, 2.4, 2.4)
  // Corona, tija y argolla
  g.rect('medio', cx - 7, cy - R - 10, cx + 7, cy - R)
  g.rect('medio', cx - 13, cy - R - 26, cx + 13, cy - R - 10)
  g.vhatch('fino', () => true, cx - 10.4, cx + 10.4, cy - R - 24, cy - R - 12, 2.6)
  g.elipse('medio', cx, cy - R - 40, 15, 11)
  g.elipse('fino', cx, cy - R - 40, 11, 7.5)
  // Laureles al pie
  for (const s of [-1, 1]) {
    laurel(g, (t) => {
      const a = Math.PI / 2 + s * (0.18 + 1.08 * t)
      return [cx + (R + 22) * Math.cos(a), cy + (R + 22) * Math.sin(a)]
    }, { hojas: 11, largo: 14, ancho: 3.4 })
  }
  g.save('reloj.svg')
}

// ── reloj-arena.svg: reloj de arena entre dos placas torneadas, con la arena a medio caer (Moratoria).
{
  const g = new Grabado(W, H)
  const cx = 300
  const yTop = 54
  const yNeck = 170
  const yBot = 286
  const ancho = (y) => {
    const v = y <= yNeck ? (yNeck - y) / (yNeck - yTop) : (y - yNeck) / (yBot - yNeck)
    if (v <= 0.7) return 5 + 61 * Math.sin((Math.PI / 2) * (v / 0.7)) ** 1.6
    return 66 - 30 * ((v - 0.7) / 0.3) ** 2
  }
  const radioPoste = (y) => {
    const u = (y - 52) / 236
    return 4.5 + 2.8 * Math.abs(Math.sin(u * Math.PI * 5)) ** 4 + (u < 0.05 || u > 0.95 ? 2.6 : 0)
  }
  const postes = [cx - 94, cx + 94]
  const enUnPoste = (x, y) => y >= 52 && y <= 288 && postes.some((px) => Math.abs(x - px) <= radioPoste(y) + 1)
  const enElVidrio = (x, y) => y >= yTop && y <= yBot && Math.abs(x - cx) <= ancho(y)
  const solido = (x, y) => (Math.abs(x - cx) <= 122 && ((y >= 28 && y <= 54) || (y >= 286 && y <= 314))) || enElVidrio(x, y) || enUnPoste(x, y)
  campo(g, solido, OVALO.cx, OVALO.cy, OVALO.rx, OVALO.ry)

  // Placas: arriba un remate y la placa; abajo la placa y la base
  g.rect('medio', cx - 96, 30, cx + 96, 38)
  g.hatch('fino', () => true, cx - 93, cx + 93, 33, 36, 3)
  g.rect('medio', cx - 112, 38, cx + 112, 52)
  g.hatch('fino', () => true, cx - 109, cx + 109, 41.5, 49, 2.8)
  g.rect('medio', cx - 112, 288, cx + 112, 302)
  g.hatch('fino', () => true, cx - 109, cx + 109, 291.5, 299, 2.8)
  g.rect('grueso', cx - 122, 302, cx + 122, 312)
  g.hatch('fino', () => true, cx - 119, cx + 119, 305, 309.5, 2.4)
  // Postes torneados con su sombra a la derecha
  for (const px of postes) {
    for (const s of [-1, 1]) {
      g.poly('medio', Array.from({ length: 119 }, (_, i) => {
        const y = 52 + i * 2
        return [px + s * radioPoste(y), y]
      }))
    }
    g.hatch('fino', (x, y) => x > px && x < px + radioPoste(y) - 0.8, px, px + 12, 54, 286, 2.6, { step: 0.6, min: 1 })
  }
  // El vidrio: contorno, boca y un brillo a la izquierda
  for (const s of [-1, 1]) {
    g.poly('grueso', Array.from({ length: 117 }, (_, i) => {
      const y = yTop + i * 2
      return [cx + s * ancho(y), y]
    }))
  }
  g.line('medio', cx - ancho(yTop) - 4, 57, cx + ancho(yTop) + 4, 57)
  g.line('medio', cx - ancho(yBot) - 4, 283, cx + ancho(yBot) + 4, 283)
  const arenaArriba = (x, y) => y < yNeck - 1 && y >= 118 + 14 * Math.max(0, 1 - ((x - cx) / 58) ** 2) && Math.abs(x - cx) < ancho(y) - 2.6
  const arenaAbajo = (x, y) => y <= yBot - 2 && y >= 250 - 30 * Math.max(0, 1 - ((x - cx) / 60) ** 2) && Math.abs(x - cx) < ancho(y) - 2.6
  g.hatch('fino', arenaArriba, cx - 66, cx + 66, 119, yNeck - 2, 2.3, { step: 1, min: 1.5 })
  g.hatch('fino', arenaAbajo, cx - 66, cx + 66, 221, yBot - 3, 2.3, { step: 1, min: 1.5 })
  g.curva('medio', (t) => [cx + (t - 0.5) * 116, 118 + 14 * Math.max(0, 1 - (((t - 0.5) * 116) / 58) ** 2)], 40)
  g.curva('medio', (t) => [cx + (t - 0.5) * 120, 250 - 30 * Math.max(0, 1 - (((t - 0.5) * 120) / 60) ** 2)], 40)
  g.line('fino', cx, yNeck, cx, 221)
  g.line('fino', cx + 1.3, yNeck + 4, cx + 1.3, 220)
  // Volumen del vidrio: rayado vertical a la derecha, fuera de la arena
  g.vhatch('fino', (x, y) => enElVidrio(x, y) && x > cx + ancho(y) * 0.5 && x < cx + ancho(y) - 2.6 && !arenaArriba(x, y) && !arenaAbajo(x, y), cx + 4, cx + 66, yTop + 4, yBot - 4, 3.4)
  for (const [a, b] of [[64, 150], [190, 276]]) {
    g.poly('fino', Array.from({ length: Math.round((b - a) / 3) + 1 }, (_, i) => {
      const y = a + i * 3
      return [cx - ancho(y) * 0.62, y]
    }))
  }
  g.save('reloj-arena.svg')
}

// ── monedas.svg: tres pilas de monedas con sus sombras y una moneda de canto con la columna (Liquidación).
{
  const g = new Grabado(W, H)
  const rnd = semilla(2027)
  const suelo = 300
  const rx = 50
  const ry = 14
  const t = 9
  const pilas = [{ cx: 196, n: 9 }, { cx: 314, n: 15 }, { cx: 424, n: 6 }]
  for (const p of pilas) p.dx = Array.from({ length: p.n }, () => (rnd() - 0.5) * 5)
  const parada = { cx: 508, cy: suelo - 64, r: 64, canto: 9 }
  const enPila = (x, y, p) => {
    const top = suelo - p.n * t
    if (Math.abs(x - p.cx) > rx + 5 || y < top - ry - 2 || y > suelo + ry + 2) return false
    if (y >= top && y <= suelo) return true
    const yc = y < top ? top : suelo
    return ((x - p.cx) / (rx + 4)) ** 2 + ((y - yc) / (ry + 2)) ** 2 <= 1
  }
  const enLasPilas = (x, y) => pilas.some((p) => enPila(x, y, p))
  const enParada = (x, y) => Math.hypot(x - parada.cx, y - parada.cy) <= parada.r + 2 || (x >= parada.cx && x <= parada.cx + parada.canto + 2 && Math.hypot(x - parada.cx - parada.canto, y - parada.cy) <= parada.r + 2)
  const sombras = [...pilas.map((p) => ({ x: p.cx + 34, rx: rx + 30 })), { x: parada.cx + 40, rx: 52 }]
  const enSombra = (x, y) => sombras.some((s) => ((x - s.x) / s.rx) ** 2 + ((y - suelo - 4) / 11) ** 2 <= 1)
  campo(g, (x, y) => enLasPilas(x, y) || enParada(x, y) || enSombra(x, y), OVALO.cx, OVALO.cy, OVALO.rx, OVALO.ry)
  g.hatch('fino', (x, y) => enSombra(x, y) && !enLasPilas(x, y) && !enParada(x, y) && !fueraDelOvalo(x, y - 14), 140, 590, suelo - 8, suelo + 15, 2.2)

  // La moneda de canto, detrás de la tercera pila
  const { cx: mx, cy: my, r: mr, canto } = parada
  g.elipse('medio', mx + canto, my, mr, mr, { desde: -Math.PI / 2, hasta: Math.PI / 2, oculto: enLasPilas })
  g.trazo('medio', [[mx, my - mr], [mx + canto, my - mr]], enLasPilas)
  g.trazo('medio', [[mx, my + mr], [mx + canto, my + mr]], enLasPilas)
  for (let deg = -84; deg <= 84; deg += 5) {
    const a = (deg * Math.PI) / 180
    g.trazo('fino', [[mx + mr * Math.cos(a), my + mr * Math.sin(a)], [mx + canto + mr * Math.cos(a), my + mr * Math.sin(a)]], enLasPilas)
  }
  g.elipse('grueso', mx, my, mr, mr, { oculto: enLasPilas })
  g.elipse('fino', mx, my, mr - 5, mr - 5, { oculto: enLasPilas })
  for (let deg = 0; deg < 360; deg += 9) {
    const a = (deg * Math.PI) / 180
    g.elipse('fino', mx + (mr - 10) * Math.cos(a), my + (mr - 10) * Math.sin(a), 1.8, 1.8, { n: 8, oculto: enLasPilas })
  }
  g.elipse('medio', mx, my, mr - 16, mr - 16, { oculto: enLasPilas })
  columnaI(g, mx, my, 46, enLasPilas)
  for (const s of [-1, 1]) {
    laurel(g, (u) => {
      const a = Math.PI / 2 + s * (0.5 + 1.75 * u)
      return [mx + (mr - 26) * Math.cos(a), my + (mr - 26) * Math.sin(a)]
    }, { hojas: 7, largo: 8, ancho: 2.2, oculto: enLasPilas })
  }
  // Las pilas: cada moneda con su canto estriado; la de arriba con la cara
  for (const p of pilas) {
    for (let i = 0; i < p.n; i++) {
      const x0 = p.cx + p.dx[i]
      const yb = suelo - i * t
      const yt = yb - t
      g.elipse(i === 0 ? 'medio' : 'fino', x0, yb, rx, ry, { desde: 0, hasta: Math.PI })
      g.line('medio', x0 - rx, yt, x0 - rx, yb)
      g.line('medio', x0 + rx, yt, x0 + rx, yb)
      for (let phi = 0.14; phi < Math.PI - 0.1; phi += 0.17) {
        const x = x0 + rx * Math.cos(phi)
        g.line('fino', x, yt + ry * Math.sin(phi) + 1.2, x, yb + ry * Math.sin(phi) - 1.2)
      }
      if (i === p.n - 1) {
        g.elipse('medio', x0, yt, rx, ry)
        g.elipse('fino', x0, yt, rx - 7, ry - 2)
        g.hatch('fino', (x, y) => x < x0 - 6 && ((x - x0) / (rx - 9)) ** 2 + ((y - yt) / (ry - 3)) ** 2 < 1, x0 - rx, x0, yt - ry, yt + ry, 2.6)
      }
    }
  }
  g.save('monedas.svg')
}

// ── faro.svg: un faro rayado sobre las rocas, con su haz, el mar y un velero (Retiro por invalidez).
{
  const g = new Grabado(W, H)
  const cx = 336
  const base = 264
  const cima = 106
  const mitad = (y) => 22 + 12 * ((y - cima) / (base - cima))
  const luz = { x: cx, y: 71 }
  const abre = 0.2
  const enElHaz = (x, y) => {
    if (Math.hypot(x - luz.x, y - luz.y) < 24) return false
    const a = Math.atan2(y - luz.y, x - luz.x)
    return Math.abs(a) < abre || Math.PI - Math.abs(a) < abre
  }
  const rocas = [[262, 288, 46, 26], [336, 278, 70, 22], [414, 286, 50, 22], [372, 294, 76, 15], [300, 296, 60, 12]]
  const enLasRocas = (x, y) => y <= 300 && rocas.some(([bx, by, brx, bry]) => ((x - bx) / brx) ** 2 + ((y - by) / bry) ** 2 <= 1)
  const enLaTorre = (x, y) => (y >= cima - 2 && y <= base + 2 && Math.abs(x - cx) <= mitad(y) + 2)
    || (y >= 82 && y <= 106 && Math.abs(x - cx) <= 38)
    || (y >= 40 && y <= 84 && Math.abs(x - cx) <= 21)
    || (y >= 26 && y <= 42 && Math.abs(x - cx) <= 5)
  const enElVelero = (x, y) => x >= 92 && x <= 152 && y >= 246 && y <= 300
  const mar = 297
  const solido = (x, y) => enLaTorre(x, y) || enLasRocas(x, y) || enElVelero(x, y)
  campo(g, (x, y) => solido(x, y) || enElHaz(x, y) || y > mar - 3, OVALO.cx, OVALO.cy, OVALO.rx, OVALO.ry)
  // El haz: rayos finos en dos conos, con sus bordes marcados
  for (const centro of [0, Math.PI]) {
    // El haz es luz: queda casi vacío, con sus dos bordes y unos pocos rayos que nacen lejos de la linterna.
    for (let i = -5; i <= 5; i++) {
      const a = (abre * i) / 5
      const ang = centro + a
      const borde = Math.abs(i) === 5
      const desde = borde ? 26 : 84 + Math.abs(i) * 6
      g.trazo(borde ? 'medio' : 'fino', [[luz.x + desde * Math.cos(ang), luz.y + desde * Math.sin(ang)], [luz.x + 640 * Math.cos(ang), luz.y + 640 * Math.sin(ang)]],
        (x, y) => fueraDelOvalo(x, y) || solido(x, y) || y > mar - 3)
    }
  }
  // El mar: líneas onduladas que se abren hacia abajo
  for (let k = 0, y0 = mar + 1, gap = 3; y0 < OVALO.cy + OVALO.ry; k++, y0 += gap, gap = Math.min(gap * 1.16, 7)) {
    g.trazo('fino', Array.from({ length: 151 }, (_, i) => {
      const x = 4 + i * 4
      return [x, y0 + 1.3 * Math.sin(x / 11 + k * 1.7)]
    }), (x, y) => fueraDelOvalo(x, y) || enLasRocas(x, y))
  }
  // Rocas: lomos irregulares con sombra rayada en diagonal
  for (const [bx, by, brx, bry] of rocas) {
    g.trazo('medio', Array.from({ length: 41 }, (_, i) => {
      const a = Math.PI + (i / 40) * Math.PI
      const k = 1 + 0.07 * Math.sin(3 * a + bx) + 0.04 * Math.sin(7 * a + by)
      return [bx + brx * k * Math.cos(a), by + bry * k * Math.sin(a)]
    }), (x, y) => enLaTorre(x, y) || rocas.some(([ox, oy, orx, ory]) => oy > by && ((x - ox) / (orx - 3)) ** 2 + ((y - oy) / (ory - 3)) ** 2 < 1))
  }
  g.dhatch('fino', (x, y) => enLasRocas(x, y) && !enLaTorre(x, y) && rocas.some(([bx, by, brx]) => x > bx + brx * 0.05 && Math.abs(x - bx) < brx && y < by + 18), 200, 500, 250, 300, 3, 0.95)
  // La torre: cinco franjas, dos de ellas rayadas, con sombra a la derecha
  for (const s of [-1, 1]) g.line('grueso', cx + s * mitad(cima), cima, cx + s * mitad(base), base)
  g.line('grueso', cx - mitad(base) - 6, base, cx + mitad(base) + 6, base)
  const franja = (base - cima) / 5
  for (let k = 1; k < 5; k++) g.line('medio', cx - mitad(cima + k * franja), cima + k * franja, cx + mitad(cima + k * franja), cima + k * franja)
  const puerta = (x, y) => Math.abs(x - cx) <= 9 && y >= base - 30 && (y >= base - 22 || Math.hypot(x - cx, y - (base - 22)) <= 9)
  const ventana = (x, y) => [150, 214].some((wy) => Math.abs(x - cx) <= 3.5 && y >= wy && y <= wy + 14)
  for (const k of [1, 3]) {
    g.hatch('fino', (x, y) => Math.abs(x - cx) < mitad(y) - 1, cx - 40, cx + 40, cima + k * franja + 2, cima + (k + 1) * franja - 2, 2.3)
  }
  g.vhatch('fino', (x, y) => {
    const k = Math.floor((y - cima) / franja)
    return k !== 1 && k !== 3 && x > cx + mitad(y) * 0.32 && x < cx + mitad(y) - 1.2 && !puerta(x, y) && !ventana(x, y)
  }, cx, cx + 36, cima + 2, base - 2, 2.8)
  g.poly('medio', [[cx - 9, base], [cx - 9, base - 22], ...Array.from({ length: 13 }, (_, i) => {
    const a = Math.PI + (i / 12) * Math.PI
    return [cx + 9 * Math.cos(a), base - 22 + 9 * Math.sin(a)]
  }), [cx + 9, base]])
  g.vhatch('fino', puerta, cx - 8, cx + 8, base - 30, base - 1, 2)
  for (const wy of [150, 214]) g.rect('medio', cx - 3.5, wy, cx + 3.5, wy + 14)
  // Galería con ménsulas y baranda
  g.rect('medio', cx - 38, 98, cx + 38, 106)
  g.hatch('fino', () => true, cx - 36, cx + 36, 100.5, 104, 2.2)
  for (const s of [-1, 1]) {
    g.line('fino', cx + s * 38, 106, cx + s * 23, 116)
    g.line('fino', cx + s * 30, 106, cx + s * 23, 111)
  }
  g.line('medio', cx - 35, 84, cx + 35, 84)
  for (let x = cx - 34; x <= cx + 34; x += 5) g.line('fino', x, 84, x, 98)
  // Linterna, cúpula y remate
  g.rect('medio', cx - 17, 58, cx + 17, 84)
  for (const dx of [-6, 6]) g.line('fino', cx + dx, 58, cx + dx, 84)
  g.line('fino', cx - 17, 71, cx - 9, 71)
  g.line('fino', cx + 9, 71, cx + 17, 71)
  g.elipse('medio', cx, 58, 21, 17, { desde: Math.PI, hasta: Math.PI * 2 })
  g.line('medio', cx - 22, 58, cx + 22, 58)
  g.vhatch('fino', (x, y) => ((x - cx) / 20) ** 2 + ((y - 58) / 16) ** 2 < 1 && x > cx + 4, cx + 4, cx + 20, 42, 57, 2.4)
  g.line('medio', cx, 41, cx, 28)
  g.elipse('fino', cx, 37, 3, 3)
  // Velero en el horizonte
  g.poly('medio', [[92, 292], [152, 292], [144, 299], [100, 299]], true)
  g.line('medio', 124, 292, 124, 248)
  g.poly('medio', [[124, 250], [150, 289], [124, 289]], true)
  g.vhatch('fino', (x, y) => x > 125 && y < 288 && (y - 250) / 39 > (x - 124) / 26 + 0.03, 126, 148, 252, 288, 2.6)
  g.poly('medio', [[122, 254], [122, 289], [100, 289]], true)
  g.save('faro.svg')
}

// ── arbol.svg: un árbol con cinco medallones vacíos colgados de las ramas (Pensión por fallecimiento).
{
  const g = new Grabado(W, H)
  const cx = 300
  const suelo = 304
  const mrx = 23
  const mry = 28
  const medallones = [{ x: 300, y: 62 }, { x: 192, y: 96 }, { x: 408, y: 96 }, { x: 112, y: 170 }, { x: 488, y: 170 }]
  const cimaGuia = medallones[0].y + mry + 4
  // El tronco sigue como guía hasta el medallón de arriba y se afina; abajo se abre en las raíces.
  const anchoTronco = (y) => {
    if (y < 214) return 3 + 9.5 * ((y - cimaGuia) / (214 - cimaGuia)) ** 1.25
    return 12.5 + 4 * ((y - 214) / (suelo - 214)) ** 2 + 13 * Math.max(0, (y - 282) / 22) ** 2
  }
  const enElTronco = (x, y, margen = 0) => y >= cimaGuia && y <= suelo && Math.abs(x - cx) <= anchoTronco(y) + margen
  // Las ramas nacen del costado del tronco a dos alturas y suben en curva hasta su medallón.
  const ramas = [
    { m: medallones[1], de: [cx - 5, 168], c: [228, 170], w: 6.2 },
    { m: medallones[2], de: [cx + 5, 168], c: [372, 170], w: 6.2 },
    { m: medallones[3], de: [cx - 8, 222], c: [178, 226], w: 8 },
    { m: medallones[4], de: [cx + 8, 222], c: [422, 226], w: 8 },
  ].map((r) => {
    const f = bezier(r.de, r.c, [r.m.x, r.m.y + mry + 4])
    const muestras = Array.from({ length: 41 }, (_, i) => {
      const t = i / 40
      return { p: f(t), w: r.w * (1 - t) + 1.8 * t, t }
    })
    return { ...r, f, muestras }
  })
  const enUnaRama = (x, y, margen = 0) => ramas.some(({ muestras }) => muestras.some(({ p, w }) => Math.hypot(x - p[0], y - p[1]) <= w + margen))
  const enUnMedallon = (x, y, margen = 0) => medallones.some((m) => ((x - m.x) / (mrx + margen)) ** 2 + ((y - m.y) / (mry + margen)) ** 2 <= 1 || Math.hypot(x - m.x, y - (m.y - mry - 4)) <= 4 + margen)
  // Las hojas: pares a lo largo de cada rama y de la guía, más largas al medio
  const hojas = []
  const sembrar = (f, desde, hasta, n, largo) => {
    for (let i = 0; i < n; i++) {
      const t = desde + ((hasta - desde) * (i + 0.5)) / n
      const [x, y] = f(t)
      const [ax, ay] = f(Math.max(0, t - 0.01))
      const ang = Math.atan2(y - ay, x - ax)
      for (const lado of [-1, 1]) {
        const la = ang + lado * (0.62 + 0.12 * Math.sin(i * 2.3))
        const len = largo * (0.75 + 0.35 * Math.sin(Math.PI * (i + 0.5) / n))
        hojas.push({ x, y, la, len })
      }
    }
  }
  for (const r of ramas) sembrar(r.f, 0.28, 0.9, 6, 17)
  sembrar((t) => [cx, cimaGuia + (180 - cimaGuia) * (1 - t)], 0.2, 0.85, 4, 15)
  const hojaPuntos = ({ x, y, la, len }) => {
    const tip = [x + len * Math.cos(la), y + len * Math.sin(la)]
    const [nx, ny] = [-Math.sin(la), Math.cos(la)]
    const pts = []
    for (let i = 0; i <= 10; i++) {
      const u = i / 10
      const w = 4.2 * Math.sin(Math.PI * u) ** 0.9
      pts.push([x + (tip[0] - x) * u + nx * w, y + (tip[1] - y) * u + ny * w])
    }
    for (let i = 9; i >= 1; i--) {
      const u = i / 10
      const w = 4.2 * Math.sin(Math.PI * u) ** 0.9
      pts.push([x + (tip[0] - x) * u - nx * w, y + (tip[1] - y) * u - ny * w])
    }
    return { pts, tip }
  }
  const enUnaHoja = (x, y) => hojas.some((h) => aSegmento(x, y, [h.x, h.y], [h.x + h.len * Math.cos(h.la), h.y + h.len * Math.sin(h.la)]) <= 5)
  const solido = (x, y) => enElTronco(x, y, 2) || enUnaRama(x, y, 3) || enUnMedallon(x, y, 3) || enUnaHoja(x, y) || (y >= suelo - 2 && Math.abs(x - cx) < 130)
  campo(g, solido, OVALO.cx, OVALO.cy, OVALO.rx, OVALO.ry, { aire: 4 })

  // Ramas: dos bordes, una veta y sombra de un lado; se cortan contra el tronco
  const ocultoRama = (x, y) => enElTronco(x, y, -0.6)
  for (const { muestras } of ramas) {
    const borde = (s) => muestras.map(({ p, w }, i) => {
      const q = muestras[Math.min(i + 1, muestras.length - 1)].p
      const o = muestras[Math.max(i - 1, 0)].p
      const d = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1
      const n = [-(q[1] - o[1]) / d, (q[0] - o[0]) / d]
      return [p[0] + n[0] * w * s, p[1] + n[1] * w * s]
    })
    g.trazo('medio', borde(-1), ocultoRama)
    g.trazo('medio', borde(1), ocultoRama)
    g.trazo('fino', borde(0.45), ocultoRama)
    g.trazo('fino', borde(0.72), ocultoRama)
  }
  // Tronco y guía
  for (const s of [-1, 1]) {
    g.trazo('grueso', Array.from({ length: Math.round((suelo - cimaGuia) / 2) + 1 }, (_, i) => {
      const y = cimaGuia + i * 2
      return [cx + s * anchoTronco(y), y]
    }), (x, y) => enUnaRama(x, y, -0.8) && y > cimaGuia + 40)
  }
  for (const k of [-0.5, 0.05, 0.55]) {
    g.poly('fino', Array.from({ length: 28 }, (_, i) => {
      const y = 150 + i * 5.5
      return [cx + k * anchoTronco(y) + 1.1 * Math.sin(y / 7 + k * 5), y]
    }))
  }
  g.vhatch('fino', (x, y) => x > cx + anchoTronco(y) * 0.3 && x < cx + anchoTronco(y) - 1.4 && !enUnaRama(x, y), cx, cx + 32, 130, suelo - 2, 2.5)
  // Raíces y suelo
  for (const s of [-1, 1]) {
    g.curva('medio', bezier([cx + s * 18, suelo - 6], [cx + s * 44, suelo - 2], [cx + s * 84, suelo + 2]), 20)
    g.curva('fino', bezier([cx + s * 26, suelo - 2], [cx + s * 70, suelo + 1], [cx + s * 122, suelo + 1]), 20)
  }
  g.line('fino', 70, suelo + 3, 530, suelo + 3)
  for (let x = 84; x < 520; x += 9 + ((x * 7) % 5)) if (Math.abs(x - cx) > 30) g.line('fino', x, suelo + 3, x + 2, suelo - 3)
  // Hojas con su nervio y media hoja en sombra
  for (const h of hojas) {
    const { pts, tip } = hojaPuntos(h)
    g.poly('fino', pts, true)
    g.line('fino', h.x, h.y, ...tip)
  }
  // Medallones: marco doble, anilla y sombra en media luna
  for (const m of medallones) {
    g.elipse('medio', m.x, m.y, mrx, mry)
    g.elipse('fino', m.x, m.y, mrx - 4, mry - 4)
    g.elipse('fino', m.x, m.y - mry - 4, 3.6, 3.6)
    g.hatch('fino', (x, y) => ((x - m.x) / (mrx - 6)) ** 2 + ((y - m.y) / (mry - 6)) ** 2 < 1 && ((x - m.x + 7) / (mrx - 4)) ** 2 + ((y - m.y + 5) / (mry - 5)) ** 2 > 1, m.x - mrx, m.x + mrx, m.y - mry, m.y + mry, 2.6)
  }
  g.save('arbol.svg')
}

// ── legajos.svg: dos pilas de expedientes atados en cruz, con su moño (Casos guardados).
{
  const g = new Grabado(W, H)
  const rnd = semilla(1871)
  const suelo = 300
  const dx = 18
  const dy = 12
  const pilas = [{ x: 146, ancho: 200, n: 9 }, { x: 374, ancho: 172, n: 6 }]
  const caras = []
  for (const pila of pilas) {
    let y = suelo
    pila.legajos = []
    for (let i = 0; i < pila.n; i++) {
      const h = 14 + rnd() * 10
      const j = (rnd() - 0.5) * 10
      const w = pila.ancho + (rnd() - 0.5) * 14
      const l = { x1: pila.x + j, x2: pila.x + j + w, y1: y - h, y2: y, tipo: rnd() }
      l.frente = [[l.x1, l.y1], [l.x2, l.y1], [l.x2, l.y2], [l.x1, l.y2]]
      l.lado = [[l.x2, l.y1], [l.x2 + dx, l.y1 - dy], [l.x2 + dx, l.y2 - dy], [l.x2, l.y2]]
      pila.legajos.push(l)
      y -= h
    }
    const tope = pila.legajos[pila.n - 1]
    tope.tapa = [[tope.x1, tope.y1], [tope.x1 + dx, tope.y1 - dy], [tope.x2 + dx, tope.y1 - dy], [tope.x2, tope.y1]]
    for (const l of pila.legajos) caras.push(l.frente, l.lado, ...(l.tapa ? [l.tapa] : []))
  }
  const enUnaCara = (x, y) => caras.some((c) => enPoligono(x, y, c))
  const sombras = pilas.map((p) => ({ x: p.x + p.ancho + 26, y: suelo - 3, rx: 58, ry: 9 }))
  const enSombra = (x, y) => sombras.some((s) => ((x - s.x) / s.rx) ** 2 + ((y - s.y) / s.ry) ** 2 <= 1)
  campo(g, (x, y) => enUnaCara(x, y) || enSombra(x, y), OVALO.cx, OVALO.cy, OVALO.rx, OVALO.ry, { aire: 6 })
  g.hatch('fino', (x, y) => enSombra(x, y) && !enUnaCara(x, y) && !fueraDelOvalo(x, y - 12), 300, 600, suelo - 14, suelo + 8, 2.2)

  for (const pila of pilas) {
    // De arriba hacia abajo: cada legajo queda detrás de los de encima
    const encima = []
    for (const l of [...pila.legajos].reverse()) {
      const oculto = encima.length ? (x, y) => encima.some((c) => enPoligono(x, y, c)) : undefined
      g.trazo('medio', l.frente, oculto, true)
      g.trazo('medio', l.lado, oculto, true)
      if (l.tapa) g.poly('medio', l.tapa, true)
      g.vhatch('fino', (x, y) => enPoligono(x, y, l.lado) && !(oculto && oculto(x, y)), l.x2 + 1, l.x2 + dx - 0.5, l.y1 - dy, l.y2, 2.3, { step: 1, min: 1.5 })
      if (l.tipo < 0.42) {
        for (let y = l.y1 + 2.6; y < l.y2 - 1.5; y += 2.4) g.line('fino', l.x1 + 2.5, y, l.x2 - 2.5, y)
      } else if (l.tipo < 0.74) {
        g.vhatch('fino', () => true, l.x1 + 3, l.x2 - 3, l.y1 + 2, l.y2 - 2, 3.4)
      } else {
        g.rect('fino', l.x1 + 16, l.y1 + 3.4, l.x1 + 62, l.y2 - 3.4)
        g.line('fino', l.x1 + 21, (l.y1 + l.y2) / 2, l.x1 + 56, (l.y1 + l.y2) / 2)
      }
      encima.push(l.frente, l.lado, ...(l.tapa ? [l.tapa] : []))
    }
    // El piolín: en cruz sobre la tapa, por el frente y por el costado; el moño en el cruce
    const tope = pila.legajos[pila.n - 1]
    const base0 = pila.legajos[0]
    const xc = (tope.x1 + tope.x2) / 2 - 6
    for (const o of [-1.4, 1.4]) {
      g.line('medio', xc + o, tope.y1, xc + o, suelo)
      g.line('medio', xc + o, tope.y1, xc + dx + o, tope.y1 - dy)
      g.line('medio', tope.x1 + dx / 2, tope.y1 - dy / 2 + o, tope.x2 + dx / 2, tope.y1 - dy / 2 + o)
      g.line('medio', tope.x2 + dx / 2 + o, tope.y1 - dy / 2, base0.x2 + dx / 2 + o, base0.y2 - dy / 2)
    }
    const k = [xc + dx / 2, tope.y1 - dy / 2]
    for (const s of [-1, 1]) {
      g.elipse('medio', k[0] + s * 11, k[1] - 3, 12, 5.5, { giro: s * 0.42 })
      g.elipse('fino', k[0] + s * 11, k[1] - 3, 7.5, 2.4, { giro: s * 0.42 })
    }
    g.poly('medio', [[k[0] - 2, k[1]], [k[0] - 10, k[1] + 16], [k[0] - 6, k[1] + 17]])
    g.poly('medio', [[k[0] + 2, k[1]], [k[0] + 7, k[1] + 18], [k[0] + 11, k[1] + 16]])
    g.elipse('medio', k[0], k[1], 3.6, 3)
  }
  g.save('legajos.svg')
}

// ── abaco.svg: un ábaco de marco de madera que marca 1.253.182, el haber del caso de ejemplo (Cálculo rápido).
{
  const g = new Grabado(W, H)
  const x1 = 128
  const x2 = 472
  const y1 = 46
  const y2 = 286
  const m = 16
  const barra = { y1: 112, y2: 122 }
  const varillas = Array.from({ length: 9 }, (_, i) => x1 + m + 22 + i * ((x2 - x1 - 2 * m - 44) / 8))
  const digitos = [...'001253182'].map(Number)
  const bw = 15
  const bh = 7
  const cuentas = []
  varillas.forEach((x, i) => {
    const d = digitos[i]
    cuentas.push({ x, yc: d >= 5 ? barra.y1 - bh - 1 : y1 + m + bh + 1 })
    const arriba = d % 5
    for (let j = 0; j < 4; j++) {
      const yc = j < arriba ? barra.y2 + bh + 1 + j * (2 * bh + 1) : y2 - m - bh - 1 - (3 - j) * (2 * bh + 1)
      cuentas.push({ x, yc })
    }
  })
  const forma = ({ x, yc }) => [[x - bw, yc], [x - bw * 0.38, yc - bh], [x + bw * 0.38, yc - bh], [x + bw, yc], [x + bw * 0.38, yc + bh], [x - bw * 0.38, yc + bh]]
  for (const c of cuentas) c.forma = forma(c)
  const enUnaCuenta = (x, y) => cuentas.some((c) => Math.abs(x - c.x) <= bw + 1 && Math.abs(y - c.yc) <= bh + 1 && enPoligono(x, y, c.forma))
  const solido = (x, y) => (x >= x1 - 2 && x <= x2 + 2 && y >= y1 - 2 && y <= y2 + 12)
  campo(g, solido, OVALO.cx, OVALO.cy, OVALO.rx, OVALO.ry, { aire: 6 })

  // Marco: contorno, ingletes y veta
  g.rect('grueso', x1, y1, x2, y2)
  g.rect('medio', x1 + m, y1 + m, x2 - m, y2 - m)
  for (const [ax, ay, bx, by] of [[x1, y1, x1 + m, y1 + m], [x2, y1, x2 - m, y1 + m], [x1, y2, x1 + m, y2 - m], [x2, y2, x2 - m, y2 - m]]) g.line('fino', ax, ay, bx, by)
  g.hatch('fino', (x, y) => x > x1 + (y - y1) + 1 && x < x2 - (y - y1) - 1, x1 + 2, x2 - 2, y1 + 3, y1 + m - 2, 3)
  g.hatch('fino', (x, y) => x > x1 + (y2 - y) + 1 && x < x2 - (y2 - y) - 1, x1 + 2, x2 - 2, y2 - m + 2, y2 - 3, 3)
  g.vhatch('fino', (x, y) => y > y1 + (x - x1) + 1 && y < y2 - (x - x1) - 1, x1 + 3, x1 + m - 2, y1 + 2, y2 - 2, 3)
  g.vhatch('fino', (x, y) => y > y1 + (x2 - x) + 1 && y < y2 - (x2 - x) - 1, x2 - m + 2, x2 - 3, y1 + 2, y2 - 2, 3)
  for (const [a, b] of [[x1 + 10, x1 + 38], [x2 - 38, x2 - 10]]) {
    g.rect('medio', a, y2, b, y2 + 10)
    g.hatch('fino', () => true, a + 2, b - 2, y2 + 3, y2 + 8, 2.4)
  }
  // Barra divisoria con sus puntos de unidad
  g.rect('medio', x1 + m, barra.y1, x2 - m, barra.y2)
  g.hatch('fino', (x) => !varillas.some((v) => Math.abs(x - v) < 2.5), x1 + m + 1, x2 - m - 1, barra.y1 + 2.5, barra.y2 - 2, 2.4)
  varillas.forEach((x, i) => {
    if (i % 3 === 2) g.elipse('medio', x, (barra.y1 + barra.y2) / 2, 2, 2, { n: 10 })
  })
  // Varillas, cortadas por las cuentas y la barra
  for (const x of varillas) g.trazo('medio', [[x, y1 + m], [x, y2 - m]], (px, py) => enUnaCuenta(px, py) || (py >= barra.y1 && py <= barra.y2))
  // Cuentas: doble cono con la mitad de abajo en sombra
  for (const c of cuentas) {
    g.poly('medio', c.forma, true)
    g.line('fino', c.x - bw + 2, c.yc, c.x + bw - 2, c.yc)
    g.hatch('fino', (x, y) => y > c.yc + 1 && enPoligono(x, y, c.forma), c.x - bw, c.x + bw, c.yc + 2.2, c.yc + bh - 1, 2, { step: 0.8, min: 1.5 })
    g.vhatch('fino', (x, y) => y < c.yc - 1 && x > c.x + 4 && enPoligono(x, y, c.forma), c.x + 5, c.x + bw - 2, c.yc - bh + 1, c.yc - 1.5, 2.2, { step: 0.8, min: 1.2 })
  }
  g.save('abaco.svg')
}

// ── pluma.svg: una pluma de ave en el tintero, sobre una hoja escrita (Carga del caso).
{
  const g = new Grabado(W, H)
  const papel = [[86, 302], [392, 316], [436, 258], [150, 246]]
  const tc = { x: 452, y: 308 }
  const anchoTintero = (y) => 26 + 22 * Math.sin((Math.PI * (y - 248)) / 72) ** 0.6
  const enElTintero = (x, y) => (y >= 248 && y <= tc.y + 7 && Math.abs(x - tc.x) <= anchoTintero(Math.min(y, tc.y)) + 2)
    || (y >= 226 && y <= 250 && Math.abs(x - tc.x) <= 20)
  // La pluma: cálamo desde el tintero, raquis curvo y barbas inclinadas hacia la punta
  const raquis = bezier([446, 238], [404, 112], [296, 20])
  const dir = (t) => {
    const [ax, ay] = raquis(Math.max(0, t - 0.005))
    const [bx, by] = raquis(Math.min(1, t + 0.005))
    const d = Math.hypot(bx - ax, by - ay)
    return [(bx - ax) / d, (by - ay) / d]
  }
  const largoBarba = (t, lado) => {
    if (t < 0.2 || t > 0.985) return 0
    const u = (t - 0.2) / 0.785
    const perfil = Math.sin(Math.PI * u ** 0.85) ** 0.7
    return (lado > 0 ? 30 : 18) * perfil
  }
  const muescas = { [-1]: [[0.6, 0.618]], [1]: [[0.46, 0.475], [0.71, 0.724]] }
  const barbas = []
  for (const lado of [-1, 1]) {
    let borde = []
    const cerrar = () => {
      if (borde.length > 1) barbas.push({ borde })
      borde = []
    }
    for (let t = 0.2; t <= 0.985; t += 0.0098) {
      const L = largoBarba(t, lado)
      if (L < 1 || muescas[lado].some(([a, b]) => t >= a && t <= b)) {
        cerrar()
        continue
      }
      const [px, py] = raquis(t)
      const [ux, uy] = dir(t)
      const [nx, ny] = [-uy * lado, ux * lado]
      const b = 0.62
      const medio = [px + (nx * Math.cos(b) + ux * Math.sin(b)) * L * 0.55, py + (ny * Math.cos(b) + uy * Math.sin(b)) * L * 0.55]
      const punta = [px + (nx * Math.cos(b + 0.12) + ux * Math.sin(b + 0.12)) * L, py + (ny * Math.cos(b + 0.12) + uy * Math.sin(b + 0.12)) * L]
      barbas.push({ trazo: [[px, py], medio, punta] })
      borde.push(punta)
    }
    cerrar()
  }
  const cercaDeLaPluma = (x, y) => {
    for (let t = 0; t <= 1; t += 0.02) {
      const [px, py] = raquis(t)
      if (Math.hypot(x - px, y - py) <= Math.max(largoBarba(t, 1), largoBarba(t, -1)) + 6) return true
    }
    return false
  }
  campo(g, (x, y) => enPoligono(x, y, papel) || enElTintero(x, y) || cercaDeLaPluma(x, y), OVALO.cx, OVALO.cy, OVALO.rx, OVALO.ry, { aire: 6 })

  // La hoja: contorno, espesor y renglones manuscritos
  g.trazo('medio', papel, enElTintero, true)
  g.trazo('fino', [[90, 305], [392, 319], [394, 317]], enElTintero)
  const enHoja = (u, v) => {
    const [a, b, c, d] = papel
    const arriba = [d[0] + (c[0] - d[0]) * u, d[1] + (c[1] - d[1]) * u]
    const abajo = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]
    return [arriba[0] + (abajo[0] - arriba[0]) * v, arriba[1] + (abajo[1] - arriba[1]) * v]
  }
  const renglones = [[0.17, 0.86], [0.33, 0.9], [0.49, 0.82], [0.65, 0.88], [0.81, 0.5]]
  renglones.forEach(([v, fin], k) => {
    g.trazo('fino', Array.from({ length: 171 }, (_, i) => {
      const u = 0.08 + (fin - 0.08) * (i / 170)
      const [x, y] = enHoja(u, v)
      const amp = 2.4 * (0.45 + 0.55 * Math.abs(Math.sin(u * 17 + k * 2.1)))
      return [x + 0.9 * Math.cos(u * 190 + k), y - amp * Math.abs(Math.sin(u * 95 + k * 1.3)) + 1]
    }), enElTintero)
  })
  // El tintero: base, cuerpo panzón, cuello y boca con tinta
  g.elipse('medio', tc.x, tc.y, anchoTintero(tc.y), 7, { desde: 0, hasta: Math.PI })
  for (const s of [-1, 1]) {
    g.poly('grueso', Array.from({ length: 31 }, (_, i) => {
      const y = 248 + i * 2
      return [tc.x + s * anchoTintero(y), y]
    }))
  }
  g.line('medio', tc.x - 26, 248, tc.x + 26, 248)
  g.rect('medio', tc.x - 14, 233, tc.x + 14, 248)
  g.elipse('medio', tc.x, 232, 19, 5)
  g.hatch('fino', (x, y) => ((x - tc.x) / 15) ** 2 + ((y - 232) / 3.4) ** 2 < 1, tc.x - 15, tc.x + 15, 229, 235, 1.6, { step: 0.8, min: 1 })
  g.vhatch('fino', (x, y) => y > 250 && y < tc.y + 4 && x > tc.x + 8 && x < tc.x + anchoTintero(Math.min(y, tc.y)) - 1.5, tc.x + 8, tc.x + 50, 250, tc.y + 5, 2.5)
  g.vhatch('fino', (x) => x > tc.x + 4, tc.x + 5, tc.x + 13, 235, 247, 2.5)
  g.poly('fino', Array.from({ length: 16 }, (_, i) => {
    const y = 256 + i * 3
    return [tc.x - anchoTintero(y) * 0.6, y]
  }))
  // La pluma
  const ocultoPluma = (x, y) => y > 231 && enElTintero(x, y)
  g.curva('grueso', (t) => raquis(t * 0.25), 12, ocultoPluma)
  for (const o of [-1.1, 1.1]) {
    g.curva('medio', (t) => {
      const u = 0.18 + 0.81 * t
      const [x, y] = raquis(u)
      const [ux, uy] = dir(u)
      const w = o * (1 - t * 0.7)
      return [x - uy * w, y + ux * w]
    }, 40, ocultoPluma)
  }
  for (const b of barbas) {
    if (b.trazo) g.poly('fino', b.trazo)
    else g.poly('medio', b.borde)
  }
  g.save('pluma.svg')
}

// ── sello.svg: el dorso de un sobre cerrado con un sello de lacre y dos cintas (Entrega).
{
  const g = new Grabado(W, H)
  const centro = { x: 300, y: 172 }
  const giro = -0.06
  const [cg, sg] = [Math.cos(giro), Math.sin(giro)]
  const T = ([u, v]) => [centro.x + u * cg - v * sg, centro.y + u * sg + v * cg]
  const Ti = (x, y) => {
    const [dx, dy] = [x - centro.x, y - centro.y]
    return [dx * cg + dy * sg, -dx * sg + dy * cg]
  }
  const local = (f) => (x, y) => f(...Ti(x, y))
  const [L, R, A, B] = [-174, 174, -104, 104]
  const punta = [0, 14]
  const sello = { u: 0, v: 18 }
  const rho = (a) => 44 + 3 * Math.sin(5 * a + 1) + 2 * Math.sin(9 * a + 2) + 1.4 * Math.sin(14 * a)
  const enLacre = (u, v, margen = 0) => {
    const du = u - sello.u
    const dv = v - sello.v
    if (Math.hypot(du, dv) <= rho(Math.atan2(dv, du)) + margen) return true
    return ((u - sello.u + 34) / (8 + margen)) ** 2 + ((v - sello.v - 34) / (10 + margen)) ** 2 <= 1
  }
  const cintas = [[[-12, 40], [-58, 132]], [[12, 40], [72, 124]]].map(([a, b]) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [ux, uy] = [(b[0] - a[0]) / d, (b[1] - a[1]) / d]
    const [nx, ny] = [-uy, ux]
    const w = 9
    const forma = [
      [a[0] + nx * w, a[1] + ny * w], [b[0] + nx * w, b[1] + ny * w], [b[0] - ux * 11, b[1] - uy * 11],
      [b[0] - nx * w, b[1] - ny * w], [a[0] - nx * w, a[1] - ny * w],
    ]
    return { a, b, u: [ux, uy], n: [nx, ny], w, forma }
  })
  const enCinta = (u, v) => cintas.some((c) => enPoligono(u, v, c.forma))
  const tapaArriba = [[L, A], [R, A], punta]
  const enSobre = (u, v) => u >= L - 6 && u <= R + 6 && v >= A - 6 && v <= B + 6
  rayos(g, local((u, v) => enSobre(u, v) || enCinta(u, v) || enLacre(u, v, 4)), ...T([sello.u, sello.v]), { rx: OVALO.rx, ry: OVALO.ry, ox: OVALO.cx, oy: OVALO.cy, paso: 2.2, desde: 40 })

  const ocultoSobre = local((u, v) => enLacre(u, v, 2) || enCinta(u, v))
  const linea = (group, pts, oculto = ocultoSobre, cerrada = false) => g.trazo(group, pts.map(T), oculto, cerrada)
  linea('grueso', [[L, A], [R, A], [R, B], [L, B]], ocultoSobre, true)
  // Solapas de abajo (bajo la de arriba) y la de arriba con su espesor
  const bajoLaTapa = local((u, v) => enPoligono(u, v, tapaArriba) || enLacre(u, v, 2) || enCinta(u, v))
  linea('medio', [[L, B], [0, -6]], bajoLaTapa)
  linea('medio', [[R, B], [0, -6]], bajoLaTapa)
  linea('medio', [[L, A], punta, [R, A]])
  linea('fino', [[L + 6, A + 3.4], [punta[0], punta[1] + 3.4], [R - 6, A + 3.4]])
  const [x0, x1, y0, y1] = [80, 520, 50, 300]
  g.dhatch('fino', local((u, v) => u > L + 2 && u < R - 2 && v > A + 6 && enPoligono(u, v, tapaArriba) && !enLacre(u, v, 3) && !enCinta(u, v)), x0, x1, y0, y1, 3.2, giro + 0.02)
  g.dhatch('fino', local((u, v) => u > L + 2 && u < R - 2 && v < B - 2 && !enPoligono(u, v, tapaArriba) && v > -6 + (Math.abs(u) / R) * (B + 6) + 2 && !enLacre(u, v, 3) && !enCinta(u, v)), x0, x1, y0, y1, 4.6, giro + 0.42)
  // Cintas con dos hilos y la cola en V
  for (const c of cintas) {
    linea('medio', c.forma, local((u, v) => enLacre(u, v, 1)), true)
    for (const k of [-0.4, 0.4]) {
      linea('fino', [[c.a[0] + c.n[0] * c.w * k, c.a[1] + c.n[1] * c.w * k], [c.b[0] + c.n[0] * c.w * k - c.u[0] * 6, c.b[1] + c.n[1] * c.w * k - c.u[1] * 6]], local((u, v) => enLacre(u, v, 1)))
    }
  }
  // El lacre: borde irregular, dos bordes interiores, perlas, campo rayado y la columna
  const borde = (k) => Array.from({ length: 121 }, (_, i) => {
    const a = (i / 120) * Math.PI * 2
    return [sello.u + (rho(a) - k) * Math.cos(a), sello.v + (rho(a) - k) * Math.sin(a)]
  })
  linea('grueso', borde(0), local((u, v) => ((u - sello.u + 34) / 7) ** 2 + ((v - sello.v - 34) / 9) ** 2 < 1), true)
  linea('fino', borde(3.2), undefined, true)
  linea('fino', borde(6.2), undefined, true)
  linea('medio', Array.from({ length: 25 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2
    return [sello.u - 34 + 8 * Math.cos(a), sello.v + 34 + 10 * Math.sin(a)]
  }), local((u, v) => Math.hypot(u - sello.u, v - sello.v) < rho(Math.atan2(v - sello.v, u - sello.u)) - 1), true)
  const [scx, scy] = T([sello.u, sello.v])
  g.elipse('medio', scx, scy, 31, 31)
  g.elipse('fino', scx, scy, 28, 28)
  for (let deg = 0; deg < 360; deg += 12) {
    const a = (deg * Math.PI) / 180
    g.elipse('fino', scx + 35.5 * Math.cos(a), scy + 35.5 * Math.sin(a), 1.5, 1.5, { n: 8 })
  }
  const enColumna = (x, y) => Math.abs(x - scx) <= 11 && Math.abs(y - scy) <= 19
  g.hatch('fino', (x, y) => Math.hypot(x - scx, y - scy) < 25.5 && !enColumna(x, y), scx - 26, scx + 26, scy - 25, scy + 25, 2.8)
  columnaI(g, scx, scy, 34)
  g.save('sello.svg')
}

// ── escudo.svg: escudo heráldico laureado con medallón de guilloché y tilde grabada (Derecho a jubilarse).
{
  const g = new Grabado(W, H)
  const cx = 300
  const cy = 166
  const yTop = 58
  const yShoulder = 166
  const yBot = 284
  const hw = 90

  // Mitad del ancho del escudo a una altura `y` (arriba forma un arco suave con vértice central; abajo cierra en ojiva)
  const medioAncho = (y, inset = 0) => {
    const tY = yTop + inset
    const bY = yBot - inset * 1.15
    const sY = yShoulder
    const wMax = hw - inset
    if (y < tY || y > bY) return 0
    if (y <= sY) {
      const topEdge = tY + 14 * (1 - ((Math.min(Math.abs(0), wMax)) / wMax))
      void topEdge
      const u = (y - tY) / Math.max(1, sY - tY)
      return wMax * (0.94 + 0.06 * Math.sin(u * Math.PI * 0.5))
    }
    const v = (y - sY) / Math.max(1, bY - sY)
    return wMax * Math.cos(v * Math.PI * 0.5) ** 0.72
  }

  // Borde superior en arco con suave cúspide central
  const techoY = (x, inset = 0) => {
    const wMax = Math.max(1, hw - inset)
    const u = Math.min(1, Math.abs(x - cx) / wMax)
    return yTop + inset + 12 * (u ** 1.4)
  }

  const enEscudo = (x, y, margen = 0) => {
    const dx = Math.abs(x - cx)
    const w = medioAncho(y, -margen)
    if (dx > w) return false
    return y >= techoY(x, -margen) - margen * 0.4 && y <= yBot + margen * 1.1
  }

  // Polilínea cerrada del contorno heráldico con `inset` px hacia adentro
  const contornoEscudo = (inset = 0) => {
    const pts = []
    const wMax = hw - inset
    const stepsTop = 24
    for (let i = 0; i <= stepsTop; i++) {
      const x = cx - wMax * 0.94 + (wMax * 1.88 * i) / stepsTop
      pts.push([x, techoY(x, inset)])
    }
    const stepsSide = 28
    for (let i = 1; i <= stepsSide; i++) {
      const y = techoY(cx + wMax * 0.94, inset) + ((yBot - inset * 1.15 - techoY(cx + wMax * 0.94, inset)) * i) / stepsSide
      pts.push([cx + medioAncho(y, inset), y])
    }
    for (let i = stepsSide - 1; i >= 1; i--) {
      const y = techoY(cx - wMax * 0.94, inset) + ((yBot - inset * 1.15 - techoY(cx - wMax * 0.94, inset)) * i) / stepsSide
      pts.push([cx - medioAncho(y, inset), y])
    }
    return pts
  }

  // Zona aproximada de los laureles laterales para recortar los rayos del fondo
  const enLaurel = (x, y) => {
    const dx = Math.abs(x - cx)
    const dy = y - (cy + 14)
    const r = Math.hypot(dx * 0.95, dy)
    return r >= 86 && r <= 128 && dy > -34 && dy < 126 && dx >= medioAncho(y, -4)
  }

  const solido = (x, y) => enEscudo(x, y, 7) || enLaurel(x, y) || (Math.abs(x - cx) <= 18 && y >= 34 && y <= yTop + 6)
  rayos(g, solido, cx, cy, { rx: OVALO.rx, ry: OVALO.ry, ox: OVALO.cx, oy: OVALO.cy, paso: 2.3, desde: 56 })

  // Contorno doble del escudo y guarda perlada entre ambos
  g.poly('grueso', contornoEscudo(0), true)
  g.poly('medio', contornoEscudo(9), true)
  const ptsPerl = contornoEscudo(4.5)
  for (let i = 0; i < ptsPerl.length; i += 2) {
    const [px, py] = ptsPerl[i]
    g.elipse('fino', px, py, 1.3, 1.3, { n: 8 })
  }

  // Cimera ornamental superior sobre la cúspide
  g.elipse('medio', cx, yTop - 9, 6, 6, { n: 16 })
  g.elipse('fino', cx, yTop - 9, 3, 3, { n: 12 })
  for (const a of [-55, -28, 0, 28, 55]) {
    const rad = (a * Math.PI) / 180
    g.line('fino', cx + 7 * Math.sin(rad), yTop - 9 - 7 * Math.cos(rad), cx + 16 * Math.sin(rad), yTop - 9 - 16 * Math.cos(rad))
  }

  // Rayado en cuadrantes dentro del escudo, por fuera del medallón central
  const mcx = cx
  const mcy = cy - 4
  const mR = 48
  const enMedallon = (x, y, pad = 2) => Math.hypot(x - mcx, y - mcy) <= mR + pad
  const dentroCampo = (x, y) => enEscudo(x, y, -12) && !enMedallon(x, y, 2)
  g.dhatch('fino', (x, y) => dentroCampo(x, y) && ((x < mcx && y < mcy) || (x > mcx && y > mcy)), cx - hw, cx + hw, yTop, yBot, 3.4, Math.PI * 0.22)
  g.hatch('fino', (x, y) => dentroCampo(x, y) && ((x > mcx && y < mcy) || (x < mcx && y > mcy)), cx - hw, cx + hw, yTop, yBot, 3.4)
  g.line('fino', cx, yTop + 12, cx, mcy - mR - 2)
  g.line('fino', cx, mcy + mR + 2, cx, yBot - 14)

  // Medallón central con roseta epitrocoide y tilde doble de habilitación
  g.elipse('medio', mcx, mcy, 46, 46, { n: 64 })
  g.elipse('fino', mcx, mcy, 42, 42, { n: 56 })
  g.poly('fino', Array.from({ length: 181 }, (_, i) => {
    const t = (i / 180) * Math.PI * 2
    const rad = 34.5 + 3.2 * Math.cos(12 * t)
    return [mcx + rad * Math.cos(t), mcy + rad * Math.sin(t)]
  }), true)
  g.elipse('medio', mcx, mcy, 27, 27, { n: 48 })

  // Tilde grabada (contorno + línea interna)
  const tilde = [[mcx - 15, mcy + 2], [mcx - 5, mcy + 12], [mcx + 17, mcy - 11]]
  g.poly('grueso', tilde)
  g.poly('fino', [[mcx - 13.5, mcy - 0.5], [mcx - 5, mcy + 8.5], [mcx + 15, mcy - 12.5]])

  // Laureles gemelos abrazando la ojiva inferior
  for (const s of [-1, 1]) {
    laurel(g, (t) => {
      const y = yBot - 4 - t * 138
      const x = cx + s * (medioAncho(y, -10) + 12 * Math.sin(t * Math.PI * 0.85))
      return [x, y]
    }, { hojas: 10, largo: 15, ancho: 3.6, abre: 0.82 })
  }

  g.save('escudo.svg')
}
