import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import haberResult from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import minimumMovement from '../../../contracts/ejemplos/movilidad-haber-minimo.resultado.json'
import type { components } from '../../src/api/schema'
import { PublishedAmounts } from '../../src/features/caso/PublishedAmounts'
import { importServiceRows } from '../../src/features/caso/historyCsv'
import { initialReport } from '../../src/features/exportacion/reportData'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'
import { MobilityResults } from '../../src/features/movilidad/MobilityResults'
import { MovilidadPage } from '../../src/features/movilidad/MovilidadPage'
import type { MovementResult } from '../../src/features/movilidad/movementDraft'

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
}))

type HaberInicialResultado = components['schemas']['HaberInicialResultado']
const result = haberResult.value as HaberInicialResultado

function withProviders(ui: React.ReactNode, state?: unknown) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[{ pathname: '/', state }]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  )
}

describe('F11 · bono previsional y suplemento del 82 % del SMVM', () => {
  it('los montos publicados muestran el bono y el SMVM con su norma', async () => {
    render(withProviders(<PublishedAmounts />))
    const bonus = await screen.findByRole('row', { name: /Bono previsional \(máximo del mes\)/ })
    expect(bonus).toHaveTextContent('$ 70.000,00')
    expect(within(bonus).getByRole('link', { name: /Decreto 1296\/2026 art\. 1/ })).toHaveAttribute(
      'href', publishedAmounts.value.bono_previsional.fuente_url,
    )
    expect(screen.getByRole('row', { name: /Salario mínimo, vital y móvil/ })).toHaveTextContent('$ 398.800,00')
  })

  it('el haber inicial separa el haber, el suplemento, el bono y el total que informa la API', () => {
    render(withProviders(<HaberInicialPage calculation={{ result }} />))
    const section = screen.getByRole('region', { name: 'Cobro del mes de alta' })
    const supplement = within(section).getByRole('row', { name: /Suplemento del 82 % del SMVM/ })
    expect(supplement).toHaveTextContent('Aplica')
    expect(supplement).toHaveTextContent('420 meses con aportes efectivos')
    expect(supplement).toHaveTextContent(result.suplemento_smvm!.formula)
    const bonus = within(section).getByRole('row', { name: /Bono previsional/ })
    expect(bonus).toHaveTextContent(result.bono_previsional!.formula)
    expect(bonus).toHaveTextContent('No integra el haber')
    expect(within(section).getByRole('row', { name: /Total del mes/ })).toHaveTextContent('$ 1.253.182,22')
    expect(screen.getByRole('link', { name: '$ 1.253.182,22' })).toHaveAttribute('href', '#cobro-mensual-section')
  })

  it('sin los campos nuevos no aparece la sección ni el total', () => {
    const older = { ...result, suplemento_smvm: undefined, bono_previsional: undefined, total_mensual: undefined }
    render(withProviders(<HaberInicialPage calculation={{ result: older }} />))
    expect(screen.queryByRole('region', { name: 'Cobro del mes de alta' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Cobro del mes de alta, con suplemento y bono/)).not.toBeInTheDocument()
  })

  it('la movilidad muestra el bono y el suplemento de cada mes, aparte del haber', async () => {
    const user = userEvent.setup()
    render(<MobilityResults legal={minimumMovement.value as MovementResult} focusResult={false} />)
    const table = screen.getByRole('table', { name: 'Importes y fuentes por mes' })
    expect(within(table).getByRole('columnheader', { name: 'Bono previsional' })).toBeInTheDocument()
    // El suplemento da cero todos los meses: se dice una vez, sin una columna de ceros.
    expect(within(table).queryByRole('columnheader', { name: 'Suplemento 82 % SMVM' })).not.toBeInTheDocument()
    expect(screen.getByText(/suplemento del 82 % del SMVM.*\$ 0,00 en todos los meses/i)).toBeInTheDocument()
    const row = within(table).getByRole('row', { name: /11\/2026/ })
    expect(row).toHaveTextContent('$ 444.158,46')
    expect(row).toHaveTextContent('$ 70.000,00')

    await user.click(within(row).getByRole('button', { name: /Ver detalle de 11\/2026/ }))
    const sheet = screen.getByRole('dialog')
    expect(sheet).toHaveTextContent('Bono previsional')
    expect(sheet).toHaveTextContent('$ 70.000,00')
  })

  it('el haber inicial pasa los 30 años efectivos a la movilidad', () => {
    render(withProviders(<MovilidadPage />, { haber: '1253182.22', periodo_base: '2026-11', treinta_anios_efectivos: true }))
    expect(screen.getByRole('checkbox', { name: /30 años o más de aportes efectivos/ })).toBeChecked()
    expect(screen.getByText(/con 30 años de aportes efectivos/)).toBeInTheDocument()
  })

  it('el CSV de servicios acepta la columna moratoria y solo la envía si es sí', () => {
    const rows = importServiceRows([
      'desde;hasta;tipo;con_aportes;moratoria',
      '1990-01-01;1999-12-31;autonomo;sí;sí',
      '2000-01-01;2020-12-31;dependencia;sí;no',
    ].join('\n'))
    expect(rows[0]).toMatchObject({ moratoria: true })
    expect(rows[1]).not.toHaveProperty('moratoria')
    expect(() => importServiceRows('desde;hasta;tipo;con_aportes;moratoria\n1990-01-01;1999-12-31;autonomo;sí;quizás'))
      .toThrow('moratoria debe ser sí o no')
  })

  it('la planilla suma la hoja del cobro del mes con fórmulas y normas', () => {
    const report = initialReport({ result }, false)
    const sheet = report.sheets.find(({ name }) => name === 'Cobro del mes')
    expect(sheet?.rows.map(([label]) => label)).toEqual([
      'Haber inicial',
      expect.stringContaining('Suplemento del 82 % del SMVM (aplica; vía de acceso: requisitos cumplidos con aportes; 420 meses'),
      'Bono previsional',
      'Haber considerado para el bono',
      'Total del mes',
      'Aporte al INSSJP',
      'Neto estimado',
    ])
    expect(sheet?.rows[2]).toContain(result.bono_previsional!.norma)
  })
})
