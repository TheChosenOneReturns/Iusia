import { monedaDePlanilla } from '../../lib/monedas'
import { claveDePlanilla, fechaDePlanilla, importeDePlanilla, periodoDePlanilla, readCsvRows } from '../../lib/readCsvRows'
import { paySchema, serviceSchema, type PayInput, type ServiceInput } from './caseDraft'

/** Monotributo cuenta como autónomo: ANSES calcula la PC y la PAP con sus rentas de referencia (docs/primer-haber-variantes.md). */
const comoAutonomo = new Set(['monotributo', 'monotributista', 'autonomo_o_monotributo'])

/** El tipo como lo escribe una persona: «Relación de dependencia», «Autónomo» o «Monotributo». */
function tipoDePlanilla(value: string) {
  const clave = claveDePlanilla(value)
  if (clave === 'relacion_de_dependencia') return 'dependencia'
  return comoAutonomo.has(clave) ? 'autonomo' : clave
}

/** La caja como la escribe una persona: «Municipal» es `provincial`. */
function fondoDePlanilla(value: string) {
  const clave = claveDePlanilla(value)
  return clave === 'municipal' || clave === 'provincial_o_municipal' ? 'provincial' : clave === 'de_una_profesion' ? 'profesional' : clave
}

const contribution = new Map([
  ['true', true], ['false', false], ['si', true], ['no', false], ['1', true], ['0', false], ['x', true],
])

export function importServiceRows(text: string): ServiceInput[] {
  return readCsvRows(text, ['desde', 'hasta', 'tipo', 'con_aportes'], ['regimen_diferencial', 'moratoria', 'regimen_especial', 'frente_a_alumnos', 'caja', 'caja_nombre']).map((row, index) => {
    const con_aportes = contribution.get(claveDePlanilla(row.con_aportes))
    if (con_aportes === undefined) {
      throw new Error('Fila de servicios ' + (index + 1) + ': con_aportes debe ser sí o no.')
    }
    const moratoria = row.moratoria ? contribution.get(claveDePlanilla(row.moratoria)) : false
    if (moratoria === undefined) {
      throw new Error('Fila de servicios ' + (index + 1) + ': moratoria debe ser sí o no.')
    }
    const frente_a_alumnos = row.frente_a_alumnos ? contribution.get(claveDePlanilla(row.frente_a_alumnos)) : false
    if (frente_a_alumnos === undefined) {
      throw new Error('Fila de servicios ' + (index + 1) + ': frente_a_alumnos debe ser sí o no.')
    }
    const regimen_diferencial = row.regimen_diferencial ? claveDePlanilla(row.regimen_diferencial) : ''
    const regimen_especial = row.regimen_especial ? claveDePlanilla(row.regimen_especial) : ''
    const caja = row.caja ? fondoDePlanilla(row.caja) : 'anses'
    const result = serviceSchema.safeParse({
      desde: fechaDePlanilla(row.desde), hasta: fechaDePlanilla(row.hasta), tipo: tipoDePlanilla(row.tipo), con_aportes,
      ...(moratoria ? { moratoria: true } : {}),
      ...(regimen_diferencial ? { regimen_diferencial } : {}),
      ...(regimen_especial ? { regimen_especial } : {}),
      ...(frente_a_alumnos ? { frente_a_alumnos: true } : {}),
      ...(caja === 'anses' ? {} : { caja, caja_nombre: row.caja_nombre || undefined }),
    })
    if (!result.success) {
      throw new Error('Fila de servicios ' + (index + 1) + ': ' + result.error.issues[0].message)
    }
    return result.data
  })
}

export function importPayRows(text: string): PayInput[] {
  return readCsvRows(text, ['periodo', 'monto'], ['tipo', 'moneda']).map((row, index) => {
    let moneda: ReturnType<typeof monedaDePlanilla>
    try { moneda = monedaDePlanilla(row.moneda ?? '') } catch (error) {
      throw new Error('Fila de remuneraciones ' + (index + 1) + ': ' + (error as Error).message)
    }
    const result = paySchema.safeParse({
      periodo: periodoDePlanilla(row.periodo), monto: importeDePlanilla(row.monto), tipo: row.tipo ? tipoDePlanilla(row.tipo) : 'dependencia',
      ...(moneda ? { moneda } : {}),
    })
    if (!result.success) {
      throw new Error('Fila de remuneraciones ' + (index + 1) + ': ' + result.error.issues[0].message)
    }
    return result.data
  })
}
