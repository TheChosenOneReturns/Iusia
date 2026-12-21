import type { DocumentLine } from '../../lib/documentos/tipos'
import { formatPeriodo } from '../../lib/format'
import type { CampoDelDetalle } from './conciliacionDraft'

/**
 * Convierte los renglones del detalle del beneficio en datos para revisar (E2-04). Solo transcribe.
 *
 * ANSES no publica el formato, así que no supone columnas fijas: junta los renglones que traen un mes y números, y
 * propone qué es cada columna. Si en casi todos el producto de dos columnas da una tercera, esas son la remuneración,
 * el coeficiente y la actualizada. Lo que propone se confirma en la pantalla.
 */

export const columnasPosibles = {
  remuneracion: 'Remuneración',
  coeficiente: 'Coeficiente',
  actualizada: 'Actualizada',
  ignorar: 'No usar',
} as const
export type Columna = keyof typeof columnasPosibles

export interface DatoLeido {
  valor: string
  page: number
  lineas: number[]
}

export interface FilaLeida {
  periodo: string
  tipo: 'dependencia' | 'autonomo'
  /** Con punto decimal y sin separador de miles. */
  valores: string[]
  page: number
  lineas: number[]
}

export interface DetalleLeido {
  datos: Partial<Record<CampoDelDetalle, DatoLeido>>
  filas: FilaLeida[]
  columnas: Columna[]
  /** Las columnas salieron de la cuenta: remuneración × coeficiente = actualizada. */
  comprobadas: boolean
  avisos: string[]
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const NUMERO = /(?<![\d.,/-])(?:\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d{1,3}(?:,\d{3})+\.\d+|\d+(?:[.,]\d+)?)(?![\d/]|[.,-]\d)/g

const simplificar = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** «1.234.567,89», «1,234,567.89» o «1,405108» con punto decimal. */
function normalizar(numero: string) {
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(numero)) return numero.replace(/\./g, '').replace(',', '.')
  if (/^\d{1,3}(?:,\d{3})+\.\d+$/.test(numero)) return numero.replace(/,/g, '')
  return numero.replace(',', '.')
}

/** Un importe con sus dos decimales: el documento puede traer más. */
export function comoImporte(valor: string) {
  const [entero, decimales = ''] = valor.split('.')
  return `${entero}.${decimales.slice(0, 2).padEnd(2, '0')}`
}

const FECHA = /(?<!\d)(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?!\d)/

function fechaDe(texto: string) {
  const [, dia, mes, anio] = FECHA.exec(texto) ?? []
  return anio && Number(mes) <= 12 && Number(dia) <= 31 ? `${anio}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}` : undefined
}

