// Genera las capas vectoriales de los 4 personajes grabados de Iusia (estilo billete, sin rasgos caricaturescos).
// Cada personaje separa fondo, traje, cabeza, pelo y anteojos para que `<PersonajeGrabado>` los anime por capas en GPU.
//
// Uso (desde frontend/): node scripts/generar-personajes.mjs
// Escribe src/components/brand/personajesData.ts

import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Grabado, enPoligono, semilla } from './grabados/base.mjs'

const ROOT = dirname(fileURLToPath(import.meta.url))
const OUT = join(ROOT, '..', 'src', 'components', 'brand', 'personajesData.ts')

const C = 120
const CABEZA = { y: 98, rx: 32, ry: 40 }
const R_INTERIOR = 103.5

const enElipse = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1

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
const enMedallon = (x, y) => Math.hypot(x - C, y - 120) <= R_INTERIOR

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
  entradas: {
    forma: (x, y) => enElipse(x, y, C, 93, 36, 45) && y < 104,
    nacimiento: (dx) => 62 + 30 * (dx / 32) ** 2,
    textura: 'arcos',
  },
}

const ROLES = [
  { id: 'letrado', peinado: 'corto', ropa: 'corbata', anteojos: false },
  { id: 'previsionalista', peinado: 'largo', ropa: 'blusa', anteojos: false },
  { id: 'perito', peinado: 'rodete', ropa: 'corbata', anteojos: true },
  { id: 'consultante', peinado: 'entradas', ropa: 'camisa', anteojos: true },
]

function joinPaths(g) {
  return [...g.groups.fino, ...g.groups.medio, ...g.groups.grueso].join('')
}

