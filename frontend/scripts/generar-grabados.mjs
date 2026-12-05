// Genera los grabados de fondo de Iusia (DESIGN.md §3.3): viñetas en el estilo
// de los billetes y los títulos de valores, hechas solo con líneas paralelas.
//
// Uso (desde frontend/): node scripts/generar-grabados.mjs
// Escribe src/assets/grabados/tribunal.svg: la fachada de un tribunal genérico
// (frontón con un sello, ocho columnas estriadas, escalinata y un cielo de
// líneas). No reproduce ningún edificio real. Como el guilloché, se usa como
// máscara (mask-image), así el color sale de los tokens del tema: donde hay más
// líneas, la tinta brilla más.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'grabados')
mkdirSync(out, { recursive: true })

const r = (value) => Math.round(value * 10) / 10
const W = 1000
const H = 640

/** Cada grupo es un trazo con su grosor: `[[x1, y1, x2, y2], ...]` o polilíneas. */
const groups = { fino: [], medio: [], grueso: [] }
const line = (group, x1, y1, x2, y2) => groups[group].push(`M${r(x1)} ${r(y1)}L${r(x2)} ${r(y2)}`)
const poly = (group, points, closed = false) =>
  groups[group].push('M' + points.map(([x, y]) => `${r(x)} ${r(y)}`).join('L') + (closed ? 'Z' : ''))

// ── Geometría del edificio
const roofY = 160 // base del frontón
const apex = { x: 500, y: 58 }
const pedLeft = 150
const pedRight = 850
const colTop = 250
const colBottom = 530
const stylobate = { top: 540, bottom: 560 }
// El intercolumnio central es una vez y media los demás: ahí va la puerta.
const bay = 608 / 7.5
const columns = Array.from({ length: 8 }, (_, i) => 196 + i * bay + (i >= 4 ? bay / 2 : 0))
const colW = 44

/** ¿Está el punto dentro de la silueta del edificio? (para cortar el cielo) */
function insideBuilding(x, y) {
  if (y >= roofY - 2 && y <= H && x >= pedLeft - 8 && x <= pedRight + 8) return true
  if (y < roofY && y >= apex.y) {
    const half = ((y - apex.y) / (roofY - apex.y)) * ((pedRight - pedLeft) / 2) + 10
    return Math.abs(x - apex.x) <= half
  }
  return false
}

// ── Cielo: líneas horizontales que se abren hacia arriba y se cortan en la silueta
for (let y = 44, gap = 4.2; y < 600; y += gap, gap = Math.min(gap * 1.012, 9)) {
  let start = null
  for (let x = 0; x <= W; x += 4) {
    const inside = insideBuilding(x, y)
    // La escalinata baja hasta el piso: el cielo termina a los lados del edificio.
    if (!inside && start === null) start = x
    if ((inside || x >= W) && start !== null) {
      if (x - start > 8) line('fino', start, y, inside ? x - 6 : x, y)
      start = null
    }
  }
}

// ── Frontón: doble contorno, tímpano rayado y el sello en el centro
poly('grueso', [[pedLeft, roofY], [apex.x, apex.y], [pedRight, roofY]])
poly('medio', [[pedLeft + 26, roofY - 8], [apex.x, apex.y + 14], [pedRight - 26, roofY - 8]])
line('grueso', pedLeft - 10, roofY, pedRight + 10, roofY)
const seal = { x: apex.x, y: 122, r: 25 }
for (let y = apex.y + 20; y < roofY - 10; y += 4.2) {
  const half = ((y - (apex.y + 14)) / (roofY - 8 - (apex.y + 14))) * ((pedRight - 26 - (pedLeft + 26)) / 2) - 4
  if (half < 6) continue
  const x1 = apex.x - half
  const x2 = apex.x + half
  const dy = Math.abs(y - seal.y)
  if (dy < seal.r + 6) {
    const dx = Math.sqrt((seal.r + 6) ** 2 - dy ** 2)
    line('fino', x1, y, apex.x - dx, y)
    line('fino', apex.x + dx, y, x2, y)
  } else {
    line('fino', x1, y, x2, y)
  }
}
// El sello del tímpano: tres anillos de epitrocoide, el guilloché de la casa.
for (const [R, k, d, steps] of [[18, 9, 5.5, 360], [12.5, 7, 4, 280], [6.5, 5, 2.2, 200]]) {
  const points = []
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2
    const rad = R + d * Math.cos(k * t)
    points.push([seal.x + rad * Math.cos(t), seal.y + rad * Math.sin(t)])
  }
  poly('fino', points, true)
}
poly('medio', Array.from({ length: 73 }, (_, i) => {
  const t = (i / 72) * Math.PI * 2
  return [seal.x + seal.r * Math.cos(t), seal.y + seal.r * Math.sin(t)]
}), true)

// Acroteras: abanicos chicos en el vértice y en las esquinas.
for (const [cx, cy, size] of [[apex.x, apex.y - 2, 22], [pedLeft - 2, roofY - 2, 15], [pedRight + 2, roofY - 2, 15]]) {
  for (let a = -70; a <= 70; a += 17.5) {
    const rad = (a * Math.PI) / 180
    line('medio', cx, cy, cx + size * Math.sin(rad), cy - size * Math.cos(rad))
  }
}

