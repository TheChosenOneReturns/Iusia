import { useQuery } from '@tanstack/react-query'
import { apiClient, apiEnv } from './client'

/** /v1/salud: la versión de los datos oficiales y si alguna tabla venció. Una sola consulta para toda la app. */
function useSalud() {
  const { data } = useQuery({
    queryKey: ['salud', apiEnv.baseUrl],
    queryFn: async ({ signal }) => (await apiClient.GET('/v1/salud', { signal })).data ?? null,
    staleTime: 5 * 60 * 1000,
  })
  return data ?? undefined
}

/** Versión de los datos oficiales que publica /v1/salud. Con ella se marca lo desactualizado (DESIGN.md §3.7). */
export function useDataVersion() {
  return useSalud()?.version_datos
}

/** Versión del motor y huella de los datos con que calcula el servidor (B-11), para los detalles de conexión. */
export function useVersionesDelServidor() {
  const salud = useSalud()
  return { motor: salud?.version_motor, huella: salud?.huella_datos }
}

/**
 * `true` cuando /v1/salud responde `degradado`: alguna tabla oficial pasó su fecha de actualización
 * (backend/tablas/frescura.py) y los cálculos usan los últimos datos cargados (DESIGN.md §3.7).
 */
export function useDatosVencidos() {
  return useSalud()?.estado === 'degradado'
}
