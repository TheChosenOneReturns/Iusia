import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import resultFixture from '../../../contracts/ejemplos/retiro-invalidez.resultado.json'
import requestFixture from '../../../contracts/ejemplos/retiro-invalidez.solicitud.json'
import { apiClient } from '../../src/api/client'
import { RetiroPage } from '../../src/features/prestaciones/RetiroPage'
import { retiroDraftSchema } from '../../src/features/prestaciones/retiroDraft'

vi.mock('../../src/api/client', () => ({
  apiEnv: { mode: 'mock' },
  apiClient: { POST: vi.fn(async () => ({ data: resultFixture.value })) },
}))

it('prepara la solicitud mensual exacta del contrato', () => {
  const request = requestFixture.value
  expect(retiroDraftSchema.parse({
    details: request,
    income: { ...request, mode: 'mensual', ingreso_base: '123' },
  })).toEqual(request)
})

it('muestra el ejemplo de Prism con el importe, el ingreso base y sus fuentes', async () => {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><RetiroPage /></MemoryRouter></QueryClientProvider>)
  const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
  fill(/^Período de alta/, '2026-11')
  fill(/^Fecha de invalidez/, '2026-09-30')
  fill(/^Sexo a efectos/, 'varon')
  fill(/^Fecha de nacimiento/, '1975-03-10')
  fill(/^Incapacidad dictaminada/, '70')
  // v5.2: el retiro va en dos pasos (afiliado e invalidez, e ingreso base).
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
  fill(/^Condición del aportante/, 'regular')
  fireEvent.click(screen.getByLabelText('Simular con ingreso base informado'))
  fill(/^Ingreso base informado/, '2283962,89')
  fireEvent.click(screen.getByRole('button', { name: 'Calcular retiro' }))

  const result = await screen.findByRole('region', { name: 'Haber del retiro por invalidez' })
  expect(within(result).getAllByText('$ 1.598.774,02').length).toBeGreaterThan(0)
  expect(within(result).getAllByText('$ 2.283.962,89').length).toBeGreaterThan(0)
  expect(within(result).getByRole('region', { name: 'Trazabilidad del cálculo' })).toHaveTextContent('Ley 24.241 art. 97')
  expect(apiClient.POST).toHaveBeenCalledWith('/v1/retiro-invalidez', {
    body: {
      periodo_alta: '2026-11', fecha_invalidez: '2026-09-30', porcentaje_incapacidad: '70',
      afiliado: { sexo: 'varon', fecha_nacimiento: '1975-03-10' },
      condicion_aportante: 'regular', ingreso_base: '2283962.89',
    },
  })
})
