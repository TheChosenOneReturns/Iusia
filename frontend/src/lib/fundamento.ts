import type { components } from '../api/schema'

/** El paso de la trazabilidad que da este importe: el último con el mismo valor. No se deduce: si no está, se dice. */
export function pasoDelImporte(pasos: readonly components['schemas']['Paso'][], importe: string) {
  return [...pasos].reverse().find(({ unidad, valor }) => unidad === 'pesos' && valor === importe)
}
