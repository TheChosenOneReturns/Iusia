import type { components } from '../api/schema'

type ContractError = components['schemas']['Error']

/** El motor no tiene tablas oficiales para el período o el cálculo pedido. */
export function isNoData(...errors: (ContractError | undefined)[]) {
  return errors.some((error) => error?.codigo === 'SIN_DATOS')
}

/**
 * El identificador de la consulta que falló (`X-Request-ID`, copiado al error por api/client.ts). Con él, el backend
 * encuentra la solicitud en su registro sin guardar datos personales.
 */
export function idDeSolicitud(...errors: unknown[]) {
  for (const error of errors) {
    const id = error && typeof error === 'object' ? (error as { id_solicitud?: unknown }).id_solicitud : undefined
    if (typeof id === 'string' && id) return id
  }
  return undefined
}
