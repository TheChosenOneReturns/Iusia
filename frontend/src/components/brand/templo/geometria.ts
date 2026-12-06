// Geometría del templo de Inicio (DESIGN.md §11.2). Viene de la animación «Temple Engraving Animation» que el humano
// armó en Figma Make, sin las piezas que no se usan acá (trazas del lápiz, filamentos y pulsos de barrido, que
// dibujaba un canvas a 60 fps).

export const VIEW_W = 960
export const VIEW_H = 625
export const CENTER_X = 480
export const TEMPLE_OFFSET_Y = 75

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
