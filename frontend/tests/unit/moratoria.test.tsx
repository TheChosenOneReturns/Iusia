import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import resultadoEjemplo from '../../../contracts/ejemplos/moratoria.resultado.json'
import solicitudEjemplo from '../../../contracts/ejemplos/moratoria.solicitud.json'
import { MoratoriaPage } from '../../src/features/moratoria/MoratoriaPage'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

const post = vi.hoisted(() => vi.fn())
vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return { ...original, apiClient: { ...original.apiClient, POST: post } }
})

function renderPage(store: CaseStore) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CaseStoreContext value={store}>
        <MemoryRouter><MoratoriaPage /></MemoryRouter>
      </CaseStoreContext>
    </QueryClientProvider>,
  )
}

describe('Planificador de moratoria', () => {
  it('usa los datos del caso, muestra cada régimen y suma el plan a la carga', async () => {
    const user = userEvent.setup()
    post.mockResolvedValue({ data: resultadoEjemplo.value })
    const { afiliado, servicios, fecha_solicitud } = solicitudEjemplo.value
    const store = new CaseStore()
    store.load({
      'carga.datos': { afiliado },
      'carga.servicios': servicios.map((servicio, id) => ({ ...servicio, id })),
      'haber.calculo': { result: { haber_inicial: '206332.27' } },
      'carga.solicitud': { periodo_alta: '2024-07' },
      'carga.paso': 3,
    })
    renderPage(store)

    expect(screen.getByText(/Usa los 2 servicios de la carga del caso/)).toBeVisible()
    await user.clear(screen.getByLabelText(/Fecha de la solicitud/))
    await user.type(screen.getByLabelText(/Fecha de la solicitud/), fecha_solicitud)
    await user.click(screen.getByRole('button', { name: 'Ver la moratoria' }))

    expect(post).toHaveBeenCalledWith('/v1/moratoria', { body: expect.objectContaining({
      fecha_solicitud, afiliado, cuotas: 120, haber_estimado: '206332.27',
      servicios: servicios.map((servicio) => expect.objectContaining({ desde: servicio.desde, hasta: servicio.hasta })),
    }) })
    expect(await screen.findByRole('heading', { name: 'Faltan 177 meses con aportes' })).toHaveFocus()
    expect(screen.getByText('Con el plan se completan los 177 meses.')).toBeVisible()

    const unidad = screen.getByRole('article', { name: 'Unidad de Pago de Deuda Previsional' })
    expect(within(unidad).getByText('Disponible')).toBeVisible()
    expect(within(unidad).getByText('$ 1.758.388,32')).toBeVisible()
    expect(within(unidad).getByText(/120 de \$ 14\.653,24/)).toBeVisible()
    expect(within(unidad).getByText(/7,10 % del haber/)).toBeVisible()
    const ley = screen.getByRole('article', { name: 'Ley 24.476' })
    expect(within(ley).getByText(/todavía no tiene esos valores cargados/)).toBeVisible()
    expect(within(screen.getByRole('article', { name: 'UCAP' })).getByText('No disponible')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Sumar los meses del plan al caso' }))

    const cargados = store.get<{ desde: string; moratoria?: boolean; regimen_moratoria?: string }[]>('carga.servicios')
    expect(cargados).toHaveLength(5)
    expect(cargados.slice(2).map(({ desde, regimen_moratoria }) => [desde, regimen_moratoria])).toEqual([
      ['1991-01-01', 'ley_24476'], ['1980-06-01', 'ley_24476'], ['2001-10-01', 'ley_27705'],
    ])
    expect(cargados.slice(2).every(({ moratoria }) => moratoria)).toBe(true)
    // La solicitud anterior ya no vale: la carga vuelve a Servicios.
    expect(store.get('carga.solicitud')).toBeUndefined()
    expect(store.get('carga.paso')).toBe(1)
  })

  it('pide los datos que faltan antes de calcular', async () => {
    const user = userEvent.setup()
    post.mockReset()
    renderPage(new CaseStore())

    expect(screen.getByText(/no tiene servicios/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Ver la moratoria' }))

    expect(screen.getByText('Elegí el sexo a efectos del régimen.')).toBeVisible()
    expect(screen.getByText('Ingresá la fecha de nacimiento.')).toBeVisible()
    expect(post).not.toHaveBeenCalled()
  })
})
