// Genera el mazo grande que va de fondo en el acceso (DESIGN.md §11.1): el martillo y su base, grabados con líneas como
// el palacio. A diferencia de los otros grabados, llevan su propio color y su cuerpo: tapan lo que tienen detrás.
//
// Uso (desde frontend/): node scripts/generar-mazo.mjs
// Escribe en src/assets/mazo/:
//   - martillo.svg (1040 × 360): la cabeza a la izquierda y el mango hasta la derecha, en la posición del golpe. Gira
//     alrededor de (1000, 180), donde estaría la mano.
//   - base.svg (440 × 150): el disco de madera sobre el que cae.
// Es dibujo propio: no copia una imagen ni un objeto real.

import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Grabado } from './grabados/base.mjs'

const salida = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'mazo')
const r = (n) => Math.round(n * 10) / 10

/** El SVG: primero los cuerpos, que tapan, y encima las líneas de cada grosor. */
function guardar(nombre, g, cuerpos, defs) {
  const lineas = [['fino', 0.9, '#a68df0'], ['medio', 1.5, '#c9b5ff'], ['grueso', 2.6, '#e9e0ff']]
    .filter(([grupo]) => g.groups[grupo].length)
    .map(([grupo, ancho, color]) => `<path stroke="${color}" stroke-width="${ancho}" d="${g.groups[grupo].join('')}"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g.W} ${g.H}" fill="none" stroke-linecap="round" stroke-linejoin="round"><defs>${defs}</defs>${cuerpos}${lineas}</svg>\n`
  writeFileSync(join(salida, nombre), svg)
  console.log(`${nombre}: ${(svg.length / 1024).toFixed(1)} KB`)
}

/** Interpola una tabla [posición, valor], con curva suave entre puntos. */
const perfil = (tabla) => (t) => {
  if (t <= tabla[0][0]) return tabla[0][1]
  for (let i = 1; i < tabla.length; i++) {
    const [a, va] = tabla[i - 1], [b, vb] = tabla[i]
    if (t <= b) {
      const k = (t - a) / (b - a || 1)
      return va + (vb - va) * (k * k * (3 - 2 * k))
    }
  }
  return tabla.at(-1)[1]
}
const contorno = (puntos) => 'M' + puntos.map(([x, y]) => `${r(x)} ${r(y)}`).join('L') + 'Z'

// ── martillo.svg
{
  const g = new Grabado(1040, 360)
  const CX = 220, ARRIBA = 14, ABAJO = 346
  // La cabeza, torneada: tapas, cuellos y la panza, con una banda en el medio. Medio ancho según la altura.
  const mitad = [[0, 84], [0.035, 96], [0.13, 98], [0.15, 88], [0.17, 80], [0.19, 88], [0.21, 90], [0.4, 82], [0.415, 90], [0.5, 90]]
  const ancho = perfil([...mitad, ...mitad.slice(0, -1).reverse().map(([t, v]) => [1 - t, v])])
  const alto = ABAJO - ARRIBA
  // El torno se ve apenas desde abajo: cada vuelta es un arco.
  const comba = (u) => 13 * Math.sqrt(Math.max(0, 1 - u * u))
  const vuelta = (y, desde = -1, hasta = 1) => {
    const a = ancho((y - ARRIBA) / alto)
    return Array.from({ length: 25 }, (_, i) => { const u = desde + ((hasta - desde) * i) / 24; return [CX + u * a, y - 6 + comba(u)] })
  }
  const lado = (s) => Array.from({ length: 121 }, (_, i) => { const y = ARRIBA + (alto * i) / 120; return [CX + s * ancho(i / 120), y - 6] })
  const cabeza = [...lado(-1), ...vuelta(ABAJO), ...lado(1).reverse(), ...Array.from({ length: 25 }, (_, i) => { const u = 1 - i / 12; return [CX + u * ancho(0), ARRIBA - 6 - comba(u) * 0.5] })]

  // El mango: cuello junto a la cabeza, fuste fino, empuñadura y pomo.
  const EJE = 180, X0 = CX + 80, X1 = 1020
  const grueso = perfil([[0, 24], [0.025, 24], [0.035, 15], [0.05, 19], [0.07, 13], [0.3, 11], [0.62, 14], [0.8, 20], [0.9, 17], [0.915, 13], [0.93, 22], [0.965, 25], [0.99, 17], [1, 5]])
  const largo = X1 - X0
  const borde = (s) => Array.from({ length: 161 }, (_, i) => [X0 + (largo * i) / 160, EJE + s * grueso(i / 160)])
  const mango = [...borde(-1), ...borde(1).reverse()]
  g.poly('grueso', borde(-1))
  g.poly('grueso', borde(1))
  // Rayado a lo largo, más cerrado abajo, que es donde no da la luz.
  for (const v of [-0.72, -0.2, 0.08, 0.3, 0.46, 0.6, 0.72, 0.84]) {
    g.poly(v > 0.5 ? 'medio' : 'fino', Array.from({ length: 141 }, (_, i) => { const t = 0.035 + (0.955 * i) / 140; return [X0 + largo * t, EJE + v * grueso(t)] }))
  }
  for (const t of [0.025, 0.035, 0.05, 0.07, 0.9, 0.915, 0.93, 0.99]) {
    const a = grueso(t)
    g.poly('medio', Array.from({ length: 13 }, (_, i) => { const u = -1 + i / 6; return [X0 + largo * t + 5 * Math.sqrt(Math.max(0, 1 - u * u)), EJE + u * a] }))
  }

  // La cabeza tapa el comienzo del mango: sus líneas van después y su cuerpo, entre las dos.
  const deMango = structuredClone(g.groups)
  for (const k of Object.keys(g.groups)) g.groups[k] = []
  for (let y = ARRIBA + 5; y < ABAJO - 3; y += 4.4) {
    const t = (y - ARRIBA) / alto
    if (t > 0.415 && t < 0.585) continue
    // La luz viene de la izquierda: ahí las líneas se cortan. A la derecha se duplican.
    g.poly('fino', vuelta(y, -1, -0.62))
    g.poly('fino', vuelta(y, Math.round(y) % 3 ? -0.2 : -0.36, 1))
    g.poly('fino', vuelta(y + 2.2, 0.34, 1))
  }
  for (const t of [0.035, 0.13, 0.17, 0.21, 0.4, 0.6, 0.79, 0.83, 0.87, 0.965]) g.poly('medio', vuelta(ARRIBA + alto * t))
  // La banda del medio: lisa, con su filete y una cadena de óvalos, como el canto de un billete.
  for (const t of [0.415, 0.432, 0.568, 0.585]) g.poly('medio', vuelta(ARRIBA + alto * t))
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) / 9) * Math.PI, u = -Math.cos(a), x = CX + u * 90, y = ARRIBA + alto * 0.5 - 6 + comba(u)
    g.elipse('medio', x, y, 9.5 * Math.sin(a) + 1, 13)
    g.elipse('fino', x, y, 5 * Math.sin(a) + 0.5, 7.5)
  }
  g.poly('grueso', lado(-1)); g.poly('grueso', lado(1)); g.poly('grueso', vuelta(ABAJO))
  g.poly('grueso', Array.from({ length: 25 }, (_, i) => { const u = -1 + i / 12; return [CX + u * ancho(0), ARRIBA - 6 - comba(u) * 0.5] }))
  const deCabeza = g.groups
  const trazos = (grupos) => [['fino', 0.9, '#a68df0'], ['medio', 1.5, '#c9b5ff'], ['grueso', 2.6, '#e9e0ff']].map(([k, w, c]) => `<path stroke="${c}" stroke-width="${w}" d="${grupos[k].join('')}"/>`).join('')
  const defs = '<linearGradient id="c" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#3a2387"/><stop offset=".27" stop-color="#7a55e0"/><stop offset=".55" stop-color="#3b2289"/><stop offset="1" stop-color="#160c38"/></linearGradient>'
    + '<linearGradient id="m" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3a2387"/><stop offset=".3" stop-color="#6d49d2"/><stop offset="1" stop-color="#150b36"/></linearGradient>'
  const cuerpos = `<path fill="url(#m)" d="${contorno(mango)}"/>${trazos(deMango)}<path fill="url(#c)" d="${contorno(cabeza)}"/>`
  g.groups = deCabeza
  guardar('martillo.svg', g, cuerpos, defs)
}

