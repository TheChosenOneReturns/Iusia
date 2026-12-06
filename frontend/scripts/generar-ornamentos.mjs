// Genera los ornamentos grabados de Iusia (DESIGN.md §3.3.4): las piezas chicas de imprenta de valores que visten la
// interfaz alrededor de los datos, nunca sobre ellos.
//
// Uso (desde frontend/): node scripts/generar-ornamentos.mjs
// Escribe en src/assets/grabados/:
//   - filete.svg (480 × 36): una roseta de guilloché al centro, dos rombos, dos volutas y tres líneas que se afinan
//     hacia los extremos, con una onda al medio. Va bajo el título de cada pantalla.
//   - orla.svg (120 × 24, se repite a lo ancho): un cordón de cinco ondas entrelazadas entre dos filetes, como el borde
//     de un billete. Va en el canto superior de las superficies de tinta.
//   - fondo-seguridad.svg (240 × 120, se repite en las dos direcciones): dos familias de ondas que se cruzan y forman
//     un enrejado, el fondo de seguridad del papel moneda. Va arriba de cada pantalla, desvanecido.
//   - esquinero.svg (96 × 96): un esquinero con un cuarto de roseta, una voluta y una hoja. Va en las esquinas de la
//     portada del expediente.
// Como los demás grabados, se usan como máscara: el color sale de los tokens.

import { Grabado } from './grabados/base.mjs'

const TAU = Math.PI * 2

// ── filete.svg
{
  const W = 480
  const H = 36
  const g = new Grabado(W, H)
  const cx = W / 2
  const cy = H / 2
  // Roseta: 16 círculos sobre un círculo, un anillo y el centro
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU
    g.elipse('fino', cx + 4.6 * Math.cos(a), cy + 4.6 * Math.sin(a), 6.2, 6.2, { n: 28 })
  }
  g.elipse('medio', cx, cy, 11.6, 11.6, { n: 48 })
  g.elipse('fino', cx, cy, 14, 14, { n: 52 })
  g.elipse('medio', cx, cy, 1.6, 1.6, { n: 8 })
  for (const s of [-1, 1]) {
    // Rombo
    const r0 = cx + s * 19
    g.poly('medio', [[r0, cy], [r0 + s * 6, cy - 4.2], [r0 + s * 12, cy], [r0 + s * 6, cy + 4.2]], true)
    g.line('fino', r0 + s * 3, cy, r0 + s * 9, cy)
    // Voluta: una espiral que se abre hacia afuera
    const vx = cx + s * 44
    g.curva('medio', (t) => {
      const ang = t * TAU * 1.6
      const rr = 1.2 + 6.4 * t
      return [vx + s * (rr * Math.cos(ang + Math.PI)), cy - rr * Math.sin(ang + Math.PI) * 0.9]
    }, 48)
    g.curva('fino', (t) => [cx + s * (33 + 18 * t), cy + 5.5 - 3 * Math.sin(Math.PI * t)], 16)
    // Las líneas: la del medio llega más lejos y las de arriba y abajo se cortan antes
    g.line('medio', cx + s * 54, cy, cx + s * 232, cy)
    g.line('fino', cx + s * 56, cy - 4, cx + s * 206, cy - 4)
    g.line('fino', cx + s * 56, cy + 4, cx + s * 206, cy + 4)
    g.curva('fino', (t) => {
      const x = cx + s * (58 + 150 * t)
      const amp = 2.6 * (1 - t) ** 1.2
      return [x, cy - 8 + amp * Math.sin(t * 48)]
    }, 120)
    g.curva('fino', (t) => {
      const x = cx + s * (58 + 150 * t)
      const amp = 2.6 * (1 - t) ** 1.2
      return [x, cy + 8 - amp * Math.sin(t * 48)]
    }, 120)
    // Remates
    for (const d of [212, 220, 238]) g.elipse('medio', cx + s * d, cy, d === 238 ? 1.1 : 1.6, d === 238 ? 1.1 : 1.6, { n: 8 })
  }
  g.save('filete.svg')
}

// ── orla.svg: cordón de cinco ondas, período 60 (el tile de 120 contiene dos)
{
  const W = 120
  const H = 24
  const g = new Grabado(W, H)
  for (let k = 0; k < 5; k++) {
    g.curva('fino', (t) => {
      const x = -1 + (W + 2) * t
      return [x, H / 2 + 7.4 * Math.sin((TAU * x) / 60 + (k * TAU) / 5)]
    }, 160)
  }
  g.line('medio', 0, 1.4, W, 1.4)
  g.line('medio', 0, H - 1.4, W, H - 1.4)
  g.save('orla.svg')
}

// ── fondo-seguridad.svg: dos familias de ondas que se cruzan, sin costuras en las dos direcciones
{
  const W = 240
  const H = 120
  const g = new Grabado(W, H)
  const paso = 6
  for (const sentido of [1, -1]) {
    for (let y0 = -paso; y0 < H + paso; y0 += paso) {
      g.curva('fino', (t) => {
        const x = -2 + (W + 4) * t
        return [x, y0 + 3.2 * Math.sin((TAU * x) / 120 + sentido * (TAU * y0) / H)]
      }, 120)
    }
  }
  g.save('fondo-seguridad.svg')
}

// ── esquinero.svg: para la esquina de arriba a la izquierda (las otras se espejan con CSS). Una escuadra doble, una
// roseta en el vértice, dos volutas y una hoja que se afina a lo largo de cada brazo.
{
  const g = new Grabado(96, 96)
  g.poly('medio', [[92, 4], [4, 4], [4, 92]])
  g.poly('fino', [[80, 9], [9, 9], [9, 80]])
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU
    g.elipse('fino', 20 + 3.6 * Math.cos(a), 20 + 3.6 * Math.sin(a), 4.6, 4.6, { n: 20 })
  }
  g.elipse('medio', 20, 20, 9, 9, { n: 36 })
  for (const espejo of [false, true]) {
    const P = ([x, y]) => (espejo ? [y, x] : [x, y])
    // Voluta junto a la roseta
    g.curva('medio', (t) => {
      const ang = t * TAU * 1.4
      const rr = 1 + 5.4 * t
      return P([38 + rr * Math.cos(ang + Math.PI / 2), 16 + rr * Math.sin(ang + Math.PI / 2)])
    }, 40)
    // Hoja larga a lo largo del brazo
    const hoja = (t, lado) => P([46 + 40 * t, 15 + lado * 3.4 * Math.sin(Math.PI * t) ** 0.8])
    g.curva('fino', (t) => hoja(t, 1), 24)
    g.curva('fino', (t) => hoja(t, -1), 24)
    g.curva('fino', (t) => P([48 + 34 * t, 15]), 4)
    for (const d of [88, 92]) g.elipse('fino', ...P([d, 15]), 0.9, 0.9, { n: 6 })
  }
  g.save('esquinero.svg')
}
