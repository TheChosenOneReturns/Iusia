// Genera los grabados de fondo de Iusia (DESIGN.md §3.3): viñetas en el estilo
// de los billetes y los títulos de valores, hechas solo con líneas paralelas.
//
// Uso (desde frontend/): node scripts/generar-grabados.mjs
// Escribe en src/assets/grabados/:
//   - tribunal.svg: la fachada de un tribunal genérico (frontón con un sello, ocho columnas estriadas, escalinata y
//     un cielo de líneas). Es el pórtico de Inicio.
//   - palacio.svg: el mismo templo con dos alas, una explanada y un cielo alto, para toda la escena del acceso. El eje del
//     templo va a la izquierda, debajo de la marca, y el ala derecha sigue detrás del mazo y de la tarjeta.
//   - columna.svg: una columna sola sobre su pedestal, la «I» de ius. Al pie del menú lateral.
//   - balanza.svg: la balanza de la justicia con un sol de rayos detrás. En el menú de la cuenta.
//   - biblioteca.svg: tres estantes de códigos. En la portada de la cuenta y el estudio.
// Ninguno reproduce un edificio ni un objeto real. Como el guilloché, se usan como máscara (mask-image): el color sale
// de los tokens del tema y donde hay más líneas la tinta brilla más.

import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Grabado, cielo, semilla } from './grabados/base.mjs'

// ── El templo: frontón, entablamento, ocho columnas, la puerta y la escalinata. `ox` lo corre en x.
const T = {
  roofY: 160,
  apex: { x: 500, y: 58 },
  pedLeft: 150,
  pedRight: 850,
  colTop: 250,
  colBottom: 530,
  stylobate: { top: 540, bottom: 560 },
  colW: 44,
}
// El intercolumnio central es una vez y media los demás: ahí va la puerta.
const bay = 608 / 7.5
T.columns = Array.from({ length: 8 }, (_, i) => 196 + i * bay + (i >= 4 ? bay / 2 : 0))

/** ¿Está el punto dentro de la silueta del templo? */
function dentroDelTemplo(x, y, ox = 0) {
  const { roofY, apex, pedLeft, pedRight } = T
  const lx = x - ox
  if (y >= roofY - 2 && lx >= pedLeft - 8 && lx <= pedRight + 8) return true
  if (y < roofY && y >= apex.y) {
    const half = ((y - apex.y) / (roofY - apex.y)) * ((pedRight - pedLeft) / 2) + 10
    return Math.abs(lx - apex.x) <= half
  }
  return false
}

/** ¿Está el punto sobre la escalinata (con el estilóbato)? */
function sobreLaEscalinata(x, y, ox = 0) {
  const lx = x - ox
  const { stylobate, pedLeft, pedRight } = T
  if (y >= stylobate.top - 2 && y < stylobate.bottom) return lx >= pedLeft - 6 && lx <= pedRight + 6
  if (y >= stylobate.bottom) {
    const i = Math.min(4, Math.floor((y - stylobate.bottom) / 16))
    return lx >= pedLeft - 22 - i * 24 && lx <= pedRight + 22 + i * 24
  }
  return false
}

