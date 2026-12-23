/**
 * La firma del final. Cada letra es una lista de puntos en el orden en que los recorre la mano (x a la derecha, y hacia
 * arriba, la altura de una minúscula es 1); acá se unen, se inclinan y se les da el grueso de una pluma de verdad: fina
 * al subir y gruesa al bajar.
 *
 *   node scripts/firma.mjs "Ariel Balmaceda" > src/datos/firma.json
 */

const INCLINA = 0.34
const PUNTA = (38 * Math.PI) / 180
const ESCALA = 100
/** Las minúsculas, un poco más anchas que como están dibujadas: así respiran. */
const ABRE = 1.16

/** `ancho`: cuánto avanza la mano. `sola`: empieza con la pluma levantada. `corta`: la levanta al terminar. `sobre`: puntos y barras. */
const LETRAS = {
  a: { ancho: 1.04, sola: true, p: [[0.8, 0.84], [0.7, 0.98], [0.46, 1.0], [0.2, 0.72], [0.12, 0.3], [0.3, 0], [0.58, 0.22], [0.8, 0.86], [0.76, 0.42], [0.86, 0.03]] },
  c: { ancho: 0.82, sola: true, p: [[0.72, 0.78], [0.68, 0.96], [0.46, 1.0], [0.2, 0.72], [0.14, 0.28], [0.36, 0], [0.62, 0.1]] },
  d: { ancho: 1.1, sola: true, p: [[0.8, 0.84], [0.7, 0.98], [0.46, 1.0], [0.2, 0.72], [0.12, 0.3], [0.3, 0], [0.58, 0.24], [0.8, 1.1], [0.96, 2.2], [0.84, 1.3], [0.78, 0.42], [0.92, 0.03]] },
  e: { ancho: 0.74, p: [[0.08, 0.14], [0.38, 0.42], [0.6, 0.82], [0.42, 1.03], [0.18, 0.68], [0.16, 0.24], [0.38, 0], [0.58, 0.08]] },
  i: { ancho: 0.6, p: [[0.1, 0.2], [0.34, 0.98], [0.26, 0.4], [0.38, 0.02]], sobre: [[[0.42, 1.5], [0.47, 1.56]]] },
  l: { ancho: 0.62, p: [[0.1, 0.2], [0.42, 1.0], [0.6, 1.95], [0.46, 2.34], [0.3, 1.9], [0.24, 0.8], [0.4, 0.02]] },
  m: { ancho: 1.62, p: [[0.06, 0.3], [0.22, 0.98], [0.28, 0.6], [0.24, 0.02], [0.4, 0.62], [0.62, 1.0], [0.72, 0.66], [0.68, 0.02], [0.84, 0.62], [1.08, 1.0], [1.18, 0.66], [1.2, 0.24], [1.38, 0.01]] },
  r: { ancho: 0.86, p: [[0.08, 0.2], [0.3, 0.94], [0.3, 1.16], [0.44, 0.98], [0.66, 0.94], [0.56, 0.5], [0.66, 0.03]] },
  s: { ancho: 0.78, p: [[0.08, 0.2], [0.42, 0.98], [0.46, 1.1], [0.5, 0.7], [0.5, 0.2], [0.26, 0], [0.16, 0.16], [0.44, 0.04], [0.62, 0.08]] },
  u: { ancho: 1.12, p: [[0.08, 0.3], [0.26, 0.98], [0.2, 0.42], [0.36, 0], [0.62, 0.3], [0.8, 0.98], [0.76, 0.42], [0.9, 0.02]] },
  A: { ancho: 1.72, p: [[-0.36, 0.28], [-0.3, -0.06], [0.02, 0.12], [0.5, 1.1], [1.06, 2.42], [1.12, 1.4], [1.18, 0.36], [1.4, 0.03]], sobre: [[[0.16, 0.86], [0.72, 0.78], [1.5, 1.02]]] },
  B: { ancho: 1.86, corta: true, p: [[0.52, 2.06], [0.46, 1.2], [0.3, 0.1], [0.18, -0.02], [0.36, 0.7], [0.56, 1.8], [0.9, 2.36], [1.4, 2.3], [1.46, 1.74], [1.04, 1.3], [0.72, 1.22], [1.2, 1.24], [1.6, 0.86], [1.42, 0.2], [0.86, -0.06], [0.34, 0.14]] },
  I: { ancho: 1.5, p: [[0.74, 2.3], [0.72, 1.4], [0.56, 0.4], [0.2, -0.04], [-0.1, 0.2], [0.24, 0.34], [0.8, 0.1], [1.2, 0.06]], sobre: [[[0.06, 1.96], [0.34, 2.36], [0.9, 2.24], [1.44, 2.46]]] },
}

