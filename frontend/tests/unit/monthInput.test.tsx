import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { CaseInput } from '../../src/features/caso/CaseFields'

function ControlledMonth({ id = 'periodo_alta', label = 'Período de alta', initial = '', min }: {
  id?: string
  label?: string
  initial?: string
  min?: string
}) {
  const [value, setValue] = useState(initial)
  return <CaseInput id={id} label={label} type="month" value={value} min={min} onChange={setValue} />
}

describe('MonthInput con calendario temático', () => {
  it('permite navegar décadas, años y meses para elegir un período YYYY-MM', async () => {
    const user = userEvent.setup()
    render(<ControlledMonth initial="2026-11" />)

    await user.click(screen.getByRole('button', { name: 'Abrir selector de período' }))
    const dialog = screen.getByRole('dialog', { name: 'Calendario de Período de alta' })

    await user.click(within(dialog).getByRole('button', { name: '2026' }))
    await user.click(within(dialog).getByRole('button', { name: '2010s' }))
    await user.click(within(dialog).getByRole('button', { name: '2018' }))
    await user.click(within(dialog).getByRole('button', { name: 'Septiembre de 2018' }))

    expect(screen.queryByRole('dialog', { name: 'Calendario de Período de alta' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Período de alta')).toHaveValue('2018-09')
  })

  it('vuelve de años a meses con Escape, cierra, selecciona este mes y limpia el período', async () => {
    const user = userEvent.setup()
    render(<ControlledMonth />)

    await user.click(screen.getByRole('button', { name: 'Abrir selector de período' }))
    const dialog = screen.getByRole('dialog', { name: 'Calendario de Período de alta' })
    const yearBtn = within(dialog).getByRole('button', { name: String(new Date().getFullYear()) })
    await user.click(yearBtn)
    expect(within(dialog).getByRole('group', { name: 'Atajos por década' })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.getByRole('dialog', { name: 'Calendario de Período de alta' })).toBeInTheDocument()
    expect(within(dialog).queryByRole('group', { name: 'Atajos por década' })).not.toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abrir selector de período' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Abrir selector de período' }))
    const reopened = screen.getByRole('dialog', { name: 'Calendario de Período de alta' })
    await user.click(within(reopened).getByRole('button', { name: 'Este mes' }))
    const now = new Date()
    const expected = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    expect(screen.getByLabelText('Período de alta')).toHaveValue(expected)

    await user.click(screen.getByRole('button', { name: 'Abrir selector de período' }))
    await user.click(screen.getByRole('button', { name: 'Limpiar período' }))
    expect(screen.getByLabelText('Período de alta')).toHaveValue('')
  })

  it('respeta el período mínimo y mantiene la escritura directa YYYY-MM', async () => {
    const user = userEvent.setup()
    render(<ControlledMonth initial="1995-05" min="1995-04" />)

    await user.click(screen.getByRole('button', { name: 'Abrir selector de período' }))
    const dialog = screen.getByRole('dialog', { name: 'Calendario de Período de alta' })
    expect(within(dialog).getByRole('button', { name: 'Marzo de 1995' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Abril de 1995' })).toBeEnabled()

    const onChange = vi.fn()
    render(<CaseInput id="periodo_directo" label="Período directo" type="month" value="" onChange={onChange} />)
    fireEvent.change(screen.getByLabelText('Período directo'), { target: { value: '2026-11' } })
    expect(onChange).toHaveBeenCalledWith('2026-11')
  })
})