/** `sombra`: el fuste suma un rayado horizontal del lado en sombra, cruzado con las estrías (solo en el palacio). */
function templo(g, ox = 0, { sombra = false } = {}) {
  const { roofY, apex, pedLeft, pedRight, colTop, colBottom, stylobate, colW, columns } = T
  const X = (x) => x + ox
  const line = (group, x1, y1, x2, y2) => g.line(group, X(x1), y1, X(x2), y2)
  const poly = (group, points, closed) => g.poly(group, points.map(([x, y]) => [X(x), y]), closed)

  // Frontón: doble contorno, tímpano rayado y el sello en el centro
  g.fase('fronton', 4.0, 1.05)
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
  g.fase('sello', 4.65, 0.85)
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
  g.fase('acroteras', 5.05, 0.5)
  for (const [cx, cy, size] of [[apex.x, apex.y - 2, 22], [pedLeft - 2, roofY - 2, 15], [pedRight + 2, roofY - 2, 15]]) {
    for (let a = -70; a <= 70; a += 17.5) {
      const rad = (a * Math.PI) / 180
      line('medio', cx, cy, cx + size * Math.sin(rad), cy - size * Math.cos(rad))
    }
  }

  // Cornisa con dentículos, friso con triglifos y arquitrabe en tres fajas
  g.fase('entablamento', 3.15, 0.95)
  line('grueso', pedLeft - 10, roofY + 12, pedRight + 10, roofY + 12)
  for (let x = pedLeft - 6; x < pedRight + 8; x += 9) line('medio', x, roofY + 12, x, roofY + 18)
  line('medio', pedLeft, 178, pedRight, 178)
  for (let x = pedLeft + 12; x < pedRight - 10; x += 52) {
    for (const dx of [0, 4, 8]) line('medio', x + dx, 180, x + dx, 200)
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

  // Interior: hiladas de piedra entre columnas y la puerta iluminada
  g.fase('interior', 2.55, 0.95)
  const intercols = []
  for (let i = 0; i < columns.length - 1; i++) intercols.push([columns[i] + colW / 2 + 4, columns[i + 1] - colW / 2 - 4])
  for (const [x1, x2] of intercols) {
    for (let y = colTop + 8; y < colBottom - 2; y += 6.5) line('fino', x1, y, x2, y)
  }
  const [doorL, doorR] = intercols[3]
  const doorTop = 318
  line('medio', doorL + 2, doorTop - 6, doorR - 2, doorTop - 6)
  poly('medio', [[doorL + 2, doorTop - 6], [(doorL + doorR) / 2, doorTop - 22], [doorR - 2, doorTop - 6]])
  for (let x = doorL + 8; x <= doorR - 8; x += 2.4) line('fino', x, doorTop, x, colBottom - 2)

  // Columnas: capitel, fuste estriado (más denso del lado en sombra) y basa
  for (const [i, cx] of columns.entries()) {
    // Las columnas suben del par central hacia afuera
    g.fase('columna', 1.8 + (Math.abs(i - 3.5) - 0.5) * 0.14, 0.85)
    const left = cx - colW / 2
    const right = cx + colW / 2
    poly('medio', [[left - 7, 230], [right + 7, 230], [right + 7, 238], [left - 7, 238]], true)
    poly('medio', [[left - 4, 238], [right + 4, 238], [right, colTop], [left, colTop]], true)
    line('grueso', left, colTop, left + 1.5, colBottom - 16)
    line('grueso', right, colTop, right - 1.5, colBottom - 16)
    const flutes = 12
    for (let j = 1; j < flutes; j++) {
      const u = Math.sin(Math.PI * (j / flutes - 0.5))
      const x = cx + (colW / 2 - 2) * u
      line('fino', x, colTop + 4, x, colBottom - 20)
    }
    for (let j = 7; j < flutes; j++) {
      const u = Math.sin(Math.PI * ((j + 0.5) / flutes - 0.5))
      const x = cx + (colW / 2 - 2) * u
      line('fino', x, colTop + 4, x, colBottom - 20)
    }
    // La sombra del fuste: hiladas cortas del lado derecho, que cruzan las estrías como el buril de un billete.
    if (sombra) for (let y = colTop + 9; y < colBottom - 22; y += 4.6) line('fino', cx + colW * 0.14, y, right - 2.5, y)
    poly('medio', [[left - 3, colBottom - 16], [right + 3, colBottom - 16], [right + 6, colBottom - 8], [left - 6, colBottom - 8]], true)
    poly('medio', [[left - 8, colBottom - 8], [right + 8, colBottom - 8], [right + 8, colBottom], [left - 8, colBottom]], true)
  }

  // Estilóbato y escalinata (cada escalón con su contrahuella rayada)
  g.fase('escalinata', 0.9, 1.0)
  line('grueso', pedLeft - 4, stylobate.top, pedRight + 4, stylobate.top)
  for (let y = stylobate.top + 4; y < stylobate.bottom; y += 3.4) line('fino', pedLeft - 4, y, pedRight + 4, y)
  for (let i = 0; i < 5; i++) {
    const x1 = pedLeft - 20 - i * 24
    const x2 = pedRight + 20 + i * 24
    const top = stylobate.bottom + i * 16
    line('medio', x1, top, x2, top)
    for (let y = top + 7; y < top + 16; y += 3) line('fino', x1, y, x2, y)
  }
}

// ── tribunal.svg: el templo solo, con su cielo (Inicio).
{
  const g = new Grabado(1000, 640)
  cielo(g, (x, y) => dentroDelTemplo(x, y))
  templo(g)
  g.save('tribunal.svg')
}

// ── palacio.svg: el templo con dos alas de ventanas en arco, la explanada y el cielo (la escena del acceso).
// Las medidas que usa `PalacioEnObra` y `acceso.css`: el eje a 640 de 2400, el cero a 260 de 900.
{
  const W = 2400
  const H = 640
  const CIELO = 260
  const EJE = 640
  const ox = EJE - T.apex.x
  const g = new Grabado(W, H + CIELO, { cielo: CIELO })
  const wing = { top: 238, cornice: 262, frieze: 276, base: 512, bottom: 540 }
  const alas = [[-20, ox + T.pedLeft - 22], [ox + T.pedRight + 22, W - 18]]
  const dentroDeUnAla = (x, y) => y >= wing.top - 4 && y <= wing.bottom && alas.some(([a, b]) => x >= a - 4 && x <= b + 4)

  // Líneas de trazado: el horizonte y el eje, que se trazan primero y quedan tenues (solo en la animación)
  g.fase('guias', 0, 1.1, { guia: true, soloObra: true })
  g.line('fino', 0, wing.bottom, W, wing.bottom)
  g.line('fino', ox + T.apex.x, -CIELO, ox + T.apex.x, H)

  // La gloria: un óvalo de rayos que salen del sello del frontón, por encima de su centro, como el resplandor de un
  // billete. Llegan hasta lo alto de la escena, detrás de la marca. Ahí el cielo no entra.
  const gloria = { cx: ox + T.apex.x, cy: 122, rx: 940, ry: 372 }
  const enGloria = (x, y) => y < gloria.cy && ((x - gloria.cx) / gloria.rx) ** 2 + ((y - gloria.cy) / gloria.ry) ** 2 <= 1

  // El cielo se graba al final, renglón por renglón
  g.fase('cielo', 3.4, 3.4)
  cielo(g, (x, y) => dentroDelTemplo(x, y, ox) || dentroDeUnAla(x, y) || y >= wing.bottom - 1 || enGloria(x, y), { desde: -CIELO + 6, hasta: wing.bottom, abre: 1, paso: 6.4 })

  // Los rayos de la gloria, cuando el sello termina de grabarse: del centro hacia los costados. Los largos llevan su
  // luz; los cortos, entre ellos, llegan al 72 % del óvalo y se graban apenas después.
  const tapado = (x, y) => dentroDelTemplo(x, y, ox) || dentroDeUnAla(x, y) || y >= wing.top - 6 || y < -CIELO + 4
  const rayo = (deg, alcance, grupo) => {
    const a = (deg * Math.PI) / 180
    let inicio = null
    let fin = null
    for (let rad = 30; rad <= gloria.rx * 1.05; rad += 2) {
      const x = gloria.cx + rad * Math.cos(a)
      const y = gloria.cy + rad * Math.sin(a)
      if (((x - gloria.cx) / gloria.rx) ** 2 + ((y - gloria.cy) / gloria.ry) ** 2 > alcance ** 2) break
      if (tapado(x, y)) {
        if (inicio) break
        continue
      }
      inicio ??= [x, y]
      fin = [x, y]
    }
    if (inicio && fin && Math.hypot(fin[0] - inicio[0], fin[1] - inicio[1]) > 14) g.line(grupo, ...inicio, ...fin)
  }
  const PASO_GLORIA = 1.5
  const angulos = Array.from({ length: Math.round(177 / PASO_GLORIA) + 1 }, (_, i) => -178.5 + i * PASO_GLORIA)
    .map((deg, i) => ({ deg, largo: i % 2 === 0 }))
    .sort((m, n) => Math.abs(m.deg + 90) - Math.abs(n.deg + 90))
  g.fase('gloria', 5.0, 1.5, { luz: true })
  // Los largos, en trazo medio: llegan hasta donde el cielo se desvanece y tienen que leerse.
  for (const { deg } of angulos.filter(({ largo }) => largo)) rayo(deg, 1, 'medio')
  g.fase('gloria-fina', 5.25, 1.45)
  for (const { deg } of angulos.filter(({ largo }) => !largo)) rayo(deg, 0.72, 'fino')

  for (const [a, b] of alas) {
    const izquierda = a < ox
    // La crujía: pilastras cada 92 px desde el templo hacia afuera, con una ventana en arco entre cada par.
    const paso = 92
    const pilastras = []
    if (izquierda) for (let x = b - 8; x > a + 6; x -= paso) pilastras.push(x)
    else for (let x = a + 8; x < b - 6; x += paso) pilastras.push(x)
    pilastras.sort((m, n) => m - n)
    const pw = 14
    const ventanas = []
    for (let i = 0; i < pilastras.length - 1; i++) {
      const cx = (pilastras[i] + pilastras[i + 1]) / 2
      ventanas.push({ cx, w: 40, top: 336, bottom: 470 })
    }
    const enVentana = (x, y, margen = 0) => ventanas.some(({ cx, w, top, bottom }) => {
      const half = w / 2 + margen
      if (x < cx - half || x > cx + half || y > bottom + margen + 12) return false
      if (y >= top) return true
      return Math.hypot(x - cx, y - top) <= half
    }) || ventanas.some(({ cx, bottom }) => y >= bottom && y <= bottom + 12 + margen && Math.abs(x - cx) <= 30 + margen)
    const enPilastra = (x) => pilastras.some((px) => Math.abs(x - px) <= pw / 2 + 2)

    // Ático con balaustrada
    g.fase('atico', 3.45, 0.95)
    g.line('medio', a, wing.top, b, wing.top)
    g.line('medio', a, wing.top + 18, b, wing.top + 18)
    for (let x = a + 4; x < b - 2; x += 9) {
      if (enPilastra(x)) continue
      g.line('fino', x, wing.top + 4, x, wing.top + 15)
    }
    for (const px of pilastras) g.hatch('fino', () => true, px - pw / 2 - 2, px + pw / 2 + 2, wing.top + 3, wing.top + 16, 3)
    // Cornisa, dentículos y friso
    g.fase('cornisa', 3.25, 0.85)
    g.line('grueso', a - 6, wing.cornice, b + 6, wing.cornice)
    for (let x = a - 2; x < b + 4; x += 8) g.line('medio', x, wing.cornice, x, wing.cornice + 6)
    for (const y of [wing.cornice + 9, wing.cornice + 12]) g.line('fino', a, y, b, y)
    g.line('medio', a, wing.frieze, b, wing.frieze)
    // Muro de sillares: hiladas horizontales, cortadas en ventanas y pilastras
    g.fase('muro', 2.5, 1.3)
    g.hatch('fino', (x, y) => !enVentana(x, y, 7) && !enPilastra(x), a + 2, b - 2, wing.frieze + 7, wing.base - 4, 7)
    // Pilastras: contorno, capitel, estrías y basa
    g.fase('pilastras', 2.0, 0.95)
    for (const px of pilastras) {
      const l = px - pw / 2
      const rgt = px + pw / 2
      g.rect('medio', l - 3, wing.frieze + 2, rgt + 3, wing.frieze + 12)
      g.line('medio', l, wing.frieze + 12, l, wing.base - 10)
      g.line('medio', rgt, wing.frieze + 12, rgt, wing.base - 10)
      for (const dx of [-3.5, 0, 3.5]) g.line('fino', px + dx, wing.frieze + 16, px + dx, wing.base - 14)
      g.rect('medio', l - 3, wing.base - 10, rgt + 3, wing.base)
    }
    // Ventanas: arco con clave, vidrio rayado, montante y alféizar
    for (const { cx, w, top, bottom } of ventanas) {
      // De la ventana más cercana al templo hacia afuera
      const k = Math.round(Math.abs(cx - (ox + T.apex.x)) / paso)
      g.fase('ventana', 2.0 + k * 0.08, 0.6)
      const half = w / 2
      const arco = Array.from({ length: 25 }, (_, i) => {
        const t = Math.PI + (i / 24) * Math.PI
        return [cx + half * Math.cos(t), top + half * Math.sin(t)]
      })
      g.poly('medio', [[cx - half, bottom], ...arco, [cx + half, bottom]])
      g.line('medio', cx - half, bottom, cx + half, bottom)
      // Moldura del arco y clave
      g.poly('fino', Array.from({ length: 25 }, (_, i) => {
        const t = Math.PI + (i / 24) * Math.PI
        return [cx + (half + 5) * Math.cos(t), top + (half + 5) * Math.sin(t)]
      }))
      g.poly('medio', [[cx - 5, top - half - 8], [cx + 5, top - half - 8], [cx + 3.5, top - half + 3], [cx - 3.5, top - half + 3]], true)
      g.vhatch('fino', (x, y) => y <= bottom - 2 && (y >= top || Math.hypot(x - cx, y - top) <= half - 2.5), cx - half + 3, cx + half - 3, top - half, bottom - 2, 2.6)
      g.line('medio', cx, top - half + 1, cx, bottom)
      g.line('medio', cx - half, top + 44, cx + half, top + 44)
      g.rect('medio', cx - half - 6, bottom, cx + half + 6, bottom + 5)
      for (let y = bottom + 8; y <= bottom + 12; y += 2.4) g.line('fino', cx - half + 2, y, cx + half - 2, y)
    }
    // Zócalo
    g.fase('zocalo', 1.1, 0.9)
    g.line('grueso', a - 4, wing.base, b + 4, wing.base)
    for (let y = wing.base + 4; y < wing.bottom; y += 3.4) g.line('fino', a - 4, y, b + 4, y)
    g.line('grueso', a - 4, wing.bottom, b + 4, wing.bottom)
    // Los extremos: una esquina de sillares
    g.fase('esquina', 2.2, 0.6)
    const borde = izquierda ? a : b
    g.line('medio', borde, wing.top, borde, wing.bottom)
  }

  templo(g, ox, { sombra: true })

  // Ornamentos de la explanada: dos urnas sobre pedestales al pie de la escalinata y dos faroles más afuera.
  const urnas = [ox - 6, ox + 1006]
  // Hacia la derecha, los faroles siguen en fila: la explanada es larga y el mazo se apoya en ella.
  const faroles = [1310, 1590, 1870, 2150]
  const perfilUrna = (y) => {
    // medio ancho de la urna entre y = 562 (boca) y 600 (pie)
    if (y < 562 || y > 600) return -1
    if (y < 566) return 11
    if (y < 570) return 7 + (y - 566)
    if (y < 592) return 15 * Math.sin(Math.PI * ((y - 566) / 30)) + 3
    return 9 - (y - 592) * 0.4
  }
  const enUrna = (x, y) => urnas.some((cx) => (y >= 552 && y <= 634 && Math.abs(x - cx) <= 22) && (y >= 600 || perfilUrna(y) + 3 >= Math.abs(x - cx) || (y < 562 && Math.abs(x - cx) <= 6)))
  const enFarol = (x, y) => faroles.some((cx) => y >= 540 && y <= 638 && Math.abs(x - cx) <= (y < 570 ? 12 : y > 624 ? 10 : 5))
  const ornamento = (x, y) => enUrna(x, y) || enFarol(x, y)

  // La explanada: hiladas que se abren hacia el frente y se cortan en la escalinata y los ornamentos.
  g.fase('explanada', 0.25, 1.5)
  for (let y = wing.bottom + 4, gap = 3.2; y < H; y += gap, gap *= 1.07) {
    g.segments('fino', (x) => !sobreLaEscalinata(x, y, ox) && !ornamento(x, y), 0, W, 2, 6, (x1, x2) => g.line('fino', x1, y, x2, y))
  }
  // Juntas en perspectiva: el enlosado fuga hacia la puerta del templo
  g.fase('fuga', 0.7, 1.3)
  const fuga = { x: ox + T.apex.x, y: 470 }
  for (let x0 = -900; x0 <= W + 2400; x0 += 72) {
    const punto = (t) => [fuga.x + (x0 - fuga.x) * t, fuga.y + (H - fuga.y) * t]
    const t0 = (wing.bottom + 6 - fuga.y) / (H - fuga.y)
    g.segments('fino', (t) => {
      const [x, y] = punto(t)
      return x >= 0 && x <= W && !sobreLaEscalinata(x, y, ox) && !ornamento(x, y)
    }, t0, 1, 0.004, 0.01, (a, b) => g.line('fino', ...punto(a), ...punto(b)))
  }
  // Urnas: pedestal con cornisa y base, cuerpo panzón rayado a la derecha y una llama en la boca
  g.fase('urnas', 5.0, 0.75)
  for (const cx of urnas) {
    g.rect('medio', cx - 19, 596, cx + 19, 600)
    g.rect('medio', cx - 16, 600, cx + 16, 626)
    g.rect('medio', cx - 19, 626, cx + 19, 632)
    g.rect('fino', cx - 11, 605, cx + 11, 621)
    g.hatch('fino', (x) => x > cx + 2, cx - 14, cx + 14, 603, 624, 3)
    for (const s of [-1, 1]) {
      g.poly('medio', Array.from({ length: 39 }, (_, i) => {
        const y = 562 + i
        return [cx + s * perfilUrna(y), y]
      }))
    }
    g.line('medio', cx - 12, 562, cx + 12, 562)
    g.line('medio', cx - 10, 596, cx + 10, 596)
    g.hatch('fino', (x, y) => x > cx + 3 && x < cx + perfilUrna(y) - 1, cx, cx + 18, 568, 594, 2.6)
    g.poly('fino', [[cx, 548], [cx + 4, 556], [cx, 561], [cx - 4, 556]], true)
  }
  // Faroles: basa, poste, linterna con sus vidrios y techo
  g.fase('faroles', 5.2, 0.75)
  for (const cx of faroles) {
    g.rect('medio', cx - 9, 628, cx + 9, 636)
    g.line('medio', cx - 3, 628, cx - 2.2, 570)
    g.line('medio', cx + 3, 628, cx + 2.2, 570)
    g.poly('medio', [[cx - 7, 570], [cx + 7, 570], [cx + 10, 552], [cx - 10, 552]], true)
    g.line('fino', cx, 552, cx, 570)
    g.vhatch('fino', (x) => x > cx + 1, cx + 2, cx + 8, 555, 568, 2.2)
    g.poly('medio', [[cx - 12, 552], [cx, 543], [cx + 12, 552]], true)
    g.line('medio', cx, 543, cx, 538)
  }
  g.save('palacio.svg')
  g.saveObra(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'components', 'brand', 'palacio', 'obra.ts'), 'PALACIO')
}