/** El mes de un renglón y lo que sigue. Una fecha con día no es un mes. */
function mesDe(texto: string): { periodo: string; resto: string } | undefined {
  const formas: [RegExp, (partes: RegExpExecArray) => [anio: string, mes: string]][] = [
    [/(?<![\d/.-])(0?[1-9]|1[0-2])\s?[/-]\s?((?:19|20)\d{2})(?![\d/-])/, (p) => [p[2], p[1]]],
    [/(?<![\d/.-])((?:19|20)\d{2})\s?[/-]\s?(0?[1-9]|1[0-2])(?![\d/-])/, (p) => [p[1], p[2]]],
    [/(?<![\d/.,-])((?:19|20)\d{2})(0[1-9]|1[0-2])(?![\d/.,-])/, (p) => [p[1], p[2]]],
    [/\b(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\.?\s*(?:de[l]?\s+|[/-])?\s*((?:19|20)\d{2})\b/,
      (p) => [p[2], String(MESES.indexOf(p[1] === 'set' ? 'sep' : p[1]) + 1)]],
  ]
  const plano = simplificar(texto)
  for (const [forma, leer] of formas) {
    const partes = forma.exec(plano)
    if (!partes) continue
    const [anio, mes] = leer(partes)
    return { periodo: `${anio}-${mes.padStart(2, '0')}`, resto: plano.slice(partes.index + partes[0].length) }
  }
}

const numerosDe = (texto: string) => [...texto.matchAll(NUMERO)].map(([numero]) => normalizar(numero))

/** Cada rótulo con el número que le sigue: un renglón puede traer varios («PBU 203.182,22  PC 300.000,00»). */
function rotulados(texto: string) {
  const plano = simplificar(texto)
  const pares: { rotulo: string; numero: string }[] = []
  let desde = 0
  for (const partes of plano.matchAll(NUMERO)) {
    pares.push({ rotulo: plano.slice(desde, partes.index), numero: normalizar(partes[0]) })
    desde = partes.index + partes[0].length
  }
  return pares
}

const ROTULOS: [RegExp, CampoDelDetalle][] = [
  [/\banos?\b.*\b(pap|adicional por permanencia|posterior(es)?)\b|\b(pap|adicional por permanencia)\b.*\banos?\b/, 'anios_pap'],
  [/\banos?\b.*\b(pc|compensatoria|anterior(es)?)\b|\b(pc|compensatoria)\b.*\banos?\b/, 'anios_pc'],
  [/\bpromedio\b.*\b(autonom|rentas?)|\b(autonom|rentas?)\w*.*\bpromedio\b/, 'promedio_autonomo'],
  [/\bpromedio\b/, 'promedio_dependencia'],
  [/\bpbu\b|\bbasica universal\b/, 'pbu'],
  [/\bpap\b|\badicional por permanencia\b/, 'pap'],
  [/\bpc\b|\bcompensatoria\b/, 'pc'],
  [/\bhaber (inicial|otorgado|total|bruto|mensual)\b|\btotal (del )?haber\b/, 'haber_inicial'],
]

/** Qué dato nombra un rótulo, si el número tiene la forma de ese dato. */
function campoDe(rotulo: string, numero: string): CampoDelDetalle | undefined {
  const campo = ROTULOS.find(([forma]) => forma.test(rotulo))?.[1]
  if (!campo) return undefined
  const entero = /^\d{1,2}$/.test(numero) && Number(numero) <= 70
  if (campo === 'anios_pc' || campo === 'anios_pap') return entero ? campo : undefined
  // Un importe trae sus centavos: un número suelto al lado de «PC» puede ser un artículo o un código.
  return /\.\d{2}$/.test(numero) ? campo : undefined
}

function mediana(valores: number[]) {
  const orden = [...valores].sort((a, b) => a - b)
  return orden[Math.floor(orden.length / 2)] ?? 0
}

/**
 * Qué es cada columna. Los productos son solo para reconocerlas: ningún importe sale de acá.
 */
export function reconocerColumnas(filas: readonly { valores: readonly string[] }[]): { columnas: Columna[]; comprobadas: boolean } {
  const cantidad = filas[0]?.valores.length ?? 0
  const columnas: Columna[] = Array.from({ length: cantidad }, () => 'ignorar')
  const numeros = filas.map(({ valores }) => valores.map(Number))
  let mejor: { a: number; b: number; producto: number; aciertos: number } | undefined
  for (let a = 0; a < cantidad; a++) {
    for (let b = a + 1; b < cantidad; b++) {
      for (let producto = 0; producto < cantidad; producto++) {
        if (producto === a || producto === b) continue
        const aciertos = numeros.filter((fila) => {
          const esperado = fila[a] * fila[b]
          return esperado > 0 && Math.abs(esperado - fila[producto]) <= Math.max(1, fila[producto] * 0.0005)
        }).length
        if (aciertos > (mejor?.aciertos ?? 0)) mejor = { a, b, producto, aciertos }
      }
    }
  }
  // En algunos meses la actualizada está limitada por un tope: alcanza con que la cuenta dé en la mayoría.
  if (mejor && mejor.aciertos >= Math.max(1, filas.length * 0.5)) {
    const { a, b, producto } = mejor
    const [coeficiente, remuneracion] = mediana(numeros.map((f) => f[a])) < mediana(numeros.map((f) => f[b])) ? [a, b] : [b, a]
    columnas[remuneracion] = 'remuneracion'
    columnas[coeficiente] = 'coeficiente'
    columnas[producto] = 'actualizada'
    return { columnas, comprobadas: true }
  }
  if (cantidad === 1) columnas[0] = 'remuneracion'
  else if (cantidad > 1) {
    const conDecimales = (columna: number) => filas.filter(({ valores }) => (valores[columna].split('.')[1]?.length ?? 0) > 2).length
    columnas[0] = 'remuneracion'
    columnas[1] = conDecimales(1) >= filas.length / 2 ? 'coeficiente' : 'actualizada'
    if (cantidad > 2) columnas[2] = columnas[1] === 'coeficiente' ? 'actualizada' : 'ignorar'
  }
  return { columnas, comprobadas: false }
}

export function leerDetalle(lineas: readonly DocumentLine[]): DetalleLeido {
  const datos: DetalleLeido['datos'] = {}
  const filas: FilaLeida[] = []
  let tipo: FilaLeida['tipo'] = 'dependencia'

  lineas.forEach(({ page, text }, indice) => {
    const lugar = { page, lineas: [indice] }
    const plano = simplificar(text)
    const fecha = fechaDe(plano)
    if (fecha) {
      if (/\bcese\b/.test(plano)) datos.fecha_cese ??= { valor: fecha, ...lugar }
      else if (/\balta\b|\binicial de pago\b|\bfip\b/.test(plano)) datos.periodo_alta ??= { valor: fecha.slice(0, 7), ...lugar }
    }
    const mes = fecha ? undefined : mesDe(text)
    const valores = mes ? numerosDe(mes.resto) : []
    if (mes && valores.length) {
      filas.push({ periodo: mes.periodo, tipo, valores, ...lugar })
      return
    }
    if (mes && /\balta\b/.test(plano)) datos.periodo_alta ??= { valor: mes.periodo, ...lugar }
    // El título de una sección dice de qué servicios son los meses que siguen.
    if (!/\d/.test(plano)) {
      if (/\bautonom/.test(plano)) tipo = 'autonomo'
      else if (/\bdependencia\b/.test(plano)) tipo = 'dependencia'
    }
    for (const { rotulo, numero } of rotulados(text.replace(FECHA, ' '))) {
      const campo = campoDe(rotulo, numero)
      if (campo) datos[campo] ??= { valor: numero, ...lugar }
    }
  })

  // La tabla es la forma que más se repite. Un renglón con otra cantidad de números no se adivina: se informa.
  const cuenta = new Map<number, number>()
  for (const { valores } of filas) cuenta.set(valores.length, (cuenta.get(valores.length) ?? 0) + 1)
  const comun = [...cuenta].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0
  const delaTabla = filas.filter(({ valores }) => valores.length === comun)
  const afuera = filas.filter(({ valores }) => valores.length !== comun)
  const avisos: string[] = []
  if (afuera.length) {
    const cuales = afuera.map(({ periodo, page }) => `${formatPeriodo(periodo)} (pág. ${page})`)
    const vistos = cuales.slice(0, 6).join(', ') + (cuales.length > 6 ? ` y ${cuales.length - 6} más` : '')
    avisos.push(afuera.length === 1
      ? `No se tomó ${vistos}: el renglón trae otra cantidad de números que los demás. Si es de la tabla, cargalo a mano después.`
      : `No se tomaron ${vistos}: los renglones traen otra cantidad de números que los demás. Si son de la tabla, cargalos a mano después.`)
  }
  if (!delaTabla.length && !Object.keys(datos).length) {
    avisos.push('No encontramos el haber, sus componentes ni los meses. ¿Es el detalle del beneficio? Podés cargar los datos a mano.')
  }
  return { datos, filas: delaTabla, ...reconocerColumnas(delaTabla), avisos }
}
