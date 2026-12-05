import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, renderHook, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import type { ReactNode } from 'react'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import haberRequest from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import haberResult from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import { AppRoutes } from '../../src/App'
import { CaseThread } from '../../src/components/layout/CaseThread'
import { CaseStore, CaseStoreContext, useCaseField } from '../../src/lib/caso/caseStore'
import { exampleRequest } from '../../src/features/inicio/quickCase'
import { LiquidacionPage } from '../../src/features/liquidacion/LiquidacionPage'
import { preloadRoute } from '../../src/routes'

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
}))

const calculateInitial = vi.fn()
vi.mock('../../src/features/haber-inicial/initialCalculation', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/features/haber-inicial/initialCalculation')>(),
  calculateInitial: (...args: unknown[]) => calculateInitial(...args),
}))

function renderApp(path = '/inicio') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await Promise.all(['/caso', '/haber-inicial', '/movilidad', '/liquidacion'].map(preloadRoute))
})

beforeEach(() => {
  calculateInitial.mockReset()
  calculateInitial.mockResolvedValue({ calculation: { result: haberResult.value } })
})

describe('Estado del caso (DESIGN.md §3.2)', () => {
  it('un campo del caso sobrevive al desmontar la pantalla', () => {
    const store = new CaseStore()
    const wrapper = ({ children }: { children: ReactNode }) => <CaseStoreContext value={store}>{children}</CaseStoreContext>
    const first = renderHook(() => useCaseField('prueba', 'inicial'), { wrapper })
    act(() => first.result.current[1]((value) => value + ' y editado'))
    first.unmount()
    const second = renderHook(() => useCaseField('prueba', 'otro'), { wrapper })
    expect(second.result.current[0]).toBe('inicial y editado')
  })

  it('sin proveedor se comporta como useState', () => {
    const { result } = renderHook(() => useCaseField('prueba', 1))
    act(() => result.current[1](2))
    expect(result.current[0]).toBe(2)
  })

  it('el ejemplo del primer uso es la solicitud dorada del contrato', () => {
    expect(exampleRequest).toEqual(haberRequest.value)
  })
})

