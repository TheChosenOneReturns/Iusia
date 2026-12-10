import { useSession } from '../../lib/casos/session'
import { formatDecimal, formatPesos } from '../../lib/format'
import type { Paso } from './ejemplo'

/** Con sesión, la landing ofrece un solo botón; sin sesión, ingresar o crear la cuenta. */
export type Acceso = 'cargando' | 'anonimo' | 'abierta'

export function useAcceso(): Acceso {
  const { estado } = useSession()
  return estado === 'cargando' ? 'cargando' : estado === 'activa' ? 'abierta' : 'anonimo'
}

/** El valor de un paso con su unidad, como lo muestra la trazabilidad de la app. Solo da formato: no opera. */
export function valorDelPaso({ valor, unidad }: Pick<Paso, 'valor' | 'unidad'>) {
  if (unidad === 'pesos') return formatPesos(valor)
  if (unidad === 'porcentaje') return `${formatDecimal(valor)} %`
  if (unidad === 'anios') return `${formatDecimal(valor)} años`
  if (unidad === 'coeficiente') return formatDecimal(valor)
  return valor
}

/** Una huella larga, abreviada para leerla de un vistazo: el principio y el final. La completa va en `title`. */
export function abreviarHuella(huella: string) {
  const [algoritmo, valor = ''] = huella.split(':')
  return valor.length > 14 ? `${algoritmo}:${valor.slice(0, 8)}…${valor.slice(-6)}` : huella
}
