import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { MovilidadPage } from '../../src/features/movilidad/MovilidadPage'
import userEvent from '@testing-library/user-event'
import liquidacionFixture from '../../../contracts/ejemplos/liquidacion.resultado.json'
import movilidadFixture from '../../../contracts/ejemplos/movilidad.resultado.json'
import { LiquidationResults } from '../../src/features/liquidacion/LiquidationResults'
import type { LiquidationResult } from '../../src/features/liquidacion/liquidationDraft'
import { PaymentLedger } from '../../src/features/liquidacion/PaymentLedger'
import { MonthlyLedger } from '../../src/components/ui/MonthlyLedger'
import { remunerationText } from '../../src/components/ui/ledgerTexts'
import { MobilityChart } from '../../src/features/movilidad/MobilityChart'
import type { MovementResult } from '../../src/features/movilidad/movementDraft'
import { BenefitMessages } from '../../src/features/prestaciones/BenefitMessages'

function payments(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: index,
    periodo: `2024-${String((index % 12) + 1).padStart(2, '0')}`,
    monto: '450000.00',
  }))
}

afterEach(() => window.localStorage.clear())

describe('Haberes percibidos como libro compacto', () => {
  it('muestra los primeros 12 y despliega el resto a pedido', async () => {
    const user = userEvent.setup()
    render(<PaymentLedger rows={payments(20)} errors={{}} onEdit={vi.fn()} onRemove={vi.fn()} onRemoveAll={vi.fn()} />)

    expect(screen.getAllByRole('group', { name: /^Haber percibido/ })).toHaveLength(12)
    expect(screen.getByText('20 haberes')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mostrar los 8 haberes restantes' }))
    expect(screen.getAllByRole('group', { name: /^Haber percibido/ })).toHaveLength(20)
    expect(screen.getByRole('group', { name: 'Haber percibido 20' })).toBeInTheDocument()
  })

  it('con un error deja todo a la vista y lo asocia al campo', () => {
    render(
      <PaymentLedger rows={payments(20)} errors={{ 'cobrado.15.monto': 'Ingresá un importe válido.' }}
        onEdit={vi.fn()} onRemove={vi.fn()} onRemoveAll={vi.fn()} />,
    )
    expect(screen.getAllByRole('group', { name: /^Haber percibido/ })).toHaveLength(20)
    const amount = screen.getByRole('textbox', { name: 'Importe percibido 16' })
    expect(amount).toHaveAttribute('aria-invalid', 'true')
    expect(amount).toHaveAccessibleDescription('Ingresá un importe válido. Importes en pesos, sin separador de miles.')
    expect(screen.queryByRole('button', { name: /haberes restantes/ })).not.toBeInTheDocument()
  })

  it('pide confirmación antes de quitar todos', async () => {
    const user = userEvent.setup()
    const onRemoveAll = vi.fn()
    render(<PaymentLedger rows={payments(3)} errors={{}} onEdit={vi.fn()} onRemove={vi.fn()} onRemoveAll={onRemoveAll} />)

    await user.click(screen.getByRole('button', { name: 'Quitar todos' }))
    expect(screen.getByText('¿Quitar los 3?')).toBeInTheDocument()
    expect(onRemoveAll).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Quitar todos' }))
    expect(onRemoveAll).toHaveBeenCalledOnce()
  })
})

describe('Remuneraciones como libro compacto', () => {
  it('nombra cada campo con su número y deja elegir el tipo', async () => {
    const user = userEvent.setup()
    const onEdit = vi.fn()
    const rows = Array.from({ length: 14 }, (_, index) => ({ id: index, periodo: '2024-01', monto: '2000.00', tipo: 'dependencia' }))
    render(
      <MonthlyLedger rows={rows} errors={{}} errorPath="remuneraciones" idPrefix="r" text={remunerationText}
        typeOptions={{ dependencia: 'Relación de dependencia', autonomo: 'Autónomo' }}
        onEdit={onEdit} onRemove={vi.fn()} onRemoveAll={vi.fn()} />,
    )
    expect(screen.getByText('14 remuneraciones')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mostrar las 2 remuneraciones restantes' })).toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Tipo de remuneración 3' }), 'autonomo')
    expect(onEdit).toHaveBeenCalledWith(2, { tipo: 'autonomo' })
  })
})

describe('Gráfico de movilidad', () => {
  it('se recorre con las flechas y anuncia el mes y el monto de la API', async () => {
    const user = userEvent.setup()
    const legal = movilidadFixture.value as MovementResult
    render(<MobilityChart legal={legal} />)

    const chart = screen.getByRole('group', { name: /Usá las flechas/ })
    chart.focus()
    await user.keyboard('{End}')
    const last = legal.meses[legal.meses.length - 1]
    const [year, month] = last.periodo.split('-')
    expect(within(chart).getByText(new RegExp(`^${month}/${year}: (?:Legal|criterio legal) \\$ `))).toBeInTheDocument()

    await user.keyboard('{Home}')
    const [baseYear, baseMonth] = legal.periodo_base.split('-')
    expect(within(chart).getByText(new RegExp(`^${baseMonth}/${baseYear}: (?:Legal|criterio legal)`))).toBeInTheDocument()
  })
})

describe('Datos oficiales faltantes', () => {
  it('muestra el aviso con la salida en lugar del error genérico', () => {
    render(<BenefitMessages failed={false} puedeCorregir={[]} onCorregir={() => undefined} error={{ codigo: 'SIN_DATOS', mensaje: 'No hay índice para 2030-01.' }} />)
    const notice = screen.getByRole('alert')
    expect(notice).toHaveTextContent('Faltan datos oficiales para este cálculo')
    expect(notice).toHaveTextContent('No hay índice para 2030-01.')
    expect(notice).toHaveTextContent('modo simulación')
  })
})

describe('Densidad de las tablas', () => {
  it('se recuerda entre visitas', async () => {
    const user = userEvent.setup()
    const result = liquidacionFixture.value as LiquidationResult
    const first = render(<LiquidationResults result={result} />)
    await user.click(screen.getByRole('button', { name: 'Compacta' }))
    expect(window.localStorage.getItem('iusia-densidad')).toBe('compact')
    first.unmount()

    render(<LiquidationResults result={result} />)
    expect(screen.getByRole('table', { name: 'Importes de la liquidación por mes' }).className).toContain('is-compact')
  })
})

describe('Siguiente paso: del haber inicial a la movilidad', () => {
  it('Movilidad arranca con el haber y el período de alta que recibe', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[{ pathname: '/movilidad', state: { haber: '1253182.22', periodo_base: '2026-11' } }]}>
          <MovilidadPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(screen.getByLabelText(/^Haber de partida/)).toHaveValue('1253182.22')
    expect(screen.getByLabelText(/^Período base/)).toHaveValue('2026-11')
    expect(screen.getByText(/Cargamos el haber inicial de/)).toHaveTextContent('$ 1.253.182,22')
  })
})
