import Papa from 'papaparse'

export function readCsvRows(text: string, required: readonly string[], optional: readonly string[] = []) {
  const { data, errors } = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), {
    skipEmptyLines: 'greedy',
    delimitersToGuess: [',', ';'],
  })
  if (errors.length > 0) {
    throw new Error('Revisá el separador y las comillas del archivo CSV.')
  }

  const [header, ...rows] = data
  if (!header || rows.length === 0) {
    throw new Error('El CSV debe tener encabezados y al menos una fila de datos.')
  }

  const keys = header.map((key) => key.trim().toLowerCase())
  const allowed = [...required, ...optional]
  if (
    new Set(keys).size !== keys.length ||
    required.some((key) => !keys.includes(key)) ||
    keys.some((key) => !allowed.includes(key))
  ) {
    throw new Error('Verificá los encabezados. Columnas obligatorias: ' + required.join(', ') + '.')
  }

  return rows.map((row, index) => {
    if (row.length !== keys.length) {
      throw new Error('La fila de datos ' + (index + 1) + ' tiene una cantidad de columnas incorrecta.')
    }
    return Object.fromEntries(keys.map((key, column) => [key, row[column].trim()]))
  })
}
