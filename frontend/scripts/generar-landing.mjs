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
//
// Y las piezas del sitio «La lámina viva» (frontend/sitio/DESIGN.md §6), que se construyen por fases como el palacio
// del acceso: un módulo `.ts` con la obra (se pide con import() cuando la pieza se acerca a la vista) y un `.svg`
// quieto con el dibujo terminado, para cuando no hay JavaScript.
//   - columna-laurel (600 × 640): la columna de la marca entre dos ramas de laurel, con rayos y el aro de guilloché.
//   - lamina-carga, lamina-calculo, lamina-sentencia y lamina-entrega (480 × 360): los cuatro pasos de «Cómo funciona».
//   - banda-normas.svg (120 × 40): la máscara de la franja de microimpresión, que se repite a lo ancho.

import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Grabado, campo, enPoligono, laurel, rayos } from './grabados/base.mjs'

const TAU = Math.PI * 2
mkdirSync(new URL('../src/assets/grabados/landing', import.meta.url), { recursive: true })

// ── 1. balanza-pliego movida debajo como obra por fases (`guardarPieza`) ────────────────────────────────────

// ── 2. compas-escalas.svg (520 × 320): díptico «Oficial y judicial, lado a lado» con reloj de arena
{
  const W = 520
  const H = 320
  const g = new Grabado(W, H)

  // Pliego izquierdo: «Oficial» (decreto/tabla de borde recto)
  g.rect('grueso', 42, 58, 198, 264)
  g.rect('fino', 50, 66, 190, 256)
  g.line('medio', 50, 92, 190, 92)
  g.line('fino', 50, 97, 190, 97)
  // Emblema oficial en cabecera (rombo con centro)
  g.poly('medio', [[120, 72], [128, 79], [120, 86], [112, 79]], true)
  g.elipse('fino', 120, 79, 2.2, 2.2, { n: 12 })
  // 7 renglones normativos tabulados
  for (let i = 0; i < 7; i++) {
    const y = 116 + i * 18
    const fin = i === 6 ? 142 : i % 2 === 0 ? 176 : 162
    g.line(i === 0 ? 'medio' : 'fino', 62, y, fin, y)
  }
  // Borde de achurado fino al pie del pliego oficial
  g.hatch('fino', (x, y) => x >= 56 && x <= 184 && y >= 238 && y <= 250, 56, 184, 238, 250, 4.5)

  // Pliego derecho: «Judicial» (fallo con frontón neoclásico y sello lacrado)
  const arco = Array.from({ length: 25 }, (_, i) => {
    const t = i / 24
    return [322 + 156 * t, 58 - 26 * Math.sin(Math.PI * t)]
  })
  const arcoInt = Array.from({ length: 21 }, (_, i) => {
    const t = i / 20
    return [330 + 140 * t, 64 - 20 * Math.sin(Math.PI * t)]
  })
  g.poly('grueso', [[322, 58], ...arco, [478, 58], [478, 264], [322, 264]], true)
  g.poly('fino', [[330, 66], ...arcoInt, [470, 66], [470, 256], [330, 256]], true)
  g.line('medio', 330, 92, 470, 92)
  g.line('fino', 330, 97, 470, 97)
  // 7 renglones del fallo judicial
  for (let i = 0; i < 7; i++) {
    const y = 116 + i * 18
    const fin = i >= 5 ? 416 : i % 2 === 0 ? 454 : 440
    g.line(i === 0 ? 'medio' : 'fino', 344, y, fin, y)
  }
  // Sello circular de sentencia al pie derecho
  g.elipse('medio', 442, 234, 14, 14, { n: 28 })
  g.elipse('fino', 442, 234, 9.5, 9.5, { n: 20 })
  g.elipse('fino', 442, 234, 3, 3, { n: 12 })

  // Reloj de arena clásico en el centro (movilidad mes a mes e intereses)
  const cx = 260
  const cy = 160
  g.rect('grueso', cx - 34, 90, cx + 34, 98)
  g.rect('grueso', cx - 34, 222, cx + 34, 230)
  g.line('fino', cx - 28, 100, cx - 28, 220)
  g.line('fino', cx + 28, 100, cx + 28, 220)
  // Ampollas simétricas unidas en el cuello (cx, cy)
  for (const s of [-1, 1]) {
    g.curva('medio', (t) => {
      const y = 98 + 124 * t
      const ancho = 23 * Math.cos(Math.PI * t) ** 2 * (1 - 0.12 * Math.sin(Math.PI * t))
      const a = 3 + 20 * Math.abs(Math.cos(Math.PI * t)) ** 1.35
      return [cx + s * Math.max(a, Math.abs(ancho)), y]
    }, 44)
  }
  // Arena superior, hilo central y montículo inferior
  g.line('fino', cx - 14, 134, cx + 14, 134)
  g.line('fino', cx, 136, cx, 218)
  g.curva('fino', (t) => [cx - 20 + 40 * t, 220 - 18 * Math.sin(Math.PI * t)], 20)
  g.hatch('fino', (x, y) => y > 205 && y < 220 && Math.abs(x - cx) < (y - 202) * 1.15, cx - 20, cx + 20, 205, 220, 3.8)

  // Flechas bidireccionales de contraste (lado a lado)
  for (const yFlecha of [132, 188]) {
    g.line('medio', 206, yFlecha, 226, yFlecha)
    g.poly('fino', [[211, yFlecha - 3.5], [206, yFlecha], [211, yFlecha + 3.5]])
    g.line('medio', 294, yFlecha, 314, yFlecha)
    g.poly('fino', [[309, yFlecha - 3.5], [314, yFlecha], [309, yFlecha + 3.5]])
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

// ── Las piezas del sitio: obras por fases ────────────────────────────────────────────────────────────────────────

const ORIGEN = 'scripts/generar-landing.mjs'
const rutaObra = (nombre) => fileURLToPath(new URL(`../src/assets/grabados/landing/${nombre}.ts`, import.meta.url))

/** Guarda la pieza dos veces: la obra por fases (`.ts`) y el dibujo terminado (`.svg`). */
function guardarPieza(g, archivo, nombre) {
  g.saveObra(rutaObra(archivo), nombre, { origen: ORIGEN })
  g.save(`landing/${archivo}.svg`)
}

/** Las rutas de la roseta de guilloché de la marca (src/assets/guilloche/roseta.svg, 400 × 400), como puntos. */
function rutasDeRoseta() {
  const svg = readFileSync(new URL('../src/assets/guilloche/roseta.svg', import.meta.url), 'utf8')
  return [...svg.matchAll(/\sd="([^"]+)"/g)].map(([, d]) =>
    [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]))
}

