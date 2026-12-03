import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { HistoryDocumentInput } from '../../src/features/caso/HistoryDocumentInput'

vi.mock('../../src/features/caso/readHistoryDocument', () => ({
  readHistoryDocument: async () => [{ page: 2, text: 'Formato de prueba' }],
}))

const payment = { periodo: '2023-10', monto: '125000.20', tipo: 'dependencia' } as const

vi.mock('../../src/features/caso/documentHistory', () => ({
  parseDocumentHistory: () => ({
    services: [],
    payments: [{ page: 2, label: 'Empleador ficticio', row: payment }],
    pending: [],
    warnings: ['Hay una remuneración pendiente de revisión.'],
  }),
}))

it('muestra la página de origen y solo agrega las filas que la persona selecciona', async () => {
  const user = userEvent.setup()
  const onAdd = vi.fn()
  render(<HistoryDocumentInput hasRows={false} onAdd={onAdd} />)

  const input = screen.getByLabelText('PDF o fotos de la Historia Laboral')
  await user.upload(input, new File(['PDF de prueba'], 'ficticio.pdf', { type: 'application/pdf' }))
  expect(await screen.findByRole('heading', { name: 'Revisá los datos reconocidos' })).toHaveFocus()
  expect(screen.getByText('Hay una remuneración pendiente de revisión.')).toBeVisible()
  const add = screen.getByRole('button', { name: 'Agregar la selección al caso' })
  expect(add).toBeDisabled()
  expect(onAdd).not.toHaveBeenCalled()

  await user.click(screen.getByText('Remuneraciones (1)', { selector: 'summary' }))
  expect(screen.getByRole('rowheader', { name: /Empleador ficticio.*Pág. 2/ })).toBeVisible()
  await user.click(screen.getByRole('checkbox', { name: 'Seleccionar remuneración 1' }))
  await user.click(add)

  expect(onAdd).toHaveBeenCalledExactlyOnceWith([], [payment])
  expect(input).toHaveFocus()
})
