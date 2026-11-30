import createClient from 'openapi-fetch'
import type { paths } from './schema'
import { getApiEnvironment } from '../lib/env'

export const apiEnv = getApiEnvironment()

export const apiClient = createClient<paths>({
  baseUrl: apiEnv.baseUrl,
  headers: {
    Accept: 'application/json',
  },
})

export async function getLatestPublishedAmounts(signal: AbortSignal) {
  const health = await apiClient.GET('/v1/salud', { signal })
  if (!health.data) {
    throw new Error('La API no informó su período publicado.')
  }

  const period = health.data.version_datos
  const amounts = await apiClient.GET('/v1/montos/{periodo}', {
    params: { path: { periodo: period } },
    signal,
  })
  if (!amounts.data) {
    throw new Error(amounts.error?.mensaje ?? 'La API no devolvió los montos del período.')
  }
  if (amounts.data.periodo !== period) {
    throw new Error('El período devuelto no coincide con el solicitado.')
  }

  return amounts.data
}
