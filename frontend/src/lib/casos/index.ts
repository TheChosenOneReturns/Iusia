import { CasosError, type Repositorio } from './types'

/**
 * Elige el repositorio de sesión y casos (DESIGN.md §3.7): `IUSIA_CASOS=mock` (por defecto) o `api`. El mock se
 * carga en su propio chunk, la primera vez que se usa. La variante `api` espera el contrato pedido en #129.
 */
export type CasosModo = 'mock' | 'api'

export const casosModo: CasosModo = import.meta.env.IUSIA_CASOS === 'api' ? 'api' : 'mock'

const noDisponible = () => Promise.reject(new CasosError('NO_DISPONIBLE', 'Los casos guardados todavía no están disponibles en el servidor.'))

/** Hasta que exista el contrato, la variante `api` responde que no está disponible y la app sigue sin sesión. */
function apiRepositorio(): Repositorio {
  return {
    sesion: { ingresar: noDisponible, actual: async () => null, salir: async () => undefined, crearCuenta: noDisponible, recuperar: noDisponible },
    casos: { listar: noDisponible, obtener: noDisponible, crear: noDisponible, guardar: noDisponible, archivar: noDisponible, integrantes: noDisponible },
  }
}

export async function crearRepositorio(modo: CasosModo = casosModo): Promise<Repositorio> {
  if (modo === 'api') return apiRepositorio()
  const { createMockRepositorio } = await import('./mock')
  return createMockRepositorio()
}