// ── columna.svg: una columna sola sobre su pedestal (al pie del menú lateral).
{
  const g = new Grabado(240, 960)
  const cx = 120
  // Ábaco y equino
  g.rect('medio', 30, 40, 210, 60)
  g.hatch('fino', () => true, 33, 207, 44, 57, 3.2)
  g.poly('medio', [[40, 60], [200, 60], [186, 84], [54, 84]], true)
  g.hatch('fino', (x, y) => Math.abs(x - cx) <= 80 - (y - 60) * 0.58 - 2, 42, 198, 63, 82, 3.4)
  // Volutas mínimas a los lados del equino
  for (const sx of [-1, 1]) {
    const vx = cx + sx * 76
    g.poly('fino', Array.from({ length: 50 }, (_, i) => {
      const t = (i / 49) * Math.PI * 3.4
      const rad = 10 - i * 0.17
      return [vx + sx * rad * Math.cos(t), 73 + rad * Math.sin(t)]
    }))
  }
  // Collarino
  g.line('medio', 58, 90, 182, 90)
  g.line('fino', 58, 95, 182, 95)
  // Fuste con éntasis: se ensancha apenas hacia abajo; estrías más juntas del lado en sombra
  const top = 98
  const bottom = 740
  const halfAt = (y) => 54 + 8 * Math.sin(((y - top) / (bottom - top)) * Math.PI * 0.62)
  const lado = (s) => Array.from({ length: 41 }, (_, i) => {
    const y = top + ((bottom - top) * i) / 40
    return [cx + s * halfAt(y), y]
  })
  g.poly('grueso', lado(-1))
  g.poly('grueso', lado(1))
  const flutes = 16
  for (let j = 1; j < flutes; j++) {
    const u = Math.sin(Math.PI * (j / flutes - 0.5))
    g.poly('fino', Array.from({ length: 21 }, (_, i) => {
      const y = top + 8 + ((bottom - top - 16) * i) / 20
      return [cx + (halfAt(y) - 3) * u, y]
    }))
  }
  for (let j = 9; j < flutes; j++) {
    const u = Math.sin(Math.PI * ((j + 0.5) / flutes - 0.5))
    g.poly('fino', Array.from({ length: 21 }, (_, i) => {
      const y = top + 8 + ((bottom - top - 16) * i) / 20
      return [cx + (halfAt(y) - 3) * u, y]
    }))
  }
  // Basa: toro, escocia y toro
  g.poly('medio', [[56, 740], [184, 740], [192, 750], [192, 758], [48, 758], [48, 750]], true)
  g.hatch('fino', (x) => x > 50 && x < 190, 50, 190, 744, 755, 3)
  g.line('medio', 54, 764, 186, 764)
  g.poly('medio', [[42, 768], [198, 768], [204, 778], [204, 788], [36, 788], [36, 778]], true)
  g.hatch('fino', () => true, 40, 200, 772, 786, 3)
  g.rect('medio', 28, 788, 212, 806)
  g.hatch('fino', () => true, 31, 209, 792, 803, 3.4)
  // Pedestal: cornisa, dado con su tablero y base
  g.rect('medio', 24, 806, 216, 818)
  g.rect('medio', 36, 818, 204, 914)
  g.hatch('fino', (x, y) => !(x > 52 && x < 188 && y > 832 && y < 900), 38, 202, 822, 911, 3.6)
  g.rect('medio', 52, 832, 188, 900)
  g.hatch('fino', () => true, 58, 182, 840, 894, 7)
  g.rect('medio', 24, 914, 216, 930)
  g.hatch('fino', () => true, 27, 213, 918, 927, 3)
  g.rect('grueso', 16, 930, 224, 948)
  g.hatch('fino', () => true, 19, 221, 934, 945, 3)
  g.save('columna.svg')
}

