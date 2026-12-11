// Genera los seis grabados propios de la landing pública de Iusia (DESIGN.md §11.17, «La emisión v3»).
// Usa la misma clase calcográfica determinista (`Grabado`) que las viñetas de la app, pero escribe en una carpeta
// aparte (`src/assets/grabados/landing/`) para no alterar los tests ni el bundle principal.
//
// Uso (desde frontend/): node scripts/generar-landing.mjs
// Escribe en src/assets/grabados/landing/:
//   - balanza-pliego.svg (420 × 180): frontispicio con balanza, medallón guilloché y laureles («La cifra se dicta»).
//   - compas-escalas.svg (520 × 320): compás de precisión sobre arcos graduados («Oficial y judicial»).
//   - escudo-cifrado.svg (560 × 340): escudo con candado calcográfico sobre campo oval («Confidencialidad»).
//   - banda-emision.svg (960 × 28): cinta guilloché tejida para los cortes entre noche y papel.
//   - pluma-expediente.svg (380 × 120): cálamo y rúbrica sobre líneas de folio («Datos oficiales al día»).
//   - roseta-emision.svg (280 × 280): roseta de seguridad de 24 pétalos para rotación en capa GPU.

import { mkdirSync } from 'node:fs'
import { Grabado, campo, enPoligono, laurel, rayos } from './grabados/base.mjs'

const TAU = Math.PI * 2
mkdirSync(new URL('../src/assets/grabados/landing', import.meta.url), { recursive: true })

// ── 1. balanza-pliego.svg (420 × 180)
{
  const W = 420
  const H = 180
  const g = new Grabado(W, H)
  const cx = W / 2
  const cy = 78

  // Medallón guilloché detrás del fulcro
  const R = 32
  g.elipse('medio', cx, cy, R, R, { n: 48 })
  g.elipse('fino', cx, cy, R - 4.5, R - 4.5, { n: 44 })
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU
    g.elipse('fino', cx + 11 * Math.cos(a), cy + 11 * Math.sin(a), 12.5, 12.5, { n: 28 })
  }
  const solidoMedallon = (x, y) => Math.hypot(x - cx, y - cy) <= R + 3
  rayos(g, solidoMedallon, cx, cy, { rx: 64, ry: 48, ox: cx, oy: cy, paso: 6, desde: R + 5 })

  // Astil central y pedestal escalonado
  g.line('grueso', cx, 26, cx, 144)
  g.line('medio', cx - 3.5, 48, cx - 3.5, 140)
  g.line('medio', cx + 3.5, 48, cx + 3.5, 140)
  g.elipse('medio', cx, 22, 4.5, 4.5, { n: 20 })
  g.line('fino', cx, 11, cx, 17.5)
  g.poly('grueso', [[cx - 28, 144], [cx + 28, 144], [cx + 34, 151], [cx - 34, 151]], true)
  g.poly('medio', [[cx - 42, 151], [cx + 42, 151], [cx + 46, 159], [cx - 46, 159]], true)

  // Travesaño equilibrado con volutas en los extremos
  const yTrabe = 50
  g.curva('grueso', (t) => {
    const x = cx - 108 + 216 * t
    const arco = Math.sin(Math.PI * t) * 4.5
    return [x, yTrabe - arco]
  }, 48)
  g.curva('fino', (t) => [cx - 104 + 208 * t, yTrabe + 3 - Math.sin(Math.PI * t) * 2], 40)
  for (const s of [-1, 1]) {
    const px = cx + s * 102
    g.elipse('medio', px, yTrabe + 1, 3.2, 3.2, { n: 16 })
    // Cadenas y platillo
    g.line('fino', px, yTrabe + 4, px - 26, 108)
    g.line('fino', px, yTrabe + 4, px + 26, 108)
    g.line('fino', px, yTrabe + 4, px, 108)
    g.poly('medio', [[px - 31, 108], [px + 31, 108]], false)
    g.curva('grueso', (t) => [px - 30 + 60 * t, 108 + 11 * Math.sin(Math.PI * t)], 24)
    g.curva('fino', (t) => [px - 22 + 44 * t, 112 + 5 * Math.sin(Math.PI * t)], 18)
  }

  // Laureles simétricos abrazando la base
  for (const s of [-1, 1]) {
    laurel(
      g,
      (t) => [
        cx + s * (26 + 112 * t),
        156 - 24 * Math.sin(t * Math.PI * 0.68) - 20 * t * t,
      ],
      { hojas: 8, largo: 11.5, ancho: 2.7, abre: 0.78 },
    )
    // Filetes laterales que cierran la proporción de pliego
    g.line('medio', cx + s * 142, 84, cx + s * 200, 84)
    g.line('fino', cx + s * 148, 88.5, cx + s * 188, 88.5)
    g.elipse('fino', cx + s * 204, 84, 1.5, 1.5, { n: 8 })
  }

  g.save('landing/balanza-pliego.svg')
}

