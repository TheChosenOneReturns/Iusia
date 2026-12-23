import type { components } from '../../api/schema'

export type Currency = components['schemas']['Moneda']

/** Las monedas del contrato T-234, de la más reciente a la más antigua: su nombre, cuándo rigió y cómo la escribe una planilla. */
export const currencies: Record<Currency, { name: string; when: string; aliases: readonly string[] }> = {
  australes: { name: 'australes', when: '1985 a 1991', aliases: ['australes', 'austral', 'a', '₳'] },
  pesos_argentinos: { name: 'pesos argentinos', when: '1983 a 1985', aliases: ['pesos_argentinos', 'peso_argentino', '$a'] },
  pesos_ley: { name: 'pesos ley', when: '1970 a 1983', aliases: ['pesos_ley', 'peso_ley', '$_ley', '$ley', 'pesos_ley_18.188'] },
  pesos_moneda_nacional: { name: 'pesos moneda nacional', when: 'hasta 1969', aliases: ['pesos_moneda_nacional', 'peso_moneda_nacional', 'm$n'] },
  pesos: { name: 'pesos', when: 'desde 1992', aliases: ['pesos', 'peso', '$'] },
}
/**
 * El aviso del haber cuando una remuneración anterior a 1992 parece cargada en la moneda de su época (T-235). La API lo
 * manda entre las advertencias; con el importe mal, tiene que verse sin abrir nada.
 */
export const avisoDeMonedaAnterior = (advertencias: readonly string[]) =>
  advertencias.find((aviso) => aviso.includes('en la moneda de su época'))

export const currencyKeys = Object.keys(currencies) as [Currency, ...Currency[]]

/** Las opciones del formulario, con los años a la vista. `''` es la moneda del mes, y la pone la API. */
export const currencyLabels = Object.fromEntries(currencyKeys.map((key) => {
  const { name, when } = currencies[key]
  return [key, `${name[0].toUpperCase()}${name.slice(1)} (${when})`]
})) as Record<Currency | '', string>