/** Un punto de la curva de Bézier cuadrática p0 → p1 → p2. */
const bezier = (p0, p1, p2) => (t) => [
  (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
  (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1],
]

/** La distancia mínima de (x, y) a una polilínea muestreada. */
function cercaDe(puntos, distancia) {
  return (x, y) => puntos.some(([px, py]) => Math.hypot(x - px, y - py) < distancia)
}

/**
 * Una rama de laurel con hojas lanceoladas (las de `laurel` en base.mjs son rombos, que a este tamaño se ven como
 * banderines): cada hoja es un contorno cerrado de lados curvos, en pares a lo largo del tallo y de abajo hacia arriba.
 */
function ramaDeLaurel(g, f, { hojas, largo, ancho, abre, oculto }) {
  const n = hojas * 3
  const tallo = Array.from({ length: n + 1 }, (_, i) => f(i / n))
  g.trazo('medio', tallo, oculto)
  for (let i = 3; i <= n; i += 3) {
    const [x, y] = tallo[i]
    const [px, py] = tallo[i - 1]
    const rumbo = Math.atan2(y - py, x - px)
    const escala = 1 - (i / n) * 0.4
    for (const lado of [-1, 1]) {
      const a = rumbo + lado * abre
      const [ux, uy] = [Math.cos(a), Math.sin(a)]
      const [nx, ny] = [-uy, ux]
      const contorno = []
      for (const borde of [1, -1]) {
        for (let k = 0; k <= 8; k++) {
          const t = borde === 1 ? k / 8 : 1 - k / 8
          const semi = ancho * escala * Math.sin(Math.PI * t) ** 0.8 * (1 - 0.35 * t)
          contorno.push([x + ux * largo * escala * t + borde * nx * semi, y + uy * largo * escala * t + borde * ny * semi])
        }
      }
      g.trazo('medio', contorno, oculto, true)
    }
  }
}

/** Las cuatro esquinas de un rectángulo de `w × h` centrado en (cx, cy) y girado `grados`. */
function rectGirado(cx, cy, w, h, grados) {
  const a = (grados * Math.PI) / 180
  const [c, s] = [Math.cos(a), Math.sin(a)]
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c])
}

/** Un punto en las coordenadas de una hoja girada: (u, v) desde su esquina superior izquierda. */
function enHoja(cx, cy, w, h, grados) {
  const a = (grados * Math.PI) / 180
  const [c, s] = [Math.cos(a), Math.sin(a)]
  return (u, v) => {
    const [x, y] = [u - w / 2, v - h / 2]
    return [cx + x * c - y * s, cy + x * s + y * c]
  }
}