function buildPersonaje({ id, peinado, ropa, anteojos }, idx) {
  const fondo = new Grabado(240, 240, { grosor: 1.5 })
  const trajeRayado = new Grabado(240, 240, { grosor: 1.5 })
  const trajeContorno = new Grabado(240, 240, { grosor: 1.5 })
  const cabezaRayado = new Grabado(240, 240, { grosor: 1.5 })
  const cabezaContorno = new Grabado(240, 240, { grosor: 1.5 })
  const peloG = new Grabado(240, 240, { grosor: 1.5 })
  const anteojosG = new Grabado(240, 240, { grosor: 1.5 })

  void semilla(31 + idx)
  const P = peinados[peinado]
  const pelo = (x, y) => P.forma(x, y) && !(enCabeza(x, y) && y >= P.nacimiento(x - C)) && !enCuello(x, y)
  const cara = (x, y) => enCabeza(x, y) && !pelo(x, y)
  const conSaco = ropa === 'corbata' || ropa === 'blusa'
  const V = [[C - 17, 152], [C + 17, 152], [C, 226]]
  const solapas = [-1, 1].map((s) => [
    [C + s * 17, 152],
    [C + s * 20, 150],
    [C + s * 38, 177],
    [C + s * 29, 184],
    [C + s * 4, 232],
    [C, 226],
  ])
  const enV = (x, y) => conSaco && enPoligono(x, y, V)
  const enSolapa = (x, y) => conSaco && solapas.some((p) => enPoligono(x, y, p))
  const escote = (x) => 152 + 16 * Math.max(0, 1 - ((x - C) / 15) ** 2)
  const corbata = ropa === 'corbata'
    ? {
        nudo: [[C - 5, 158], [C + 5, 158], [C + 4, 168], [C - 4, 168]],
        hoja: [[C - 4, 168], [C + 4, 168], [C + 9, 212], [C, 224], [C - 9, 212]],
      }
    : null
  const enCorbata = (x, y) => !!corbata && (enPoligono(x, y, corbata.nudo) || enPoligono(x, y, corbata.hoja))
  const cuellos = ropa === 'corbata' || ropa === 'camisa'
    ? [-1, 1].map((s) => [[C + s * 15, 149], [C + s * 2, 160], [C + s * 6, 171], [C + s * 18, 158]])
    : []
  const enCuelloCamisa = (x, y) => cuellos.some((p) => enPoligono(x, y, p))
  const silueta = (x, y) => pelo(x, y) || enCabeza(x, y) || enOreja(x, y) || enCuello(x, y) || enCuerpo(x, y)
  const fueraDelMedallon = (x, y) => !enMedallon(x, y)

  // 1. Fondo del medallón: líneas horizontales finas con aire alrededor de la figura
  const aire = (x, y) => silueta(x, y) || silueta(x + 3.5, y) || silueta(x - 3.5, y) || silueta(x, y + 3.5) || silueta(x, y - 3.5)
  fondo.hatch('fino', (x, y) => enMedallon(x, y) && !aire(x, y), 14, 226, 14, 226, 6.6, { step: 2.0, min: 5 })

  // 2. Traje y cuello: se anclan al torso para permitir inclinación independiente de la cabeza
  const delante = (x, y) => pelo(x, y) || enV(x, y) || enSolapa(x, y) || enCuelloCamisa(x, y)
  const pasoTraje = ropa === 'camisa' ? 1.55 : 1.35
  for (let k = 1; k < 26; k += pasoTraje) {
    trajeRayado.trazo(
      'fino',
      Array.from({ length: 65 }, (_, j) => {
        const x = C - 128 + j * 4
        return [x, hombro(x) + k * 4.1]
      }),
      (x, y) => !enCuerpo(x, y) || delante(x, y) || fueraDelMedallon(x, y),
    )
  }

  if (ropa === 'camisa') {
    for (const d of [0, 4]) {
      trajeContorno.curva('medio', (t) => [C - 21 + 42 * t, 151 + d + 12 * Math.sin(Math.PI * t)], 20, pelo)
    }
    trajeRayado.vhatch(
      'fino',
      (x, y) =>
        enCuerpo(x, y) &&
        y > 151 + 12 * Math.sin(Math.PI * Math.min(1, Math.max(0, (x - C + 21) / 42))) + 5 &&
        y < hombro(x) + 9 &&
        !pelo(x, y),
      C - 100,
      C + 100,
      150,
      175,
      3.2,
    )
  }

  trajeContorno.trazo(
    'medio',
    Array.from({ length: 51 }, (_, j) => {
      const x = C - 100 + j * 4
      return [x, hombro(x)]
    }),
    (x, y) => pelo(x, y) || (Math.abs(x - C) < 14 && y < 156) || fueraDelMedallon(x, y),
  )

  if (conSaco) {
    for (const p of solapas) {
      trajeContorno.trazo('medio', p, (x, y) => pelo(x, y) || fueraDelMedallon(x, y), true)
      trajeRayado.dhatch(
        'fino',
        (x, y) => enPoligono(x, y, p) && !pelo(x, y) && enMedallon(x, y),
        C - 40,
        C + 40,
        148,
        226,
        2.8,
        p[0][0] < C ? 1.35 : Math.PI - 1.35,
      )
    }
    if (corbata) {
      trajeRayado.hatch(
        'fino',
        (x, y) => enV(x, y) && !enCorbata(x, y) && !enCuelloCamisa(x, y) && y > 153 && enMedallon(x, y),
        C - 17,
        C + 17,
        154,
        224,
        2.5,
      )
    }
    if (ropa === 'blusa') {
      trajeContorno.curva('medio', (t) => [C - 15 + 30 * t, escote(C - 15 + 30 * t)], 16)
      trajeRayado.hatch('fino', (x, y) => enV(x, y) && y < escote(x) - 1 && y > 153, C - 16, C + 16, 154, 170, 2.6)
      trajeRayado.hatch('fino', (x, y) => enV(x, y) && y > escote(x) + 2 && enMedallon(x, y), C - 16, C + 16, 168, 224, 2.5)
    }
  }

  for (const p of cuellos) {
    trajeContorno.poly('medio', p, true)
    trajeRayado.hatch('fino', (x, y) => enPoligono(x, y, p), C - 20, C + 20, 149, 172, 2.5)
  }

  if (corbata) {
    trajeContorno.poly('medio', corbata.nudo, true)
    trajeContorno.trazo('medio', corbata.hoja, fueraDelMedallon, true)
    trajeRayado.dhatch('fino', enCorbata, C - 10, C + 10, 158, 222, 3.6, 0.7)
  }

  const cuelloVisible = (x, y) =>
    enCuello(x, y) &&
    !pelo(x, y) &&
    (y < hombro(x) || (enV(x, y) && ropa !== 'blusa')) &&
    !enCuelloCamisa(x, y) &&
    !enCorbata(x, y)
  for (const s of [-1, 1]) {
    trajeContorno.trazo(
      'medio',
      [[C + s * 13.5, 128], [C + s * 16.5, 156]],
      (x, y) => pelo(x, y) || enCuerpo(x, y),
    )
  }
  trajeRayado.hatch('fino', (x, y) => cuelloVisible(x, y) && y >= 136, C - 18, C + 18, 126, 168, 2.9)
  trajeRayado.hatch('fino', (x, y) => cuelloVisible(x, y) && y < 136, C - 18, C + 18, 126, 136, 4.6)

  // 3. Cabeza y orejas: rayado denso sin rasgos faciales caricaturescos
  for (const o of OREJAS) {
    cabezaContorno.elipse('medio', o.x, o.y, 5.5, 9, {
      n: 14,
      oculto: (x, y) => pelo(x, y) || (enCabeza(x, y) && Math.abs(x - o.x) > 1.5),
    })
    cabezaRayado.elipse('fino', o.x + (o.x < C ? 1.2 : -1.2), o.y, 2.6, 5, {
      n: 10,
      desde: o.x < C ? Math.PI / 2 : -Math.PI / 2,
      hasta: o.x < C ? Math.PI * 1.5 : Math.PI / 2,
      oculto: pelo,
    })
  }
  cabezaRayado.hatch('fino', (x, y) => enOreja(x, y) && !pelo(x, y) && !enCabeza(x, y), C - 40, C + 40, 92, 114, 3.0)

  const ANTEOJOS = anteojos ? [-1, 1].map((s) => ({ x: C + s * 12.5, y: 101 })) : []
  const junto = (x, y) =>
    ANTEOJOS.some((a) => Math.abs(Math.hypot((x - a.x) / 8.5, (y - a.y) / 7.5) - 1) < 0.24) ||
    (ANTEOJOS.length > 0 && Math.abs(y - 100) < 2.6 && Math.abs(x - C) < 4.5)
  const sombra = (x, y) => x > C + medioAncho(y) * 0.48

  cabezaRayado.hatch('fino', (x, y) => cara(x, y) && !sombra(x, y) && !junto(x, y), C - 34, C + 34, 58, 140, 3.6)
  cabezaRayado.hatch('fino', (x, y) => cara(x, y) && sombra(x, y) && !junto(x, y), C, C + 34, 58, 140, 6.4)

  for (const s of [-1, 1]) {
    cabezaContorno.trazo(
      'medio',
      Array.from({ length: 26 }, (_, j) => {
        const y = CABEZA.y - CABEZA.ry + (2 * CABEZA.ry * j) / 25
        return [C + s * medioAncho(y), y]
      }),
      pelo,
    )
  }

  // 4. Peinado (arcos, ondas y rodete con espiral)
  const enPelo = (x, y) => pelo(x, y) && enMedallon(x, y)
  if (P.textura === 'arcos') {
    for (let rx = 7; rx <= 44; rx += 3.6) {
      peloG.elipse('fino', C + 2, 96, rx, rx * 1.2, { n: 56, oculto: (x, y) => !enPelo(x, y) })
    }
  } else if (P.textura === 'ondas') {
    for (let x0 = C - 50; x0 <= C + 50; x0 += 3.8) {
      peloG.trazo(
        'fino',
        Array.from({ length: 42 }, (_, j) => {
          const y = 36 + j * 3.4
          return [x0 + 1.4 * Math.sin(y / 11), y]
        }),
        (x, y) => !enPelo(x, y),
      )
    }
  }

  if (P.rodete) {
    const { x, y, r } = P.rodete
    peloG.elipse('medio', x, y, r, r, { n: 28 })
    peloG.trazo(
      'fino',
      Array.from({ length: 72 }, (_, j) => {
        const t = (j / 71) * Math.PI * 6.5
        const rr = (r - 1.6) * (1 - j / 75)
        return [x + rr * Math.cos(t), y + rr * Math.sin(t)]
      }),
    )
  }

  // 5. Anteojos opcionales (Perito y Consultante)
  if (anteojos) {
    for (const s of [-1, 1]) {
      anteojosG.elipse('medio', C + s * 12.5, 101, 8.5, 7.5, { n: 20 })
      anteojosG.line('medio', C + s * 21, 99, C + s * 31, 98)
    }
    anteojosG.curva('medio', (t) => [C - 4 + 8 * t, 100 - 2.2 * Math.sin(Math.PI * t)], 8)
  }

  return [
    id,
    {
      fondo: joinPaths(fondo),
      trajeRayado: joinPaths(trajeRayado),
      trajeContorno: joinPaths(trajeContorno),
      cabezaRayado: joinPaths(cabezaRayado),
      cabezaContorno: joinPaths(cabezaContorno),
      pelo: joinPaths(peloG),
      anteojos: joinPaths(anteojosG),
    },
  ]
}

const data = Object.fromEntries(ROLES.map((r, i) => buildPersonaje(r, i)))

const content = `// Generado por scripts/generar-personajes.mjs: no editar a mano.
export type RolPersonaje = 'letrado' | 'previsionalista' | 'perito' | 'consultante'

export interface PersonajeCapas {
  fondo: string
  trajeRayado: string
  trajeContorno: string
  cabezaRayado: string
  cabezaContorno: string
  pelo: string
  anteojos: string
}

export const PERSONAJES_DATA: Record<RolPersonaje, PersonajeCapas> = ${JSON.stringify(data)}
`

writeFileSync(OUT, content)
console.log(`personajesData.ts: ${(content.length / 1024).toFixed(1)} KB (${Object.keys(data).join(', ')})`)
