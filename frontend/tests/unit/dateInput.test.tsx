import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { CaseInput } from '../../src/features/caso/CaseFields'

function ControlledDate({ id = 'fecha_cese', label = 'Fecha de cese', initial = '' }: {
  id?: string
  label?: string
  initial?: string
}) {
  const [value, setValue] = useState(initial)
  return <CaseInput id={id} label={label} type="date" value={value} onChange={setValue} />
}

describe('DateInput con calendario temático', () => {
  it('permite navegar años, meses y días para elegir una fecha ISO exacta', async () => {
    const user = userEvent.setup()
    render(<ControlledDate initial="2026-10-15" />)

    await user.click(screen.getByRole('button', { name: 'Abrir calendario' }))
    const dialog = screen.getByRole('dialog', { name: 'Calendario de Fecha de cese' })

    await user.click(within(dialog).getByRole('button', { name: '2026' }))
    await user.click(within(dialog).getByRole('button', { name: '1960s' }))
    await user.click(within(dialog).getByRole('button', { name: '1966' }))
    await user.click(within(dialog).getByRole('button', { name: 'Mar' }))
    await user.click(within(dialog).getByRole('button', { name: '10 de Marzo de 1966' }))

    expect(screen.queryByRole('dialog', { name: 'Calendario de Fecha de cese' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Fecha de cese')).toHaveValue('1966-03-10')
  })

  it('para nacimiento abre en una década de retiro en lugar del año actual y permite limpiar o cerrar con Escape', async () => {
    const user = userEvent.setup()
    render(<ControlledDate id="fecha_nacimiento" label="Fecha de nacimiento" />)

    await user.click(screen.getByRole('button', { name: 'Abrir calendario' }))
    const dialog = screen.getByRole('dialog', { name: 'Calendario de Fecha de nacimiento' })

    const expectedBirthYear = String(new Date().getFullYear() - 62)
    expect(within(dialog).getByRole('button', { name: expectedBirthYear })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abrir calendario' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Abrir calendario' }))
    const reopened = screen.getByRole('dialog', { name: 'Calendario de Fecha de nacimiento' })
    await user.click(within(reopened).getByRole('button', { name: 'Hoy' }))
    expect(screen.getByLabelText('Fecha de nacimiento')).not.toHaveValue('')

    await user.click(screen.getByRole('button', { name: 'Abrir calendario' }))
    await user.click(screen.getByRole('button', { name: 'Limpiar fecha' }))
    expect(screen.getByLabelText('Fecha de nacimiento')).toHaveValue('')
  })

  it('mantiene compatibilidad directa al escribir una fecha ISO en el campo', () => {
    const onChange = vi.fn()
    render(<CaseInput id="fecha_cese" label="Fecha de cese" type="date" value="" onChange={onChange} />)

    fireEvent.change(screen.getByLabelText('Fecha de cese'), { target: { value: '2026-10-31' } })
    expect(onChange).toHaveBeenCalledWith('2026-10-31')
  })
})
