import { useMemo, useRef } from 'react'

/**
 * Celdas cuyo texto cambió respecto del resultado anterior de la API
 * (DESIGN.md §8.3, marca de recálculo). Compara los textos tal como llegan:
 * no calcula ni interpreta montos. Devuelve la clave `fila|campo` de cada
 * celda cambiada.
 */
export function useChangedCells<T>(
  rows: readonly T[],
  baseline: readonly T[] | undefined,
  keyOf: (row: T) => string,
  fields: readonly (keyof T & string)[],
) {
  return useMemo(() => {
    const changed = new Set<string>()
    if (!baseline) return changed
    const before = new Map(baseline.map((row) => [keyOf(row), row]))
    for (const row of rows) {
      const old = before.get(keyOf(row))
      if (!old) continue
      for (const field of fields) {
        if (String(old[field] ?? '') !== String(row[field] ?? '')) changed.add(`${keyOf(row)}|${field}`)
      }
    }
    return changed
    // keyOf y fields son constantes de cada tabla; lo que cambia son las filas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, baseline])
}

/**
 * Recuerda el resultado que se mostraba antes del actual, aunque la vista lo
 * haya descartado mientras el usuario editaba el formulario.
 */
export function usePreviousResult<T>(result: T | undefined) {
  const history = useRef<{ current?: T; previous?: T }>({})
  return useMemo(() => {
    const entry = history.current
    if (result && entry.current !== result) {
      entry.previous = entry.current
      entry.current = result
    }
    return result ? entry.previous : undefined
  }, [result])
}
