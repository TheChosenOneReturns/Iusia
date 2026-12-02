import { useState } from 'react'
import type { TableDensity } from '../components/ui/DataTableControls'

const storageKey = 'iusia-densidad'

function read(): TableDensity {
  try {
    return window.localStorage.getItem(storageKey) === 'compact' ? 'compact' : 'comfortable'
  } catch {
    return 'comfortable'
  }
}

/** Densidad de las tablas, recordada en este dispositivo (DESIGN.md §8.2). */
export function usePersistentDensity() {
  const [density, setDensity] = useState<TableDensity>(read)
  const update = (next: TableDensity) => {
    setDensity(next)
    try {
      window.localStorage.setItem(storageKey, next)
    } catch {
      // Sin almacenamiento: vale para esta visita.
    }
  }
  return [density, update] as const
}