// ── 6b. balanza-pliego (420 × 180): obra por fases estilo ObraGrabada («La cifra se dicta») ─────────────────────
{
  const W = 420
  const H = 180
  const g = new Grabado(W, H)
  const cx = W / 2
  const cy = 78
  const R = 32
  const yTrabe = 50

  // 1. Guías de trazado del dibujante (quedan tenues)
  g.fase('guias', 0, 0.32, { guia: true, soloObra: true })
  g.line('fino', cx, 6, cx, 168)
  g.line('fino', 84, yTrabe, 336, yTrabe)
  g.line('fino', 124, 159, 296, 159)
  g.elipse('fino', cx, cy, R, R, { n: 48 })

  // 2. Contorno exterior calcográfico con esquinas ochavadas (sin laureles)
  g.fase('contorno', 0.15, 0.48, { tinta: 'violeta' })
  const marco = (m, c) => [
    [m + c, m], [W - m - c, m], [W - m, m + c],
    [W - m, H - m - c], [W - m - c, H - m], [m + c, H - m],
    [m, H - m - c], [m, m + c],
  ]
  g.poly('medio', marco(14, 12), true)
  g.poly('fino', marco(20, 9), true)
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const vx = sx < 0 ? 22 : W - 22
      const vy = sy < 0 ? 22 : H - 22
      g.line('fino', vx, vy, vx + sx * 8, vy + sy * 8)
    }
  }

  // 3. Astil central y pedestal escalonado (tinta base)
  g.fase('pedestal', 0.35, 0.45)
  g.line('grueso', cx, 26, cx, 144)
  g.line('medio', cx - 3.5, 48, cx - 3.5, 140)
  g.line('medio', cx + 3.5, 48, cx + 3.5, 140)
  g.elipse('medio', cx, 22, 4.5, 4.5, { n: 20 })
  g.line('fino', cx, 11, cx, 17.5)
  g.poly('grueso', [[cx - 28, 144], [cx + 28, 144], [cx + 34, 151], [cx - 34, 151]], true)
  g.poly('medio', [[cx - 42, 151], [cx + 42, 151], [cx + 46, 159], [cx - 46, 159]], true)

  // 4. Medallón guilloché detrás del fulcro (violeta armónico)
  g.fase('medallon', 0.7, 0.45, { tinta: 'violeta' })
  g.elipse('medio', cx, cy, R, R, { n: 48 })
  g.elipse('fino', cx, cy, R - 4.5, R - 4.5, { n: 44 })
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU
    g.elipse('fino', cx + 11 * Math.cos(a), cy + 11 * Math.sin(a), 12.5, 12.5, { n: 28 })
  }

  // 5. Rayos de gloria con destello de cometa (violeta armónico)
  g.fase('rayos', 1.0, 0.5, { luz: true, tinta: 'violeta' })
  const solidoMedallon = (x, y) => Math.hypot(x - cx, y - cy) <= R + 3
  rayos(g, solidoMedallon, cx, cy, { rx: 64, ry: 48, ox: cx, oy: cy, paso: 6, desde: R + 5 })

  // 6. Travesaño móvil con sus anillas de pivote (dorado equilibrado)
  g.fase('travesano', 1.25, 0.45, { tinta: 'oro' })
  g.curva('grueso', (t) => {
    const x = cx - 108 + 216 * t
    const arco = Math.sin(Math.PI * t) * 4.5
    return [x, yTrabe - arco]
  }, 48)
  g.curva('fino', (t) => [cx - 104 + 208 * t, yTrabe + 3 - Math.sin(Math.PI * t) * 2], 40)
  for (const s of [-1, 1]) {
    g.elipse('medio', cx + s * 102, yTrabe + 1, 3.2, 3.2, { n: 16 })
  }

  // 7 y 8. Plataformas de pesaje izquierda y derecha independientes (dorado)
  for (const [id, s] of [['platillo-izq', -1], ['platillo-der', 1]]) {
    g.fase(id, 1.5, 0.48, { tinta: 'oro' })
    const px = cx + s * 102
    g.line('fino', px, yTrabe + 4, px - 26, 108)
    g.line('fino', px, yTrabe + 4, px + 26, 108)
    g.line('fino', px, yTrabe + 4, px, 108)
    g.poly('medio', [[px - 31, 108], [px + 31, 108]], false)
    g.curva('grueso', (t) => [px - 30 + 60 * t, 108 + 11 * Math.sin(Math.PI * t)], 24)
    g.curva('fino', (t) => [px - 22 + 44 * t, 112 + 5 * Math.sin(Math.PI * t)], 18)
  }

  guardarPieza(g, 'balanza-pliego', 'BALANZA_PLIEGO')
}

