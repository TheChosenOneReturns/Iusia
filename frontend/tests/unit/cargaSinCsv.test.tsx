import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { PlanillaInput } from '../../src/features/caso/CaseFields'
import { importPayRows } from '../../src/features/caso/historyCsv'
import { IncomeBaseFields } from '../../src/features/prestaciones/IncomeBaseFields'
import { emptyIncomeBase, type IncomeBaseDraft } from '../../src/features/prestaciones/incomeBase'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { readCsvRows } from '../../src/lib/readCsvRows'

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  apiEnv: { mode: 'real' },
  apiClient: { GET: vi.fn(async () => ({ data: undefined })), POST: vi.fn() },
}))

function conProveedores(children: React.ReactNode, store = new CaseStore()) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CaseStoreContext value={store}><MemoryRouter>{children}</MemoryRouter></CaseStoreContext>
    </QueryClientProvider>
  )
}

describe('El separador de una planilla (T-253)', () => {
  const leer = (filas: string[]) => readCsvRows(filas.join('\n'), ['fecha', 'monto'], ['concepto']).map(Object.values)

  it.each([['tabulador', '\t'], ['punto y coma', ';']])('con %s, la coma de los decimales no separa columnas aunque falte la última', (_, separador) => {
    expect(leer([
      ['31/03/2024', '100000,00', 'Diferencia de marzo'].join(separador),
      ['30/06/2025', '50000,00'].join(separador),
      ['15/01/2026', '25000,50', 'a, b'].join(separador),
    ])).toEqual([['31/03/2024', '100000,00', 'Diferencia de marzo'], ['30/06/2025', '50000,00', ''], ['15/01/2026', '25000,50', 'a, b']])
  })

  it('con coma, un punto y coma en el texto no separa columnas', () => {
    expect(leer(['31/03/2024,1000.50,"marzo; abril"', '30/06/2025,"50000,00"'])).toEqual([['31/03/2024', '1000.50', 'marzo; abril'], ['30/06/2025', '50000,00', '']])
  })
})

describe('Desde una planilla (T-66)', () => {
  it('pegar filas copiadas de una planilla las agrega sin armar un archivo', async () => {
    const user = userEvent.setup()
    const onImport = vi.fn((text: string) => importPayRows(text).length)
    render(<PlanillaInput id="prueba" label="Elegir un archivo CSV de remuneraciones" columns="Columnas: período y monto."
      example="10/2026" onImport={onImport} onBusy={vi.fn()} />)

    await user.click(screen.getByText('Desde una planilla'))
    await user.click(screen.getByLabelText('Pegá las filas'))
    await user.paste('10/2026\t1.250.000,00\n11/2026\t1.280.000,00')
    await user.click(screen.getByRole('button', { name: 'Agregar las filas pegadas' }))

    expect(onImport).toHaveBeenCalledOnce()
    expect(screen.getByRole('status')).toHaveTextContent('Se agregaron 2 filas')
    expect(screen.getByLabelText('Pegá las filas')).toHaveValue('')
    expect(screen.getByLabelText('Elegir un archivo CSV de remuneraciones')).toHaveAttribute('type', 'file')
  })

  it('un error deja lo pegado para corregirlo y dice qué columna falta', async () => {
    const user = userEvent.setup()
    render(<PlanillaInput id="prueba" label="Archivo" columns="Columnas: período y monto." example=""
      onImport={(text) => importPayRows(text).length} onBusy={vi.fn()} />)

    await user.click(screen.getByText('Desde una planilla'))
    await user.click(screen.getByLabelText('Pegá las filas'))
    await user.paste('10/2026')
    await user.click(screen.getByRole('button', { name: 'Agregar las filas pegadas' }))

    expect(screen.getByRole('status')).toHaveTextContent('van periodo, monto')
    expect(screen.getByLabelText('Pegá las filas')).toHaveValue('10/2026')
  })
})

function Ingreso({ inicial = emptyIncomeBase }: { inicial?: IncomeBaseDraft }) {
  const [value, setValue] = useState(inicial)
  return (
    <>
      <IncomeBaseFields value={value} errors={{}} onBusy={vi.fn()} onChange={(patch) => setValue((actual) => ({ ...actual, ...patch }))} />
      <output data-testid="filas">{value.remuneraciones.map(({ periodo, monto }) => `${periodo}=${monto}`).join(' ')}</output>
    </>
  )
}

describe('Ingreso base de retiro y pensión con lo que el caso ya tiene (T-66)', () => {
  it('usa las remuneraciones de la carga con un botón, sin repetir las que ya están', async () => {
    const user = userEvent.setup()
    const store = new CaseStore()
    store.load({ 'carga.remuneraciones': [
      { id: 0, periodo: '2026-08', monto: '900000.00', tipo: 'dependencia' },
      { id: 1, periodo: '2026-09', monto: '950000.00', tipo: 'dependencia', sac: '0.00' },
    ] })
    render(conProveedores(<Ingreso inicial={{ ...emptyIncomeBase, remuneraciones: [{ id: 7, periodo: '2026-08', monto: '900000.00', tipo: 'dependencia' }] }} />, store))

    expect(screen.getByText(/La carga del caso tiene 1 remuneración que no está acá\./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Usar las de la carga' }))

    expect(screen.getByTestId('filas')).toHaveTextContent('2026-08=900000.00 2026-09=950000.00')
    expect(screen.queryByRole('button', { name: 'Usar las de la carga' })).not.toBeInTheDocument()
  })

  it('sin carga, ofrece leer la Historia Laboral para traer solo las remuneraciones', () => {
    render(conProveedores(<Ingreso />))
    expect(screen.getByRole('heading', { name: 'Importar la Historia Laboral' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Usar las de la carga' })).not.toBeInTheDocument()
  })
})