// ── 2. compas-escalas.svg (520 × 320)
{
  const W = 520
  const H = 320
  const g = new Grabado(W, H)
  const px = W / 2
  const py = 54

  // Arcos graduados concéntricos (escala de contraste normativo)
  const arcos = [
    { r: 148, desde: 0.24 * Math.PI, hasta: 0.76 * Math.PI, grosor: 'fino' },
    { r: 174, desde: 0.21 * Math.PI, hasta: 0.79 * Math.PI, grosor: 'medio' },
    { r: 212, desde: 0.18 * Math.PI, hasta: 0.82 * Math.PI, grosor: 'medio' },
    { r: 222, desde: 0.18 * Math.PI, hasta: 0.82 * Math.PI, grosor: 'fino' },
  ]
  for (const { r, desde, hasta, grosor } of arcos) {
    g.elipse(grosor, px, py, r, r, { desde, hasta, n: 64 })
  }

  // Marcas radiales de graduación en el arco exterior
  const angMin = 0.2 * Math.PI
  const angMax = 0.8 * Math.PI
  const pasos = 48
  for (let i = 0; i <= pasos; i++) {
    const a = angMin + ((angMax - angMin) * i) / pasos
    const mayor = i % 6 === 0
    const media = i % 3 === 0
    const r0 = mayor ? 196 : media ? 203 : 207
    const r1 = 212
    g.line(mayor ? 'medio' : 'fino', px + r0 * Math.cos(a), py + r0 * Math.sin(a), px + r1 * Math.cos(a), py + r1 * Math.sin(a))
  }

  // Arco micrométrico interior del compás
  g.elipse('medio', px, py, 96, 96, { desde: 0.34 * Math.PI, hasta: 0.66 * Math.PI, n: 32 })
  g.elipse('fino', px, py, 102, 102, { desde: 0.36 * Math.PI, hasta: 0.64 * Math.PI, n: 28 })
  // Tornillo micrométrico central en el arco
  g.elipse('medio', px, py + 99, 5.5, 5.5, { n: 20 })
  g.line('fino', px - 12, py + 99, px + 12, py + 99)

  // Cabeza y perilla superior del compás
  g.line('grueso', px, 14, px, 38)
  g.poly('medio', [[px - 7, 16], [px + 7, 16], [px + 5, 28], [px - 5, 28]], true)
  g.elipse('grueso', px, py, 15, 15, { n: 36 })
  g.elipse('medio', px, py, 8.5, 8.5, { n: 24 })
  g.elipse('fino', px, py, 3, 3, { n: 12 })

  // Dos patas de precisión con bisel y achurado interior
  for (const s of [-1, 1]) {
    const base = Math.PI / 2 - s * 0.34
    const ext = (dist, off) => [
      px + dist * Math.cos(base) - off * Math.sin(base),
      py + dist * Math.sin(base) + off * Math.cos(base),
    ]
    const pol = [
      ext(15, s * 9),
      ext(175, s * 6.5),
      ext(236, 0),
      ext(175, -s * 5),
      ext(15, -s * 7),
    ]
    g.poly('grueso', pol, true)
    // Nervadura central de la pata
    g.line('medio', ...ext(20, 0), ...ext(218, 0))
    // Remate de punta acerada
    g.line('fino', ...ext(185, s * 4.5), ...ext(185, -s * 4))
    // Líneas de achurado dentro del bisel exterior
    for (let d = 32; d <= 164; d += 12) {
      g.line('fino', ...ext(d, s * 1.5), ...ext(d + 5, s * 6.2))
    }
  }

  g.save('landing/compas-escalas.svg')
}