// ── 7. columna-laurel (600 × 640): el héroe ──────────────────────────────────────────────────────────────────
{
  const W = 600
  const H = 640
  const cx = 300
  const g = new Grabado(W, H)

  /** La mitad del ancho de la columna a la altura `y` (ábaco, equino, collarino, fuste con éntasis, basa y plinto). */
  function semiancho(y) {
    if (y < 168 || y > 592) return -1
    if (y <= 194) return 104
    if (y <= 222) return 92 - 28 * Math.sin(((y - 194) / 28) * (Math.PI / 2))
    if (y <= 232) return 64
    if (y <= 516) return 58 + 8 * ((y - 232) / 284)
    if (y <= 534) return 90
    if (y <= 546) return 82
    if (y <= 566) return 100
    return 112
  }
  const enColumna = (x, y) => Math.abs(x - cx) <= semiancho(y)
  const SOL = { x: cx, y: 181 }

  /**
   * Doble hélice de laurel griego clásico rodeando el pilar desde la basa hasta el capitel.
   * `cos(theta)` indica profundidad: positivo adelante del fuste, negativo detrás del mármol.
   */
  function radioEnvolvente(y) {
    const base = semiancho(y)
    return (base > 0 ? base : 66) + 13
  }
  const helices = [
    { id: 'laurel-izq', fase0: -0.48 * Math.PI, giro: 2.25 * Math.PI },
    { id: 'laurel-der', fase0: 0.56 * Math.PI, giro: -2.25 * Math.PI },
  ]
  function puntoHelice(h, t) {
    const theta = h.fase0 + h.giro * t
    const yBase = 574 - 348 * t
    const y = yBase + 7 * Math.cos(theta)
    const r = radioEnvolvente(y)
    const x = cx + r * Math.sin(theta)
    const z = Math.cos(theta)
    return { x, y, z, theta }
  }

  // Muestreo previo para recortar detrás de la columna y cortar las estrías detrás del laurel frontal.
  const puntosLaurelTodos = []
  const puntosLaurelFrente = []
  for (const h of helices) {
    const n = 120
    for (let i = 0; i <= n; i++) {
      const p = puntoHelice(h, i / n)
      puntosLaurelTodos.push([p.x, p.y])
      if (p.z >= -0.05) puntosLaurelFrente.push([p.x, p.y])
    }
  }
  const enLaurel = cercaDe(puntosLaurelTodos, 22)
  const enLaurelFrente = cercaDe(puntosLaurelFrente, 12)

  // Guías del dibujante: el eje, la línea de tierra, el ábaco y el círculo del aro. Quedan tenues.
  g.fase('guias', 0, 0.45, { guia: true, soloObra: true })
  g.line('fino', cx, 132, cx, 616)
  g.line('fino', 150, 592, 450, 592)
  g.line('fino', 170, 168, 430, 168)
  g.elipse('fino', SOL.x, SOL.y, 145, 145, { n: 96 })

  // La basa: plinto, dos toros y la escocia.
  g.fase('basa', 0.32, 0.62)
  g.rect('grueso', cx - 112, 566, cx + 112, 592)
  for (const [mitad, y1, y2, radio] of [[100, 546, 566, 10], [90, 516, 534, 9]]) {
    g.line('medio', cx - mitad + radio, y1, cx + mitad - radio, y1)
    g.line('medio', cx - mitad + radio, y2, cx + mitad - radio, y2)
    g.elipse('medio', cx - mitad + radio, (y1 + y2) / 2, radio, (y2 - y1) / 2, { desde: Math.PI / 2, hasta: (Math.PI * 3) / 2 })
    g.elipse('medio', cx + mitad - radio, (y1 + y2) / 2, radio, (y2 - y1) / 2, { desde: -Math.PI / 2, hasta: Math.PI / 2 })
  }
  g.curva('medio', (t) => [cx - 82 + 164 * t, 540 + 3 * Math.sin(Math.PI * t)], 24)
  g.hatch('fino', (x, y) => x > cx + 8 && enColumna(x, y) && Math.abs(x - cx) < semiancho(y) - 3 && !enLaurelFrente(x, y), cx, cx + 112, 520, 590, 4.2)

  // El fuste: los cantos y las estrías recortadas detrás de las enredaderas frontales para lograr relieve 3D.
  g.fase('fuste', 0.82, 0.92)
  g.trazo('grueso', Array.from({ length: 40 }, (_, i) => { const t = i / 39; return [cx - 58 - 8 * t, 232 + 284 * t] }), enLaurelFrente)
  g.trazo('grueso', Array.from({ length: 40 }, (_, i) => { const t = i / 39; return [cx + 58 + 8 * t, 232 + 284 * t] }), enLaurelFrente)
  for (let k = 1; k <= 7; k++) {
    const u = k / 8
    g.trazo('medio', Array.from({ length: 40 }, (_, i) => {
      const t = i / 39
      return [cx - 58 + 116 * u + (-8 + 16 * u) * t, 238 + 272 * t]
    }), enLaurelFrente)
  }
  g.vhatch('fino', (x, y) => y > 236 && y < 512 && x > cx + 26 && Math.abs(x - cx) < semiancho(y) - 4 && !enLaurelFrente(x, y), cx + 26, cx + 66, 236, 512, 4.6)

  // El capitel: collarino, equino curvo y ábaco.
  g.fase('capitel', 1.6, 0.7)
  for (const y of [222, 227, 232]) g.line(y === 222 ? 'medio' : 'fino', cx - 64, y, cx + 64, y)
  for (const lado of [-1, 1]) g.curva('medio', (t) => [cx + lado * (92 - 28 * Math.sin(t * (Math.PI / 2))), 194 + 28 * t], 16)
  g.rect('grueso', cx - 104, 168, cx + 104, 194)
  g.line('fino', cx - 98, 174, cx + 98, 174)
  g.hatch('fino', (x, y) => x > cx + 20 && y > 177 && y < 192 && x < cx + 101, cx + 20, cx + 101, 178, 192, 3.6)
  g.dhatch('fino', (x, y) => y > 196 && y < 220 && x > cx + 10 && Math.abs(x - cx) < semiancho(y) - 3, cx, cx + 92, 195, 221, 4.4, -0.9)

  // Los laureles griegos en pátina clásica: envuelven la columna en doble hélice, con nervadura y bayas.
  helices.forEach((h) => {
    g.fase(h.id, 2.0, 0.85, { tinta: 'laurel' })
    const n = 96
    const pts = Array.from({ length: n + 1 }, (_, i) => puntoHelice(h, i / n))
    // Dibujar tramos del tallo según profundidad (delante vs. detrás del mármol)
    let tramo = []
    let frenteActual = pts[0].z >= -0.05
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]
      const esFrente = p.z >= -0.05
      if (esFrente !== frenteActual) {
        tramo.push([p.x, p.y])
        g.trazo('medio', tramo, frenteActual ? undefined : enColumna)
        tramo = [[p.x, p.y]]
        frenteActual = esFrente
      } else {
        tramo.push([p.x, p.y])
      }
    }
    if (tramo.length > 1) g.trazo('medio', tramo, frenteActual ? undefined : enColumna)

    // Pares de hojas lanceoladas con nervadura central y bayas griegas
    const hojas = 17
    for (let j = 1; j <= hojas; j++) {
      const idx = Math.round((j / (hojas + 0.5)) * (n - 4)) + 2
      const p = pts[idx]
      const prev = pts[idx - 1]
      const rumbo = Math.atan2(p.y - prev.y, p.x - prev.x)
      const oculto = p.z >= -0.05 ? undefined : enColumna
      const escala = 0.94 - (j / hojas) * 0.28
      const largo = 25 * escala
      const ancho = 5.4 * escala
      for (const lado of [-1, 1]) {
        const a = rumbo + lado * 0.56
        const [ux, uy] = [Math.cos(a), Math.sin(a)]
        const [nx, ny] = [-uy, ux]
        const contorno = []
        for (const borde of [1, -1]) {
          for (let k = 0; k <= 7; k++) {
            const t = borde === 1 ? k / 7 : 1 - k / 7
            const semi = ancho * Math.sin(Math.PI * t) ** 0.78 * (1 - 0.32 * t)
            contorno.push([p.x + ux * largo * t + borde * nx * semi, p.y + uy * largo * t + borde * ny * semi])
          }
        }
        g.trazo('medio', contorno, oculto, true)
        g.trazo('fino', [[p.x + ux * 2, p.y + uy * 2], [p.x + ux * largo * 0.78, p.y + uy * largo * 0.78]], oculto)
      }
      if (j % 3 === 1 && p.z >= 0) {
        const bAng = rumbo + (j % 2 ? 0.28 : -0.28)
        g.elipse('fino', p.x + Math.cos(bAng) * 7, p.y + Math.sin(bAng) * 7, 2.2, 2.2, { n: 12 })
      }
    }
  })

  // Los rayos detrás del capitel, en violeta-índigo armónico con la marca.
  g.fase('rayos', 2.45, 0.66, { luz: true, tinta: 'violeta' })
  for (let grados = 196, i = 0; grados <= 344; grados += 4, i += 1) {
    const a = (grados * Math.PI) / 180
    const [desde, hasta] = [152, i % 2 ? 184 : 238]
    const puntos = Array.from({ length: 30 }, (_, k) => {
      const r = desde + ((hasta - desde) * k) / 29
      return [SOL.x + r * Math.cos(a), SOL.y + r * Math.sin(a)]
    })
    g.trazo('fino', puntos, (x, y) => y < 4 || enLaurel(x, y) || enColumna(x, y))
  }

  // El aro de guilloché detrás del capitel (primera línea de aros en tono dorado equilibrado).
  g.fase('aro', 2.8, 0.45, { tinta: 'oro' })
  const fueraDeLaColumna = (x, y) => enColumna(x, y) || enLaurel(x, y)
  for (const ruta of rutasDeRoseta().slice(4)) {
    const puntos = ruta.filter((_, i) => i % 2 === 0).map(([x, y]) => [SOL.x + (x - 200) * 1.02, SOL.y + (y - 200) * 1.02])
    g.trazo('fino', puntos, fueraDeLaColumna, true)
  }
  g.elipse('fino', SOL.x, SOL.y, 88, 88, { n: 96, oculto: fueraDeLaColumna })
  g.elipse('fino', SOL.x, SOL.y, 145, 145, { n: 120, oculto: fueraDeLaColumna })

  guardarPieza(g, 'columna-laurel', 'COLUMNA_LAUREL')
}

