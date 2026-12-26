import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react'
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
    expect(thread.querySelector('[aria-current="step"]')).toHaveTextContent('Haber inicial')
    expect(within(thread).getByRole('link', { name: /^Carga ?\(hecha el/ })).toHaveAttribute('href', '/caso')
    const next = within(thread).getByRole('link', { name: /Movilidad/ })
    expect(next).toHaveTextContent('Siguiente')
    expect(next).toHaveAttribute('href', '/movilidad')
    expect(within(thread).getByText(/Liquidación/).closest('a')).toBeNull()
    expect(within(thread).getByRole('button', { name: 'Etapa Haber inicial' })).toHaveAttribute('aria-expanded', 'false')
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

  it('la dirección vieja del cálculo rápido lleva a la carga del caso', async () => {
    renderApp('/calculo-rapido')
    expect(await screen.findByLabelText(/^Período de alta/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Cálculo rápido/ })).not.toBeInTheDocument()
  })

  it('abre una solicitud guardada desde Inicio y muestra el resultado con su hilo', async () => {
    const user = userEvent.setup()
    renderApp('/inicio')
    await screen.findByRole('heading', { name: '¿Qué caso trabajamos hoy?' })
    expect(screen.queryByRole('button', { name: 'Probar con un caso de ejemplo' })).not.toBeInTheDocument()
    await screen.findByRole('button', { name: 'Abrir solicitud descargada' })
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
    await user.upload(input, new File([JSON.stringify(haberRequest.value)], 'caso.json', { type: 'application/json' }))
    await waitFor(() => expect(calculateInitial).toHaveBeenCalledWith(haberRequest.value, false))
    expect(await screen.findByRole('heading', { name: 'Haber inicial', level: 1 }, { timeout: 10_000 })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Etapas del caso' })).toHaveTextContent('Movilidad')
  }, 15_000)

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