// ── 3. escudo-cifrado.svg (560 × 340)
{
  const W = 560
  const H = 340
  const g = new Grabado(W, H)
  const cx = W / 2
  const cy = H / 2 + 2

  // Contorno del escudo heráldico
  const escudo = [
    [cx - 88, 62],
    [cx, 48],
    [cx + 88, 62],
    [cx + 84, 178],
    [cx + 58, 240],
    [cx, 290],
    [cx - 58, 240],
    [cx - 84, 178],
  ]
  const escudoInt = [
    [cx - 76, 72],
    [cx, 60],
    [cx + 76, 72],
    [cx + 72, 174],
    [cx + 49, 230],
    [cx, 274],
    [cx - 49, 230],
    [cx - 72, 174],
  ]

  // Campo ovalado horizontal alrededor del escudo (se recorta fuera del polígono)
  const solidEscudo = (x, y) => enPoligono(x, y, escudo)
  campo(g, solidEscudo, cx, cy, 266, 152, { gap: 6.4, abre: 1.004, aire: 8 })

  g.poly('grueso', escudo, true)
  g.poly('medio', escudoInt, true)

  // Orla guilloché circular en el corazón del escudo
  const rOrla = 58
  g.elipse('fino', cx, 168, rOrla, rOrla, { n: 48 })
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU
    g.elipse('fino', cx + 44 * Math.cos(a), 168 + 44 * Math.sin(a), 7, 7, { n: 20 })
  }

  // Candado calcográfico dentro de la orla
  // Arco del candado
  g.elipse('grueso', cx, 150, 17, 20, { desde: Math.PI, hasta: TAU, n: 28 })
  g.elipse('medio', cx, 150, 11.5, 14, { desde: Math.PI, hasta: TAU, n: 24 })
  g.line('grueso', cx - 17, 150, cx - 17, 162)
  g.line('grueso', cx + 17, 150, cx + 17, 162)
  g.line('medio', cx - 11.5, 150, cx - 11.5, 162)
  g.line('medio', cx + 11.5, 150, cx + 11.5, 162)

  // Cuerpo del candado + cerradura + achurado fino
  const cuerpo = [[cx - 28, 162], [cx + 28, 162], [cx + 28, 204], [cx - 28, 204]]
  g.poly('grueso', cuerpo, true)
  g.poly('fino', [[cx - 23, 167], [cx + 23, 167], [cx + 23, 199], [cx - 23, 199]], true)
  g.elipse('medio', cx, 179, 4.8, 4.8, { n: 16 })
  g.poly('medio', [[cx - 2.6, 183], [cx + 2.6, 183], [cx + 4.2, 193], [cx - 4.2, 193]], true)
  for (let y = 171; y <= 195; y += 4.5) {
    g.line('fino', cx - 21, y, cx - 8, y)
    g.line('fino', cx + 8, y, cx + 21, y)
  }

  // Remate superior del escudo
  g.line('fino', cx - 18, 42, cx + 18, 42)
  g.elipse('medio', cx, 36, 4, 4, { n: 16 })

  g.save('landing/escudo-cifrado.svg')
}