/** Curva suave que pasa por todos los puntos (Catmull-Rom centrípeta), en tramos de Bézier. */
function curva(p) {
  const d = (a, b) => Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1])) || 1e-6
  const tramos = []
  for (let i = 0; i < p.length - 1; i += 1) {
    const p0 = p[i - 1] ?? [2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1]]
    const [p1, p2] = [p[i], p[i + 1]]
    const p3 = p[i + 2] ?? [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]]
    const [d1, d2, d3] = [d(p0, p1), d(p1, p2), d(p2, p3)]
    const b1 = [0, 1].map((k) => (d1 * d1 * p2[k] - d2 * d2 * p0[k] + (2 * d1 * d1 + 3 * d1 * d2 + d2 * d2) * p1[k]) / (3 * d1 * (d1 + d2)))
    const b2 = [0, 1].map((k) => (d3 * d3 * p1[k] - d2 * d2 * p3[k] + (2 * d3 * d3 + 3 * d3 * d2 + d2 * d2) * p2[k]) / (3 * d3 * (d3 + d2)))
    tramos.push([p1, b1, b2, p2])
  }
  return tramos
}
const n = (v) => String(Math.round(v))
const muestras = (tramos, cada = 14) => {
  const s = []
  tramos.forEach(([a, b, c, d], i) => {
    for (let k = i ? 1 : 0; k <= cada; k += 1) {
      const t = k / cada, u = 1 - t
      const en = (j) => u * u * u * a[j] + 3 * u * u * t * b[j] + 3 * u * t * t * c[j] + t * t * t * d[j]
      const va = (j) => 3 * u * u * (b[j] - a[j]) + 6 * u * t * (c[j] - b[j]) + 3 * t * t * (d[j] - c[j])
      s.push({ x: en(0), y: en(1), a: Math.atan2(va(1), va(0)) })
    }
  })
  return s
}
/** Saca los puntos que no cambian el dibujo. */
function simplifica(p, tol) {
  if (p.length < 3) return p
  const [a, b] = [p[0], p.at(-1)]
  const largo = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6
  let peor = 0, donde = 0
  for (let i = 1; i < p.length - 1; i += 1) {
    const e = Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / largo
    if (e > peor) [peor, donde] = [e, i]
  }
  return peor <= tol ? [a, b] : [...simplifica(p.slice(0, donde + 1), tol).slice(0, -1), ...simplifica(p.slice(donde), tol)]
}
function trazo(puntos, grueso, afina = 16) {
  const tramos = curva(puntos)
  const s = muestras(tramos)
  const largo = s.length
  const [izq, der] = [[], []]
  s.forEach(({ x, y, a }, i) => {
    const punta = Math.min(1, (i + 2) / afina, (largo - i + 1) / afina)
    const g = grueso * (0.26 + 0.74 * Math.abs(Math.sin(a - PUNTA)) ** 1.6) * (0.3 + 0.7 * punta) / 2
    izq.push([x - Math.sin(a) * g, y + Math.cos(a) * g])
    der.push([x + Math.sin(a) * g, y - Math.cos(a) * g])
  })
  const borde = [...simplifica(izq, 0.45), ...simplifica(der, 0.45).reverse()]
  const [p0] = puntos
  return {
    guia: `M${n(p0[0])} ${n(p0[1])}${tramos.map(([, b, c, d]) => `C${[...b, ...c, ...d].map(n).join(' ')}`).join('')}`,
    tinta: relativo(borde),
  }
}

/** Coordenadas enteras y relativas: la firma entera pesa la mitad. */
function relativo(p) {
  let [x, y] = p[0].map(Math.round)
  let d = `M${x} ${y}l`
  for (const q of p.slice(1)) {
    const [a, b] = q.map(Math.round)
    if (a === x && b === y) continue
    d += `${a - x},${b - y} `
    ;[x, y] = [a, b]
  }
  return `${d.trim()}z`
}

export function firma(texto, { rubrica = true } = {}) {
  let x = 0.5
  const manos = []
  const enLinea = (p) => p.map(([a, b]) => [x + a * ABRE, b])
  for (const palabra of texto.split(' ')) {
    let mano = []
    const despues = []
    for (const letra of palabra) {
      const l = LETRAS[letra]
      if (!l) throw new Error(`Falta dibujar la letra «${letra}»`)
      // Las redondas empiezan arriba, con la pluma levantada: la letra de antes las alcanza por la izquierda.
      if (l.sola && mano.length) { manos.push([...mano, [x + 0.18, 0.46]]); mano = [] }
      mano.push(...enLinea(l.p))
      if (l.corta) { manos.push(mano); mano = [] }
      for (const s of l.sobre ?? []) despues.push(enLinea(s))
      x += l.ancho * ABRE
    }
    if (mano.length) {
      const [ux] = mano.at(-1)
      mano.push([ux + 0.5, 0.34])
      manos.push(mano)
    }
    manos.push(...despues)
    x += 0.62
  }
  const fin = x - 0.62
  if (rubrica) manos.push([[fin + 0.1, -0.52], [fin * 0.72, -0.62], [fin * 0.36, -0.86], [fin * 0.24, -1.12], [fin * 0.4, -1.2], [fin * 0.74, -0.98], [fin + 1.5, -0.72]])
  const alto = 2.7 * ESCALA
  const pasa = ([a, b]) => [(a + b * INCLINA) * ESCALA + 30, alto - b * ESCALA]
  const trazos = manos.map((p, i) => trazo(p.map(pasa), rubrica && i === manos.length - 1 ? 10.5 : 15.5))
  return { texto, ancho: Math.ceil((fin + 2.6) * ESCALA + 30), alto: Math.ceil(alto + 1.5 * ESCALA), trazos }
}

if (process.argv[1]?.endsWith('firma.mjs')) process.stdout.write(JSON.stringify(firma(process.argv[2] ?? 'Ariel Balmaceda')) + '\n')
