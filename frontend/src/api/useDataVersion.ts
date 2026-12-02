import { useQuery } from '@tanstack/react-query'
import { apiClient, apiEnv } from './client'

/** Versión de los datos oficiales que publica /v1/salud. Con ella se marca lo desactualizado (DESIGN.md §3.7). */
export function useDataVersion() {
  const { data } = useQuery({
    queryKey: ['salud', apiEnv.baseUrl],
    queryFn: async ({ signal }) => (await apiClient.GET('/v1/salud', { signal })).data?.version_datos ?? null,
    staleTime: 5 * 60 * 1000,
  })
  return data ?? undefined
}
