import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import pension from '../../../contracts/ejemplos/pension.solicitud.json'
import activity from '../../../contracts/ejemplos/pension-en-actividad.solicitud.json'
import pensionResult from '../../../contracts/ejemplos/pension.resultado.json'
import type { components } from '../../src/api/schema'
import { PensionResult } from '../../src/features/prestaciones/PensionResult'
import { emptyBeneficiary, pensionDraftSchema } from '../../src/features/prestaciones/pensionDraft'
import { emptyIncomeBase } from '../../src/features/prestaciones/incomeBase'

it('prepara las solicitudes de jubilado y en actividad sin los campos ocultos', () => {
  for (const { value } of [pension, activity]) {
    const draft = {
      ...value,
      causante: {
        ...value.causante,
        haber: 'haber' in value.causante ? value.causante.haber : '123.00',
        income: { ...emptyIncomeBase, ...value.causante, mode: 'simulacion' },
      },
      beneficiarios: value.beneficiarios.map((person) => ({
        ...emptyBeneficiary,
        ...person,
        anios_convivencia: 'anios_convivencia' in person ? String(person.anios_convivencia) : '',
      })),
    }
    expect(JSON.parse(JSON.stringify(pensionDraftSchema.parse(draft)))).toEqual(value)
  }
})

it('marca la carga de más de un cónyuge o conviviente', () => {
  const result = pensionDraftSchema.safeParse({
    ...pension.value,
    beneficiarios: [
      { ...emptyBeneficiary, tipo: 'conyuge' },
      { ...emptyBeneficiary, tipo: 'conviviente', anios_convivencia: '4' },
    ],
  })
  expect(result.error?.issues).toContainEqual(expect.objectContaining({
    path: ['beneficiarios'], message: 'Cargá un solo cónyuge o conviviente.',
  }))
})

it('presenta la prorrata y conserva en el desglose al hijo sin derecho del ejemplo', () => {
  render(<PensionResult result={pensionResult.value as components['schemas']['PensionResultado']} />)
  expect(screen.getByRole('region', { name: 'Total de pensiones' })).toHaveTextContent('$ 1.499.999,99')
  const table = screen.getByRole('table', { name: 'Importe y derecho por beneficiario' })
  expect(within(table).getByRole('row', { name: /^Cónyuge/ })).toHaveTextContent('45,4545 %')
  expect(within(table).getByRole('row', { name: /^Hijo 4/ })).toHaveTextContent('Sin derecho')
  expect(within(table).getByRole('row', { name: /^Hijo 4/ })).toHaveTextContent('$ 0,00')
  expect(screen.getByRole('region', { name: 'Trazabilidad del cálculo' })).toHaveTextContent('Ley 24.241 art. 98')
})
