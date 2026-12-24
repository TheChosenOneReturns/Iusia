import Papa from 'papaparse'

/**
 * El separador de una planilla: el que da más columnas sin que las filas queden más desparejas que con el anterior.
 * Papa Parse lo adivinaba así hasta la 5.5. Desde la 5.7 elige el más parejo, y con filas que terminan antes toma la
 * coma de los decimales («25000,00») por separador.
 */
function separadorDe(text: string) {
  let elegido = { separador: ',', desparejas: Infinity, columnas: 1.99 }
  for (const separador of ['\t', ';', ',']) {
    const { data } = Papa.parse<string[]>(text, { skipEmptyLines: 'greedy', delimiter: separador, preview: 10 })
    const anchos = data.map((row) => row.length)
    const columnas = anchos.reduce((suma, ancho) => suma + ancho, 0) / Math.max(1, anchos.length)
    const desparejas = anchos.reduce((suma, ancho, i) => suma + (i ? Math.abs(ancho - anchos[i - 1]) : 0), 0)
    if (desparejas <= elegido.desparejas && columnas > elegido.columnas) elegido = { separador, desparejas, columnas }
  }
  return elegido.separador
}

/**
 * Lee filas de una planilla: un archivo CSV o lo que se pega desde Excel o Google Sheets (T-66). Acepta coma, punto y
 * coma o tabulador. El encabezado es opcional: si la primera fila no nombra ninguna columna, las columnas se toman en
 * el orden de las obligatorias y después las opcionales.
 */
export function readCsvRows(text: string, required: readonly string[], optional: readonly string[] = []) {
  const limpio = text.replace(/^\uFEFF/, '')
  const { data, errors } = Papa.parse<string[]>(limpio, { skipEmptyLines: 'greedy', delimiter: separadorDe(limpio) })
  if (errors.length > 0) {
    throw new Error('Revisá el separador y las comillas de la planilla.')
  }

  const allowed = [...required, ...optional]
  const first = (data[0] ?? []).map((key) => key.trim().toLowerCase())
  const withHeader = first.some((key) => allowed.includes(key))
  const rows = withHeader ? data.slice(1) : data
  const widest = Math.max(0, ...rows.map((row) => row.length))
  const keys = withHeader ? first : allowed.slice(0, widest)
  if (
    new Set(keys).size !== keys.length ||
    required.some((key) => !keys.includes(key)) ||
    keys.some((key) => !allowed.includes(key)) ||
    (withHeader ? first.length : widest) > allowed.length
  ) {
    throw new Error(withHeader
      ? 'Verificá los encabezados. Columnas obligatorias: ' + required.join(', ') + '.'
      : 'Verificá las columnas: van ' + required.join(', ') + (optional.length ? ' y, si querés, ' + optional.join(', ') : '') + ', en ese orden.')
  }
  if (rows.length === 0) {
    throw new Error('La planilla no tiene filas de datos.')
  }

  // Una fila puede terminar antes si lo que falta es opcional: al copiar de una planilla, las celdas vacías del final
  // no viajan.
  return rows.map((row, index) => {
    if (row.length > keys.length || keys.slice(row.length).some((key) => required.includes(key))) {
      throw new Error('La fila de datos ' + (index + 1) + ' tiene una cantidad de columnas incorrecta.')
    }
    return Object.fromEntries(keys.map((key, column) => [key, (row[column] ?? '').trim()]))
  })
}

/**
 * Un período como lo escribe una planilla, en AAAA-MM: «10/2026», «10-2026», «2026/10» o una fecha «31/10/2026».
 * Lo que no reconoce queda igual, y la validación del campo dice qué está mal.
 */
export function periodoDePlanilla(value: string) {
  const text = value.trim()
  const mesAnio = /^(\d{1,2})[/-](\d{4})$/.exec(text)
  if (mesAnio) return mesAnio[2] + '-' + mesAnio[1].padStart(2, '0')
  const anioMes = /^(\d{4})\/(\d{1,2})$/.exec(text)
  if (anioMes) return anioMes[1] + '-' + anioMes[2].padStart(2, '0')
  const fecha = /^\d{1,2}\/(\d{1,2})\/(\d{4})$/.exec(text)
  if (fecha) return fecha[2] + '-' + fecha[1].padStart(2, '0')
  return text
}

/** Una fecha como la escribe una planilla, en AAAA-MM-DD: «31/10/2026» o «31-10-2026». */
export function fechaDePlanilla(value: string) {
  const text = value.trim()
  const fecha = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text)
  return fecha ? fecha[3] + '-' + fecha[2].padStart(2, '0') + '-' + fecha[1].padStart(2, '0') : text
}

/** Un valor de una lista como lo escribe una persona: «Autónomo» es `autonomo`. */
export function claveDePlanilla(value: string) {
  return value.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, '_')
}

/**
 * Un importe como lo copia una planilla, con signo pesos y separador de miles: «$ 1.234.567,89» o «1,234,567.89».
 * Un separador seguido de tres cifras es de miles, porque los importes tienen a lo sumo dos decimales. Lo que no
 * reconoce queda igual, y la validación del campo dice qué está mal.
 */
export function importeDePlanilla(value: string) {
  const text = value.trim().replace(/^\$\s*/, '').replace(/\s/g, '')
  if (/^-?\d+(?:[.,]\d{1,2})?$/.test(text)) return text
  const partes = /^(-?)(\d{1,3}(?:([.,])\d{3})+)(?:([.,])(\d{1,2}))?$/.exec(text)
  if (!partes || partes[3] === partes[4]) return value.trim()
  const [, signo, entero, miles, , decimales] = partes
  return signo + entero.split(miles).join('') + (decimales ? '.' + decimales : '')
}
