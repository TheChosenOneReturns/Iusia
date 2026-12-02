import { render, screen, waitForElementToBeRemoved, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import liquidacionFixture from '../../../contracts/ejemplos/liquidacion.resultado.json'
import { LiquidationResults } from '../../src/features/liquidacion/LiquidationResults'
import type { LiquidationResult } from '../../src/features/liquidacion/liquidationDraft'

const base = liquidacionFixture.value as LiquidationResult

function resultWith(total: string): LiquidationResult {
  return {
    ...base,
    meses: [
      { ...base.meses[0], periodo: '2026-08', total: '1000.00' },
      { ...base.meses[0], periodo: '2026-09', total },
    ],
  }
}

describe('Tablas v3 (DESIGN.md §8)', () => {
  it('abre el detalle de un mes con los valores de la API y lo cierra', async () => {
    const user = userEvent.setup()
    render(<LiquidationResults result={resultWith('2345.67')} />)

    await user.click(screen.getByRole('button', { name: 'Ver detalle de 09/2026' }))
    const sheet = screen.getByRole('dialog', { name: '09/2026' })
    expect(within(sheet).getByText('Total')).toBeInTheDocument()
    expect(within(sheet).getByText('$ 2.345,67')).toBeInTheDocument()

    await user.click(within(sheet).getByRole('button', { name: 'Cerrar detalle' }))
    expect(sheet).toHaveAttribute('data-closing')
    await waitForElementToBeRemoved(() => screen.queryByRole('dialog'))
  })

  it('marca solo las celdas que cambiaron respecto del cálculo anterior', () => {
    const { rerender } = render(<LiquidationResults result={resultWith('2345.67')} />)
    expect(document.querySelectorAll('td.is-changed')).toHaveLength(0)
    expect(screen.queryByText(/respecto del cálculo anterior/)).not.toBeInTheDocument()

    rerender(<LiquidationResults result={resultWith('2400.00')} previous={resultWith('2345.67')} />)
    const changedCells = document.querySelectorAll('td.is-changed')
    expect(changedCells).toHaveLength(1)
    expect(changedCells[0]).toHaveTextContent('$ 2.400,00')
    expect(screen.getByText('1 valor cambió respecto del cálculo anterior')).toBeInTheDocument()

    const table = screen.getByRole('table', { name: 'Importes de la liquidación por mes' })
    expect(within(table).getByRole('row', { name: /09\/2026/ })).toHaveClass('has-changes')
    expect(within(table).getByRole('row', { name: /08\/2026/ })).not.toHaveClass('has-changes')
  })

  it('muestra todas las columnas a pedido en pantallas angostas', async () => {
    const user = userEvent.setup()
    render(<LiquidationResults result={resultWith('2345.67')} />)

    const toggle = screen.getByRole('button', { name: 'Todas las columnas' })
    const section = screen.getByRole('region', { name: 'Detalle mensual de liquidación' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(section).not.toHaveAttribute('data-all-columns')

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(section).toHaveAttribute('data-all-columns')
  })
})
