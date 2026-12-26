import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { AppRoutes } from '../../src/App'
import { InicioPage } from '../../src/features/inicio/InicioPage'
import type { InitialCalculation } from '../../src/features/haber-inicial/initialCalculation'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import haberRequest from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import haberResult from '../../../contracts/ejemplos/haber-inicial.resultado.json'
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

async function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const utils = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  // La plataforma consulta la sesión antes de mostrarse (RequireSession).
  await screen.findByRole('navigation', { name: 'Principal' })
  return utils
}

const jsonFile = (name: string, content: string) => new File([content], name, { type: 'application/json' })

// Las pantallas se cargan de forma diferida: se precargan antes de las pruebas,
// como hace la app al quedar libre el navegador, para no depender de tiempos.
beforeAll(async () => {
  await Promise.all(['/caso', '/haber-inicial', '/retiro-invalidez', '/pension', '/movilidad', '/liquidacion'].map(preloadRoute))
})

describe('Inicio', () => {
  it('se empieza por lo que se tiene a mano', async () => {
    const user = userEvent.setup()
    await renderAt('/inicio')
    expect(screen.getByRole('link', { name: 'Cargar un caso' })).toHaveAttribute('href', '/caso')
    const papeles = within(screen.getByRole('region', { name: '¿Con qué empezás?' }))
    expect(papeles.getByRole('link', { name: /Tengo solo los datos/ })).toHaveAttribute('href', '/caso')
    expect(papeles.getByRole('link', { name: /Tengo una sentencia/ })).toHaveAttribute('href', '/liquidacion')
    expect(papeles.getByRole('link', { name: /Tengo un recibo/ })).toHaveAttribute('href', '/liquidacion')

    // La Historia Laboral abre la importación, sin buscarla en la carga.
    await user.click(papeles.getByRole('link', { name: /Tengo la Historia Laboral/ }))
    expect(await screen.findByRole('heading', { name: 'Importar la Historia Laboral' })).toBeInTheDocument()
  })

  it('cada herramienta está una sola vez, por la pregunta que responde', async () => {
    await renderAt('/inicio')
    const region = screen.getByRole('region', { name: '¿Qué necesitás saber?' })
    const enlaces = within(region).getAllByRole('link').filter((enlace) => enlace.classList.contains('pregunta'))
    expect(enlaces.map((enlace) => enlace.getAttribute('href')).sort()).toEqual([
      // Sin un cálculo, «¿Cuánto va a cobrar?» lleva a la carga: el resultado está vacío.
      '/calculadoras', '/caso', '/comparativo', '/conciliacion', '/derecho', '/encuadre', '/indices', '/liquidacion',
      '/moratoria', '/movilidad', '/pension', '/retiro-invalidez',
    ])
    // Lo que parte de un caso lo dice antes de entrar.
    expect(within(region).getByRole('link', { name: /¿Conviene reclamar\?/ })).toHaveTextContent('Comparar escenarios, con un caso cargado')
    expect(within(region).getByRole('link', { name: /¿Ya se puede jubilar\?/ })).not.toHaveTextContent('con un caso')
  })

  it('un haber sin los requisitos no se muestra como si le correspondiera', () => {
    const result = haberResult.value as InitialCalculation['result']
    const ver = (cumple: boolean) => render(
      <QueryClientProvider client={new QueryClient()}><MemoryRouter>
        <InicioPage onCalculated={vi.fn()} calculation={{ result: { ...result, requisitos: result.requisitos.map((requisito, indice) => ({ ...requisito, cumple: cumple || indice > 0 })) }, criterion: 'oficial' }} />
      </MemoryRouter></QueryClientProvider>,
    )
    const { unmount } = ver(false)
    expect(screen.getByText('No cumple los requisitos: es una referencia')).toBeInTheDocument()
    unmount()
    ver(true)
    expect(screen.queryByText(/No cumple los requisitos/)).not.toBeInTheDocument()
  })

  it('rechaza un archivo que no es una solicitud de haber inicial', async () => {
    const user = userEvent.setup({ applyAccept: false })
    const { container } = await renderAt('/inicio')
    await screen.findByRole('button', { name: 'Abrir solicitud descargada' })
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!

    await user.upload(input, jsonFile('notas.json', '{"hola": 1}'))
    expect(await screen.findByRole('alert')).toHaveTextContent('«notas.json» no parece una solicitud de haber inicial')
    expect(calculateInitial).not.toHaveBeenCalled()
  })

  it('abre una solicitud guardada, la calcula y muestra el resultado', async () => {
    const user = userEvent.setup()
    calculateInitial.mockResolvedValueOnce({ calculation: { result: haberResult.value, criterion: 'oficial' } })
    const { container } = await renderAt('/inicio')
    await screen.findByRole('button', { name: 'Abrir solicitud descargada' })
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!

    await user.upload(input, jsonFile('caso.json', JSON.stringify(haberRequest.value)))
    await vi.waitFor(() => expect(document.title).toBe('Haber inicial | Iusia'), { timeout: 10_000 })
    expect(calculateInitial).toHaveBeenCalledWith(haberRequest.value, false)
    expect(screen.getByRole('status', { name: 'Avisos' })).toHaveTextContent('Solicitud abierta: caso.json')
    const nav = within(screen.getByRole('navigation', { name: 'Principal' }))
    await user.click(nav.getByRole('link', { name: 'Inicio' }))
    expect(await screen.findByRole('heading', { name: 'Continuar donde dejaste' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver resultado' })).toHaveAttribute('href', '/haber-inicial')
  }, 15_000)
})
