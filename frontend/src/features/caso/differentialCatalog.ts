import { useQuery } from '@tanstack/react-query'
import { apiClient, apiEnv } from '../../api/client'
import type { ActivityDetail, DifferentialRegime } from './differentialRegime'

async function fetchCatalog(signal: AbortSignal) {
  const { data } = await apiClient.GET('/v1/regimenes-diferenciales', { signal })
  if (!data) throw new Error('La API no devolvió el catálogo de los regímenes diferenciales.')
  return data.actividades
}

/**
 * Catálogo de actividades de los regímenes diferenciales (`GET /v1/regimenes-diferenciales`, contrato T-48). Se pide
 * solo cuando la carga tiene servicios diferenciales, y queda guardado mientras dure la pestaña.
 */
export function useDifferentialCatalog(enabled: boolean) {
  return useQuery({
    queryKey: ['regimenes-diferenciales', apiEnv.baseUrl],
    queryFn: ({ signal }) => fetchCatalog(signal),
    enabled,
    staleTime: Infinity,
  })
}

/** Las actividades del régimen, en el orden del catálogo. */
export const activitiesOf = (activities: readonly ActivityDetail[] | undefined, regime: DifferentialRegime | undefined) =>
  activities?.filter((activity) => activity.regimen === regime) ?? []
