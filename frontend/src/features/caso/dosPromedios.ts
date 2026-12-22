import type { PayInput } from './caseDraft'

/** Sirve para la fila del borrador, que puede no tener el tipo elegido, y para la de una solicitud. */
interface Servicio { tipo?: string; con_aportes?: boolean; regimen_moratoria?: string; caja?: string }

/** La base del haber, como está en el borrador del caso. */
export interface BaseDelHaber {
  modo: 'mensual' | 'simulacion'
  modoPromedio?: 'ultimas_120_remuneraciones' | 'ultimos_10_anios_calendario'
  promedio: string
  /** El de las rentas de autónomo. Vacío, el otro vale para las dos clases de servicios. */
  promedioAutonomo?: string
  remuneraciones: readonly PayInput[]
}

/**
 * Si el caso trabajó en dependencia y como autónomo, cada promedio va con su tiempo (contrato T-218). No cuentan los
 * servicios que no entran en la PC ni en la PAP: los de moratoria con su régimen y los de una caja profesional.
 */
export function tieneLasDosClases(servicios: readonly Servicio[] = []) {
  const clases = new Set(servicios
    .filter(({ con_aportes, regimen_moratoria, caja }) => con_aportes !== false && !regimen_moratoria && caja !== 'profesional')
    .map(({ tipo }) => tipo))
  return clases.has('dependencia') && clases.has('autonomo')
}

/** Lo que recibe `payDetailsSchema`. El promedio de autónomo va solo si la pantalla lo pide para estos servicios. */
export function pagosDeLaBase(base: BaseDelHaber, servicios?: readonly Servicio[]) {
  return base.modo === 'simulacion'
    ? {
      modo: base.modo, promedio_actualizado: base.promedio,
      promedio_autonomo: tieneLasDosClases(servicios) ? base.promedioAutonomo : undefined,
    }
    : { modo: base.modo, remuneraciones: base.remuneraciones, modo_promedio: base.modoPromedio }
}
