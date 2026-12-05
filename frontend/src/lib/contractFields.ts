import { z } from 'zod'

export const contractDate = z.string().date('Ingresá una fecha válida.')

export const contractMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Ingresá un período AAAA-MM válido.')

export const contractMoney = z.string().trim()
  .regex(/^-?\d+(?:[.,]\d{1,2})?$/, 'Ingresá un importe sin separador de miles y con hasta dos decimales.')
  .transform((value) => {
    const [integer, cents = ''] = value.split(/[.,]/)
    return integer + '.' + cents.padEnd(2, '0')
  })

/**
 * `MontoNoNegativo` opcional, como `otras_prestaciones` (contrato T-44): vacío no viaja y un importe con signo
 * no se envía, porque la API lo rechaza con 422. Acepta un borrador viejo sin el campo.
 */
export const optionalNonNegativeMoney = z.string().trim().optional()
  .transform((value) => value || undefined)
  .pipe(z.string()
    .regex(/^\d+(?:[.,]\d{1,2})?$/, 'Ingresá un importe de cero o más, sin separador de miles y con hasta dos decimales.')
    .pipe(contractMoney)
    .optional())