describe('Hilo del caso (DESIGN.md §3.5)', () => {
  it('marca lo hecho, la etapa actual y la siguiente', () => {
    const store = new CaseStore()
    store.markStage('carga', { at: '2026-12-02T10:00:00-03:00', path: '/caso' })
    store.markStage('haber', { at: '2026-12-02T10:01:00-03:00', path: '/haber-inicial', versionDatos: '2026-12' })
    render(
      <CaseStoreContext value={store}>
        <MemoryRouter><CaseThread pathname="/haber-inicial" /></MemoryRouter>
      </CaseStoreContext>,
    )
    const thread = screen.getByRole('navigation', { name: 'Etapas del caso' })
    expect(within(thread).getByText('Haber inicial').closest('[aria-current]')).toHaveAttribute('aria-current', 'step')
    expect(within(thread).getByRole('link', { name: /^Carga \(hecha el/ })).toHaveAttribute('href', '/caso')
    const next = within(thread).getByRole('link', { name: /Movilidad/ })
    expect(next).toHaveTextContent('Siguiente')
    expect(next).toHaveAttribute('href', '/movilidad')
    expect(within(thread).getByText(/Liquidación/).closest('a')).toBeNull()
    expect(within(thread).getByRole('button', { name: 'Haber inicial · 2 de 6' })).toHaveAttribute('aria-expanded', 'false')
  })

  it('aparece en las pantallas del caso y no en Inicio', async () => {
    renderApp('/inicio')
    await screen.findByRole('heading', { name: '¿Qué caso trabajamos hoy?' })
    expect(screen.queryByRole('navigation', { name: 'Etapas del caso' })).not.toBeInTheDocument()
  })
})

describe('Recorrido sin tipear dos veces (DESIGN.md §3.6 y §3.8)', () => {
  it('el wizard conserva lo cargado al ir a otra pantalla y volver', async () => {
    const user = userEvent.setup()
    renderApp('/caso')
    await user.type(await screen.findByLabelText(/^Período de alta/), '2026-11')
    await user.click(screen.getAllByRole('link', { name: /^Inicio$/ })[0])
    await screen.findByRole('heading', { name: '¿Qué caso trabajamos hoy?' })
    await user.click(screen.getAllByRole('link', { name: /Carga del caso/ })[0])
    expect(await screen.findByLabelText(/^Período de alta/)).toHaveValue('2026-11')
  })

  it('el cálculo rápido simula con el promedio y lleva los datos a la carga', async () => {
    const user = userEvent.setup()
    renderApp('/calculo-rapido')
    await screen.findByRole('heading', { name: 'Cálculo rápido', level: 1 })
    await user.selectOptions(screen.getByLabelText(/^Sexo a efectos del régimen/), 'varon')
    await user.type(screen.getByLabelText(/^Fecha de nacimiento/), '1961-05-20')
    await user.type(screen.getByLabelText(/^Fecha de cese/), '2026-10-31')
    await user.type(screen.getByLabelText(/^Período de alta/), '2026-11')
    await user.type(screen.getByLabelText(/^Promedio actualizado/), '2000000')
    await user.type(screen.getByLabelText(/^Desde \(período 1\)/), '2001-11-01')
    await user.click(screen.getByRole('button', { name: /Simular haber/ }))

    expect(calculateInitial).toHaveBeenCalledWith({
      periodo_alta: '2026-11', fecha_cese: '2026-10-31', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial',
      afiliado: { sexo: 'varon', fecha_nacimiento: '1961-05-20' },
      servicios: [{ desde: '2001-11-01', hasta: '2026-10-31', tipo: 'dependencia', con_aportes: true }],
      promedio_actualizado: '2000000.00',
    }, false)
    expect(await screen.findByRole('status', { name: 'Haber inicial simulado' })).toHaveTextContent('$ 1.253.182,22')

    await user.click(screen.getByRole('button', { name: 'Completar la carga' }))
    expect(await screen.findByLabelText(/^Período de alta/)).toHaveValue('2026-11')
    expect(screen.getByLabelText(/^Fecha de cese/)).toHaveValue('2026-10-31')
  })

  it('el caso de ejemplo calcula la solicitud dorada y abre el resultado', async () => {
    const user = userEvent.setup()
    renderApp('/inicio')
    await user.click(await screen.findByRole('button', { name: 'Probar con un caso de ejemplo' }))
    expect(calculateInitial).toHaveBeenCalledWith(haberRequest.value, false)
    expect(await screen.findByRole('heading', { name: 'Resultado y trazabilidad del haber inicial' }, { timeout: 5000 })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Etapas del caso' })).toHaveTextContent('Movilidad')
  })

  it('Liquidación recibe el haber, el alta y los tramos desde Movilidad', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[{
          pathname: '/liquidacion',
          state: {
            haber_inicial_judicial: '1500.00', periodo_alta: '2018-12',
            tramos_sentencia: [{ desde: '2021-01', hasta: '2024-06', formula: 'ley_27426' }],
          },
        }]}>
          <LiquidacionPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(screen.getByLabelText(/^Haber inicial judicial/)).toHaveValue('1500.00')
    expect(screen.getByLabelText(/^Período de alta/)).toHaveValue('2018-12')
    expect(screen.getByText(/Usamos la movilidad calculada/)).toHaveTextContent('$ 1.500,00')
    expect(screen.getByText(/Usamos la movilidad calculada/)).toHaveTextContent('el tramo de la sentencia')
    // v5.2: los tramos viajan al borrador y se revisan en el paso de ajustes de la liquidación.
    expect(screen.getByRole('list', { name: 'Pasos de la liquidación' })).toHaveTextContent(/Sentencia.*Haberes percibidos.*Ajustes/)
    expect(screen.queryByRole('combobox', { name: /Fórmula indicada/ })).not.toBeInTheDocument()
  })
})