// ── balanza.svg: la balanza de la justicia, nivelada, con un sol de rayos detrás (menú de la cuenta).
{
  const g = new Grabado(640, 520)
  const cx = 320
  const beamY = 142
  const pans = [118, 522]
  const panY = 318
  const panR = 72
  // Silueta de la balanza, para cortar los rayos
  const enLaBalanza = (x, y) => {
    if (Math.abs(x - cx) <= 16 && y >= 86 && y <= 486) return true
    if (y >= beamY - 10 && y <= beamY + 10 && x >= pans[0] - 12 && x <= pans[1] + 12) return true
    for (const px of pans) {
      if (Math.abs(x - px) <= panR + 8 && y >= panY - 14 && y <= panY + 40) return true
      // Las cuerdas: dos triángulos finos
      const t = (y - beamY) / (panY - beamY)
      if (t >= 0 && t <= 1 && Math.abs(Math.abs(x - px) - t * (panR - 6)) <= 5) return true
    }
    if (y >= 420 && y <= 492 && Math.abs(x - cx) <= 118) return true
    return false
  }
  // El sol: rayos desde el fiel, recortados en un óvalo
  for (let deg = -180; deg < 180; deg += 2.4) {
    const a = (deg * Math.PI) / 180
    const pts = []
    for (let rad = 56; rad <= 330; rad += 2) {
      const x = cx + rad * Math.cos(a)
      const y = 150 + rad * Math.sin(a) * 0.86
      const dentroDelOvalo = ((x - cx) / 316) ** 2 + ((y - 250) / 252) ** 2 <= 1
      pts.push(dentroDelOvalo && !enLaBalanza(x, y) ? [x, y] : null)
    }
    // Cada rayo es recto: de cada tramo visible alcanza con sus dos extremos.
    let tramo = []
    const cerrar = () => {
      if (tramo.length > 2) g.line('fino', ...tramo[0], ...tramo[tramo.length - 1])
      tramo = []
    }
    for (const p of pts) p ? tramo.push(p) : cerrar()
    cerrar()
  }
  // Remate esférico y fiel
  for (const rad of [11, 7, 3.5]) {
    g.poly(rad === 11 ? 'medio' : 'fino', Array.from({ length: 41 }, (_, i) => {
      const t = (i / 40) * Math.PI * 2
      return [cx + rad * Math.cos(t), 96 + rad * Math.sin(t)]
    }), true)
  }
  g.poly('medio', [[cx - 12, beamY - 4], [cx, beamY - 26], [cx + 12, beamY - 4]], true)
  // Columna central estriada
  g.line('grueso', cx - 9, 108, cx - 9, 420)
  g.line('grueso', cx + 9, 108, cx + 9, 420)
  for (const dx of [-4.5, 0, 4.5]) g.line('fino', cx + dx, 112, cx + dx, 416)
  for (const y of [180, 186, 300, 306]) g.line('medio', cx - 12, y, cx + 12, y)
  // Cruz (astil) con sus extremos
  g.line('grueso', pans[0], beamY - 4, pans[1], beamY - 4)
  g.line('grueso', pans[0], beamY + 4, pans[1], beamY + 4)
  g.line('fino', pans[0] + 6, beamY, pans[1] - 6, beamY)
  for (const px of pans) {
    g.poly('medio', Array.from({ length: 25 }, (_, i) => {
      const t = (i / 24) * Math.PI * 2
      return [px + 7 * Math.cos(t), beamY + 7 * Math.sin(t)]
    }), true)
    // Cuerdas
    g.line('medio', px, beamY + 7, px - panR + 4, panY)
    g.line('medio', px, beamY + 7, px + panR - 4, panY)
    g.line('fino', px, beamY + 7, px, panY - 8)
    // Platillo: borde elíptico y cuenco rayado
    g.poly('medio', Array.from({ length: 49 }, (_, i) => {
      const t = (i / 48) * Math.PI * 2
      return [px + panR * Math.cos(t), panY + 9 * Math.sin(t)]
    }), true)
    g.poly('medio', Array.from({ length: 25 }, (_, i) => {
      const t = (i / 24) * Math.PI
      return [px + panR * Math.cos(t), panY + 34 * Math.sin(t)]
    }))
    g.hatch('fino', (x, y) => {
      const u = (x - px) / panR
      if (Math.abs(u) >= 1) return false
      return y > panY + 9 * Math.sqrt(1 - u * u) + 1.5 && y < panY + 34 * Math.sqrt(1 - u * u) - 1
    }, px - panR, px + panR, panY + 4, panY + 34, 3)
  }
  // Pedestal escalonado
  for (const [w, y1, y2] of [[56, 420, 438], [86, 438, 460], [118, 460, 484]]) {
    g.rect('medio', cx - w, y1, cx + w, y2)
    g.hatch('fino', () => true, cx - w + 3, cx + w - 3, y1 + 4, y2 - 3, 3.4)
  }
  // Laureles al pie: dos ramas que suben hacia los platillos
  for (const s of [-1, 1]) {
    const tallo = []
    for (let i = 0; i <= 30; i++) {
      const t = i / 30
      tallo.push([cx + s * (124 + 96 * t), 482 - 92 * t - 30 * t * t])
    }
    g.poly('fino', tallo)
    for (let i = 3; i <= 30; i += 3) {
      const [x, y] = tallo[i]
      const [px, py] = tallo[i - 1]
      const ang = Math.atan2(y - py, x - px)
      for (const lado of [-1, 1]) {
        const la = ang + lado * 0.85
        const len = 15 - i * 0.18
        const tip = [x + len * Math.cos(la), y + len * Math.sin(la)]
        const mid = [(x + tip[0]) / 2, (y + tip[1]) / 2]
        const nx = -Math.sin(la) * 3.6
        const ny = Math.cos(la) * 3.6
        g.poly('fino', [[x, y], [mid[0] + nx, mid[1] + ny], tip, [mid[0] - nx, mid[1] - ny]], true)
      }
    }
  }
  g.save('balanza.svg')
}

