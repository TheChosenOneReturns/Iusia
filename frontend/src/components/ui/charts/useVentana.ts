import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { gestosPermitidos } from '../../../lib/movimiento'

export interface Ventana { a: number; b: number }

/** Con menos meses que estos no hace falta acercarse. */
export const MESES_PARA_ACERCAR = 19
const MS = 420
const suave = (t: number) => 1 - (1 - t) ** 4

/** Qué parte de la serie se ve. Al cambiarla con un botón, el gráfico viaja; al arrastrar, sigue a la mano. */
export function useVentana(cantidad: number, clave: unknown) {
  const entera = useMemo<Ventana>(() => ({ a: 0, b: Math.max(0, cantidad - 1) }), [cantidad])
  const [elegida, setElegida] = useState<Ventana>()
  const [vista, setVista] = useState<Ventana>()
  const cuadro = useRef(0)
  const actual = vista ?? elegida ?? entera

  useEffect(() => {
    setElegida(undefined)
    setVista(undefined)
    return () => cancelAnimationFrame(cuadro.current)
  }, [clave, cantidad])

  const ir = useCallback((destino: Ventana, viajar: boolean) => {
    cancelAnimationFrame(cuadro.current)
    setElegida(destino)
    if (!viajar || !gestosPermitidos()) return setVista(undefined)
    const desde = actual
    let inicio = 0
    const paso = (ahora: number) => {
      inicio ||= ahora
      const t = Math.min(1, (ahora - inicio) / MS)
      if (t >= 1) return setVista(undefined)
      const k = suave(t)
      setVista({ a: desde.a + (destino.a - desde.a) * k, b: desde.b + (destino.b - desde.b) * k })
      cuadro.current = requestAnimationFrame(paso)
    }
    cuadro.current = requestAnimationFrame(paso)
  }, [actual])

  return { vista: actual, elegida: elegida ?? entera, entera, ir }
}
