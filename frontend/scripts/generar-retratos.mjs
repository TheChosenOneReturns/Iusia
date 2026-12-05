// Genera los retratos grabados de la cuenta (DESIGN.md §3.3.3): un busto genérico dentro de un medallón, hecho con
// líneas como los retratos de los billetes, pero sin rasgos: nadie en particular. Van en la foto de perfil.
//
// Uso (desde frontend/): node scripts/generar-retratos.mjs
// Escribe en src/assets/grabados/ retrato-1.svg a retrato-6.svg (240 × 240):
//   1. pelo corto, saco y corbata            4. rulos y suéter
//   2. pelo largo, saco y blusa              5. carré con raya al costado, saco y blusa
//   3. rodete, saco y corbata                6. entradas, anteojos, suéter y camisa
// Los trazos son más gruesos que en las viñetas (`grosor`), porque el retrato se ve de 30 a 100 px.
// Se pinta con tinta clara sobre el morado del avatar: más líneas es más luz. La cara y la camisa van densas, el saco
// y el pelo a medio tono, y el fondo, la corbata y las sombras, espaciados.

import { Grabado, enPoligono, semilla } from './grabados/base.mjs'

const C = 120
const CABEZA = { y: 98, rx: 32, ry: 40 }
const R = 116

const enElipse = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
/** Medio ancho de la cabeza a la altura `y` (un huevo: más angosta hacia el mentón), o -1 fuera de ella. */
const medioAncho = (y) => {
  const dy = (y - CABEZA.y) / CABEZA.ry
  if (Math.abs(dy) > 1) return -1
  return CABEZA.rx * Math.sqrt(1 - dy * dy) * (dy > 0 ? 1 - 0.2 * dy * dy : 1)
}
const enCabeza = (x, y) => {
  const w = medioAncho(y)
  return w >= 0 && Math.abs(x - C) <= w
}
const enCuello = (x, y) => y >= 124 && y <= 160 && Math.abs(x - C) <= 13.5 + (y - 124) * 0.1
const hombro = (x) => {
  const s = Math.min(1, Math.max(0, (Math.abs(x - C) - 14) / 86))
  return 152 + 38 * s ** 1.4 + 16 * s ** 8
}
const enCuerpo = (x, y) => y >= hombro(x) && Math.abs(x - C) <= 100 + 0.45 * Math.max(0, y - 200)
const OREJAS = [-1, 1].map((s) => ({ x: C + s * 32.5, y: 103 }))
const enOreja = (x, y) => OREJAS.some((o) => enElipse(x, y, o.x, o.y, 5.5, 9))
const enMedallon = (x, y) => Math.hypot(x - C, y - 120) <= R - 9

// ── Peinados: la forma del pelo, la línea donde empieza la cara y la textura
const peinados = {
  corto: {
    forma: (x, y) => enElipse(x, y, C, 93, 36.5, 45.5) && y < 110,
    nacimiento: (dx) => 75 + 24 * (dx / 32) ** 2,
    textura: 'arcos',
  },
  largo: {
    forma: (x, y) => enElipse(x, y, C, 104, 47, 66) && y < 170,
    nacimiento: (dx) => (Math.abs(dx) > 24 ? 999 : 72 + 10 * (Math.abs(dx) / 24) ** 2),
    textura: 'ondas',
  },
  rodete: {
    forma: (x, y) => (enElipse(x, y, C, 92, 35.5, 44.5) && y < 104) || Math.hypot(x - C, y - 49) <= 15,
    nacimiento: (dx) => 74 + 22 * (dx / 32) ** 2,
    textura: 'arcos',
    rodete: { x: C, y: 49, r: 15 },
  },
  rulos: {
    forma: (x, y) => {
      if (enElipse(x, y, C, 90, 41, 47) && y < 118) return true
      for (let deg = 150; deg <= 390; deg += 15) {
        const a = (deg * Math.PI) / 180
        if (Math.hypot(x - (C + 41 * Math.cos(a)), y - (90 + 47 * Math.sin(a))) <= 12.5 && y < 122) return true
      }
      return false
    },
    nacimiento: (dx) => (Math.abs(dx) > 29 ? 999 : 82 + 16 * (dx / 32) ** 2),
    textura: 'rulos',
  },
  carre: {
    forma: (x, y) => enElipse(x, y, C, 97, 42, 50) && y < 134,
    nacimiento: (dx) => (Math.abs(dx) > 27 ? 999 : 70 + (dx + 27) * 0.42),
    textura: 'barrido',
  },
  entradas: {
    forma: (x, y) => enElipse(x, y, C, 93, 36, 45) && y < 104,
    nacimiento: (dx) => 62 + 30 * (dx / 32) ** 2,
    textura: 'arcos',
    anteojos: true,
  },
}