// ── 8. lamina-carga (480 × 360): un legajo abierto con la Historia Laboral y la pluma ─────────────────────────
{
  const g = new Grabado(480, 360)
  const tapaIzq = [[36, 96], [232, 110], [236, 318], [44, 300]]
  const tapaDer = [[248, 110], [444, 96], [436, 300], [244, 318]]
  const hoja = [[262, 124], [424, 112], [418, 292], [258, 302]]
  const enHojaDer = (x, y) => enPoligono(x, y, hoja)
  // La pluma: de la punta (sobre la hoja) al extremo de las barbas.
  const punta = [302, 262]
  const cabo = [454, 56]
  const largo = Math.hypot(cabo[0] - punta[0], cabo[1] - punta[1])
  const [ux, uy] = [(cabo[0] - punta[0]) / largo, (cabo[1] - punta[1]) / largo]
  const [nx, ny] = [-uy, ux]
  const enPluma = (x, y) => {
    const [dx, dy] = [x - punta[0], y - punta[1]]
    const s = dx * ux + dy * uy
    const d = Math.abs(dx * nx + dy * ny)
    return s > -4 && s < largo + 4 && d < (s > largo * 0.32 ? 24 * Math.sin(Math.PI * ((s - largo * 0.32) / (largo * 0.68))) + 4 : 5)
  }

  g.fase('guias', 0, 0.25, { guia: true, soloObra: true })
  g.line('fino', 24, 330, 456, 330)
  g.line('fino', 240, 80, 240, 336)

  g.fase('legajo', 0.08, 0.5)
  g.poly('grueso', tapaIzq, true)
  g.poly('grueso', tapaDer, true)
  g.line('grueso', 240, 104, 240, 322)
  g.line('medio', 44, 306, 236, 324)
  g.line('medio', 244, 324, 436, 306)
  g.poly('medio', [[382, 99], [388, 84], [426, 82], [432, 97]])
  // La hoja de abajo, en la tapa izquierda, con su clip.
  for (let i = 0; i < 10; i++) {
    const y = 132 + i * 16
    g.line('fino', 62, y, i % 3 === 2 ? 168 : 214, y + 1.3 * (i % 3 === 2 ? 106 : 152) / 14)
  }
  g.poly('medio', [[70, 92], [70, 124], [84, 124], [84, 100], [76, 100], [76, 118]])

  g.fase('historia', 0.45, 0.58)
  g.poly('medio', hoja, true)
  g.line('medio', 276, 140, 398, 131)
  g.line('fino', 276, 149, 352, 144)
  for (let i = 0; i < 9; i++) {
    const y = 168 + i * 14.5
    const pendiente = -8 / 138
    for (const [a, b] of [[274, 302], [310, 372], [380, 410]]) {
      g.trazo('fino', [[a, y + (a - 274) * pendiente], [b, y + (b - 274) * pendiente]], enPluma)
    }
  }

  g.fase('pluma', 0.86, 0.5)
  g.line('medio', ...punta, ...cabo)
  const borde = (lado) => Array.from({ length: 24 }, (_, k) => {
    const s = largo * (0.32 + (0.68 * k) / 23)
    const ancho = 24 * Math.sin(Math.PI * ((s - largo * 0.32) / (largo * 0.68)))
    return [punta[0] + ux * s + lado * nx * ancho, punta[1] + uy * s + lado * ny * ancho]
  })
  g.poly('medio', borde(1))
  g.poly('medio', borde(-1))
  for (let k = 1; k < 18; k++) {
    const s = largo * (0.34 + (0.64 * k) / 18)
    const ancho = 22 * Math.sin(Math.PI * ((s - largo * 0.32) / (largo * 0.68)))
    for (const lado of [-1, 1]) {
      g.line('fino', punta[0] + ux * s, punta[1] + uy * s, punta[0] + ux * (s - 9) + lado * nx * ancho, punta[1] + uy * (s - 9) + lado * ny * ancho)
    }
  }
  g.poly('medio', [[punta[0] - 4 * nx, punta[1] - 4 * ny], punta, [punta[0] + 4 * nx, punta[1] + 4 * ny]])
  g.elipse('fino', punta[0] - 5, punta[1] + 9, 3.4, 2.2)

  g.fase('sombra', 1.0, 0.6)
  g.dhatch('fino', (x, y) => enPoligono(x, y, tapaDer) && !enHojaDer(x, y) && !enPluma(x, y), 244, 444, 96, 318, 5.2, -0.62)
  g.dhatch('fino', (x, y) => enPoligono(x, y, [[44, 306], [236, 324], [244, 324], [436, 306], [440, 318], [244, 338], [236, 338], [40, 318]]), 36, 444, 300, 340, 4, -0.2)

  guardarPieza(g, 'lamina-carga', 'LAMINA_CARGA')
}