// ── 4. banda-emision.svg (960 × 28)
{
  const W = 960
  const H = 28
  const g = new Grabado(W, H)
  const cy = H / 2

  // Filetes superior e inferior
  g.line('medio', 8, 2.5, W - 8, 2.5)
  g.line('medio', 8, H - 2.5, W - 8, H - 2.5)

  // Tres ondas entrelazadas continuas (12 períodos de 80 px)
  for (let k = 0; k < 3; k++) {
    g.curva(
      k === 0 ? 'medio' : 'fino',
      (t) => {
        const x = 12 + (W - 24) * t
        const y = cy + 7.2 * Math.sin((TAU * x) / 80 + (k * TAU) / 3)
        return [x, y]
      },
      260,
    )
  }

  // Tres medallones de registro distribuidos en la banda
  for (const mx of [160, 480, 800]) {
    const r = mx === 480 ? 10 : 7.5
    g.elipse('medio', mx, cy, r, r, { n: 28 })
    g.elipse('fino', mx, cy, r * 0.45, r * 0.45, { n: 16 })
  }

  g.save('landing/banda-emision.svg')
}

// ── 5. pluma-expediente.svg (380 × 120)
{
  const W = 380
  const H = 120
  const g = new Grabado(W, H)

  // Líneas de folio horizontales con aire junto al cuerpo de la pluma
  for (let i = 0; i < 6; i++) {
    const y = 26 + i * 14
    const xFin = i === 5 ? 258 : 340
    g.line('fino', 32, y, xFin, y)
  }

  // Rúbrica calcográfica fluida que nace en la punta de la pluma (x=136, y=96)
  g.curva(
    'medio',
    (t) => {
      const x = 136 + 198 * t
      const onda = Math.sin(t * Math.PI * 2.4) * 6.5 * (1 - t * 0.65)
      return [x, 96 - 10 * Math.sin(Math.PI * t) + onda]
    },
    72,
  )

  // Cálamo / plumín inclinado hacia arriba a la derecha
  const tip = [136, 94]
  const eje = 0.72 // ~41° hacia arriba-derecha
  const pt = (d, n = 0) => [
    tip[0] + d * Math.cos(eje) - n * Math.sin(eje),
    tip[1] - d * Math.sin(eje) - n * Math.cos(eje),
  ]

  // Plumín metálico con hendidura y orificio respiradero
  g.poly('grueso', [pt(0, 0), pt(28, -9), pt(40, -5), pt(40, 5), pt(28, 9)], true)
  g.line('medio', ...pt(0, 0), ...pt(21, 0))
  g.elipse('medio', ...pt(23, 0), 2.5, 2.5, { n: 12 })

  // Collarín y cuerpo ahusado con achurado fino
  g.poly('medio', [pt(40, -7.5), pt(48, -8), pt(48, 8), pt(40, 7.5)], true)
  g.poly('grueso', [pt(48, -7.5), pt(148, -4.5), pt(164, 0), pt(148, 4.5), pt(48, 7.5)], true)
  for (let d = 58; d <= 138; d += 9) {
    const ancho = 6.2 - ((d - 48) / 100) * 2.4
    g.line('fino', ...pt(d, -ancho), ...pt(d + 5, ancho))
  }

  g.save('landing/pluma-expediente.svg')
}

// ── 6. roseta-emision.svg (280 × 280)
{
  const W = 280
  const H = 280
  const g = new Grabado(W, H)
  const cx = W / 2
  const cy = H / 2

  // Anillos exteriores concéntricos con corona punteada
  g.elipse('medio', cx, cy, 130, 130, { n: 72 })
  g.elipse('fino', cx, cy, 123, 123, { n: 72 })
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * TAU
    g.line('fino', cx + 114 * Math.cos(a), cy + 114 * Math.sin(a), cx + 121 * Math.cos(a), cy + 121 * Math.sin(a))
  }

  // Corona de 24 pétalos guilloché entrelazados
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * TAU
    g.elipse('fino', cx + 52 * Math.cos(a), cy + 52 * Math.sin(a), 54, 18, { giro: a, n: 36 })
  }

  // Centro con estrella / roseta interior de 12 lóbulos
  g.elipse('medio', cx, cy, 36, 36, { n: 48 })
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU
    g.elipse('fino', cx + 14 * Math.cos(a), cy + 14 * Math.sin(a), 14, 14, { n: 24 })
  }
  g.elipse('medio', cx, cy, 8, 8, { n: 20 })

  g.save('landing/roseta-emision.svg')
}
