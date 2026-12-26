import { useCallback, useEffect, useMemo, useState } from 'react'
import { useMesLeido } from '../../../lib/mesLeido'

/** Hasta estas filas, los años van todos abiertos: se leen de un vistazo. */
const FILAS_A_LA_VISTA = 26

export interface GrupoDeAnio<T> { anio: string; filas: readonly T[]; abierto: boolean }

/**
 * Las filas de una planilla, por año. Con muchas, queda abierto el último y los demás se pliegan en un renglón: en papel, y al
 * buscar o filtrar, salen todos.
 */
export function usePorAnio<T>(filas: readonly T[], periodoDe: (fila: T) => string, buscando: boolean) {
  const { fijo } = useMesLeido()
  const anios = useMemo(() => [...new Set(filas.map((fila) => periodoDe(fila).slice(0, 4)))],
    // `periodoDe` es fija en cada planilla: lo que cambia son las filas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filas])
  const claveDeAnios = anios.join()
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => {
    const todos = claveDeAnios.split(',')
    setAbiertos(new Set(filas.length <= FILAS_A_LA_VISTA ? todos : todos.slice(-1)))
    // Al recalcular con los mismos años no se vuelve a plegar lo que la persona abrió.
  }, [claveDeAnios, filas.length])
  // Un mes que se fijó en el gráfico se muestra, aunque su año esté plegado.
  useEffect(() => {
    if (fijo) setAbiertos((antes) => (antes.has(fijo.slice(0, 4)) ? antes : new Set([...antes, fijo.slice(0, 4)])))
  }, [fijo])
  const alternar = useCallback((anio: string) => setAbiertos((antes) => {
    const nuevos = new Set(antes)
    if (!nuevos.delete(anio)) nuevos.add(anio)
    return nuevos
  }), [])
  const abrir = useCallback((anio: string) => setAbiertos((antes) => (antes.has(anio) ? antes : new Set([...antes, anio]))), [])

  const grupos = useMemo<GrupoDeAnio<T>[]>(() => anios.map((anio) => ({
    anio, filas: filas.filter((fila) => periodoDe(fila).startsWith(anio)), abierto: buscando || abiertos.has(anio),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  })), [anios, filas, abiertos, buscando])
  return { grupos, alternar, abrir, conAnios: anios.length > 1 }
}