// ── 9. lamina-calculo (480 × 360): la balanza con tres pesas, PBU, PC y PAP ─────────────────────────────────
{
  const g = new Grabado(480, 360)
  const cx = 240
  const izq = 96
  const der = 384

  g.fase('guias', 0, 0.25, { guia: true, soloObra: true })
  g.line('fino', cx, 60, cx, 330)
  g.line('fino', 56, 98, 424, 98)

  g.fase('pie', 0.08, 0.42)
  g.poly('grueso', [[176, 324], [304, 324], [292, 308], [188, 308]], true)
  g.poly('medio', [[198, 308], [282, 308], [274, 294], [206, 294]], true)
  g.line('grueso', cx - 7, 104, cx - 7, 294)
  g.line('grueso', cx + 7, 104, cx + 7, 294)
  g.elipse('medio', cx, 82, 11, 11)
  g.line('fino', cx, 62, cx, 71)
  g.vhatch('fino', (x, y) => x > cx + 1 && x < cx + 6 && y > 108 && y < 292, cx + 2, cx + 6, 108, 292, 2.6)

  g.fase('brazo', 0.3, 0.36)
  g.curva('grueso', (t) => [izq - 6 + (der - izq + 12) * t, 98 - 4 * Math.sin(Math.PI * t)], 40)
  g.elipse('medio', cx, 96, 6, 6)
  g.elipse('medio', izq, 102, 4.5, 4.5)
  g.elipse('medio', der, 102, 4.5, 4.5)

  g.fase('platillos', 0.5, 0.42)
  for (const x of [izq, der]) {
    g.line('fino', x, 106, x - 44, 220)
    g.line('fino', x, 106, x + 44, 220)
    g.line('medio', x - 50, 220, x + 50, 220)
    g.curva('grueso', (t) => [x - 50 + 100 * t, 220 + 13 * Math.sin(Math.PI * t)], 24)
  }

  // Las tres pesas, de a una: la PAP abajo, la PC y la PBU arriba.
  const pesas = [
    ['pesa-pap', [[izq - 32, 218], [izq + 32, 218], [izq + 25, 186], [izq - 25, 186]]],
    ['pesa-pc', [[izq - 22, 186], [izq + 22, 186], [izq + 17, 162], [izq - 17, 162]]],
    ['pesa-pbu', [[izq - 15, 162], [izq + 15, 162], [izq + 11, 145], [izq - 11, 145]]],
  ]
  pesas.forEach(([id, forma], i) => {
    g.fase(id, 0.78 + i * 0.16, 0.32)
    g.poly('grueso', forma, true)
    const [, , [x2, y2], [x1]] = forma
    g.elipse('medio', (x1 + x2) / 2, y2 - 3, (x2 - x1) / 5, 3)
    g.vhatch('fino', (x, y) => enPoligono(x, y, forma) && x > (x1 + x2) / 2 + 4, izq, izq + 34, y2, forma[0][1], 3.4)
  })

  g.fase('haber', 1.1, 0.46, { tinta: 'oro' })
  for (const y of [216, 209, 202]) {
    g.elipse('medio', der, y, 30, 8)
    g.line('fino', der - 30, y, der - 30, y + 6)
    g.line('fino', der + 30, y, der + 30, y + 6)
  }
  g.elipse('fino', der, 202, 20, 5)
  rayos(g, (x, y) => Math.abs(x - der) < 36 && y > 190, der, 196, { rx: 64, ry: 46, paso: 12, desde: 38, aplasta: 0.8 })

  guardarPieza(g, 'lamina-calculo', 'LAMINA_CALCULO')
}

