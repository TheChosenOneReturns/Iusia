import type { components } from '../api/schema'

type ContractError = components['schemas']['Error']

/** El motor no tiene tablas oficiales para el período o el cálculo pedido. */
export function isNoData(...errors: (ContractError | undefined)[]) {
  return errors.some((error) => error?.codigo === 'SIN_DATOS')
}
