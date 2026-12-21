import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import haberSolicitudEjemplo from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import haberResultadoEjemplo from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import resultadoEjemplo from '../../../contracts/ejemplos/moratoria.resultado.json'
import solicitudEjemplo from '../../../contracts/ejemplos/moratoria.solicitud.json'
import { CaseWizard } from '../../src/features/caso/CaseWizard'
import type { CaseRequest, ServiceInput } from '../../src/features/caso/caseDraft'
import { MoratoriaPage } from '../../src/features/moratoria/MoratoriaPage'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

const post = vi.hoisted(() => vi.fn())
vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return { ...original, apiClient: { ...original.apiClient, POST: post } }
})

function renderPage(store: CaseStore, path = '/moratoria') {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CaseStoreContext value={store}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/moratoria" element={<MoratoriaPage />} />
            <Route path="/caso" element={<CaseWizard onCalculated={vi.fn()} />} />
            <Route path="/haber-inicial" element={<h1>Haber inicial calculado</h1>} />
          </Routes>
        </MemoryRouter>
      </CaseStoreContext>
    </QueryClientProvider>,
  )
}

describe('Planificador de moratoria', () => {
  it('conserva el régimen de cada fila del plan hasta que se desmarca la moratoria', async () => {
    const user = userEvent.setup()
    post.mockReset()
    post.mockResolvedValueOnce({ data: resultadoEjemplo.value })
    post.mockResolvedValueOnce({ data: haberResultadoEjemplo.value })
    const { afiliado, servicios, fecha_solicitud } = solicitudEjemplo.value
    const store = new CaseStore()
    store.load({
      'carga.datos': { ...haberSolicitudEjemplo.value, afiliado },
      'carga.servicios': servicios.map((servicio, id) => ({
        ...servicio, id,
        procedencia: { version: 1, origen: { fuente: 'historia', documento: 1, paginas: [1] } },
        ...(id === 0 ? { regimen_moratoria: 'ley_24476' } : {}),
      })),
      'haber.calculo': { result: { haber_inicial: '206332.27' } },
      'carga.solicitud': { periodo_alta: '2024-07' },
      'carga.paso': 3,
      'carga.modo': 'simulacion',
      'carga.promedio': '2000000',
    })
    renderPage(store)

    expect(screen.getByText(/Usa los 2 servicios de la carga del caso/)).toBeVisible()
    await user.clear(screen.getByLabelText(/Fecha de la solicitud/))
    await user.type(screen.getByLabelText(/Fecha de la solicitud/), fecha_solicitud)
    await user.click(screen.getByRole('button', { name: 'Ver la moratoria' }))

    expect(post).toHaveBeenCalledWith('/v1/moratoria', { body: expect.objectContaining({
      fecha_solicitud, afiliado, cuotas: 120, haber_estimado: '206332.27',
      servicios,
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
    // v5.3: un régimen no disponible va plegado, con su nombre y el motivo en una línea.
    expect(within(screen.getByRole('group', { name: 'UCAP' })).getByText('No disponible')).toBeVisible()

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

    await user.click(screen.getByRole('link', { name: 'Revisar la carga' }))
    const service = within(screen.getByRole('group', { name: 'Servicio 5' }))
    const moratoria = service.getByRole('checkbox', { name: 'Por moratoria' })
    expect(moratoria).toBeChecked()
    await user.click(moratoria)

    const edited = store.get<ServiceInput[]>('carga.servicios').find(({ desde }) => desde === '2001-10-01')
    expect(edited).toBeDefined()
    expect(edited?.moratoria).toBeUndefined()
    expect(edited?.regimen_moratoria).toBeUndefined()

    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    await user.click(screen.getByRole('button', { name: 'Revisar solicitud' }))
    await user.click(screen.getByRole('button', { name: 'Calcular haber inicial' }))
    expect(await screen.findByRole('heading', { name: 'Haber inicial calculado' })).toBeVisible()

    const [endpoint, options] = post.mock.calls[1]
    expect(endpoint).toBe('/v1/haber-inicial')
    const { servicios: submitted } = JSON.parse(JSON.stringify(options.body)) as CaseRequest
    expect(submitted.find(({ desde }) => desde === '2001-10-01')).toStrictEqual({
      desde: '2001-10-01', hasta: '2008-12-31', tipo: 'autonomo', con_aportes: true,
    })
    expect(submitted.find(({ desde }) => desde === '1991-01-01')).toMatchObject({
      moratoria: true, regimen_moratoria: 'ley_24476',
    })
  })

  it('permite recalcular una solicitud guardada con régimen en una fila desmarcada', async () => {
    const user = userEvent.setup()
    post.mockReset()
    post.mockResolvedValueOnce({ data: haberResultadoEjemplo.value })
    const request = haberSolicitudEjemplo.value
    const store = new CaseStore()
    store.load({
      'carga.datos': request,
      'carga.paso': 3,
      'carga.solicitud': {
        ...request,
        servicios: request.servicios.map((row) => ({ ...row, regimen_moratoria: 'ley_24476' })),
      },
    })
    renderPage(store, '/caso')

    await user.click(screen.getByRole('button', { name: 'Calcular haber inicial' }))
    expect(await screen.findByRole('heading', { name: 'Haber inicial calculado' })).toBeVisible()
    expect(post).toHaveBeenCalledWith('/v1/haber-inicial', expect.objectContaining({ body: request }))
  })

  it('deja ver y cambiar el régimen de un servicio por moratoria', async () => {
    const user = userEvent.setup()
    const store = new CaseStore()
    store.load({
      'carga.datos': haberSolicitudEjemplo.value,
      'carga.paso': 1,
      'carga.servicios': [{ id: 'm-1', desde: '1995-01-01', hasta: '2005-12-31', tipo: 'autonomo', con_aportes: true, moratoria: true, regimen_moratoria: 'ley_27705' }],
    })
    renderPage(store, '/caso')

    const servicio = within(screen.getByRole('group', { name: 'Servicio 1' }))
    const regimen = servicio.getByRole('combobox', { name: /Régimen de la moratoria/ })
    expect(regimen).toHaveValue('ley_27705')
    expect(servicio.getByText(/cuentan solo para el requisito de servicios/)).toBeVisible()

    await user.selectOptions(regimen, 'ley_24476')
    expect(store.get<ServiceInput[]>('carga.servicios')[0].regimen_moratoria).toBe('ley_24476')
    await user.selectOptions(regimen, '')
    expect(store.get<ServiceInput[]>('carga.servicios')[0].regimen_moratoria).toBeUndefined()

    await user.click(servicio.getByRole('checkbox', { name: 'Por moratoria' }))
    expect(servicio.queryByRole('combobox', { name: /Régimen de la moratoria/ })).not.toBeInTheDocument()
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