// ── 10. lamina-sentencia (480 × 360): un reloj sobre dos curvas escalonadas, la legal y la judicial, y monedas ─
{
  const g = new Grabado(480, 360)
  const x0 = 44
  const paso = 33
  const legal = [290, 286, 281, 278, 272, 266, 262, 256, 250, 245, 240, 236]
  const judicial = [290, 282, 272, 264, 254, 243, 234, 222, 212, 200, 190, 180]
  const escalera = (ys) => ys.flatMap((y, i) => [[x0 + i * paso, y], [x0 + (i + 1) * paso, y]])
  const altura = (ys, x) => ys[Math.min(ys.length - 1, Math.max(0, Math.floor((x - x0) / paso)))]
  const reloj = { x: 128, y: 98, r: 56 }
  const monedas = { x: 410, y: 300 }
  const enMonedas = (x, y) => Math.abs(x - monedas.x) < 32 && y > monedas.y - 34 && y < monedas.y + 10

  g.fase('guias', 0, 0.25, { guia: true, soloObra: true })
  g.line('fino', x0, 160, x0, 316)
  g.line('fino', 30, 304, 456, 304)

  g.fase('ejes', 0.08, 0.32)
  g.line('medio', x0, 304, 452, 304)
  g.line('medio', x0, 304, x0, 166)
  for (let i = 1; i <= 12; i++) g.line('fino', x0 + i * paso, 304, x0 + i * paso, 309)

  g.fase('reloj', 0.15, 0.6)
  g.elipse('grueso', reloj.x, reloj.y, reloj.r, reloj.r)
  g.elipse('fino', reloj.x, reloj.y, reloj.r - 7, reloj.r - 7)
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2
    const [r1, r2] = k % 3 === 0 ? [reloj.r - 20, reloj.r - 9] : [reloj.r - 15, reloj.r - 9]
    g.line(k % 3 === 0 ? 'medio' : 'fino', reloj.x + r1 * Math.cos(a), reloj.y + r1 * Math.sin(a), reloj.x + r2 * Math.cos(a), reloj.y + r2 * Math.sin(a))
  }
  g.line('grueso', reloj.x, reloj.y, reloj.x - 22, reloj.y - 13)
  g.line('medio', reloj.x, reloj.y, reloj.x + 25, reloj.y - 31)
  g.elipse('medio', reloj.x, reloj.y, 3.2, 3.2)
  g.rect('medio', reloj.x - 7, reloj.y - reloj.r - 10, reloj.x + 7, reloj.y - reloj.r)
  g.dhatch('fino', (x, y) => {
    const d = Math.hypot(x - reloj.x, y - reloj.y)
    return d < reloj.r - 2 && d > reloj.r - 6 && x > reloj.x
  }, reloj.x, reloj.x + reloj.r, reloj.y - reloj.r, reloj.y + reloj.r, 2.4, 0.9)

  g.fase('legal', 0.38, 0.55, { tinta: 'jade' })
  g.trazo('medio', escalera(legal), enMonedas)

  g.fase('judicial', 0.62, 0.55, { tinta: 'sello' })
  g.trazo('medio', escalera(judicial), enMonedas)

  // Lo que va de una curva a la otra: la diferencia que se liquida.
  g.fase('diferencia', 1.0, 0.5, { tinta: 'sello' })
  g.dhatch('fino', (x, y) => x > x0 + 2 && x < x0 + 12 * paso - 2 && y > altura(judicial, x) + 3 && y < altura(legal, x) - 3 && !enMonedas(x, y),
    x0, x0 + 12 * paso, 170, 300, 4.6, -0.78)

  g.fase('monedas', 1.08, 0.5, { tinta: 'oro' })
  for (let i = 0; i < 4; i++) {
    const y = monedas.y - i * 8
    g.elipse('medio', monedas.x, y, 26, 7.5, i < 3 ? { desde: 0, hasta: Math.PI } : {})
    g.line('fino', monedas.x - 26, y, monedas.x - 26, y + 7)
    g.line('fino', monedas.x + 26, y, monedas.x + 26, y + 7)
  }
  g.elipse('fino', monedas.x, monedas.y - 24, 17, 4.6)

  guardarPieza(g, 'lamina-sentencia', 'LAMINA_SENTENCIA')
}

