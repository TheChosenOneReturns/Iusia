import Papa from 'papaparse'
import { paySchema, serviceSchema, type PayInput, type ServiceInput } from './caseDraft'

const contribution = new Map([
  ['true', true], ['false', false], ['sí', true], ['si', true], ['no', false], ['1', true], ['0', false],
])

function readRows(text: string, required: readonly string[], optional: readonly string[] = []) {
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

export function importServiceRows(text: string): ServiceInput[] {
  return readRows(text, ['desde', 'hasta', 'tipo', 'con_aportes']).map((row, index) => {
    const con_aportes = contribution.get(row.con_aportes.toLowerCase())
    if (con_aportes === undefined) {
      throw new Error('Fila de servicios ' + (index + 1) + ': con_aportes debe ser sí o no.')
    }
    const result = serviceSchema.safeParse({ ...row, con_aportes })
    if (!result.success) {
      throw new Error('Fila de servicios ' + (index + 1) + ': ' + result.error.issues[0].message)
    }
    return result.data
  })
}

export function importPayRows(text: string): PayInput[] {
  return readRows(text, ['periodo', 'monto'], ['tipo']).map((row, index) => {
    const result = paySchema.safeParse({ ...row, tipo: row.tipo ?? 'dependencia' })
    if (!result.success) {
      throw new Error('Fila de remuneraciones ' + (index + 1) + ': ' + result.error.issues[0].message)
    }
    return result.data
  })
}
