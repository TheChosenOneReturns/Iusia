import createClient, { type Middleware } from 'openapi-fetch'
import type { paths } from './schema'
import { getApiEnvironment } from '../lib/env'

export const apiEnv = getApiEnvironment()

export const apiClient = createClient<paths>({
  baseUrl: apiEnv.baseUrl,
  headers: {
    Accept: 'application/json',
  },
})

/**
 * Cada respuesta del backend trae `X-Request-ID` (backend/api/observabilidad.py). Si la respuesta es un error del
 * contrato, el identificador se copia al cuerpo como `id_solicitud`, para que el aviso lo muestre y la persona pueda
 * citarlo en un reclamo (lib/apiErrors.ts, idDeSolicitud).
 */
export const idDeSolicitudEnErrores: Middleware = {
  async onResponse({ response }) {
    const id = response.headers.get('X-Request-ID')
    if (response.ok || !id || !response.headers.get('Content-Type')?.includes('json')) return undefined
    try {
      const cuerpo: unknown = await response.clone().json()
      if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) return undefined
      return new Response(JSON.stringify({ ...cuerpo, id_solicitud: id }), {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      })
    } catch {
      return undefined
    }
  },
}

apiClient.use(idDeSolicitudEnErrores)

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
