import { z } from 'zod'

export const contractDate = z.string().date('Ingresá una fecha válida.')

export const contractMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Ingresá un período AAAA-MM válido.')

export const contractMoney = z.string().trim()
  .regex(/^-?\d+(?:[.,]\d{1,2})?$/, 'Ingresá un importe sin separador de miles y con hasta dos decimales.')
  .transform((value) => {
    const [integer, cents = ''] = value.split(/[.,]/)
    return integer + '.' + cents.padEnd(2, '0')
  })