// ── 11. lamina-entrega (480 × 360): tres hojas apiladas, el sello de lacre y el marco de un QR ────────────────
{
  const g = new Grabado(480, 360)
  const [w, h] = [152, 210]
  const hojas = [
    { id: 'hoja-3', cx: 206, cy: 170, giro: -9 },
    { id: 'hoja-2', cx: 228, cy: 174, giro: -4 },
    { id: 'hoja-1', cx: 256, cy: 180, giro: 2.5 },
  ].map((hoja) => ({ ...hoja, esquinas: rectGirado(hoja.cx, hoja.cy, w, h, hoja.giro), punto: enHoja(hoja.cx, hoja.cy, w, h, hoja.giro) }))
  const frente = hojas[2]
  const lacre = { ...{ x: 0, y: 0 }, r: 30 }
  ;[lacre.x, lacre.y] = frente.punto(18, 186)
  const enLacre = (x, y) => Math.hypot(x - lacre.x, y - lacre.y) < lacre.r + 4
  const tapada = (i) => (x, y) => hojas.slice(i + 1).some(({ esquinas }) => enPoligono(x, y, esquinas)) || enLacre(x, y)

  g.fase('guias', 0, 0.2, { guia: true, soloObra: true })
  g.line('fino', 120, 300, 380, 300)

  hojas.forEach(({ id, esquinas, punto }, i) => {
    g.fase(id, 0.08 + i * 0.26, 0.52)
    g.trazo(i === 2 ? 'grueso' : 'medio', esquinas, tapada(i), true)
    const renglones = i === 2 ? 11 : 6
    g.trazo('medio', [punto(16, 22), punto(i === 2 ? 102 : 88, 22)], tapada(i))
    for (let k = 0; k < renglones; k++) {
      const v = 40 + k * 12
      const hasta = k % 4 === 3 ? 92 : 136
      g.trazo('fino', [punto(16, v), punto(hasta, v)], (x, y) => tapada(i)(x, y) || (i === 2 && x > punto(96, 0)[0] && v > 150))
    }
    if (i === 2) {
      // El marco del QR, en la esquina de abajo: solo las escuadras, sin los módulos.
      const [qu, qv, lado, brazo] = [96, 150, 42, 11]
      for (const [u, v, du, dv] of [[qu, qv, 1, 1], [qu + lado, qv, -1, 1], [qu, qv + lado, 1, -1], [qu + lado, qv + lado, -1, -1]]) {
        g.poly('medio', [punto(u + du * brazo, v), punto(u, v), punto(u, v + dv * brazo)])
      }
      g.dhatch('fino', (x, y) => enPoligono(x, y, [punto(w, 6), punto(w + 6, 6), punto(w + 6, h + 6), punto(6, h + 6), punto(6, h), punto(w, h)]), 60, 420, 40, 320, 3.6, -0.6)
    }
  })

  g.fase('lacre', 1.05, 0.55, { tinta: 'lacre' })
  g.poly('medio', Array.from({ length: 64 }, (_, k) => {
    const a = (k / 64) * Math.PI * 2
    const r = lacre.r + 2.4 * Math.sin(a * 7)
    return [lacre.x + r * Math.cos(a), lacre.y + r * Math.sin(a)]
  }), true)
  g.elipse('fino', lacre.x, lacre.y, 21, 21)
  g.rect('medio', lacre.x - 10, lacre.y - 12, lacre.x + 10, lacre.y - 9)
  g.line('medio', lacre.x - 6, lacre.y - 8, lacre.x - 6, lacre.y + 8)
  g.line('medio', lacre.x + 6, lacre.y - 8, lacre.x + 6, lacre.y + 8)
  g.line('fino', lacre.x, lacre.y - 7, lacre.x, lacre.y + 7)
  g.rect('medio', lacre.x - 10, lacre.y + 9, lacre.x + 10, lacre.y + 12)
  g.dhatch('fino', (x, y) => {
    const d = Math.hypot(x - lacre.x, y - lacre.y)
    return d > 22.5 && d < lacre.r - 2
  }, lacre.x - lacre.r, lacre.x + lacre.r, lacre.y - lacre.r, lacre.y + lacre.r, 3, 0.7)
  g.poly('medio', [[lacre.x - 12, lacre.y + 28], [lacre.x - 20, lacre.y + 52], [lacre.x - 12, lacre.y + 47], [lacre.x - 6, lacre.y + 54], [lacre.x - 2, lacre.y + 30]])

  guardarPieza(g, 'lamina-entrega', 'LAMINA_ENTREGA')
}

// ── 12. banda-normas.svg (120 × 40): la máscara de la franja de microimpresión, que se repite a lo ancho ─────
{
  const g = new Grabado(120, 40)
  for (const y0 of [5, 35]) {
    for (const fase of [0, Math.PI]) {
      g.curva('fino', (t) => [120 * t, y0 + 2.6 * Math.sin(((120 * t) / 40) * TAU + fase)], 48)
    }
  }
  g.save('landing/banda-normas.svg')
}
