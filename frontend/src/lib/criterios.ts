import type { components } from '../api/schema'

type Criterio = components['schemas']['Criterio']

/** Junta los criterios de varios resultados (los dos escenarios de la movilidad) sin repetir, en el orden en que llegan. */
export function unirCriterios(...listas: (readonly Criterio[] | undefined)[]): Criterio[] {
  const vistos = new Map<string, Criterio>()
  for (const criterio of listas.flatMap((lista) => lista ?? [])) {
    if (!vistos.has(criterio.id)) vistos.set(criterio.id, criterio)
  }
  return [...vistos.values()]
}
