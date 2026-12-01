import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import haberFixture from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import liquidacionFixture from '../../../contracts/ejemplos/liquidacion.resultado.json'
import type { components } from '../../src/api/schema'
import { StepTraceList } from '../../src/components/ui/TraceabilityPrimitives'
import { LiquidationResults } from '../../src/features/liquidacion/LiquidationResults'
import type { LiquidationResult } from '../../src/features/liquidacion/liquidationDraft'

describe('Trazabilidad progresiva y controles de tablas densas', () => {
  it('permite contraer y volver a expandir todas las fórmulas de trazabilidad', async () => {
    const user = userEvent.setup()
    const steps = haberFixture.value.trazabilidad as components['schemas']['Paso'][]

    render(<StepTraceList steps={steps} />)

    const toggle = screen.getByRole('button', { name: /contraer fórmulas/i })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')

    await user.click(toggle)
    const expandToggle = screen.getByRole('button', { name: /expandir fórmulas/i })
    expect(expandToggle).toHaveAttribute('aria-expanded', 'false')

    await user.click(expandToggle)
    expect(screen.getByRole('button', { name: /contraer fórmulas/i })).toHaveAttribute('aria-expanded', 'true')
  })

  it('filtra filas vigentes/prescriptas y alterna densidad sin recalcular totales del motor', async () => {
    const user = userEvent.setup()
    const base = liquidacionFixture.value as LiquidationResult
    const customResult: LiquidationResult = {
      ...base,
      prescripcion: { ...base.prescripcion, periodo_desde: '2026-09' },
      meses: [
        {
          ...base.meses[0],
          periodo: '2024-08',
          prescripto: true,
          tope_aplicado: false,
          total: '0.00',
        },
        {
          ...base.meses[0],
          periodo: '2026-09',
          prescripto: false,
          tope_aplicado: true,
        },
      ],
    }

    render(<LiquidationResults result={customResult} />)

    const table = screen.getByRole('table', { name: 'Importes de la liquidación por mes' })
    expect(within(table).getByRole('row', { name: /08\/2024/ })).toBeInTheDocument()
    expect(within(table).getByRole('row', { name: /09\/2026/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /vigentes/i }))
    expect(within(table).getByRole('row', { name: /08\/2024/ })).toHaveClass('screen-filtered')
    expect(within(table).getByRole('row', { name: /09\/2026/ })).toBeInTheDocument()
    expect(within(table).getByRole('row', { name: /totales informados/i }).parentElement).toHaveClass('screen-filtered')

    await user.click(screen.getByRole('button', { name: /compacta/i }))
    expect(table.className).toContain('is-compact')
  })
})