// ── biblioteca.svg: tres estantes de códigos (portada de la cuenta).
{
  const W = 1400
  const H = 440
  const g = new Grabado(W, H)
  const rnd = semilla(1994)
  const estantes = [138, 288, 438]
  const libros = []
  for (const [k, base] of estantes.entries()) {
    let x = 6 + rnd() * 10
    while (x < W - 30) {
      // A veces un hueco o una pila acostada
      const r0 = rnd()
      if (r0 < 0.05) {
        x += 18 + rnd() * 30
        continue
      }
      if (r0 < 0.11) {
        let y = base - 6
        const ancho = 70 + rnd() * 30
        const pila = 3 + Math.floor(rnd() * 3)
        for (let i = 0; i < pila; i++) {
          const alto = 9 + rnd() * 6
          const dx = (rnd() - 0.5) * 8
          libros.push({ kind: 'h', x1: x + dx, x2: x + dx + ancho - i * 4, y1: y - alto, y2: y, tono: rnd() })
          y -= alto
        }
        x += ancho + 6
        continue
      }
      const w = 16 + rnd() * 18
      const h = 72 + rnd() * 44 - (k === 0 ? 0 : 0)
      libros.push({ kind: 'v', x1: x, x2: x + w, y1: base - 6 - h, y2: base - 6, tono: rnd() })
      x += w + 1.5 + (rnd() < 0.12 ? 3 : 0)
    }
  }
  const enUnLibro = (x, y) => libros.some(({ x1, x2, y1, y2 }) => x >= x1 - 2 && x <= x2 + 2 && y >= y1 - 2 && y <= y2 + 2)
  // El fondo del mueble, rayado, cortado en los libros
  g.hatch('fino', (x, y) => !enUnLibro(x, y) && !estantes.some((b) => y >= b - 7 && y <= b + 6), 0, W, 6, H - 6, 5, { step: 2, min: 5 })
  for (const libro of libros) {
    const { x1, x2, y1, y2, tono } = libro
    g.rect('medio', x1, y1, x2, y2)
    if (libro.kind === 'v') {
      // Lomo: rayado vertical según el tono, dos nervios y, a veces, un tejuelo
      const gap = tono < 0.35 ? 2.2 : tono < 0.7 ? 3.2 : 0
      const tejuelo = tono > 0.5 && x2 - x1 > 20
      const ly1 = y1 + (y2 - y1) * 0.3
      const ly2 = ly1 + 16
      if (gap) {
        g.vhatch('fino', (x, y) => !(tejuelo && y > ly1 - 2 && y < ly2 + 2 && x > x1 + 3 && x < x2 - 3), x1 + gap, x2 - gap * 0.5, y1 + 2, y2 - 2, gap)
      }
      for (const y of [y1 + 8, y1 + 11, y2 - 10, y2 - 7]) g.line('fino', x1 + 1, y, x2 - 1, y)
      if (tejuelo) {
        g.rect('fino', x1 + 4, ly1, x2 - 4, ly2)
        g.line('fino', x1 + 7, ly1 + 8, x2 - 7, ly1 + 8)
      }
    } else {
      const gap = tono < 0.5 ? 2.4 : 0
      if (gap) g.hatch('fino', () => true, x1 + 3, x2 - 3, y1 + 2.4, y2 - 2, gap)
      g.line('fino', x1 + 8, y1 + 1, x1 + 8, y2 - 1)
    }
  }
  // Estantes con su canto y la veta de la madera
  for (const b of estantes) {
    g.line('grueso', 0, b - 6, W, b - 6)
    g.line('medio', 0, b + 4, W, b + 4)
    for (let x = 0; x < W; x += 140 + ((b * 7) % 60)) g.poly('fino', [[x, b - 3], [x + 40, b - 1.5], [x + 90, b - 2.5], [x + 130, b - 1]])
  }
  g.save('biblioteca.svg')
}