const retratos = [
  { peinado: 'corto', ropa: 'corbata' },
  { peinado: 'largo', ropa: 'blusa' },
  { peinado: 'rodete', ropa: 'corbata' },
  { peinado: 'rulos', ropa: 'sueter' },
  { peinado: 'carre', ropa: 'blusa' },
  { peinado: 'entradas', ropa: 'camisa' },
]

retratos.forEach(({ peinado, ropa }, i) => {
  const g = new Grabado(240, 240, { grosor: 1.8 })
  const rnd = semilla(31 + i)
  const P = peinados[peinado]
  const pelo = (x, y) => P.forma(x, y) && !(enCabeza(x, y) && y >= P.nacimiento(x - C)) && !enCuello(x, y)
  const cara = (x, y) => enCabeza(x, y) && !pelo(x, y)
  const conSaco = ropa === 'corbata' || ropa === 'blusa'
  const V = [[C - 17, 152], [C + 17, 152], [C, 226]]
  const solapas = [-1, 1].map((s) => [[C + s * 17, 152], [C + s * 20, 150], [C + s * 38, 177], [C + s * 29, 184], [C + s * 4, 232], [C, 226]])
  const enV = (x, y) => conSaco && enPoligono(x, y, V)
  const enSolapa = (x, y) => conSaco && solapas.some((p) => enPoligono(x, y, p))
  const escote = (x) => 152 + 16 * Math.max(0, 1 - ((x - C) / 15) ** 2)
  const corbata = ropa === 'corbata'
    ? { nudo: [[C - 5, 158], [C + 5, 158], [C + 4, 168], [C - 4, 168]], hoja: [[C - 4, 168], [C + 4, 168], [C + 9, 212], [C, 224], [C - 9, 212]] }
    : null
  const enCorbata = (x, y) => !!corbata && (enPoligono(x, y, corbata.nudo) || enPoligono(x, y, corbata.hoja))
  const cuellos = ropa === 'corbata' || ropa === 'camisa'
    ? [-1, 1].map((s) => [[C + s * 15, 149], [C + s * 2, 160], [C + s * 6, 171], [C + s * 18, 158]])
    : []
  const enCuelloCamisa = (x, y) => cuellos.some((p) => enPoligono(x, y, p))
  const silueta = (x, y) => pelo(x, y) || enCabeza(x, y) || enOreja(x, y) || enCuello(x, y) || enCuerpo(x, y)
  const fueraDelMedallon = (x, y) => !enMedallon(x, y)

  // Fondo: líneas finas y espaciadas, cortadas en la figura con un poco de aire
  const aire = (x, y) => silueta(x, y) || silueta(x + 3, y) || silueta(x - 3, y) || silueta(x, y + 3) || silueta(x, y - 3)
  g.hatch('fino', (x, y) => enMedallon(x, y) && !aire(x, y), 6, 234, 8, 232, 5.4, { step: 1.5, min: 4 })

  // Cuerpo: el saco (o el suéter) en líneas que siguen los hombros, más juntas del lado en sombra
  const delante = (x, y) => pelo(x, y) || enV(x, y) || enSolapa(x, y) || enCuelloCamisa(x, y)
  for (let k = 1; k < 30; k += ropa === 'sueter' ? 1.2 : 1) {
    for (const extra of [0, 0.5]) {
      g.trazo('fino', Array.from({ length: 131 }, (_, j) => {
        const x = C - 130 + j * 2
        return [x, hombro(x) + (k + extra) * 3.3]
      }), (x, y) => !enCuerpo(x, y) || delante(x, y) || fueraDelMedallon(x, y) || (extra > 0 && x > C - 22))
    }
  }
  if (ropa === 'sueter' || ropa === 'camisa') {
    // Cuello redondo del suéter, doble
    for (const d of [0, 4]) g.curva('medio', (t) => [C - 21 + 42 * t, 151 + d + 12 * Math.sin(Math.PI * t)], 24, pelo)
    g.vhatch('fino', (x, y) => enCuerpo(x, y) && y > 151 + 12 * Math.sin(Math.PI * Math.min(1, Math.max(0, (x - C + 21) / 42))) + 5 && y < hombro(x) + 9 && !pelo(x, y), C - 100, C + 100, 150, 175, 3)
  }
  // Contorno de los hombros
  g.trazo('medio', Array.from({ length: 101 }, (_, j) => {
    const x = C - 100 + j * 2
    return [x, hombro(x)]
  }), (x, y) => pelo(x, y) || (Math.abs(x - C) < 14 && y < 156) || fueraDelMedallon(x, y))
  if (conSaco) {
    for (const p of solapas) {
      g.trazo('medio', p, (x, y) => pelo(x, y) || fueraDelMedallon(x, y), true)
      g.dhatch('fino', (x, y) => enPoligono(x, y, p) && !pelo(x, y) && enMedallon(x, y), C - 40, C + 40, 148, 234, 2.2, p[0][0] < C ? 1.35 : Math.PI - 1.35)
    }
    if (corbata) {
      g.hatch('fino', (x, y) => enV(x, y) && !enCorbata(x, y) && !enCuelloCamisa(x, y) && y > 153 && enMedallon(x, y), C - 17, C + 17, 154, 230, 1.9)
    }
    if (ropa === 'blusa') {
      // Escote redondo: piel arriba, blusa con pocas líneas abajo
      g.curva('medio', (t) => [C - 15 + 30 * t, escote(C - 15 + 30 * t)], 20)
      g.hatch('fino', (x, y) => enV(x, y) && y < escote(x) - 1 && y > 153, C - 16, C + 16, 154, 170, 2.2)
      g.hatch('fino', (x, y) => enV(x, y) && y > escote(x) + 2 && enMedallon(x, y), C - 16, C + 16, 168, 232, 1.9)
    }
  }
  for (const p of cuellos) {
    g.poly('medio', p, true)
    g.hatch('fino', (x, y) => enPoligono(x, y, p), C - 20, C + 20, 149, 172, 1.9)
  }
  if (corbata) {
    g.poly('medio', corbata.nudo, true)
    g.trazo('medio', corbata.hoja, fueraDelMedallon, true)
    g.dhatch('fino', enCorbata, C - 10, C + 10, 158, 226, 3.4, 0.7)
  }

  // Cuello: rayado horizontal, más denso bajo el mentón
  const cuelloVisible = (x, y) => enCuello(x, y) && !pelo(x, y) && (y < hombro(x) || (enV(x, y) && ropa !== 'blusa')) && !enCuelloCamisa(x, y) && !enCorbata(x, y)
  for (const s of [-1, 1]) g.trazo('medio', [[C + s * 13.5, 128], [C + s * 16.5, 156]], (x, y) => pelo(x, y) || enCuerpo(x, y))
  g.hatch('fino', (x, y) => cuelloVisible(x, y) && y >= 136, C - 18, C + 18, 126, 168, 2.6)
  g.hatch('fino', (x, y) => cuelloVisible(x, y) && y < 136, C - 18, C + 18, 126, 136, 4.4)

  // Orejas
  for (const o of OREJAS) {
    g.elipse('medio', o.x, o.y, 5.5, 9, { oculto: (x, y) => pelo(x, y) || (enCabeza(x, y) && Math.abs(x - o.x) > 1.5) })
    g.elipse('fino', o.x + (o.x < C ? 1.2 : -1.2), o.y, 2.6, 5, { desde: o.x < C ? Math.PI / 2 : -Math.PI / 2, hasta: o.x < C ? Math.PI * 1.5 : Math.PI / 2, oculto: pelo })
  }

  g.hatch('fino', (x, y) => enOreja(x, y) && !pelo(x, y) && !enCabeza(x, y), C - 40, C + 40, 92, 114, 2.6)

  // La cara: sin rasgos. Densa (clara), con más luz a la izquierda y sombra a la derecha. Si hay anteojos, el rayado
  // deja un aire alrededor del armazón para que se lea.
  const ANTEOJOS = P.anteojos ? [-1, 1].map((s) => ({ x: C + s * 12.5, y: 101 })) : []
  const junto = (x, y) => ANTEOJOS.some((a) => Math.abs(Math.hypot((x - a.x) / 8.5, (y - a.y) / 7.5) - 1) < 0.24)
    || (ANTEOJOS.length > 0 && Math.abs(y - 100) < 2.6 && Math.abs(x - C) < 4.5)
  const luz = (x, y) => enElipse(x, y, C - 10, CABEZA.y - 6, 14, 24)
  const sombra = (x, y) => x > C + medioAncho(y) * 0.45
  g.hatch('fino', (x, y) => cara(x, y) && !sombra(x, y) && !junto(x, y), C - 34, C + 34, 58, 140, 2.1)
  g.hatch('fino', (x, y) => cara(x, y) && sombra(x, y) && !junto(x, y), C, C + 34, 58, 140, 4.2)
  g.hatch('fino', (x, y) => cara(x, y) && luz(x, y) && !junto(x, y), C - 34, C + 34, 59.05, 140, 2.1)
  for (const s of [-1, 1]) {
    g.trazo('medio', Array.from({ length: 41 }, (_, j) => {
      const y = CABEZA.y - CABEZA.ry + (2 * CABEZA.ry * j) / 40
      return [C + s * medioAncho(y), y]
    }), pelo)
  }

  // El pelo
  const enPelo = (x, y) => pelo(x, y) && enMedallon(x, y)
  if (P.textura === 'arcos') {
    for (let rx = 6; rx <= 44; rx += 2.3) g.elipse('fino', C + 2, 96, rx, rx * 1.2, { n: 90, oculto: (x, y) => !enPelo(x, y) })
  } else if (P.textura === 'ondas') {
    for (let x0 = C - 52; x0 <= C + 52; x0 += 2.4) {
      g.trazo('fino', Array.from({ length: 71 }, (_, j) => {
        const y = 36 + j * 2
        return [x0 + 1.4 * Math.sin(y / 11), y]
      }), (x, y) => !enPelo(x, y))
    }
  } else if (P.textura === 'rulos') {
    for (let y = 36; y <= 124; y += 4.6) {
      for (let x = C - 58; x <= C + 58; x += 4.6) {
        const px = x + (rnd() - 0.5) * 2.4 + ((y / 4.6) % 2) * 2.3
        const py = y + (rnd() - 0.5) * 2.4
        if (enPelo(px, py)) g.elipse('fino', px, py, 2.1, 2.1, { n: 9, oculto: (a, b) => !enPelo(a, b) })
      }
    }
  } else if (P.textura === 'barrido') {
    for (let rr = 30; rr <= 140; rr += 2.3) g.elipse('fino', C - 70, 50, rr, rr * 0.9, { n: 140, oculto: (x, y) => !enPelo(x, y) })
  }
  if (P.rodete) {
    const { x, y, r } = P.rodete
    g.elipse('medio', x, y, r, r)
    g.trazo('fino', Array.from({ length: 121 }, (_, j) => {
      const t = (j / 120) * Math.PI * 7
      const rr = (r - 1.5) * (1 - j / 125)
      return [x + rr * Math.cos(t), y + rr * Math.sin(t)]
    }))
  }
  if (P.anteojos) {
    for (const s of [-1, 1]) {
      g.elipse('medio', C + s * 12.5, 101, 8.5, 7.5)
      g.line('medio', C + s * 21, 99, C + s * 31, 98)
    }
    g.curva('medio', (t) => [C - 4 + 8 * t, 100 - 2.2 * Math.sin(Math.PI * t)], 8)
  }

  // El medallón: borde, perlas y un filete
  g.elipse('grueso', C, 120, R, R, { n: 160 })
  for (let deg = 0; deg < 360; deg += 9) {
    const a = (deg * Math.PI) / 180
    g.elipse('fino', C + (R - 5.5) * Math.cos(a), 120 + (R - 5.5) * Math.sin(a), 1.5, 1.5, { n: 8 })
  }
  g.save(`retrato-${i + 1}.svg`)
})
