import { getApiEnvironment } from '../env'
import type { Repositorio } from './types'

/**
 * Elige el repositorio de sesión y casos (DESIGN.md §3.7): `IUSIA_CASOS=mock` (por defecto) o `api`, que habla con
 * el backend de `IUSIA_API_URL` según el contrato (T-33 y T-35). Cada variante se carga en su propio chunk, la
 * primera vez que se usa.
 */
export type CasosModo = 'mock' | 'api'

export const casosModo: CasosModo = import.meta.env.IUSIA_CASOS === 'api' ? 'api' : 'mock'

export async function crearRepositorio(modo: CasosModo = casosModo): Promise<Repositorio> {
  if (modo === 'api') {
    const { createApiRepositorio } = await import('./api')
    return createApiRepositorio(getApiEnvironment().baseUrl)
  }
  const { createMockRepositorio } = await import('./mock')
  return createMockRepositorio()
}
