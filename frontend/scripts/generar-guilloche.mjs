// Genera el guilloché de Iusia (DESIGN.md §10.2): los trazos entrelazados de
// billetes, títulos y documentos oficiales, dibujados con curvas paramétricas.
//
// Uso (desde frontend/): node scripts/generar-guilloche.mjs
// Escribe src/assets/guilloche/{roseta,banda,campo}.svg. Los SVG se usan como
// máscara (mask-image), así el color sale de los tokens del tema.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'guilloche')
mkdirSync(out, { recursive: true })

const round = (value) => Math.round(value * 10) / 10

function path(points) {
  return 'M' + points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L') + 'Z'
}

function svg(width, height, paths, strokeWidth) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" fill="none" stroke="#000" stroke-width="${strokeWidth}" stroke-linejoin="round">${paths.map((d) => `<path d="${d}"/>`).join('')}</svg>\n`
}

// Roseta: epitrocoides concéntricas, cada anillo desfasado.
function roseta() {
  const size = 400
  const c = size / 2
  const rings = [
    { R: 96, r: 8, d: 34, steps: 900 },
    { R: 120, r: 10, d: 40, steps: 900 },
    { R: 140, r: 7, d: 30, steps: 1000 },
  ]
  const paths = []
  for (const [index, { R, r, d, steps }] of rings.entries()) {
    for (const phase of [0, Math.PI / (R / r)]) {
      const points = []
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * Math.PI * 2
        const k = (R + r) / r
        const x = (R + r) * Math.cos(t) - d * Math.cos(k * t + phase)
        const y = (R + r) * Math.sin(t) - d * Math.sin(k * t + phase)
        const scale = 0.62 + index * 0.08
        points.push([c + x * scale, c + y * scale])
      }
      paths.push(path(points))
    }
  }
  return svg(size, size, paths, 0.75)
}

// Banda: ondas compuestas que se cruzan a lo largo de una franja horizontal.
function banda() {
  const width = 1200
  const height = 160
  const paths = []
  const lines = 9
  for (let line = 0; line < lines; line++) {
    const phase = (line / lines) * Math.PI * 2
    const points = []
    for (let x = 0; x <= width; x += 3) {
      const t = (x / width) * Math.PI * 2
      const y = height / 2
        + Math.sin(t * 6 + phase) * 34
        + Math.sin(t * 17 - phase * 2) * 12
        + Math.cos(t * 3 + phase) * 10
      points.push([x, y])
    }
    paths.push('M' + points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L'))
  }
  return svg(width, height, paths, 0.75)
}

// Campo: trama de ondas cruzadas que se repite en mosaico.
function campo() {
  const size = 240
  const paths = []
  for (const vertical of [false, true]) {
    for (let line = 0; line < 8; line++) {
      const offset = (line + 0.5) * (size / 8)
      const points = []
      for (let s = 0; s <= size; s += 2) {
        const t = (s / size) * Math.PI * 2
        const wave = Math.sin(t * 2 + line) * 9 + Math.sin(t * 6) * 3
        points.push(vertical ? [offset + wave, s] : [s, offset + wave])
      }
      paths.push('M' + points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L'))
    }
  }
  return svg(size, size, paths, 0.6)
}

for (const [name, content] of Object.entries({ roseta: roseta(), banda: banda(), campo: campo() })) {
  writeFileSync(join(out, `${name}.svg`), content)
  console.log(`${name}.svg`, `${(content.length / 1024).toFixed(1)} KB`)
}