// ── Cornisa con dentículos, friso con triglifos y arquitrabe en tres fajas
line('grueso', pedLeft - 10, roofY + 12, pedRight + 10, roofY + 12)
for (let x = pedLeft - 6; x < pedRight + 8; x += 9) line('medio', x, roofY + 12, x, roofY + 18)
line('medio', pedLeft, 178, pedRight, 178)
for (let x = pedLeft + 12; x < pedRight - 10; x += 52) {
  for (const dx of [0, 4, 8]) line('medio', x + dx, 180, x + dx, 200)
  // Metopa: una roseta mínima entre triglifos
  const cx = x + 30
  if (cx < pedRight - 20) {
    poly('fino', Array.from({ length: 25 }, (_, i) => {
      const t = (i / 24) * Math.PI * 2
      const rad = 5 + 1.6 * Math.cos(6 * t)
      return [cx + rad * Math.cos(t), 190 + rad * Math.sin(t)]
    }), true)
  }
}
line('medio', pedLeft, 202, pedRight, 202)
for (const y of [208, 215, 222]) line('fino', pedLeft + 4, y, pedRight - 4, y)
line('grueso', pedLeft, 228, pedRight, 228)

// ── Interior (cella): hiladas de piedra entre columnas y la puerta iluminada
const intercols = []
for (let i = 0; i < columns.length - 1; i++) intercols.push([columns[i] + colW / 2 + 4, columns[i + 1] - colW / 2 - 4])
for (const [x1, x2] of intercols) {
  for (let y = colTop + 8; y < colBottom - 2; y += 6.5) line('fino', x1, y, x2, y)
}
// Puerta: líneas verticales densas en el intercolumnio central, con dintel.
const [doorL, doorR] = intercols[3]
const doorTop = 318
// Dintel con un frontón mínimo sobre la puerta
line('medio', doorL + 2, doorTop - 6, doorR - 2, doorTop - 6)
poly('medio', [[doorL + 2, doorTop - 6], [(doorL + doorR) / 2, doorTop - 22], [doorR - 2, doorTop - 6]])
for (let x = doorL + 8; x <= doorR - 8; x += 2.4) line('fino', x, doorTop, x, colBottom - 2)

// ── Columnas: capitel, fuste estriado (más denso del lado en sombra) y basa
for (const cx of columns) {
  const left = cx - colW / 2
  const right = cx + colW / 2
  // Ábaco y equino
  poly('medio', [[left - 7, 230], [right + 7, 230], [right + 7, 238], [left - 7, 238]], true)
  poly('medio', [[left - 4, 238], [right + 4, 238], [right, colTop], [left, colTop]], true)
  // Fuste: contorno y estrías
  line('grueso', left, colTop, left + 1.5, colBottom - 16)
  line('grueso', right, colTop, right - 1.5, colBottom - 16)
  const flutes = 12
  for (let j = 1; j < flutes; j++) {
    const u = Math.sin(Math.PI * (j / flutes - 0.5)) // -1..1, más juntas en los bordes
    const x = cx + (colW / 2 - 2) * u
    line('fino', x, colTop + 4, x, colBottom - 20)
  }
  // Sombra del lado derecho: estrías intermedias
  for (let j = 7; j < flutes; j++) {
    const u = Math.sin(Math.PI * ((j + 0.5) / flutes - 0.5))
    const x = cx + (colW / 2 - 2) * u
    line('fino', x, colTop + 4, x, colBottom - 20)
  }
  // Basa: toro y plinto
  poly('medio', [[left - 3, colBottom - 16], [right + 3, colBottom - 16], [right + 6, colBottom - 8], [left - 6, colBottom - 8]], true)
  poly('medio', [[left - 8, colBottom - 8], [right + 8, colBottom - 8], [right + 8, colBottom], [left - 8, colBottom]], true)
}

// ── Estilóbato y escalinata (cada escalón con su contrahuella rayada)
line('grueso', pedLeft - 4, stylobate.top, pedRight + 4, stylobate.top)
for (let y = stylobate.top + 4; y < stylobate.bottom; y += 3.4) line('fino', pedLeft - 4, y, pedRight + 4, y)
for (let i = 0; i < 5; i++) {
  const x1 = pedLeft - 20 - i * 24
  const x2 = pedRight + 20 + i * 24
  const top = stylobate.bottom + i * 16
  line('medio', x1, top, x2, top)
  for (let y = top + 7; y < top + 16; y += 3) line('fino', x1, y, x2, y)
}

const strokes = { fino: 0.9, medio: 1.4, grueso: 2.2 }
const body = Object.entries(groups)
  .map(([name, paths]) => `<path stroke-width="${strokes[name]}" d="${paths.join('')}"/>`)
  .join('')
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round">${body}</svg>\n`
writeFileSync(join(out, 'tribunal.svg'), svg)
console.log(`tribunal.svg: ${(svg.length / 1024).toFixed(1)} KB`)
