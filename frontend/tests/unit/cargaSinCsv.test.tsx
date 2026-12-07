import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { apiClient } from '../../src/api/client'
import { PlanillaInput } from '../../src/features/caso/CaseFields'
import { importPayRows } from '../../src/features/caso/historyCsv'
import { CompletarConMovilidad } from '../../src/features/liquidacion/CompletarConMovilidad'
import type { PaymentInput } from '../../src/features/liquidacion/liquidationDraft'
import { IncomeBaseFields } from '../../src/features/prestaciones/IncomeBaseFields'
import { emptyIncomeBase, type IncomeBaseDraft } from '../../src/features/prestaciones/incomeBase'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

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

describe('Haberes percibidos con la movilidad legal (T-66)', () => {
  it('con el haber del alta, la API completa cada mes y los importes entran tal como llegan', async () => {
    const user = userEvent.setup()
    vi.mocked(apiClient.POST).mockResolvedValueOnce({
      data: {
        periodo_base: '2026-09', haber_base: '500000.00', periodo_final: '2026-11', haber_final: '519875.12',
        variacion_acumulada: '3.98', version_datos: '2026-12',
        meses: [
          { periodo: '2026-10', formula: 'dnu_274_2024', movilidad: '2.00', haber: '510000.00', norma: 'DNU 274/2024', fuente: 'IPC' },
          { periodo: '2026-11', formula: 'dnu_274_2024', movilidad: '1.93', haber: '519875.12', norma: 'DNU 274/2024', fuente: 'IPC' },
        ],
      },
      response: new Response(null, { status: 200 }),
    } as never)
    const agregadas: PaymentInput[] = []
    const store = new CaseStore()
    store.load({ 'haber.calculo': { result: { haber_inicial: '500000.00' }, request: {} } })
    render(conProveedores(
      <CompletarConMovilidad periodoAlta="2026-09" fechaLiquidacion="2026-11-30" existentes={new Set(['2026-10'])}
        onAgregar={(rows) => { agregadas.push(...rows); return rows.length }} />,
      store,
    ))

    expect(screen.getByLabelText('Haber que otorgó ANSES al alta')).toHaveValue('500000.00')
    expect(screen.getByText(/Es el haber inicial que calculó Iusia en este caso/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Completar los haberes' }))

    expect(apiClient.POST).toHaveBeenCalledWith('/v1/movilidad', { body: { haber: '500000.00', periodo_base: '2026-09', periodo_hasta: '2026-11' } })
    await waitFor(() => expect(agregadas).toEqual([
      { periodo: '2026-09', monto: '500000.00' },
      { periodo: '2026-11', monto: '519875.12' },
    ]))
    expect(screen.getByRole('status')).toHaveTextContent('Se agregaron 2 haberes')
  })

  it('sin las fechas de la sentencia, dice qué falta', () => {
    render(conProveedores(<CompletarConMovilidad periodoAlta="" fechaLiquidacion="" existentes={new Set()} onAgregar={vi.fn()} />))
    expect(screen.getByText('Completá el período de alta y la fecha de liquidación en el paso Sentencia.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Completar los haberes' })).not.toBeInTheDocument()
  })
})
