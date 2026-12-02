import { readCsvRows } from '../../lib/readCsvRows'
import { paySchema, serviceSchema, type PayInput, type ServiceInput } from './caseDraft'

const contribution = new Map([
  ['true', true], ['false', false], ['sí', true], ['si', true], ['no', false], ['1', true], ['0', false],
])

export function importServiceRows(text: string): ServiceInput[] {
  return readCsvRows(text, ['desde', 'hasta', 'tipo', 'con_aportes'], ['regimen_diferencial', 'moratoria']).map((row, index) => {
    const con_aportes = contribution.get(row.con_aportes.toLowerCase())
    if (con_aportes === undefined) {
      throw new Error('Fila de servicios ' + (index + 1) + ': con_aportes debe ser sí o no.')
    }
    const moratoria = row.moratoria ? contribution.get(row.moratoria.toLowerCase()) : false
    if (moratoria === undefined) {
      throw new Error('Fila de servicios ' + (index + 1) + ': moratoria debe ser sí o no.')
    }
    const { desde, hasta, tipo, regimen_diferencial } = row
    const result = serviceSchema.safeParse({
      desde, hasta, tipo, con_aportes,
      ...(moratoria ? { moratoria: true } : {}),
      ...(regimen_diferencial ? { regimen_diferencial } : {}),
    })
    if (!result.success) {
      throw new Error('Fila de servicios ' + (index + 1) + ': ' + result.error.issues[0].message)
    }
    return result.data
  })
}

export function importPayRows(text: string): PayInput[] {
  return readCsvRows(text, ['periodo', 'monto'], ['tipo']).map((row, index) => {
    const result = paySchema.safeParse({ ...row, tipo: row.tipo ?? 'dependencia' })
    if (!result.success) {
      throw new Error('Fila de remuneraciones ' + (index + 1) + ': ' + result.error.issues[0].message)
    }
    return result.data
  })
}
