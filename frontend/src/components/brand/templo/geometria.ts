// Geometría del templo del acceso (DESIGN.md §11.1). Es la de la animación «Temple Engraving Animation» que el humano
// armó en Figma Make, tal cual, más las alas del palacio y la explanada que se construyen con él (al final).

export const VIEW_W = 960
export const VIEW_H = 625
export const CENTER_X = 480
export const TEMPLE_OFFSET_Y = 75
export const TOTAL_BUILD_DURATION = 6.85

export const seq = (n: number) => Array.from({ length: n }, (_, i) => i)

// Ondas de guilloché simétricas, como la interferencia de un billete
export const GUILLOCHE_WAVES = seq(26).map((i) => {
  const spread = i - 12.5
  const pts = seq(121).map((j) => {
    const x = 36 + (j / 120) * 888
    const nx = (x - CENTER_X) / 444
    const env = Math.cos(nx * Math.PI * 0.48)
    const y =
      282 +
      spread * 11.5 * (0.65 + 0.35 * env) +
      Math.sin(nx * 9.6 + i * 0.24) * (18 + Math.abs(spread) * 1.6) * env +
      Math.cos(nx * 4.8 - i * 0.19) * 26 * env
    return `${j === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
  })
  return {
    id: i,
    d: pts.join(' '),
    delay: 0.18 + Math.abs(spread) * 0.045,
    duration: 0.95,
  }
})

// Seis escalones del estilóbato: se construye primero el de abajo
export const STYLOBATE_TIERS = seq(6).map((tier) => {
  const yTop = 424 + tier * 7
  const yBot = yTop + 7
  const halfW = 258 + tier * 11
  const xL = CENTER_X - halfW
  const xR = CENTER_X + halfW
  const order = 5 - tier
  const delay = 1.0 + order * 0.13
  return {
    tier,
    yTop,
    yBot,
    xL,
    xR,
    width: halfW * 2,
    delay,
    duration: 0.52,
    leftPath: `M${CENTER_X} ${yTop} H${xL} V${yBot} H${CENTER_X}`,
    rightPath: `M${CENTER_X} ${yTop} H${xR} V${yBot} H${CENTER_X}`,
  }
})

// Seis columnas estriadas, del par interior hacia afuera
export interface ColumnSpec {
  x: number
  pairIndex: number
  delay: number
}

export const COLUMNS: ColumnSpec[] = [
  { x: 392, pairIndex: 0, delay: 1.88 },
  { x: 568, pairIndex: 0, delay: 1.88 },
  { x: 320, pairIndex: 1, delay: 2.12 },
  { x: 640, pairIndex: 1, delay: 2.12 },
  { x: 248, pairIndex: 2, delay: 2.36 },
  { x: 712, pairIndex: 2, delay: 2.36 },
]

export const COLUMN_FLUTE_OFFSETS = [-11.5, -8.6, -5.75, -2.85, 0, 2.85, 5.75, 8.6, 11.5]

// Nueve estrellas en el friso, centradas
export const FRIEZE_STARS = seq(9).map((i) => {
  const distFromCenter = Math.abs(i - 4)
  return {
    i,
    x: 256 + i * 56,
    y: 248.5,
    igniteDelay: 3.72 + distFromCenter * 0.11,
    twinkleDelay: -((i * 1.37) % 4.4),
  }
})

// Dentículos de la cornisa
export const DENTILS = seq(37).map((i) => {
  const distFromCenter = Math.abs(i - 18)
  return {
    i,
    x: 224 + i * 14.2,
    delay: 3.45 + distFromCenter * 0.022,
  }
})

// Reja del portal (arco: cx 480, arranque en y 344, radio 35, base en 424)
export const PORTAL_V_LINES = [-26, -17.3, -8.6, 0, 8.6, 17.3, 26].map((dx, idx) => {
  const archY = 344 - Math.sqrt(Math.max(0, 35 * 35 - dx * dx))
  return {
    id: `pv-${idx}`,
    x: CENTER_X + dx,
    yTop: archY,
    delay: 2.82 + Math.abs(idx - 3) * 0.06,
  }
})

export const PORTAL_H_LINES = [322, 333, 344, 356, 368, 380, 392, 404, 415].map((y, idx) => {
  const halfW = y < 344 ? Math.sqrt(Math.max(0, 35 * 35 - (344 - y) * (344 - y))) : 35
  return {
    id: `ph-${idx}`,
    y,
    xL: CENTER_X - halfW,
    xR: CENTER_X + halfW,
    delay: 2.95 + (8 - idx) * 0.045,
  }
})

export interface CartelLetterStroke {
  d: string
  delay: number
  duration: number
  weight: 'primary' | 'inline' | 'serif'
}

export interface CartelLetter {
  id: string
  char: string
  group: 'IUS' | 'IA'
  strokes: CartelLetterStroke[]
}

// Las letras de IUSIA grabadas en la tabula ansata (y = 54 a 87), centradas en x = 480
export const IUSIA_LETTERS: CartelLetter[] = [
  {
    id: 'letter-I1',
    char: 'I',
    group: 'IUS',
    strokes: [
      { d: 'M382 87 V54', delay: 5.52, duration: 0.34, weight: 'primary' },
      { d: 'M375 54 H389 M375 87 H389', delay: 5.74, duration: 0.24, weight: 'serif' },
      { d: 'M379.8 57 V84 M384.2 57 V84', delay: 5.78, duration: 0.26, weight: 'inline' },
    ],
  },
  {
    id: 'letter-U',
    char: 'U',
    group: 'IUS',
    strokes: [
      {
        d: 'M413 54 V73.5 C413 83.5 418.8 87.5 426 87.5 C433.2 87.5 439 83.5 439 73.5 V54',
        delay: 5.72,
        duration: 0.44,
        weight: 'primary',
      },
      { d: 'M408 54 H418 M434 54 H444', delay: 6.02, duration: 0.24, weight: 'serif' },
      {
        d: 'M416.2 56.5 V73 C416.2 80.6 420.5 84.3 426 84.3 C431.5 84.3 435.8 80.6 435.8 73 V56.5',
        delay: 5.96,
        duration: 0.36,
        weight: 'inline',
      },
    ],
  },
  {
    id: 'letter-S',
    char: 'S',
    group: 'IUS',
    strokes: [
      {
        d: 'M489.5 60 C488.2 55.2 483.8 53.5 478 53.5 C471.5 53.5 466.5 56.8 466.5 61.4 C466.5 66.2 471 68.4 478 70.4 C485.4 72.5 490.5 74.8 490.5 79.8 C490.5 84.8 485 87.5 478 87.5 C471.4 87.5 466.5 85 465.5 80',
        delay: 5.94,
        duration: 0.48,
        weight: 'primary',
      },
      { d: 'M489.5 54.5 V61 M465.5 79 V86.5', delay: 6.26, duration: 0.22, weight: 'serif' },
      {
        d: 'M486.6 58.6 C484.8 56.5 481.6 56 478 56 C473.2 56 469.7 58.2 469.7 61.3 C469.7 64.6 473.5 66.2 478.6 67.7 C484.2 69.3 487.3 71.4 487.3 79.6 C487.3 83 483.2 84.8 478 84.8 C473.6 84.8 470.2 83.2 468.8 80.5',
        delay: 6.18,
        duration: 0.36,
        weight: 'inline',
      },
    ],
  },
  {
    id: 'letter-I2',
    char: 'I',
    group: 'IA',
    strokes: [
      { d: 'M522 87 V54', delay: 6.16, duration: 0.32, weight: 'primary' },
      { d: 'M515 54 H529 M515 87 H529', delay: 6.36, duration: 0.22, weight: 'serif' },
      { d: 'M519.8 57 V84 M524.2 57 V84', delay: 6.38, duration: 0.24, weight: 'inline' },
    ],
  },
  {
    id: 'letter-A',
    char: 'A',
    group: 'IA',
    strokes: [
      { d: 'M550 87 L566 53.5', delay: 6.32, duration: 0.34, weight: 'primary' },
      { d: 'M582 87 L566 53.5', delay: 6.32, duration: 0.34, weight: 'primary' },
      { d: 'M555.5 76 H576.5', delay: 6.54, duration: 0.24, weight: 'primary' },
      { d: 'M545.5 87 H555.5 M576.5 87 H586.5', delay: 6.58, duration: 0.22, weight: 'serif' },
      { d: 'M553.6 84 L566 58.2 L578.4 84', delay: 6.52, duration: 0.28, weight: 'inline' },
    ],
  },
]

// Pulsos de luz que cruzan la lámina en horizontal (del 5 al 20 % de opacidad)
export const SCANLINE_PULSES = [
  { top: '16%', dur: '8.2s', delay: '-1.4s', minOp: 0.05, maxOp: 0.16, width: '34%' },
  { top: '31%', dur: '6.8s', delay: '-4.2s', minOp: 0.06, maxOp: 0.2, width: '42%' },
  { top: '48%', dur: '9.4s', delay: '-2.6s', minOp: 0.05, maxOp: 0.14, width: '38%' },
  { top: '64%', dur: '7.4s', delay: '-5.9s', minOp: 0.06, maxOp: 0.19, width: '32%' },
  { top: '81%', dur: '8.8s', delay: '-0.8s', minOp: 0.05, maxOp: 0.15, width: '40%' },
]

// ── Las alas del palacio y la explanada (agregado de Iusia, en coordenadas del templo: se dibujan dentro del mismo
// grupo desplazado TEMPLE_OFFSET_Y). La escena se ensancha a los costados para que entren.
export const ESCENA = { minX: -300, ancho: 1560 }

export const ALA = {
  balaustrada: 326,
  cornisa: 338,
  friso: 350,
  muroArriba: 356,
  zocalo: 448,
  suelo: 466,
}

/** Las dos alas: `interior` toca el estilóbato y `exterior` es el extremo; `lado` es -1 a la izquierda y 1 a la derecha. */
export const ALAS = [-1, 1].map((lado) => {
  const interior = CENTER_X + lado * 328
  const exterior = CENTER_X + lado * 770
  const pilastras = seq(8).map((i) => ({ i, x: interior + lado * (12 + i * 58), delay: 2.05 + i * 0.08 }))
  const ventanas = seq(7).map((i) => ({ i, x: interior + lado * (41 + i * 58), delay: 2.55 + i * 0.07 }))
  return { lado, interior, exterior, pilastras, ventanas }
})

// La explanada: líneas de piso que se abren hacia abajo, de borde a borde de la escena
export const EXPLANADA = [474, 484, 497, 514, 536].map((y, k) => ({ y, delay: 0.5 + k * 0.09 }))

// Trayectorias del lápiz que traza (canvas): cada tramo de la obra, en coordenadas de la lámina
export interface DraftingTrace {
  x0: number
  y0: number
  x1: number
  y1: number
  start: number
  duration: number
  kind?: 'line' | 'arc'
  cx?: number
  cy?: number
  rx?: number
  ry?: number
  a0?: number
  a1?: number
}

const oy = TEMPLE_OFFSET_Y

export const BUILD_TRACES: DraftingTrace[] = [
  // Fase I: eje de plomada (del cartel a la base) y horizonte
  { x0: 480, y0: 26, x1: 480, y1: 492 + oy, start: 0.02, duration: 0.7 },
  { x0: 480, y0: 424 + oy, x1: 146, y1: 424 + oy, start: 0.1, duration: 0.65 },
  { x0: 480, y0: 424 + oy, x1: 814, y1: 424 + oy, start: 0.1, duration: 0.65 },
  // Arcos del compás del medallón
  { x0: 0, y0: 0, x1: 0, y1: 0, start: 0.3, duration: 0.95, kind: 'arc', cx: 480, cy: 278 + oy, rx: 353, ry: 208, a0: -Math.PI / 2, a1: Math.PI / 2 },
  { x0: 0, y0: 0, x1: 0, y1: 0, start: 0.3, duration: 0.95, kind: 'arc', cx: 480, cy: 278 + oy, rx: 353, ry: 208, a0: -Math.PI / 2, a1: -Math.PI * 1.5 },
  // Explanada (Iusia): la primera línea de piso, del centro a los bordes
  { x0: 480, y0: EXPLANADA[0].y + oy, x1: ESCENA.minX, y1: EXPLANADA[0].y + oy, start: 0.5, duration: 0.9 },
  { x0: 480, y0: EXPLANADA[0].y + oy, x1: ESCENA.minX + ESCENA.ancho, y1: EXPLANADA[0].y + oy, start: 0.5, duration: 0.9 },
  // Fase II: escalones del estilóbato, del centro hacia afuera
  ...STYLOBATE_TIERS.flatMap((t) => [
    { x0: CENTER_X, y0: t.yTop + oy, x1: t.xL, y1: t.yTop + oy, start: t.delay, duration: t.duration * 0.78 },
    { x0: CENTER_X, y0: t.yTop + oy, x1: t.xR, y1: t.yTop + oy, start: t.delay, duration: t.duration * 0.78 },
  ]),
  // Alas (Iusia): el zócalo hacia los extremos
  ...ALAS.map((a) => ({ x0: a.interior, y0: ALA.suelo + oy, x1: a.exterior, y1: ALA.suelo + oy, start: 1.32, duration: 0.62 })),
  // Fase III: columnas que suben del estilóbato al entablamento
  ...COLUMNS.flatMap((col) => [
    { x0: col.x - 14.5, y0: 416 + oy, x1: col.x - 13.5, y1: 282 + oy, start: col.delay + 0.12, duration: 0.68 },
    { x0: col.x + 14.5, y0: 416 + oy, x1: col.x + 13.5, y1: 282 + oy, start: col.delay + 0.12, duration: 0.68 },
  ]),
  // Alas (Iusia): la primera y la última pilastra de cada ala
  ...ALAS.flatMap((a) => [a.pilastras[0], a.pilastras[a.pilastras.length - 1]].map((p) => ({
    x0: p.x, y0: ALA.zocalo + oy, x1: p.x, y1: ALA.muroArriba + oy, start: p.delay, duration: 0.42,
  }))),
  // El arco del portal, simétrico hasta la clave
  { x0: 436, y0: 424 + oy, x1: 436, y1: 344 + oy, start: 2.38, duration: 0.35 },
  { x0: 524, y0: 424 + oy, x1: 524, y1: 344 + oy, start: 2.38, duration: 0.35 },
  { x0: 0, y0: 0, x1: 0, y1: 0, start: 2.72, duration: 0.42, kind: 'arc', cx: 480, cy: 344 + oy, rx: 44, ry: 44, a0: Math.PI, a1: Math.PI * 1.5 },
  { x0: 0, y0: 0, x1: 0, y1: 0, start: 2.72, duration: 0.42, kind: 'arc', cx: 480, cy: 344 + oy, rx: 44, ry: 44, a0: 0, a1: -Math.PI * 0.5 },
  // Fase IV: vigas del entablamento, del centro hacia afuera
  { x0: 480, y0: 269 + oy, x1: 210, y1: 269 + oy, start: 3.12, duration: 0.62 },
  { x0: 480, y0: 269 + oy, x1: 750, y1: 269 + oy, start: 3.12, duration: 0.62 },
  { x0: 480, y0: 229 + oy, x1: 202, y1: 229 + oy, start: 3.36, duration: 0.65 },
  { x0: 480, y0: 229 + oy, x1: 758, y1: 229 + oy, start: 3.36, duration: 0.65 },
  // Alas (Iusia): la cornisa hacia los extremos
  ...ALAS.map((a) => ({ x0: a.interior, y0: ALA.cornisa + oy, x1: a.exterior, y1: ALA.cornisa + oy, start: 3.2, duration: 0.62 })),
  // Fase V: las pendientes del frontón suben hasta el vértice
  { x0: 198, y0: 228 + oy, x1: 480, y1: 86 + oy, start: 4.08, duration: 0.78 },
  { x0: 762, y0: 228 + oy, x1: 480, y1: 86 + oy, start: 4.08, duration: 0.78 },
  // El óculo del rosetón
  { x0: 0, y0: 0, x1: 0, y1: 0, start: 4.65, duration: 0.68, kind: 'arc', cx: 480, cy: 176 + oy, rx: 35, ry: 35, a0: -Math.PI / 2, a1: Math.PI * 1.5 },
  // Fase VI: la tabula ansata sube del vértice y se tallan las letras
  { x0: 480, y0: 145, x1: 480, y1: 104, start: 5.05, duration: 0.25 },
  { x0: 480, y0: 36, x1: 326, y1: 36, start: 5.14, duration: 0.44 },
  { x0: 480, y0: 36, x1: 634, y1: 36, start: 5.14, duration: 0.44 },
  { x0: 480, y0: 104, x1: 326, y1: 104, start: 5.14, duration: 0.44 },
  { x0: 480, y0: 104, x1: 634, y1: 104, start: 5.14, duration: 0.44 },
  { x0: 326, y0: 53, x1: 294, y1: 43, start: 5.42, duration: 0.26 },
  { x0: 634, y0: 53, x1: 666, y1: 43, start: 5.42, duration: 0.26 },
  { x0: 382, y0: 87, x1: 382, y1: 54, start: 5.52, duration: 0.34 },
  { x0: 413, y0: 54, x1: 413, y1: 82, start: 5.72, duration: 0.22 },
  { x0: 439, y0: 82, x1: 439, y1: 54, start: 5.94, duration: 0.22 },
  { x0: 488, y0: 56, x1: 467, y1: 84, start: 5.96, duration: 0.44 },
  { x0: 522, y0: 87, x1: 522, y1: 54, start: 6.16, duration: 0.32 },
  { x0: 550, y0: 87, x1: 566, y1: 53.5, start: 6.32, duration: 0.34 },
  { x0: 582, y0: 87, x1: 566, y1: 53.5, start: 6.32, duration: 0.34 },
]

// Filamentos de luz que recorren la obra terminada
export interface AmbientFilament {
  pts: Array<[number, number]>
  speed: number
}

export const AMBIENT_FILAMENTS: AmbientFilament[] = [
  { pts: [[248, 424 + oy], [248, 270 + oy], [480, 270 + oy]], speed: 0.34 },
  { pts: [[712, 424 + oy], [712, 270 + oy], [480, 270 + oy]], speed: 0.34 },
  { pts: [[392, 424 + oy], [392, 270 + oy], [392, 228 + oy], [480, 184 + oy]], speed: 0.38 },
  { pts: [[568, 424 + oy], [568, 270 + oy], [568, 228 + oy], [480, 184 + oy]], speed: 0.38 },
  { pts: [[198, 228 + oy], [480, 86 + oy], [762, 228 + oy]], speed: 0.28 },
  { pts: [[172, 466 + oy], [480, 466 + oy], [788, 466 + oy]], speed: 0.3 },
  { pts: [[212, 260 + oy], [748, 260 + oy]], speed: 0.32 },
  { pts: [[320, 424 + oy], [320, 270 + oy], [204, 228 + oy], [480, 86 + oy], [480, 104], [326, 104], [326, 36]], speed: 0.25 },
  { pts: [[640, 424 + oy], [640, 270 + oy], [756, 228 + oy], [480, 86 + oy], [480, 104], [634, 104], [634, 36]], speed: 0.25 },
  { pts: [[294, 43], [326, 36], [634, 36], [666, 43]], speed: 0.34 },
  // Iusia: la cornisa de cada ala y la explanada
  ...ALAS.map((a) => ({ pts: [[a.interior, ALA.cornisa + oy], [a.exterior, ALA.cornisa + oy]] as Array<[number, number]>, speed: 0.3 })),
  { pts: [[ESCENA.minX, EXPLANADA[0].y + oy], [ESCENA.minX + ESCENA.ancho, EXPLANADA[0].y + oy]], speed: 0.2 },
]
