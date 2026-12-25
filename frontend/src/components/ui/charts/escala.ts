import type { Point2D } from './chartUtils'

/**
 * La escala de un gráfico: dónde van los renglones y cómo se nombran. Son marcas redondas del papel, no importes del caso:
 * los del caso se leen siempre arriba, tal como llegaron de la API.
 */
export function marcasDeEscala(min: number, max: number, cuantas = 4): number[] {
  if (!(max > min)) return [min]
  const crudo = (max - min) / Math.max(1, cuantas)
  const base = 10 ** Math.floor(Math.log10(crudo))
  const paso = [1, 2, 2.5, 5, 10].map((n) => n * base).find((n) => n >= crudo) ?? base * 10
  const desde = Math.floor(min / paso + 1e-9)
  const hasta = Math.ceil(max / paso - 1e-9)
  return Array.from({ length: hasta - desde + 1 }, (_, i) => Number(((desde + i) * paso).toPrecision(12)))
}

/** «$ 800 mil», «$ 1,2 M», «5 %» o el número, según cómo escribe la serie sus valores. Todos en la misma unidad. */
export function rotulosDeEscala(marcas: readonly number[], formato: (raw: string) => string): string[] {
  const muestra = formato('1.00')
  const alto = Math.max(...marcas.map(Math.abs))
  const [divisor, unidad] = alto >= 1e6 ? [1e6, '\u00a0M'] : alto >= 1e4 ? [1e3, '\u00a0mil'] : [1, '']
  return marcas.map((valor) => {
    const numero = (valor / divisor).toLocaleString('es-AR', { maximumFractionDigits: 2 })
    return `${muestra.includes('$') ? '$\u00a0' : ''}${numero}${valor === 0 ? '' : unidad}${muestra.includes('%') ? '\u00a0%' : ''}`
  })
}

type Curva = readonly [Point2D, Point2D, Point2D, Point2D]

/** Une los puntos con una curva que pasa por todos y nunca se pasa de ellos (cúbica monótona de Fritsch y Carlson). */
function curvas(puntos: readonly Point2D[]): Curva[] {
  const n = puntos.length
  if (n < 2) return []
  const dx = Array.from({ length: n - 1 }, (_, i) => puntos[i + 1]!.x - puntos[i]!.x || 1)
  const pendiente = dx.map((ancho, i) => (puntos[i + 1]!.y - puntos[i]!.y) / ancho)
  const tangente = puntos.map((_, i) => {
    if (i === 0) return pendiente[0]!
    if (i === n - 1) return pendiente[n - 2]!
    const [a, b] = [pendiente[i - 1]!, pendiente[i]!]
    return a * b <= 0 ? 0 : (3 * (dx[i - 1]! + dx[i]!)) / ((2 * dx[i]! + dx[i - 1]!) / a + (dx[i]! + 2 * dx[i - 1]!) / b)
  })
  return dx.map((ancho, i) => {
    const [desde, hasta] = [puntos[i]!, puntos[i + 1]!]
    return [desde, { x: desde.x + ancho / 3, y: desde.y + (tangente[i]! * ancho) / 3 }, { x: hasta.x - ancho / 3, y: hasta.y - (tangente[i + 1]! * ancho) / 3 }, hasta]
  })
}

const p = ({ x, y }: Point2D) => `${x.toFixed(1)},${y.toFixed(1)}`
const ida = (tramo: readonly Curva[]) => tramo.map(([, a, b, fin]) => ` C${p(a)} ${p(b)} ${p(fin)}`).join('')
const vuelta = (tramo: readonly Curva[]) => [...tramo].reverse().map(([inicio, a, b]) => ` C${p(b)} ${p(a)} ${p(inicio)}`).join('')

/** Los tramos seguidos de puntos: donde falta un dato, la línea se corta. */
function tramos<T>(puntos: readonly (T | null)[]): T[][] {
  const salida: T[][] = [[]]
  for (const punto of puntos) {
    if (punto) salida.at(-1)!.push(punto)
    else if (salida.at(-1)!.length) salida.push([])
  }
  return salida.filter((tramo) => tramo.length > 0)
}

export const lineaSuave = (puntos: readonly (Point2D | null)[]) =>
  tramos(puntos).map((tramo) => `M${p(tramo[0]!)}${tramo.length === 1 ? ' h0.01' : ida(curvas(tramo))}`).join(' ')

export const areaSuave = (puntos: readonly (Point2D | null)[], base: number) =>
  tramos(puntos).filter((tramo) => tramo.length > 1)
    .map((tramo) => `M${tramo[0]!.x.toFixed(1)},${base.toFixed(1)} L${p(tramo[0]!)}${ida(curvas(tramo))} L${tramo.at(-1)!.x.toFixed(1)},${base.toFixed(1)} Z`).join(' ')

/** Lo que hay entre dos líneas: lo que se debe cada mes. */
export function bandaSuave(una: readonly (Point2D | null)[], otra: readonly (Point2D | null)[]) {
  const pares = una.map((punto, i) => (punto && otra[i] ? [punto, otra[i]!] as const : null))
  return tramos(pares).filter((tramo) => tramo.length > 1).map((tramo) => {
    const abajo = curvas(tramo.map(([, b]) => b))
    return `M${p(tramo[0]![0])}${ida(curvas(tramo.map(([a]) => a)))} L${p(tramo.at(-1)![1])}${vuelta(abajo)} Z`
  }).join(' ')
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export interface MarcaDeMes { indice: number; texto: string; anio?: string }

/** Con pocos meses se nombra cada uno, con el año donde empieza; con muchos, los años. */
export function marcasDeMeses(periodos: readonly string[], desde: number, hasta: number, ancho: number): MarcaDeMes[] {
  const a = Math.max(0, Math.ceil(desde - 0.01))
  const b = Math.min(periodos.length - 1, Math.floor(hasta + 0.01))
  const visibles = Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i)
  const mesDe = (i: number) => Number(periodos[i]!.slice(5, 7))
  const lugar = ancho / Math.max(1, visibles.length)
  if (visibles.length <= 26) {
    const cada = Math.max(1, Math.ceil(38 / lugar))
    return visibles.filter((i) => (b - i) % cada === 0).map((i, orden) => ({
      indice: i, texto: MESES[mesDe(i) - 1]!, ...(orden === 0 || mesDe(i) <= cada && i !== a ? { anio: periodos[i]!.slice(0, 4) } : {}),
    }))
  }
  const eneros = visibles.filter((i) => mesDe(i) === 1)
  const salto = Math.max(1, Math.ceil((eneros.length * 46) / ancho))
  return eneros.filter((_, i) => i % salto === 0).map((i) => ({ indice: i, texto: periodos[i]!.slice(0, 4) }))
}