// ── base.svg
{
  const g = new Grabado(440, 150)
  const CX = 220, Y = 46, RX = 204, RY = 34, H = 58
  const arco = (y, rx, ry, desde = 0, hasta = Math.PI) => Array.from({ length: 49 }, (_, i) => { const a = desde + ((hasta - desde) * i) / 48; return [CX + rx * Math.cos(a), y + ry * Math.sin(a)] })
  const radio = (t) => RX * (t < 0.3 ? 0.97 : t < 0.42 ? 0.93 : 1)
  const cuerpo = [...arco(Y, RX, RY, Math.PI, Math.PI * 2), [CX + RX, Y + H], ...arco(Y + H, RX, RY), [CX - RX, Y]]
  g.elipse('grueso', CX, Y, RX * 0.97, RY)
  for (const f of [0.9, 0.8, 0.62, 0.44, 0.28]) g.elipse(f > 0.75 ? 'medio' : 'fino', CX, Y, RX * f, RY * f)
  for (const f of [0.85, 0.72, 0.67, 0.55, 0.36]) g.poly('fino', arco(Y, RX * f, RY * f, 0.1, Math.PI * 0.78))
  // El canto: rayas a plomo, apretadas hacia los costados como en un cilindro, y dos molduras.
  for (let i = 0; i <= 92; i++) {
    const a = (Math.PI * i) / 92, claro = a > 1.9 && a < 2.45
    if (claro && i % 3) continue
    const [x, y] = [CX + RX * 0.985 * Math.cos(a), Y + RY * Math.sin(a)]
    g.line('fino', x, y + H * 0.44, x, y + H * (claro ? 0.8 : 0.97))
    if (a < 1.3) g.line('fino', x + 1.4, y + H * 0.5, x + 1.4, y + H * 0.93)
  }
  for (const t of [0.12, 0.24, 0.3, 0.42]) g.poly('medio', arco(Y + H * t, radio(t), RY))
  g.poly('grueso', [[CX - RX, Y + H * 0.42], [CX - RX, Y + H], ...arco(Y + H, RX, RY).reverse(), [CX + RX, Y + H * 0.42]])
  g.line('grueso', CX - RX * 0.97, Y, CX - RX * 0.97, Y + H * 0.3); g.line('grueso', CX + RX * 0.97, Y, CX + RX * 0.97, Y + H * 0.3)
  guardar('base.svg', g, `<path fill="url(#b)" d="${contorno(cuerpo)}"/><ellipse cx="${CX}" cy="${Y}" rx="${RX * 0.97}" ry="${RY}" fill="url(#t)"/>`,
    '<linearGradient id="b" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#2b1a68"/><stop offset=".27" stop-color="#6a47cd"/><stop offset=".6" stop-color="#2f1b72"/><stop offset="1" stop-color="#130a32"/></linearGradient><radialGradient id="t" cx=".36" cy=".4" r=".75"><stop offset="0" stop-color="#7f5ce4"/><stop offset="1" stop-color="#2c1a6c"/></radialGradient>')
}
